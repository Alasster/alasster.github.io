import {splitProject,insertParts,readProject} from './storage.mjs'
const bytes=s=>new TextEncoder().encode(s).length
const limit=1024*1024
const reply=(payload,status=200)=>Response.json(payload,{status,headers:{'Cache-Control':'no-store'}})
const fail=(status,detail)=>reply({detail},status)
const validName=s=>typeof s==='string'&&[...s].length>=1&&[...s].length<=180&&!/[\x00-\x1f\\]/.test(s)
export function encodeProject(p){
 const {name,code,files={},stdin=''}=p
 if(!validName(name)||name.includes('/'))throw Error('Некорректное имя программы')
 if(typeof code!=='string'||bytes(code)>262144)throw Error('Код должен занимать не больше 256 КБ')
 if(!files||typeof files!=='object'||Array.isArray(files)||Object.keys(files).length>100)throw Error('В проекте может быть не больше 100 файлов')
 let total=0
 for(const [path,data] of Object.entries(files)){
   if(!validName(path)||path.split('/').some(x=>['','.','..'].includes(x)))throw Error('Некорректный путь файла')
   let n
   try{
     if(typeof data!=='string'||data.length>3*limit||data.length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(data))throw Error()
     n=atob(data).length
   }catch{throw Error('Некорректное содержимое файла')}
   total+=n
   if(n>2*limit||total>8*limit)throw Error('Один файл — до 2 МБ, все файлы — до 8 МБ')
 }
 if(typeof stdin!=='string'||bytes(stdin)>262144)throw Error('Слишком большой ввод')
 const result=JSON.stringify({name,code,files,stdin,batchMode:!!p.batchMode,archived:!!p.archived,deleted:!!p.deleted,
   fontSize:[13,15,17,20,24].includes(p.fontSize)?p.fontSize:15,timeLimit:[10,30,60].includes(p.timeLimit)?p.timeLimit:30,
   split:Number.isFinite(p.split)?Math.min(80,Math.max(25,p.split)):60})
 if(bytes(result)>12*limit)throw Error('Проект превышает 12 МБ')
 return result
}
const sizeSQL="CASE WHEN json_type(payload,'$._parts')='text' THEN json_extract(payload,'$.bytes') ELSE length(CAST(payload AS BLOB)) END"
export async function studio(request,db,user,id,history,day){
 if(!user)return fail(401,'Требуется вход в аккаунт')
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const uid=user.id
 const read=async row=>{
   const parsed=JSON.parse(row.payload)
   if(!parsed._parts)return parsed
   return JSON.parse(await readProject(db,uid,parsed._parts,parsed.bytes))
 }
 const serialize=async row=>({...await read(row),id:row.project_id,version:row.version,created_at:row.created_at,updated_at:row.updated_at})
 const current=()=>q('SELECT * FROM python_studio_projects WHERE user_id=? AND project_id=?',uid,id).first()
 const conflict=async row=>reply({detail:'Есть другая версия',current:row?await serialize(row):null},409)
 if(request.method==='GET'){
   if(!id){
     const {results}=await q('SELECT * FROM python_studio_projects WHERE user_id=? ORDER BY updated_at DESC',uid).all()
     const projects=[]
     for(const r of results)projects.push(await serialize(r))
     return reply({user_id:uid,projects})
   }
   if(history&&!day){
     const {results}=await q('SELECT day,saved_at FROM python_studio_history WHERE user_id=? AND project_id=? ORDER BY day DESC',uid,id).all()
     return reply({user_id:uid,history:results})
   }
   if(history&&day){
     const row=await q('SELECT payload,saved_at FROM python_studio_history WHERE user_id=? AND project_id=? AND day=?',uid,id,day).first()
     return row?reply({user_id:uid,project:await read(row),saved_at:row.saved_at}):fail(404,'Сохранение не найдено')
   }
 }
 if(request.method!=='PUT'||history||!id)return fail(405,'Method Not Allowed')
 const p=await request.json().catch(()=>null)
 if(!Number.isSafeInteger(p?.version)||p.version<0||!Number.isSafeInteger(p.user_id)||!p.project||typeof p.project!=='object')return fail(422,'Invalid input')
 if(p.user_id!==uid)return fail(403,'Аккаунт изменился. Обнови страницу.')
 if(!/^[a-f0-9-]{36}$/.test(id))return fail(400,'Некорректное имя проекта')
 let encoded
 try{encoded=encodeProject(p.project)}catch(e){return fail(413,e.message)}
 const prev=await current()
 if((prev?.version??0)!==p.version)return conflict(prev)
 if(prev&&JSON.stringify(await read(prev))===encoded)return reply({user_id:uid,project:await serialize(prev)})
 const now=Date.now(),stamp=new Date(now).toISOString().replace('Z','000+00:00')
 const localDay=new Date(now+5*3600000).toISOString().slice(0,10)
 const length=bytes(encoded),snapshot=crypto.randomUUID()
 const payload=length>900000?JSON.stringify({_parts:snapshot,bytes:length}):encoded
 const quota=`(SELECT count(*)<128 AND coalesce(sum(${sizeSQL}),0)+?<=67108864 FROM python_studio_projects WHERE user_id=? AND project_id<>?)`
 const params=[length,uid,id]
 const write=prev?
   q(`UPDATE python_studio_projects SET payload=?,version=version+1,updated_at=? WHERE user_id=? AND project_id=? AND version=? AND ${quota} RETURNING *`,payload,stamp,uid,id,p.version,...params):
   q(`INSERT INTO python_studio_projects(user_id,project_id,payload,version,created_at,updated_at) SELECT ?,?,?,1,?,? WHERE ${quota} ON CONFLICT DO NOTHING RETURNING *`,uid,id,payload,stamp,stamp,...params)
 // The failing guard forces D1.batch to roll back on a stale version or quota conflict.
 const guard=db.prepare("SELECT CASE WHEN changes()=0 THEN json('invalid') ELSE 1 END AS ok")
 const record=q('INSERT INTO python_studio_history(user_id,project_id,day,payload,saved_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id,project_id,day) DO UPDATE SET payload=excluded.payload,saved_at=excluded.saved_at',uid,id,localDay,payload,stamp)
 const chunks=payload===encoded?[]:insertParts(db,uid,snapshot,splitProject(encoded).parts)
 let result
 try{[result]=await db.batch([write,guard,...chunks,record])}
 catch(e){
   const latest=await current()
   if((latest?.version??0)!==p.version)return conflict(latest)
   if(!(await q('SELECT '+quota+' AS ok',...params).first()).ok)return fail(413,'В аккаунте закончилось место для проектов. Скачай копию на компьютер.')
   throw e
 }
 return reply({user_id:uid,project:await serialize(result.results[0])})
}
