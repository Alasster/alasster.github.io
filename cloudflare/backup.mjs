// Private object storage only. Restore into a separate, initialized empty D1.
// Session credentials are not portable. No SQL from the archive is executed.
import {createHash,randomUUID} from 'node:crypto'
const digest=x=>createHash('sha256').update(x).digest('hex')
const response=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
const fail=(status,detail)=>response({detail},status)
const prefix='generator/v1/'
const names=['teachers','tests','tasks','launches','student_attempts','student_answers','legacy_unlinked_answers','audit_logs','class_rosters','launches_registry','assessment_material_backups','assessment_material_copies','logic_attempt_tasks','logic_material_versions','authored_material_imports','logic_score_audit','generated_lessons']
const quote=x=>'"'+x.replaceAll('"','""')+'"'
const schema=async db=>{
 const {results}=await db.prepare("SELECT name,sql FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' AND name!='teacher_sessions' ORDER BY name").bind().all()
 if(results.length!==names.length||results.some(t=>!names.includes(t.name)))throw Error('schema')
 return digest(JSON.stringify(results.map(t=>[t.name,t.sql])))
}
async function snapshot(db){
 const signature=await schema(db)
 const statements=names.map(name=>db.prepare('SELECT rowid AS _rid,* FROM '+quote(name)+' ORDER BY rowid').bind())
 const tables=(await db.batch(statements)).map(x=>x.results)
 if(tables.some(rows=>rows.some(row=>Object.values(row).some(v=>v!==null&&!['number','string'].includes(typeof v)||Number.isInteger(v)&&!Number.isSafeInteger(v)))))throw Error('unsupported data')
 return JSON.stringify({signature,tables})
}
async function restore(db,raw){
 const {signature,tables}=JSON.parse(raw)
 if(signature!==await schema(db)||tables.length!==names.length)throw Error('schema')
 const operations=[]
 // Abort the whole transaction on an occupied target, including concurrent restores.
 operations.push(db.prepare("SELECT CASE WHEN "+names.map(n=>'EXISTS(SELECT 1 FROM '+quote(n)+')').join(' OR ')+" THEN json('occupied') ELSE 1 END").bind())
 for(const [i,name] of names.entries()){
  const rows=tables[i]
  if(!rows.length)continue
  const keys=Object.keys(rows[0])
  if(keys[0]!=='_rid'||keys.some(k=>!/^\w+$/.test(k)))throw Error('columns')
  const columns=keys.map(k=>quote(k==='_rid'?'rowid':k))
  const sql='INSERT INTO '+quote(name)+'('+columns+') SELECT '+keys.map((_,j)=>"json_extract(value,'$["+j+"]')")+' FROM json_each(?)'
  let chunk=[],size=0
  function flush(){
   if(chunk.length)operations.push(db.prepare(sql).bind('['+chunk.join(',')+']'))
   chunk=[];size=0
  }
  for(const row of rows){
   if(JSON.stringify(Object.keys(row))!==JSON.stringify(keys))throw Error('shape')
   const json=JSON.stringify(keys.map(k=>row[k])),length=new TextEncoder().encode(json).length+1
   if(length>1500000)throw Error('row size')
   if(size+length>1500000)flush()
   chunk.push(json);size+=length
  }
  flush()
 }
 operations.push(db.prepare("SELECT CASE WHEN EXISTS(SELECT 1 FROM pragma_foreign_key_check) THEN json('invalid') ELSE 1 END").bind())
 await db.batch(operations)
 if(await snapshot(db)!==raw)throw Error('verification')
}
export async function backup(req,env,user){
 if(!user?.id||user.id!==env.BACKUP_OWNER_ID)return fail(403,'Недостаточно прав')
 const bucket=env.PRIVATE_BACKUPS
 if(!bucket)return fail(503,'Хранилище не подключено')
 const url=new URL(req.url),op=url.pathname.slice('/api/backup/'.length)
 try{
  if(op==='list'&&req.method==='GET'){
   const rows=[]
   let cursor
   do{
    const page=await bucket.list({prefix,cursor})
    for(const o of page.objects)rows.push({filename:o.key.slice(prefix.length),size_kb:Math.round(o.size/102.4)/10,created_at:o.uploaded.toISOString()})
    cursor=page.truncated?page.cursor:null
   }while(cursor)
   return response(rows.sort((a,b)=>b.created_at.localeCompare(a.created_at)))
  }
  if(op==='create'&&req.method==='POST'){
   const body=await req.json().catch(()=>null)
   const title=String(body?.name||'backup').replace(/[^\p{L}\d_-]/gu,'_').slice(0,48)
   const filename=title+'-'+randomUUID()+'.json'
   const raw=await snapshot(env.GENERATOR)
   const sha256=digest(raw)
   await bucket.put(prefix+filename,raw,{customMetadata:{sha256}})
   const saved=await bucket.get(prefix+filename)
   if(!saved||digest(await saved.text())!==sha256)throw Error('verification')
   return response({ok:true,filename})
  }
  const restoring=op==='restore'&&req.method==='POST'
  if(!restoring&&req.method!=='DELETE')return fail(405,'Метод недоступен')
  const filename=restoring?url.searchParams.get('backup_name'):decodeURIComponent(op)
  if(!/^[\p{L}\d_-]+-[a-f0-9-]{36}\.json$/u.test(filename))return fail(400,'Проверьте имя копии')
  const object=await bucket.get(prefix+filename)
  if(!object)return fail(404,'Копия не найдена')
  if(!restoring){
   await bucket.delete(prefix+filename)
   return response({ok:true})
  }
  if(!env.RESTORE_TARGET||env.RESTORE_TARGET===env.GENERATOR)return fail(409,'Нужна отдельная пустая база')
  const raw=await object.text()
  if(digest(raw)!==object.customMetadata?.sha256)return fail(409,'Контрольная сумма не совпала')
  await restore(env.RESTORE_TARGET,raw)
  return response({ok:true,message:'Копия проверена в отдельной базе. Переключения не было.'})
 }catch{return fail(409,'Не удалось завершить операцию. Проверьте схему, размер и состояние базы назначения.')}
}
