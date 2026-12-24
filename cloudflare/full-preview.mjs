import * as lib_buffer from 'node:buffer'
import * as lib_crypto from 'node:crypto'
import * as lib_zlib from 'node:zlib'
const m_content=(()=>{
const {randomUUID}=lib_crypto
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const fail=(status,detail)=>reply({detail},status)
const safe=s=>typeof s==='string'&&s.length>0&&s.length<=160&&!s.startsWith('.')&&!/[\\/?#%\x00-\x1f]/.test(s)
const types={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',bmp:'image/bmp',svg:'image/svg+xml'}
function validImage(bytes,ext){
 const text=new TextDecoder().decode(bytes.slice(0,512))
 switch(ext){
 case 'png':return [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)
 case 'jpg':case 'jpeg':return bytes[0]===255&&bytes[1]===216&&bytes[2]===255
 case 'gif':return /^GIF8[79]a/.test(text)
 case 'webp':return text.startsWith('RIFF')&&text.slice(8,12)==='WEBP'
 case 'bmp':return text.startsWith('BM')
 case 'svg':return /^\s*(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(text)
 default:return false
 }
}
async function content(req,env,user){
 const p=new URL(req.url).pathname
 const match=/^\/static\/uploads\/([a-f0-9]{20,32}\.(png|jpg|jpeg|gif|webp|bmp|svg))$/.exec(p)
 if(match&&req.method==='GET'){
  if(!env.IMAGES)return fail(503,'Хранилище недоступно')
  let file
  try{file=await env.IMAGES.get('uploads/'+match[1])}
  catch{return fail(503,'Ошибка чтения изображения')}
  if(!file)return fail(404,'Файл не найден')
  return new Response(file.body,{headers:{'Content-Type':types[match[2]],'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; sandbox",'X-Content-Type-Options':'nosniff'}})
 }
 if(!user?.id)return fail(401,'Требуется вход')
 if(req.method!=='POST')return fail(405,'Метод недоступен')
 if(p==='/api/upload/image'){
  if(!env.IMAGES)return fail(503,'Хранилище недоступно')
  const form=await req.formData().catch(()=>null),file=form?.get('file')
  if(!file?.name||!file.size||file.size>12000000)return fail(400,'Проверьте файл изображения')
  const ext=file.name.split('.').at(-1).toLowerCase()
  const bytes=new Uint8Array(await file.arrayBuffer())
  if(!validImage(bytes,ext))return fail(400,'Формат изображения не совпадает')
  const filename=randomUUID().replaceAll('-','')+'.'+ext
  try{await env.IMAGES.put('uploads/'+filename,bytes,{httpMetadata:{contentType:types[ext]}})}catch{return fail(503,'Изображение не сохранено')}
  return reply({ok:true,filename,url:'/static/uploads/'+filename})
 }
 const b=await req.json().catch(()=>null)
 if(!b)return fail(400,'Укажите урок')
 const q=(sql,...args)=>env.GENERATOR.prepare(sql).bind(...args)
 const parts=[b.grade_folder,b.quarter_folder,b.lesson_number].map(x=>typeof x==='string'?x.trim():'')
 if(parts[2]&&!parts[2].endsWith('.html'))parts[2]+='.html'
 const deleting=p==='/api/site/delete_lesson'
 const path=deleting&&b.relative_path?b.relative_path:parts.join('/')
 if(typeof path!=='string'||path.split('/').length!==3||!path.split('/').every(safe)||!path.endsWith('.html'))return fail(400,'Проверьте путь урока')
 if(deleting){
  const row=await q('DELETE FROM generated_lessons WHERE path=? AND teacher_id=? RETURNING path',path,user.id).first()
  if(!row)return fail(404,'Урок не найден')
  return reply({ok:true,deleted_file:true,relative_path:path})
 }
 if(typeof b.launch_id!=='string')return fail(400,'Укажите запуск')
 if(!await q('SELECT id FROM launches WHERE id=? AND teacher_id=?',b.launch_id,user.id).first())return fail(404,'Запуск не найден')
 const title=typeof b.lesson_title==='string'&&b.lesson_title.trim()||parts.join(' · ')
 const saved=await q('INSERT INTO generated_lessons(path,teacher_id,launch_id,title) VALUES(?,?,?,?) ON CONFLICT(path) DO NOTHING RETURNING path',path,user.id,b.launch_id,title).first()
 if(!saved)return fail(409,'Страница уже существует')
 return reply({ok:true,relative_path:path,file_name:parts[2],message:'Урок создан в тестовом каталоге'})
}
async function lessonPage(req,db){
 const url=new URL(req.url)
 let path
 try{path=decodeURIComponent(url.pathname.slice(1))}catch{return fail(400,'Некорректный путь')}
 const row=await db.prepare('SELECT title,launch_id FROM generated_lessons WHERE path=?').bind(path).first()
 if(!row)return fail(404,'Урок не найден')
 const title=row.title.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 return new Response(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><h1>${title}</h1><a href="/generator/exam/${encodeURIComponent(row.launch_id)}">Открыть работу</a></html>`,{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; base-uri 'none'"}})
}

return {content,lessonPage}})()
const m_ksp_page=(()=>{
const fields=[
 ['school','Школа'],['teacher','Педагог'],['date','Дата'],['grade','Класс'],
 ['subject','Предмет'],['section','Раздел'],['theme','Тема урока'],
 ['curriculum_goal','Цель обучения'],['lesson_goals','Цели урока'],['values','Ценности'],
 ['functional_literacy','Функциональная грамотность'],['ai_tools','Инструменты ИИ']
]
const blocks=[['teacher_actions','Действия педагога'],['student_actions','Действия учащихся'],['assessment','Оценивание'],['resources','Ресурсы']]
const escape=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const rich=s=>escape(s).replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/\r?\n/g,'<br>')
const details=(data,keys)=>'<dl>'+keys.map(([key,title])=>'<dt>'+title+'</dt><dd>'+rich(data[key])+'</dd>').join('')+'</dl>'
function planPage(plan,download=false){
 const {header,stages}=plan
 const title=escape(header.theme)
 const html='<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>КСП · '+title+'</title><style>'+
 'body{font:16px/1.55 system-ui,sans-serif;color:#172f42;max-width:960px;padding:4vw;margin:auto;overflow-wrap:anywhere}h1,h2{line-height:1.2;break-after:avoid}h2{border-top:2px solid #187973;padding-top:1em;color:#125d60}dl{display:grid;grid-template-columns:24% 1fr;gap:1em}dt{font-weight:bold}dd{margin:0}p{color:#187973;font-weight:650}@media(max-width:660px){dl{display:block}dd{margin-bottom:1em}}@media print{body{font-size:10pt;padding:0}dl{display:block}dt{break-after:avoid}dd{margin-bottom:8pt}}'+
 '</style></head><body><main><p>Краткосрочный план урока</p><h1>'+title+'</h1>'+details(header,fields)+
 stages.map(s=>'<section><h2>'+escape(s.stage_name)+'</h2>'+details(s,blocks)+'</section>').join('')+'</main></body></html>'
 return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; sandbox",...(download?{'Content-Disposition':'attachment; filename="lesson-plan.html"'}:{})}})
}

return {planPage}})()
const m_ksp=(()=>{
const {planPage}=m_ksp_page
const {randomUUID}=lib_crypto
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const fail=(status,detail)=>reply({detail},status)
const docs='https://docs.google.com/document/d/'
function view({id,status,message,document,has_copy}){
 const out={id,status,message}
 if(status==='ready'&&document){
  out.url='/api/ksp/'+id+'/document'
  out.view_url='/api/ksp/'+id+'/google-docs'
  if(document.startsWith('d1:')){
   out.storage='d1'
   out.view_url='/api/ksp/'+id+'/view'
  }else{
   out.storage='drive'
   if(has_copy)out.copy_url='/api/ksp/'+id+'/view'
   out.google_docs_url=docs+document+'/edit'
  }
 }
 return out
}
async function ksp(req,db,user,catalog,queue){
 if(!['teacher','admin','superadmin'].includes(user?.role))return fail(user?403:401,'Нет доступа')
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const path=new URL(req.url).pathname
 if(path==='/api/ksp'&&req.method==='GET'){
  const {results}=await q(`SELECT j.*,EXISTS(
   SELECT 1 FROM ksp_exports e JOIN ksp_plans p ON p.id=e.plan_id
   WHERE e.state='sent' AND e.document=j.document AND p.lesson=j.lesson
  ) AS has_copy FROM ksp_jobs j`).all()
  return reply({lessons:Object.fromEntries(results.map(r=>[r.lesson,view(r)]))})
 }
 if(path==='/api/ksp'&&req.method==='POST'){
  const body=await req.json().catch(()=>null),key=body?.lesson_path
  const extra=typeof key==='string'&&key.startsWith('доп|')
  const file=extra?key.slice(4):key
  if((extra&&!file.startsWith('10 ОГН/'))||typeof key!=='string'||!Array.isArray(catalog)||!catalog.some(g=>g.groups.some(q=>q.lessons.some(l=>l.file_path===file))))return fail(422,'Урок не найден')
  const current=await q('SELECT * FROM ksp_jobs WHERE lesson=?',key).first()
  if(current&&(current.status==='ready'&&!body.force||['queued','generating','saving'].includes(current.status)))return reply(view(current),202)
  if(!queue)return fail(503,'Генератор КСП не подключён')
  const id=randomUUID()
  const job=await q(`INSERT INTO ksp_jobs(lesson,id,status,message) VALUES(?,?,'queued','В очереди')
    ON CONFLICT(lesson) DO UPDATE SET id=excluded.id,status='queued',message=excluded.message,
    previous_document=coalesce(ksp_jobs.document,ksp_jobs.previous_document),document=NULL,updated_at=unixepoch()
    WHERE ksp_jobs.status='error' OR (ksp_jobs.status='ready' AND ?=1) RETURNING *`,key,id,+(body.force===true)).first()
  if(!job)return reply(view(await q('SELECT * FROM ksp_jobs WHERE lesson=?',key).first()),202)
  try{await queue.send({id,lesson:key})}
  catch{await failed(db,id);return fail(503,'Ошибка постановки в очередь')}
  return reply(view(job),202)
 }
 const m=/^\/api\/ksp\/([a-f0-9-]+)\/(google-docs|view|document)$/.exec(path)
 if(!m||req.method!=='GET')return fail(404,'Не найдено')
 const job=await q("SELECT lesson,document FROM ksp_jobs WHERE id=? AND status='ready'",m[1]).first()
 if(!job?.document)return fail(404,'Документ недоступен')
 const local=job.document.startsWith('d1:')
 if(local||m[2]==='view'){
  const row=local
   ?await q('SELECT body FROM ksp_plans WHERE id=? AND lesson=?',job.document.slice(3),job.lesson).first()
   :await q(`SELECT p.body FROM ksp_plans p JOIN ksp_exports e ON p.id=e.plan_id
      WHERE p.lesson=? AND e.document=? AND e.state='sent' ORDER BY p.created_at DESC LIMIT 1`,job.lesson,job.document).first()
  if(!row)return fail(404,'Копия КСП не найдена')
  try{return planPage(JSON.parse(row.body),m[2]==='document')}
  catch{return fail(500,'Не удалось прочитать план')}
 }
 if(!/^[-\w]+$/.test(job.document))return fail(404,'Документ недоступен')
 return Response.redirect(docs+job.document+(m[2]==='document'?'/export?format=docx':'/edit'),302)
}
async function failed(db,id){
 await db.prepare(`UPDATE ksp_jobs SET status=CASE WHEN previous_document IS NULL THEN 'error' ELSE 'ready' END,
 document=previous_document,message='Не удалось создать новую версию',updated_at=unixepoch() WHERE id=? AND status!='ready'`).bind(id).run()
}
async function processJob(db,id,provider){
 const job=await db.prepare("UPDATE ksp_jobs SET status='generating',message='Подготовка КСП',updated_at=unixepoch() WHERE id=? AND status='queued' RETURNING lesson").bind(id).first()
 if(!job)return false
 try{
  const plan=await provider.generate(job.lesson)
  if(!Array.isArray(plan?.stages)||!plan.stages.length||!['section','lesson_goals','values','functional_literacy','ai_tools'].every(k=>typeof plan.header?.[k]==='string'&&plan.header[k].trim()))throw Error()
  if(!['СОР','СОЧ'].includes(plan.type)&&plan.stages.length<5)throw Error()
  if(!await provider.validate(plan,job.lesson))throw Error()
  // Commit the validated plan before contacting Drive. Keep every previous revision.
  const raw=JSON.stringify(plan)
  const file='d1:'+id
  await db.batch([
   db.prepare("INSERT INTO ksp_plans(id,lesson,body) VALUES(?,?,?)").bind(id,job.lesson,raw),
   db.prepare("UPDATE ksp_jobs SET document=?,status='ready',message='КСП сохранён в кабинете',updated_at=unixepoch() WHERE id=? AND status='generating'").bind(file,id)
  ])
  if(provider.save)await exportStoredPlan(db,id,provider.save)
  return true
 }catch{await failed(db,id);return false}
}

// Internal only. Do not expose an export URL. A timeout after upload may mean Drive
// created a document. Reconcile uncertain outcomes before permitting another write.
async function exportStoredPlan(db,id,upload){
 if(typeof upload!=='function')return false
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const file='d1:'+id
 const source=await q(`SELECT p.body,p.lesson FROM ksp_plans p JOIN ksp_jobs j ON j.lesson=p.lesson
  WHERE p.id=? AND j.status='ready' AND j.document=?`,id,file).first()
 if(!source)return false
 const plan=JSON.parse(source.body)
 const claim=await q(`INSERT INTO ksp_exports(plan_id,state) VALUES(?,'sending')
  ON CONFLICT(plan_id) DO UPDATE SET state='sending',updated_at=unixepoch()
  WHERE ksp_exports.state='not_sent' RETURNING plan_id`,id).first()
 if(!claim)return reconcileStoredPlan(db,id,upload)
 let doc
 try{
  doc=await upload(plan,id,source.lesson)
  if(typeof doc!=='string'||!/^[-\w]+$/.test(doc))throw Error('Missing Drive document id')
  return await confirmExport(db,id,doc)
 }catch(e){
  const state=e?.beforeUpload===true?'not_sent':'unconfirmed'
  await db.batch([
   q("UPDATE ksp_exports SET state=?,updated_at=unixepoch() WHERE plan_id=? AND state='sending'",state,id),
   q("UPDATE ksp_jobs SET message='КСП сохранён в кабинете. Загрузка в Google Диск не подтверждена' WHERE lesson=? AND document=?",source.lesson,file)
  ])
  return state==='unconfirmed'&&await reconcileStoredPlan(db,id,upload)
 }
}

async function confirmExport(db,id,doc){
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const [confirmed]=await db.batch([
  q("UPDATE ksp_exports SET state='sent',document=?,updated_at=unixepoch() WHERE plan_id=? AND state IN ('sending','unconfirmed') RETURNING plan_id",doc,id),
  q(`UPDATE ksp_jobs SET document=?,message='КСП сохранён в Google Диске',updated_at=unixepoch()
    WHERE document=? AND lesson=(SELECT lesson FROM ksp_plans WHERE id=?)
    AND EXISTS(SELECT 1 FROM ksp_exports WHERE plan_id=? AND state='sent' AND document=?)`,doc,'d1:'+id,id,id,doc)
 ])
 return confirmed.results.length===1
}

// A lost upload response must never trigger another POST. Only a unique match is accepted.
async function reconcileStoredPlan(db,id,upload){
 if(typeof upload?.find!=='function')return false
 const pending=await db.prepare(`SELECT plan_id FROM ksp_exports WHERE plan_id=? AND
  (state='unconfirmed' OR (state='sending' AND updated_at<unixepoch()-180))`).bind(id).first()
 if(!pending)return false
 try{
  const doc=await upload.find(id)
  return typeof doc==='string'&&/^[-\w]+$/.test(doc)&&await confirmExport(db,id,doc)
 }catch{return false}
}

return {ksp,processJob,exportStoredPlan,reconcileStoredPlan}})()
const m_backup=(()=>{
// Private object storage only. Restore into a separate, initialized empty D1.
// Session credentials are not portable. No SQL from the archive is executed.
const {createHash,randomUUID}=lib_crypto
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
async function backup(req,env,user){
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

return {backup}})()
const m_live=(()=>{
// One room per launch. Only authenticated server handlers create subscriptions.
const shared=new Set(['launch_status_changed','launch_settings_updated'])
const personal=new Set(['student_action_applied','student_removed','student_results_visibility_changed'])
const encode=s=>new TextEncoder().encode(s)
class Room {
 peers=new Set()
 online(id){return [...this.peers].some(p=>p.id===id)}
 subscribe(id,initial,signal){
  const peer={id}
  const close=()=>{
   if(!this.peers.delete(peer))return
   clearInterval(peer.timer)
   signal?.removeEventListener('abort',close)
   try{peer.ctrl.close()}catch{}
  }
  peer.close=close
  peer.send=s=>{
   if(peer.ctrl.desiredSize<=0)return close()
   peer.ctrl.enqueue(encode(s))
  }
  const stream=new ReadableStream({
   start:ctrl=>{
    peer.ctrl=ctrl
    this.peers.add(peer)
    peer.send((id?'retry: 10000\n':'')+'event: connected\ndata: '+JSON.stringify(initial)+'\n\n')
    peer.timer=setInterval(()=>peer.send(': ping\n\n'),25000)
    signal?.addEventListener('abort',close,{once:true})
    if(signal?.aborted)close()
   },cancel:close
  },{highWaterMark:64})
  return new Response(stream,{headers:{'Content-Type':'text/event-stream','Cache-Control':'no-store, no-transform'}})
 }
 close(){for(const p of this.peers)p.close()}
 disconnect(id){for(const p of this.peers)if(p.id===id)p.close()}
 publish(event,data){
  const packet='data: '+JSON.stringify({event,data,timestamp:new Date().toISOString()})+'\n\n'
  for(const p of this.peers)if(!p.id||shared.has(event)||(personal.has(event)&&p.id===data.attempt_id))p.send(packet)
 }
}
function localRooms(){
 const rooms=new Map()
 return id=>{
  if(!rooms.has(id))rooms.set(id,new Room())
  return rooms.get(id)
 }
}

return {Room,localRooms}})()
const m_rooms=(()=>{
const {Room}=m_live
// Internal binding only. The public router never forwards requests to this endpoint.
class LaunchRoom {
 room=new Room()
 async fetch(req){
  if(req.method!=='POST')return new Response(null,{status:405})
  const {op,id,data,event}=await req.json()
  switch(op){
   case 'subscribe':return this.room.subscribe(id,data,req.signal)
   case 'online':return Response.json([...new Set([...this.room.peers].map(p=>p.id).filter(Boolean))])
   case 'publish':this.room.publish(event,data);break
   case 'disconnect':this.room.disconnect(id);break
   case 'close':this.room.close();break
   default:return new Response(null,{status:400})
  }
  return new Response(null,{status:204})
 }
}
function distributedRooms(namespace){
 return name=>{
  const send=async(op,fields={},signal)=>{
   const stub=namespace.get(namespace.idFromName(name))
   const res=await stub.fetch(new Request('https://rooms.internal/',{method:'POST',body:JSON.stringify({op,...fields}),signal}))
   if(!res.ok)throw Error('Room unavailable')
   return res
  }
  return {
   subscribe:(id,data,signal)=>send('subscribe',{id,data},signal),
   onlineIds:async()=>new Set(await (await send('online')).json()),
   publish:(event,data)=>send('publish',{event,data}),
   disconnect:id=>send('disconnect',{id}),
   close:()=>send('close')
  }
 }
}

return {LaunchRoom,distributedRooms}})()
const m_python_defaults=(()=>{
const defaults={
  "bubble": [
    {
      "label": "Внешний цикл",
      "code": "for i in range(len(a) - 1):",
      "points": 1,
      "alternatives": [
        "for i in range(len(a)):",
        "for i in range(1, len(a)):",
        "while i < len(a) - 1:"
      ]
    },
    {
      "label": "Внутренний цикл",
      "code": "for j in range(len(a) - i - 1):",
      "points": 1,
      "alternatives": [
        "for j in range(len(a) - 1):",
        "for j in range(len(a) - i):",
        "while j < len(a) - i - 1:",
        "while j < len(a) - 1:"
      ]
    },
    {
      "label": "Сравнение соседних элементов",
      "code": "if a[j] > a[j + 1]:",
      "points": 1,
      "alternatives": [
        "if a[j + 1] < a[j]:",
        "if a[j] >= a[j + 1]:",
        "if a[j + 1] <= a[j]:"
      ]
    },
    {
      "label": "Обмен соседних элементов",
      "code": "a[j], a[j + 1] = a[j + 1], a[j]",
      "points": 1
    }
  ],
  "selection": [
    {
      "label": "Внешний цикл",
      "code": "for i in range(len(a) - 1):",
      "points": 1,
      "alternatives": [
        "for i in range(len(a)):",
        "while i < len(a) - 1:"
      ]
    },
    {
      "label": "Начальный индекс минимума и просмотр оставшейся части",
      "code": "m = i\nfor j in range(i + 1, len(a)):",
      "points": 1,
      "alternatives": [
        "m = i\nj = i + 1\nwhile j < len(a):"
      ]
    },
    {
      "label": "Сравнение и обновление индекса минимума",
      "code": "if a[j] < a[m]:\n    m = j",
      "points": 1,
      "alternatives": [
        "if a[m] > a[j]:\n    m = j",
        "if a[j] <= a[m]:\n    m = j",
        "if a[m] >= a[j]:\n    m = j"
      ]
    },
    {
      "label": "Обмен текущего элемента с минимумом",
      "code": "a[i], a[m] = a[m], a[i]",
      "points": 1
    }
  ]
}
const builtins=new Set(["ArithmeticError", "AssertionError", "AttributeError", "BaseException", "BaseExceptionGroup", "BlockingIOError", "BrokenPipeError", "BufferError", "BytesWarning", "ChildProcessError", "ConnectionAbortedError", "ConnectionError", "ConnectionRefusedError", "ConnectionResetError", "DeprecationWarning", "EOFError", "Ellipsis", "EncodingWarning", "EnvironmentError", "Exception", "ExceptionGroup", "False", "FileExistsError", "FileNotFoundError", "FloatingPointError", "FutureWarning", "GeneratorExit", "IOError", "ImportError", "ImportWarning", "IndentationError", "IndexError", "InterruptedError", "IsADirectoryError", "KeyError", "KeyboardInterrupt", "LookupError", "MemoryError", "ModuleNotFoundError", "NameError", "None", "NotADirectoryError", "NotImplemented", "NotImplementedError", "OSError", "OverflowError", "PendingDeprecationWarning", "PermissionError", "ProcessLookupError", "RecursionError", "ReferenceError", "ResourceWarning", "RuntimeError", "RuntimeWarning", "StopAsyncIteration", "StopIteration", "SyntaxError", "SyntaxWarning", "SystemError", "SystemExit", "TabError", "TimeoutError", "True", "TypeError", "UnboundLocalError", "UnicodeDecodeError", "UnicodeEncodeError", "UnicodeError", "UnicodeTranslateError", "UnicodeWarning", "UserWarning", "ValueError", "Warning", "ZeroDivisionError", "__build_class__", "__debug__", "__doc__", "__import__", "__loader__", "__name__", "__package__", "__spec__", "abs", "aiter", "all", "anext", "any", "ascii", "bin", "bool", "breakpoint", "bytearray", "bytes", "callable", "chr", "classmethod", "compile", "complex", "copyright", "credits", "delattr", "dict", "dir", "divmod", "enumerate", "eval", "exec", "exit", "filter", "float", "format", "frozenset", "getattr", "globals", "hasattr", "hash", "help", "hex", "id", "input", "int", "isinstance", "issubclass", "iter", "len", "license", "list", "locals", "map", "max", "memoryview", "min", "next", "object", "oct", "open", "ord", "pow", "print", "property", "quit", "range", "repr", "reversed", "round", "set", "setattr", "slice", "sorted", "staticmethod", "str", "sum", "super", "tuple", "type", "vars", "zip"])

return {defaults,builtins}})()
const m_fragments=(()=>{
// Structural matching for the sorting rubrics. No eval, no pupil code execution.
const {defaults,builtins}=m_python_defaults
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const ident=/^[\p{L}_][\p{L}\p{N}_]*$/u
const reserved=new Set('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield'.split(' '))
function check(x){if(!x)throw SyntaxError()}
function tokens(line){
 const out=[]
 const lex=/\s+|#.*|[\p{L}_][\p{L}\p{N}_]*|\d+|==|!=|>=|<=|\+=|-=|[-+*/%()\[\],.:=<>]|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/uy
 let i=0
 while(i<line.length){
  lex.lastIndex=i
  const t=lex.exec(line)?.[0]
  check(t)
  if(t.startsWith('#'))break
  if(t.trim())out.push(t)
  i=lex.lastIndex
  check(out.length<1500)
 }
 return out
}
const prec=new Map([['==',1],['!=',1],['<',1],['>',1],['<=',1],['>=',1],['+',2],['-',2],['*',3],['/',3],['%',3]])
function statement(ts){
 let i=0
 const at=()=>ts[i],take=x=>{check(at()===x);i++}
 const name=()=>{const x=ts[i++];check(x&&ident.test(x)&&!reserved.has(x));return ['name',x]}
 function items(end){
  const args=[]
  while(at()!==end){
   args.push(expr())
   if(at()!==',')break
   i++
  }
  take(end)
  return args
 }
 function expr(minimum=1){
  let a
  if(at()==='('){i++;const args=items(')');a=args.length===1?args[0]:['tuple',...args]}
  else if(at()==='['){i++;a=['list',...items(']')]}
  else if(at()==='-'||at()==='+')a=['unary',ts[i++],expr(4)]
  else if(/^\d+$/.test(at()))a=['num',Number(ts[i++])]
  else if(/^['"]/.test(at()))a=['string',ts[i++].slice(1,-1)]
  else a=name()
  for(;;){
   if(at()==='('){i++;a=['call',a,...items(')')]}
   else if(at()==='['){i++;a=['index',a,expr()];take(']')}
   else if(at()==='.'){i++;a=['attr',a,name()[1]]}
   else if(prec.get(at())>=minimum){const op=ts[i++];a=[op,a,expr(prec.get(op)+1)]}
   else break
  }
  return a
 }
 function tuple(){
  const first=expr()
  if(at()!==',')return first
  const a=['tuple',first]
  while(at()===','){i++;a.push(expr())}
  return a
 }
 let node
 if(at()==='for'){i++;const v=name();take('in');node=['for',v,expr()];take(':')}
 else if(at()==='if'||at()==='while'){node=[ts[i++],expr()];take(':')}
 else if(at()==='pass'){i++;node=['pass']}
 else{
  const lhs=tuple()
  if(at()==='='){
   i++
   check(['name','tuple','index','list','attr'].includes(lhs[0]))
   node=['assign',lhs,tuple()]
  }else node=['expr',lhs]
 }
 check(i===ts.length)
 return node
}
function parse(source,strict=false){
 const root=[],stack=[[-1,root]]
 let quoted=null
 for(const raw of source.split(/\r?\n/).slice(0,500)){
  let line=raw.replaceAll('\t','        ')
  if(quoted){
   if(line.includes(quoted))quoted=null
   continue
  }
  const multi=line.match(/"""|'''/)
  if(multi&&!line.slice(0,multi.index).trim().startsWith('#')){
   if(!line.includes(multi[0],multi.index+3))quoted=multi[0]
   continue
  }
  const indent=line.length-line.trimStart().length
  line=line.trim()
  if(!line||line.startsWith('#'))continue
  while(stack.length>1&&stack.at(-1)[0]>=indent)stack.pop()
  const body=stack.at(-1)[1]
  try{
   const ts=tokens(line),colon=ts.indexOf(':')
   const compound=['for','while','if'].includes(ts[0])
   const node=statement(compound&&colon>=0?ts.slice(0,colon+1):ts)
   if(compound){
    const children=colon===ts.length-1?[]:[statement(ts.slice(colon+1))]
    stack.push([indent,children])
    node.push(['body',...children])
    stack.at(-1)[1]=node.at(-1)
   }
   body.push(node)
  }catch(e){
   if(strict)throw e
   body.push(['invalid'])
  }
 }
 return root
}
function groups(nodes){
 const arrays=[nodes]
 for(const n of nodes)if(n.at(-1)?.[0]==='body')arrays.push(...groups(n.at(-1).slice(1)))
 return arrays
}
function aliases(nodes){
 const names=new Map(),seen=new Set()
 for(const group of groups(nodes))for(const n of group){
  if(!['assign','for'].includes(n[0])||n[1][0]!=='name')continue
  const id=n[1][1]
  if(seen.has(id))names.delete(id)
  else if(n[0]==='assign'&&n[2][0]==='call'&&n[2][1][1]==='len')names.set(id,n[2])
  seen.add(id)
 }
 return names
}
function normalize(node,alias){
 if(!Array.isArray(node))return node
 if(node[0]==='name')return alias.get(node[1])??node
 const a=node.map((x,i)=>i===1&&['assign','for'].includes(node[0])&&x[0]==='name'?x:normalize(x,alias))
 if(!['+','-'].includes(a[0]))return a
 const parts=[]
 let total=0
 function flatten(x,sign){
  if(x[0]==='+'||x[0]==='-'){flatten(x[1],sign);flatten(x[2],x[0]==='+'?sign:-sign)}
  else if(x[0]==='num')total+=sign*x[1]
  else parts.push([sign,x])
 }
 flatten(a,1)
 if(!parts.some(([,v])=>v[0]==='call'&&v[1][1]==='len'))return a
 parts.sort(([s,x],[t,y])=>x[0].localeCompare(y[0])||s-t)
 if(total)parts.push([1,['num',total]])
 const [sign,first]=parts.shift()
 return parts.reduce((out,[s,x])=>[s===1?'+':'-',out,x],sign===1?first:['unary','-',first])
}
function swaps(group){
 const out=[]
 for(let i=0;i<group.length;i++){
  const [a,b,c]=group.slice(i,i+3)
  if(a[0]!=='assign')continue
  if(a[1][0]==='name'&&b?.[0]==='assign'&&c?.[0]==='assign'&&b[1][0]==='index'&&c[1][0]==='index'&&eq(a[2],b[1])&&eq(b[2],c[1])&&eq(c[2],a[1]))
   out.push(['assign',['tuple',b[1],c[1]],['tuple',c[1],b[1]]])
 }
 for(const [type,x,y] of [...group,...out])if(type==='assign'&&['list','tuple'].includes(x[0])&&['list','tuple'].includes(y[0])&&x.length===3&&y.length===3&&eq(x[1],y[2])&&eq(x[2],y[1]))
  out.push(['assign',['tuple',x[2],x[1]],['tuple',y[2],y[1]]])
 return out
}
function fragments(source,config){
 if(typeof source!=='string'||source==='')return [0,true]
 const rules=config?.rubric??defaults[config?.algorithm]
 if(!Array.isArray(rules)||!rules.length||rules.length>32||source.length>12000)return [0,false]
 try{
  let limit=150000
  function same(p,a,map){
   check(--limit>=0)
   if(!Array.isArray(p))return p===a
   if(!Array.isArray(a)||p[0]!==a[0])return false
   if(p[0]==='body'&&(p.length===1||p.length===2&&p[1][0]==='pass'))return true
   if(p.length!==a.length)return false
   if(p[0]==='name'){
    if(p[1]==='_')return true
    if(map.has(p[1]))return map.get(p[1])===a[1]
    if([...map.values()].includes(a[1]))return false
    map.set(p[1],a[1]);return true
   }
   if(p[0]==='call'&&p[1][0]==='name'&&a[1][0]==='name'&&(builtins.has(p[1][1])||builtins.has(a[1][1]))&&p[1][1]!==a[1][1])return false
   return p.every((x,i)=>same(x,a[i],map))
  }
  const tree=parse(source),refs=aliases(parse(config.reference_code||''))
  const bodies=[...groups(tree),...groups(normalize(tree,aliases(tree)))]
  const candidates=bodies.flatMap(g=>[...g,...swaps(g)])
  let total=0
  for(const rule of rules){
   const points=Number(rule.points)
   check(points>0&&points<=100)
   const variants=[rule.code,...(rule.alternatives||[])]
   check(variants.length<=12)
   let matched=false
   for(const code of variants){
    check(typeof code==='string'&&code.trim()&&code.length<=8000)
    const raw=parse(code,true)
    check(raw.length)
    for(const pat of [raw,normalize(raw,refs)]){
     if(matched)break
     if(pat.length===1)matched=candidates.some(n=>same(pat[0],n,new Map()))
     else matched=bodies.some(g=>g.some((_,i)=>{
      const names=new Map()
      return pat.every((n,j)=>same(n,g[i+j],names))
     }))
    }
   }
   if(matched)total+=points
  }
  return [total,true]
 }catch{return [0,false]}
}

return {fragments}})()
const m_circuit=(()=>{
const ids=['g1','g2','g3','g4']
const inputs=['A','B']
const symmetric=['AND','OR','XOR','EQ']
function permutations(xs){
 return xs.length?xs.flatMap(x=>permutations(xs.filter(y=>y!==x)).map(rest=>[x,...rest])):[[]]
}
const orders=permutations(ids)
const fields=g=>g.op==='NOT'?['a']:['a','b']
function requireValue(ok){if(!ok)throw TypeError('Invalid circuit')}
function parse(obj,key){
 let {gates,output}=obj
 requireValue(Array.isArray(gates)&&gates.length<=4&&gates.every(g=>g&&typeof g==='object'&&!Array.isArray(g)))
 if('wires' in obj){
   requireValue(Array.isArray(obj.wires))
   const nodes=new Map(gates.map((g,i)=>{requireValue('id' in g);return [g.id,i]}))
   const wires=new Map(obj.wires.map(w=>{requireValue('from' in w && 'to' in w);return [w.to,w.from]}))
   requireValue(nodes.size===gates.length&&wires.size===obj.wires.length)
   if(key){
     const built=[],used=new Map(),pending=new Set()
     function visit(id){
       if(inputs.includes(id))return id
       if(used.has(id))return used.get(id)
       requireValue(nodes.has(id)&&!pending.has(id))
       pending.add(id)
       const op=gates[nodes.get(id)].op.toUpperCase()
       const a=visit(wires.get(id+':0')),b=op==='NOT'?'':visit(wires.get(id+':1'))
       built.push({op,a,b})
       pending.delete(id)
       used.set(id,ids[built.length-1])
       return used.get(id)
     }
     output=visit(wires.get('Y:0'))
     gates=built
   }else{
     const source=port=>{const ref=wires.get(port);return ids[nodes.get(ref)]??ref}
     gates=gates.map(g=>({op:String(g.op??'').toUpperCase(),a:source(g.id+':0'),b:source(g.id+':1')}))
     output=source('Y:0')
   }
 }
 if(key){
   const used=new Set()
   function validate(id,limit){
     if(inputs.includes(id))return
     const index=ids.indexOf(id)
     requireValue(index>=0&&index<limit)
     if(used.has(id))return
     used.add(id)
     const gate=gates[index]
     requireValue([...symmetric,'NOT','IMP'].includes(gate.op))
     for(const f of fields(gate))validate(gate[f],index)
   }
   validate(output,4)
   requireValue(used.size===4)
 }
 return {gates,output}
}
function correctGates(answer,key){
 try{
   const a=parse(answer,false),k=parse(key,true)
   return Math.max(...orders.map(order=>order.filter((id,i)=>{
     const g=a.gates[i],expected=k.gates[ids.indexOf(id)]
     if(!g||g.op!==expected.op||(a.output===ids[i])!==(k.output===id))return false
     const actual=fields(g).map(f=>order[ids.indexOf(g[f])]??g[f])
     if(!actual.every(x=>ids.includes(x)||inputs.includes(x)))return false
     const wanted=fields(expected).map(f=>expected[f])
     if(symmetric.includes(g.op)){actual.sort();wanted.sort()}
     return actual.every((v,j)=>v===wanted[j])
   }).length))
 }catch{return 0}
}

return {correctGates}})()
const m_grade=(()=>{
const {fragments}=m_fragments
const {correctGates}=m_circuit
const norm = x => String(x === true ? 'True' : x === false ? 'False' : x === null ? 'None' : x).replace(/[\p{White_Space}\x1c-\x1f]+/gu,' ').replace(/^ | $/g,'')
const lower = x => norm(x).toLowerCase()
const list = x => Array.isArray(x) ? x : [x]
const set = x => new Set(list(x).filter(v=>v!=null).map(lower))
const truth = x => ['верно','истина','true','1','да'].includes(x) ? 'true' :
  ['неверно','ложь','false','0','нет'].includes(x) ? 'false' : x
function number(x) {
  const s=norm(x).replaceAll(',','.').replace(/(?<=\d)_(?=\d)/g,'')
  return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s) ? Number(s) : NaN
}
// Round the exact binary value to cents, ties to even.
function cents(x) {
  if (!Number.isFinite(x) || x<0) throw RangeError('score')
  if (!x) return 0
  const v=new DataView(new ArrayBuffer(8))
  v.setFloat64(0,x)
  const bits=v.getBigUint64(0), exp=bits>>52n
  const n=((bits & ((1n<<52n)-1n)) | (exp?1n<<52n:0n))*100n
  const shift=1075n-(exp||1n)
  if(shift<=0n) return x
  const d=1n<<shift, q=n/d, twice=(n%d)*2n
  return Number(q+BigInt(twice>d || (twice===d && q%2n===1n)))/100
}
function grade(type,a,k,max,method='exact',tol=0) {
  const result=ok=>[ok?max:0,true]
  if(a==null||a==='') return result(false)
  const strict=method==='all_or_nothing'
  switch(type) {
    case 'python_code':{
      const [points,graded]=fragments(a,k)
      return [cents(Math.min(points,max)),graded]
    }
    case 'logic_circuit': return [cents(max*correctGates(a,k)/4),true]
    case 'truth_table': {
      if(!k || typeof k!=='object' || Array.isArray(k) || !Object.keys(k).length ||
         typeof a!=='object' || Array.isArray(a)) return result(false)
      const rows=Object.entries(k), width=rows[0][1].length
      if(!width) throw Error('Invalid truth table')
      let correct=0
      for(let i=0;i<width;i++){
        if(rows.every(([r,expected])=>Array.isArray(a[r]) && a[r].length>i &&
          String(a[r][i])===String(expected[i]))) correct++
      }
      return [cents(max*correct/width),true]
    }
    case 'dropdown': return result(lower(a)!=='' && lower(a)===lower(k))
    case 'matching':
    case 'group_classification':
    case 'boolean_matrix':
    case 'word_bank_cloze':
    case 'fill_blank': {
      const dict=x=>x!==null && typeof x==='object' && !Array.isArray(x)
      const options=x=>(Array.isArray(x)?x:norm(x).split(';')).map(lower)
      if(!dict(k)||!dict(a)) return result(type==='fill_blank' && options(k).includes(lower(a)))
      const entries=Object.entries(k)
      if(!entries.length) return result(false)
      const groups=new Map()
      if(type==='group_classification'){
        for(const [id,value] of Object.entries(a)){
          if(Array.isArray(value)) for(const item of value) groups.set(norm(item),lower(id))
          else groups.set(norm(id),lower(value))
        }
      }
      const count=entries.filter(([id,key])=>{
        const value=type==='group_classification'?groups.get(norm(id)):Object.hasOwn(a,id)?lower(a[id]):''
        if(type==='fill_blank') return options(key).includes(value)
        return value && (type==='word_bank_cloze'?options(key).includes(value):value===lower(key))
      }).length
      return [cents(count/entries.length*max),true]
    }
    case 'odd_one_out':
    case 'highlight_words':
    case 'hotspot': {
      if(type==='hotspot' && k && typeof k==='object' && 'x' in k && 'y' in k){
        const coord=x=>x===null||norm(x)===''?NaN:Number(x)
        const distance=Math.hypot(coord(a.x)-coord(k.x),coord(a.y)-coord(k.y))
        return result(distance<=('radius' in k?coord(k.radius):8))
      }
      const answers=set(a), keys=set(k)
      answers.delete('')
      keys.delete('')
      if(!keys.size) return result(false)
      const hits=[...answers].filter(x=>keys.has(x)).length
      if(strict) return result(hits===keys.size && hits===answers.size)
      return [cents(Math.max(0,2*hits-answers.size)/keys.size*max),true]
    }
    case 'text_manual': return [0,false]
    case 'single_choice': return result(lower(a)===lower(k))
    case 'true_false': return result(truth(lower(a))===truth(lower(k)))
    case 'number': return result(Math.abs(number(a)-number(k))<=Math.abs(Number(tol||0)))
    case 'short_text': {
      const clean=method==='case_sensitive'?norm:lower
      return result((Array.isArray(k)?k:norm(k).split(';')).some(v=>clean(v)&&clean(a)===clean(v)))
    }
    case 'multi_choice': {
      const answers=set(a), keys=set(k)
      if(!keys.size) return result(false)
      const hits=[...answers].filter(x=>keys.has(x)).length
      if(strict) return result(hits===keys.size && hits===answers.size)
      return [cents(Math.max(0,hits-Math.max(0,answers.size-keys.size))/keys.size*max),true]
    }
    case 'ordering': {
      if(!Array.isArray(a)||!Array.isArray(k)||!k.length||a.length!==k.length) return result(false)
      const count=a.filter((v,i)=>norm(v)===norm(k[i])).length
      return strict?result(count===k.length):[cents(count/k.length*max),true]
    }
    case 'adjacency_matrix': {
      const rows=[...'ABCD'].filter(r=>Array.isArray(a[r]) && a[r].length===4 &&
        a[r].every((x,i)=>String(x)===String(k[r][i]))).length
      return [cents(max*rows/4),true]
    }
    default: throw Error('Unported grading type: '+type)
  }
}

return {cents,grade}})()
const m_shuffle=(()=>{
// Reproduce Python random.Random for presentation order only. Never use for tokens.
const {createHash}=lib_crypto
const {Buffer}=lib_buffer
function orderRandom(seed,graph=false){
 const text=Buffer.from(seed)
 const material=graph?createHash('sha256').update(text).digest():Buffer.concat([text,createHash('sha512').update(text).digest()])
 const key=[]
 for(let i=material.length;i>0;i-=4)key.push(material.readUIntBE(Math.max(0,i-4),Math.min(4,i)))
 while(key.length>1&&key.at(-1)===0)key.pop()
 const a=new Uint32Array(624)
 a[0]=19650218
 for(let j=1;j<624;j++)a[j]=Math.imul(1812433253,a[j-1]^(a[j-1]>>>30))+j
 let i=1
 for(const pass of [0,1]){
  for(let j=0;j<(pass?623:Math.max(624,key.length));j++){
   const k=j%key.length
   a[i]=(a[i]^Math.imul(a[i-1]^(a[i-1]>>>30),pass?1566083941:1664525))+(pass?-i:key[k]+k)
   if(++i===624){a[0]=a[623];i=1}
  }
 }
 i=624;a[0]=0x80000000
 function word(){
  if(i===624){
   for(let j=0;j<624;j++){
    const x=(a[j]&0x80000000)|(a[(j+1)%624]&0x7fffffff)
    a[j]=a[(j+397)%624]^(x>>>1)^((x&1)?0x9908b0df:0)
   }
   i=0
  }
  let y=a[i++]
  y^=y>>>11;y^=(y<<7)&0x9d2c5680;y^=(y<<15)&0xefc60000
  return (y^(y>>>18))>>>0
 }
 function pick(n){
  if(!(n>0&&n<2**32))throw RangeError()
  let x
  do{x=word()>>>Math.clz32(n)}while(x>=n)
  return x
 }
 function shuffle(list){
  for(let j=list.length-1;j>0;j--){const k=pick(j+1);[list[j],list[k]]=[list[k],list[j]]}
  return list
 }
 return {pick,shuffle}
}
function graphFor(seed){
 const {pick,shuffle}=orderRandom(seed,true)
 const directed=pick(2)===0,order=shuffle([0,1,2,3])
 const edges=[1,2,3].map(i=>[order[i],order[pick(i)]].sort())
 const remaining=[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]].filter(p=>!edges.some(e=>String(e)===String(p)))
 for(let count=1+pick(2);count>0;count--){
  const j=pick(remaining.length)
  edges.push(remaining[j]);remaining[j]=remaining.at(-1);remaining.pop()
 }
 const labels='ABCD',key=Object.fromEntries([...labels].map(c=>[c,[0,0,0,0]]))
 for(const edge of edges){
  if(directed&&pick(2)===0)edge.reverse()
  const [from,to]=edge
  key[labels[from]][to]=1
  if(!directed)key[labels[to]][from]=1
 }
 return {answer_key:key,options:[JSON.stringify({directed,edges}).replaceAll(',',', ').replaceAll(':',': ')]}
}

return {orderRandom,graphFor}})()
const m_logic_bank=(()=>{
const descriptors={"single_choice":"За верный ответ — полный балл.","multi_choice":"Доля балла = (верные отметки − лишние отметки) / число верных вариантов; минимум 0. Пропущенный вариант не отменяет верные отметки.","matching":"Баллы пропорциональны числу верных пар.","group_classification":"Баллы пропорциональны числу верно распределённых обозначений.","truth_table":"По {value} балла за каждый полностью верный столбец (S1, S2, S3, Y).","logic_circuit":"По {value} балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}
const bank=[
{"truth_table":{"answer_key":{"00":[0,1,0,0],"01":[0,1,1,1],"10":[0,1,1,1],"11":[1,0,1,0]},"options":["A ∧ B","¬(A ∧ B)","A ∨ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[0,1,1,0],"gates":[{"op":"AND","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"OR","a":"A","b":"B"},{"op":"AND","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ∧ B) ∧ (A ∨ B)"],"comment_explanation":"S1 = A ∧ B; S2 = ¬S1; S3 = A ∨ B; Y = S2 ∧ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,1],"01":[0,1,1,0],"10":[0,1,1,0],"11":[1,0,1,1]},"options":["A ∧ B","¬(A ∧ B)","A ∨ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[1,0,0,1],"gates":[{"op":"AND","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"OR","a":"A","b":"B"},{"op":"XOR","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ∧ B) ⊕ (A ∨ B)"],"comment_explanation":"S1 = A ∧ B; S2 = ¬S1; S3 = A ∨ B; Y = S2 ⊕ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,0],"01":[0,1,1,1],"10":[0,1,1,1],"11":[1,0,0,0]},"options":["A ∧ B","¬(A ∧ B)","A ⊕ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[0,1,1,0],"gates":[{"op":"AND","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"XOR","a":"A","b":"B"},{"op":"AND","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ∧ B) ∧ (A ⊕ B)"],"comment_explanation":"S1 = A ∧ B; S2 = ¬S1; S3 = A ⊕ B; Y = S2 ∧ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,1],"01":[0,1,1,1],"10":[0,1,1,1],"11":[1,0,0,0]},"options":["A ∧ B","¬(A ∧ B)","A ⊕ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[1,1,1,0],"gates":[{"op":"AND","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"XOR","a":"A","b":"B"},{"op":"OR","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ∧ B) ∨ (A ⊕ B)"],"comment_explanation":"S1 = A ∧ B; S2 = ¬S1; S3 = A ⊕ B; Y = S2 ∨ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,1],"01":[0,1,1,0],"10":[0,1,1,0],"11":[1,0,0,0]},"options":["A ∧ B","¬(A ∧ B)","A ⊕ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[1,0,0,0],"gates":[{"op":"AND","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"XOR","a":"A","b":"B"},{"op":"XOR","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ∧ B) ⊕ (A ⊕ B)"],"comment_explanation":"S1 = A ∧ B; S2 = ¬S1; S3 = A ⊕ B; Y = S2 ⊕ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,1],"01":[1,0,0,0],"10":[1,0,0,0],"11":[1,0,1,1]},"options":["A ∨ B","¬(A ∨ B)","A ∧ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[1,0,0,1],"gates":[{"op":"OR","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"AND","a":"A","b":"B"},{"op":"OR","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ∨ B) ∨ (A ∧ B)"],"comment_explanation":"S1 = A ∨ B; S2 = ¬S1; S3 = A ∧ B; Y = S2 ∨ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,1],"01":[1,0,0,0],"10":[1,0,0,0],"11":[1,0,1,1]},"options":["A ∨ B","¬(A ∨ B)","A ∧ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[1,0,0,1],"gates":[{"op":"OR","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"AND","a":"A","b":"B"},{"op":"XOR","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ∨ B) ⊕ (A ∧ B)"],"comment_explanation":"S1 = A ∨ B; S2 = ¬S1; S3 = A ∧ B; Y = S2 ⊕ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,1],"01":[1,0,1,1],"10":[1,0,1,1],"11":[1,0,0,0]},"options":["A ∨ B","¬(A ∨ B)","A ⊕ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[1,1,1,0],"gates":[{"op":"OR","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"XOR","a":"A","b":"B"},{"op":"OR","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ∨ B) ∨ (A ⊕ B)"],"comment_explanation":"S1 = A ∨ B; S2 = ¬S1; S3 = A ⊕ B; Y = S2 ∨ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,1],"01":[1,0,1,1],"10":[1,0,1,1],"11":[1,0,0,0]},"options":["A ∨ B","¬(A ∨ B)","A ⊕ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[1,1,1,0],"gates":[{"op":"OR","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"XOR","a":"A","b":"B"},{"op":"XOR","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ∨ B) ⊕ (A ⊕ B)"],"comment_explanation":"S1 = A ∨ B; S2 = ¬S1; S3 = A ⊕ B; Y = S2 ⊕ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,0],"01":[1,0,0,0],"10":[1,0,0,0],"11":[0,1,1,1]},"options":["A ⊕ B","¬(A ⊕ B)","A ∧ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[0,0,0,1],"gates":[{"op":"XOR","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"AND","a":"A","b":"B"},{"op":"AND","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ⊕ B) ∧ (A ∧ B)"],"comment_explanation":"S1 = A ⊕ B; S2 = ¬S1; S3 = A ∧ B; Y = S2 ∧ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,1],"01":[1,0,0,0],"10":[1,0,0,0],"11":[0,1,1,1]},"options":["A ⊕ B","¬(A ⊕ B)","A ∧ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[1,0,0,1],"gates":[{"op":"XOR","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"AND","a":"A","b":"B"},{"op":"OR","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ⊕ B) ∨ (A ∧ B)"],"comment_explanation":"S1 = A ⊕ B; S2 = ¬S1; S3 = A ∧ B; Y = S2 ∨ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,1],"01":[1,0,0,0],"10":[1,0,0,0],"11":[0,1,1,0]},"options":["A ⊕ B","¬(A ⊕ B)","A ∧ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[1,0,0,0],"gates":[{"op":"XOR","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"AND","a":"A","b":"B"},{"op":"XOR","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ⊕ B) ⊕ (A ∧ B)"],"comment_explanation":"S1 = A ⊕ B; S2 = ¬S1; S3 = A ∧ B; Y = S2 ⊕ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,0],"01":[1,0,1,0],"10":[1,0,1,0],"11":[0,1,1,1]},"options":["A ⊕ B","¬(A ⊕ B)","A ∨ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[0,0,0,1],"gates":[{"op":"XOR","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"OR","a":"A","b":"B"},{"op":"AND","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ⊕ B) ∧ (A ∨ B)"],"comment_explanation":"S1 = A ⊕ B; S2 = ¬S1; S3 = A ∨ B; Y = S2 ∧ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,1],"01":[1,0,1,1],"10":[1,0,1,1],"11":[0,1,1,0]},"options":["A ⊕ B","¬(A ⊕ B)","A ∨ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[1,1,1,0],"gates":[{"op":"XOR","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"OR","a":"A","b":"B"},{"op":"XOR","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ⊕ B) ⊕ (A ∨ B)"],"comment_explanation":"S1 = A ⊕ B; S2 = ¬S1; S3 = A ∨ B; Y = S2 ⊕ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
]

return {descriptors,bank}})()
const m_tasks=(()=>{
const {orderRandom,graphFor}=m_shuffle
const {bank,descriptors}=m_logic_bank
const {randomInt}=lib_crypto
const forVariant=(tasks,v)=>tasks.filter(t=>[String(v||'1'),'all','1,2'].includes(String(t.variant||'1')))
async function personalized(db,id,snapshot,create=false,preloaded){
 const tasks=JSON.parse(snapshot)
 for(const t of tasks)if(t.question_type==='adjacency_matrix')Object.assign(t,graphFor(id+':'+t.id))
 const pair=tasks.filter(t=>['truth_table','logic_circuit'].includes(t.question_type))
 if(!pair.length)return tasks
 const read=()=>db.prepare('SELECT tasks_json FROM logic_attempt_tasks WHERE attempt_id=?').bind(id).first()
 let row=preloaded===undefined?await read():preloaded?{tasks_json:preloaded}:null
 if(!row&&create){
   const {results}=await db.prepare('SELECT task_id FROM student_answers WHERE attempt_id=? AND answer_json IS NOT NULL').bind(id).all()
   const started=results.some(r=>pair.some(t=>t.id===r.task_id))
   const choice=bank[randomInt(bank.length)]
   const saved=pair.map(t=>started?t:{...t,...choice[t.question_type]})
   await db.prepare('INSERT OR IGNORE INTO logic_attempt_tasks(attempt_id,tasks_json) VALUES(?,?)').bind(id,JSON.stringify(saved)).run()
   row=await read()
 }
 if(row){
  const saved=JSON.parse(row.tasks_json)
  const expressions=new Map(tasks.filter(t=>t.question_type==='logic_circuit').map(t=>[t.variant??'1',t.options?.[0]]))
  for(const t of pair){
   const record=saved.find(s=>s.id===t.id)
   if(!record)continue
   const circuit=saved.find(x=>x.question_type==='logic_circuit'&&(x.variant??'1')===(record.variant??'1'))
   const exp=circuit?.options?.[0]||circuit?.question_text?.match(/Y\s*=\s*([^\n.]+)/)?.[1]||null
   const old=expressions.get(t.variant??'1')
   const changes=new Map()
   if(old&&exp)changes.set(old,exp)
   if(t.question_type==='truth_table')for(const [i,col] of (t.options||[]).entries()){
     const replacement=record.options?.[i]
     if(col&&col!=='Y'&&replacement&&col!==replacement)changes.set(col,replacement)
   }
   if(changes.size){
     const keys=[...changes.keys()].sort((a,b)=>b.length-a.length)
     const re=new RegExp(keys.map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'g')
     t.question_text=t.question_text.replace(re,m=>changes.get(m))
   }
   Object.assign(t,{logic_expression:exp,options:record.options||[],answer_key:record.answer_key,comment_explanation:record.comment_explanation??t.comment_explanation})
  }
 }
 if(tasks.length===6&&new Set(tasks.map(t=>t.question_type)).size===6&&tasks.every(t=>Object.hasOwn(descriptors,t.question_type))){
  for(const t of tasks){
   t.descriptor=descriptors[t.question_type].replace('{value}',String((t.max_score??1)/4))
   if(t.question_type==='multi_choice')t.check_method='partial'
   if(t.question_type==='truth_table')t.question_text=t.question_text.replace('За полностью верные столбцы S1, S2, S3 — по 0,5 балла; за Y — 1,5 балла.','Баллы за столбцы начисляются пропорционально числу верных ячеек: S1, S2, S3 — до 0,5 балла; Y — до 1,5 балла.')
  }
 }
 return tasks
}
function safeTasks(tasks,a){
 const list=forVariant(tasks,a.variant)
 if(a.shuffle_questions)orderRandom(a.id+'_questions').shuffle(list)
 return list.map((t,i)=>{
  const kind=t.question_type||'single_choice',key=t.answer_key,seed=a.id+'_'+t.id
  let options=[...(t.options||[])],left=[],right=[],categories=[...(t.categories||[])]
  if(kind==='ordering'&&!options.length&&Array.isArray(key))options=orderRandom(seed).shuffle([...key])
  if(kind==='matching'&&key){
   left=Object.keys(key);right=orderRandom(seed).shuffle([...new Set(Object.values(key))])
  }
  if(kind==='group_classification'&&!options.length&&key)options=Object.keys(key)
  if(kind==='true_false'&&!options.length)options=['Верно','Неверно']
  if(a.shuffle_options){
   if(['single_choice','multi_choice','dropdown','ordering','true_false'].includes(kind))orderRandom(seed+'_options').shuffle(options)
   if(kind==='group_classification')orderRandom(seed+'_options').shuffle(categories)
  }
  return {id:t.id,order_index:i+1,question_text:t.question_text,question_type:kind,logic_expression:t.logic_expression??null,
   options,max_score:t.max_score??1,descriptor:t.descriptor||'',image_url:t.image_url??null,image_size:t.image_size||'100%',
   image_align:t.image_align||'center',categories,match_items_left:left,match_items_right:right,variant:String(t.variant||'1')}
 })
}

return {forVariant,personalized,safeTasks}})()
const m_finalize=(()=>{
const {randomBytes,randomUUID}=lib_crypto
const {personalized,forVariant}=m_tasks
const {grade}=m_grade
// Bounded SQL count per class. No copied answer text is written back.
// Each chunk claims only attempts whose saved versions still match.
async function finishSaved(db,launch,expired=false){
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const filter=expired?" AND julianday(s.server_deadline)<julianday('now','-10 seconds')":''
 const attempts=(await q(`SELECT s.id,s.variant,s.server_deadline,p.tasks_json FROM student_attempts s
  LEFT JOIN logic_attempt_tasks p ON p.attempt_id=s.id WHERE s.launch_id=? AND s.status='in_progress'${filter} ORDER BY s.id LIMIT 120`,launch.id).all()).results
 const closed=[]
 for(let i=0;i<attempts.length;i+=20){
  const chunk=attempts.slice(i,i+20)
  const rows=(await q('SELECT attempt_id,task_id,answer_json,version FROM student_answers WHERE attempt_id IN (SELECT value FROM json_each(?))',JSON.stringify(chunk.map(a=>a.id))).all()).results
  const now=new Date().toISOString(),claims=[],scores=[]
  for(const a of chunk){
   const tasks=forVariant(await personalized(db,a.id,launch.snapshot_tasks_json,false,a.tasks_json),a.variant)
   if(!tasks.length)continue
   const prior=new Map(rows.filter(r=>r.attempt_id===a.id).map(r=>[r.task_id,r]))
   const receipt='BAG-'+now.slice(0,4)+'-'+randomBytes(3).toString('hex').toUpperCase()
   claims.push({id:a.id,v:a.variant,d:a.server_deadline,r:receipt,versions:[...prior.values()].map(b=>[b.task_id,b.version])})
   for(const t of tasks){
    const raw=prior.get(t.id)?.answer_json??null
    let value
    try{value=JSON.parse(raw)}catch{value=raw}
    const method=launch.quarter===2&&['multi_choice','ordering'].includes(t.question_type)?'partial':t.check_method
    const [points,graded]=grade(t.question_type||'single_choice',value,t.answer_key,t.max_score??1,method,t.tolerance)
    scores.push([randomUUID(),a.id,t.id,points,+graded,receipt])
   }
  }
  if(!claims.length)continue
  const [result]=await db.batch([
   q(`WITH pending AS (SELECT value AS p FROM json_each(?))
    UPDATE student_attempts AS s SET status=?,submitted_at=?,confirmation_code=json_extract(p,'$.r')
    FROM pending WHERE s.id=json_extract(p,'$.id') AND s.launch_id=? AND s.status='in_progress' ${filter}
    AND s.variant IS json_extract(p,'$.v') AND s.server_deadline IS json_extract(p,'$.d')
    AND EXISTS(SELECT 1 FROM launches WHERE id=? AND snapshot_tasks_json=? AND status=?)
    AND (SELECT count(*) FROM student_answers WHERE attempt_id=s.id)=json_array_length(p,'$.versions')
    AND NOT EXISTS(SELECT 1 FROM json_each(p,'$.versions') j LEFT JOIN student_answers b
      ON b.attempt_id=s.id AND b.task_id=json_extract(j.value,'$[0]') WHERE b.version IS NOT json_extract(j.value,'$[1]'))
    RETURNING id`,JSON.stringify(claims),expired?'time_expired':'submitted',now,launch.id,launch.id,launch.snapshot_tasks_json,launch.status),
   q(`INSERT INTO student_answers(id,attempt_id,task_id,auto_score,is_graded,final_score,updated_at)
    SELECT json_extract(j.value,'$[0]'),s.id,json_extract(j.value,'$[2]'),json_extract(j.value,'$[3]'),json_extract(j.value,'$[4]'),
    CASE WHEN json_extract(j.value,'$[4]') THEN json_extract(j.value,'$[3]') END,?
    FROM json_each(?) j JOIN student_attempts s ON s.id=json_extract(j.value,'$[1]')
    WHERE s.confirmation_code=json_extract(j.value,'$[5]') AND s.submitted_at=?
    ON CONFLICT(attempt_id,task_id) DO UPDATE SET auto_score=excluded.auto_score,
    is_graded=CASE WHEN student_answers.manual_score IS NULL THEN excluded.is_graded ELSE 1 END,
    final_score=coalesce(student_answers.manual_score,excluded.final_score),updated_at=excluded.updated_at`,now,JSON.stringify(scores),now)
  ])
  closed.push(...result.results.map(r=>r.id))
 }
 return closed
}
async function expireNext(db,rooms){
 const launch=await db.prepare(`SELECT l.*,t.quarter FROM launches l JOIN tests t ON l.test_id=t.id
  JOIN student_attempts s ON s.launch_id=l.id WHERE s.status='in_progress' AND julianday(s.server_deadline)<julianday('now','-10 seconds')
  ORDER BY julianday(s.server_deadline) LIMIT 1`).bind().first()
 if(!launch)return 0
 const ids=await finishSaved(db,launch,true)
 for(const id of ids)await rooms(launch.id).publish('student_time_expired',{attempt_id:id,status:'time_expired'})
 return ids.length
}

return {finishSaved,expireNext}})()
const m_teacher_auth=(()=>{
const {createHash,randomBytes,pbkdf2,timingSafeEqual}=lib_crypto
const {Buffer}=lib_buffer
const digest=s=>createHash('sha256').update(s).digest('hex')
const cookie='bagalau_teacher_session'
const tokens=req=>[req.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1],req.headers.get('Cookie')?.match(/(?:^|;\s*)bagalau_teacher_session=([^;]+)/)?.[1]].filter(Boolean)
const reply=(d,status=200,token)=>Response.json(d,{status,headers:{'Cache-Control':'no-store',...(token===undefined?{}:{'Set-Cookie':cookie+'='+token+'; HttpOnly; Secure; Path=/; SameSite=Lax; Max-Age='+(token?604800:0)})}})
async function principal(req,db){
 const token=tokens(req)[0]
 if(!token)return null
 return db.prepare('SELECT t.id,t.username,t.full_name FROM teachers t JOIN teacher_sessions s ON s.teacher_id=t.id WHERE s.token_hash=? AND s.expires_at>unixepoch()').bind(digest(token)).first()
}
async function teacherAuth(req,db){
 const path=new URL(req.url).pathname
 if(path==='/api/teacher/me'&&req.method==='GET'){
  const user=await principal(req,db)
  return user?reply(user):reply({detail:'Требуется вход'},401)
 }
 if(req.method!=='POST')return reply({detail:'Method Not Allowed'},405)
 if(path==='/api/teacher/logout'){
  const ops=[...new Set(tokens(req))].map(t=>db.prepare('DELETE FROM teacher_sessions WHERE token_hash=?').bind(digest(t)))
  if(ops.length)await db.batch(ops)
  return reply({ok:true},200,'')
 }
 const b=await req.json().catch(()=>null)
 if(typeof b?.username!=='string'||typeof b.password!=='string'||b.password.length>4096)return reply({detail:'Проверьте данные'},422)
 const row=await db.prepare('SELECT id,username,full_name,password_hash FROM teachers WHERE username=?').bind(b.username.trim()).first()
 const [salt,expected]=(row?.password_hash||'').split(':')
 const key=await new Promise((resolve,reject)=>pbkdf2(b.password,salt||'invalid',100000,32,'sha256',(e,v)=>e?reject(e):resolve(v)))
 if(!row||!/^[0-9a-f]{64}$/.test(expected)||!timingSafeEqual(key,Buffer.from(expected,'hex')))return reply({detail:'Неверное имя пользователя или пароль'},400)
 const token=randomBytes(32).toString('base64url')
 await db.batch([db.prepare('DELETE FROM teacher_sessions WHERE expires_at<=unixepoch()').bind(),
  db.prepare('INSERT INTO teacher_sessions(token_hash,teacher_id,expires_at) VALUES(?,?,unixepoch()+604800)').bind(digest(token),row.id)])
 const {password_hash,...teacher}=row
 return reply({teacher,token},200,token)
}

return {principal,teacherAuth}})()
const m_sor9=(()=>{
const sor9=[
  {
    "question_type": "single_choice",
    "question_text": "Выберите логическое высказывание — утверждение, которое может быть истинным или ложным.",
    "answer_key": "Число 12 делится на 3.",
    "max_score": 1,
    "options": [
      "Откройте тетрадь!",
      "Который сейчас час?",
      "Число 12 делится на 3.",
      "Решите пример.",
      "Ура!"
    ],
    "categories": [],
    "variant": "1",
    "descriptor": "За верный ответ — полный балл.",
    "check_method": "all_or_nothing",
    "comment_explanation": ""
  },
  {
    "question_type": "multi_choice",
    "question_text": "Выберите все выражения, равные 1 при A = 1, B = 0.",
    "answer_key": [
      "A ∨ B",
      "A ⊕ B"
    ],
    "max_score": 1,
    "options": [
      "A ∧ B",
      "A ∨ B",
      "A ⊕ B",
      "A → B",
      "A ↔ B"
    ],
    "categories": [],
    "variant": "1",
    "descriptor": "Доля балла = (верные отметки − лишние отметки) / число верных вариантов; минимум 0. Пропущенный вариант не отменяет верные отметки.",
    "check_method": "partial",
    "comment_explanation": ""
  },
  {
    "question_type": "matching",
    "question_text": "Сопоставьте логическую операцию и условие истинности.",
    "answer_key": {
      "И (∧)": "Оба входа равны 1",
      "ИЛИ (∨)": "Хотя бы один вход равен 1",
      "XOR (⊕)": "Входы различны",
      "НЕ (¬)": "Единственный вход равен 0",
      "Импликация (→)": "Ложна только при первом входе 1 и втором 0",
      "Эквивалентность (↔)": "Входы одинаковы"
    },
    "max_score": 1,
    "options": [],
    "categories": [],
    "variant": "1",
    "descriptor": "Баллы пропорциональны числу верных пар.",
    "check_method": "all_or_nothing",
    "comment_explanation": ""
  },
  {
    "question_type": "group_classification",
    "question_text": "Распределите восемь обозначений по логическим операциям. A̅ означает черту над переменной A.",
    "answer_key": {
      "∧": "Конъюнкция",
      "&": "Конъюнкция",
      "·": "Конъюнкция",
      "∨": "Дизъюнкция",
      "|": "Дизъюнкция",
      "+": "Дизъюнкция",
      "¬": "Инверсия",
      "A̅": "Инверсия"
    },
    "max_score": 1,
    "options": [
      "∧",
      "&",
      "·",
      "∨",
      "|",
      "+",
      "¬",
      "A̅"
    ],
    "categories": [
      "Конъюнкция",
      "Дизъюнкция",
      "Инверсия"
    ],
    "variant": "1",
    "descriptor": "Баллы пропорциональны числу верно распределённых обозначений.",
    "check_method": "all_or_nothing",
    "comment_explanation": ""
  },
  {
    "question_type": "truth_table",
    "question_text": "Заполните таблицу истинности для Y = ¬(A ⊕ B) ∨ (A ∧ B).\nS1 = A ⊕ B; S2 = ¬(A ⊕ B); S3 = A ∧ B. В выражении две переменные и четыре логические операции. Баллы за каждый столбец начисляются пропорционально числу верных ячеек: S1, S2, S3 — до 0,5 балла; Y — до 1,5 балла.",
    "answer_key": {
      "00": [
        0,
        1,
        0,
        1
      ],
      "01": [
        1,
        0,
        0,
        0
      ],
      "10": [
        1,
        0,
        0,
        0
      ],
      "11": [
        0,
        1,
        1,
        1
      ]
    },
    "max_score": 3,
    "options": [
      "A ⊕ B",
      "¬(A ⊕ B)",
      "A ∧ B",
      "Y"
    ],
    "categories": [],
    "variant": "1",
    "descriptor": "По 0.75 балла за каждый полностью верный столбец (S1, S2, S3, Y).",
    "check_method": "all_or_nothing",
    "comment_explanation": "Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."
  },
  {
    "question_type": "logic_circuit",
    "question_text": "Постройте логическую схему для того же выражения: Y = ¬(A ⊕ B) ∨ (A ∧ B).\nИспользуйте ровно четыре элемента. Выберите операции, соедините входы элементов и укажите выход Y. Все элементы должны участвовать в схеме.",
    "answer_key": {
      "outputs": [
        1,
        0,
        0,
        1
      ],
      "gates": [
        {
          "op": "XOR",
          "a": "A",
          "b": "B"
        },
        {
          "op": "NOT",
          "a": "g1",
          "b": ""
        },
        {
          "op": "AND",
          "a": "A",
          "b": "B"
        },
        {
          "op": "OR",
          "a": "g2",
          "b": "g3"
        }
      ],
      "output": "g4"
    },
    "max_score": 3,
    "options": [
      "¬(A ⊕ B) ∨ (A ∧ B)"
    ],
    "categories": [],
    "variant": "1",
    "descriptor": "По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется.",
    "check_method": "all_or_nothing",
    "comment_explanation": "S1 = A ⊕ B; S2 = ¬S1; S3 = A ∧ B; Y = S2 ∨ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."
  }
]

return {sor9}})()
const m_author=(()=>{
const {sor9}=m_sor9
const {randomUUID}=lib_crypto
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const missing=()=>reply({detail:'Работа или задание не найдены'},404)
const invalid=()=>reply({detail:'Проверьте параметры работы'},422)
const parse=(s,d)=>s?JSON.parse(s):d
const decode=t=>({...t,options:parse(t.options_json,[]),categories:parse(t.categories_json,[]),answer_key:parse(t.answer_key_json,null),variant:t.variant||'1'})
const view=t=>({...t,class_letters:parse(t.class_letters_json,[]),has_variants:!!t.has_variants,shuffle_options:!!t.shuffle_options})
const strings=(b,names)=>names.every(k=>typeof b[k]==='string'&&b[k].trim())
const list=x=>Array.isArray(x)&&x.every(y=>typeof y==='string')
const snapshot=rows=>JSON.stringify(rows.map(decode))
const deadlines=`UPDATE student_attempts SET server_deadline=strftime('%Y-%m-%dT%H:%M:%fZ',started_at,'+'||((SELECT duration_minutes FROM launches WHERE id=launch_id)+coalesce(extra_time_minutes,0))||' minutes')
WHERE started_at IS NOT NULL AND julianday(started_at) IS NOT NULL AND status='in_progress' AND launch_id IN `
function queries(db){
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const all=async(...args)=>(await q(...args).all()).results
 // Only internal constant table names and whitelisted record keys.
 const insert=(table,row)=>q('INSERT INTO '+table+' ('+Object.keys(row)+') VALUES ('+Object.keys(row).map(()=>'?')+')',...Object.values(row))
 const update=(table,row,where,...args)=>q('UPDATE '+table+' SET '+Object.keys(row).map(k=>k+'=?')+' WHERE '+where,...Object.values(row),...args)
 return {q,all,insert,update}
}
async function author(req,db,user,rooms){
 if(!user?.id)return reply({detail:'Требуется вход'},401)
 const {q,all,insert,update}=queries(db),u=new URL(req.url),p=u.searchParams,method=req.method
 const m=/^\/api\/(tests|tasks)(?:\/([^/]+)(?:\/(materials\/sor9-q2|restore|permanent|duplicate|tasks|tasks\/reorder))?)?$/.exec(u.pathname)
 if(!m)return missing()
 const [,group,key,sub]=m,owner=user.id,now=new Date().toISOString()
 const b=['POST','PUT'].includes(method)?await req.json().catch(()=>null):null
 if(group==='tests'&&!key&&method==='GET'){
  const args=[owner,Number(['1','true'].includes(p.get('archived')))]
  let where='teacher_id=? AND is_archived=?'
  for(const k of ['subject','quarter','grade_level','exam_type'])if(p.get(k)){where+=' AND '+k+'=?';args.push(p.get(k))}
  if(p.get('search')){where+=' AND (title LIKE ? OR instructions LIKE ?)';args.push(...Array(2).fill('%'+p.get('search').trim()+'%'))}
  const rows=await all(`SELECT t.*,coalesce(s.n,s.total,0) task_count,coalesce(s.points,s.total_points,0) total_score FROM tests t LEFT JOIN
   (SELECT test_id,count(*) total,sum(max_score) total_points,nullif(sum(coalesce(variant,'1') IN ('1','all','1,2')),0) n,
    sum(CASE WHEN coalesce(variant,'1') IN ('1','all','1,2') THEN max_score END) points FROM tasks GROUP BY test_id) s ON s.test_id=t.id
   WHERE ${where} ORDER BY updated_at DESC`,...args)
  return reply(rows.map(view))
 }
 if(group==='tasks'&&(!key||sub))return missing()
 const id=group==='tasks'?(await q('SELECT test_id FROM tasks WHERE id=?',key).first())?.test_id:key
 if(key&&!id)return missing()
 let test=id?await q('SELECT * FROM tests WHERE id=? AND teacher_id=?',id,owner).first():null
 if(id&&!test)return missing()
 const ops=[]
 let response={ok:true}
 if(group==='tests'&&!sub&&((method==='POST'&&!id)||(method==='PUT'&&id))){
  if(!b||!strings(b,['title','exam_type','subject','grade_level'])||!Number.isInteger(b.quarter)||!list(b.class_letters??[])||!Number.isInteger(b.duration_minutes??45)||(b.duration_minutes??45)<0)return invalid()
  const row={title:b.title.trim(),exam_type:b.exam_type,subject:b.subject.trim(),grade_level:b.grade_level.trim(),quarter:b.quarter,
   section:b.section??null,instructions:b.instructions??null,learning_objectives:b.learning_objectives??null,assessment_criteria:b.assessment_criteria??null,
   class_letters_json:JSON.stringify(b.class_letters??[]),variant:String(b.variant||'1'),bg_color:b.bg_color||'#f8fafc',bg_color_v1:b.bg_color_v1||'#fce8e6',
   bg_color_v2:b.bg_color_v2||'#e6f4ea',has_variants:+(b.has_variants!==false),shuffle_options:+!!b.shuffle_options,duration_minutes:b.duration_minutes??45,updated_at:now}
  if(!id){
   const uuid=randomUUID()
   await db.batch([insert('tests',{...row,id:uuid,teacher_id:owner,created_at:now})])
   return reply({id:uuid,message:'Работа успешно создана'})
  }
  test={...test,...row}
  ops.push(update('tests',row,'id=? AND teacher_id=?',id,owner))
 }
 if(!id)return missing()
 if(group==='tests'&&method==='DELETE'&&(!sub||sub==='permanent')){
  if(!sub&&!test.is_archived){
   await db.batch([update('tests',{is_archived:1,updated_at:now},'id=? AND teacher_id=?',id,owner)])
   return reply({archived:true})
  }
  await db.batch([q('DELETE FROM audit_logs WHERE launch_id IN (SELECT id FROM launches WHERE test_id=? AND teacher_id=?)',id,owner),
   q('DELETE FROM logic_attempt_tasks WHERE attempt_id IN (SELECT a.id FROM student_attempts a JOIN launches l ON a.launch_id=l.id WHERE l.test_id=? AND l.teacher_id=?)',id,owner),
   q('DELETE FROM assessment_material_copies WHERE source_test_id=? OR target_test_id=?',id,id),q('DELETE FROM logic_material_versions WHERE test_id=?',id),
   q('DELETE FROM launches WHERE test_id=? AND teacher_id=?',id,owner),q('DELETE FROM tests WHERE id=? AND teacher_id=?',id,owner)])
  return reply({deleted:true,permanent:true})
 }
 if(sub==='restore'&&method==='POST'){
  await db.batch([update('tests',{is_archived:0,updated_at:now},'id=? AND teacher_id=?',id,owner)])
  return reply({restored:true})
 }
 let rows=await all('SELECT * FROM tasks WHERE test_id=? ORDER BY order_index,id',id)
 if(group==='tests'&&!sub&&method==='GET')return reply({...view(test),tasks:rows.map(decode)})
 if(sub==='materials/sor9-q2'&&method==='POST'){
  if(test.grade_level.split(' ')[0]!=='9'||test.exam_type!=='СОР')return reply({detail:'Банк предназначен для СОР 9 класса'},400)
  const linked=await q('SELECT t.id FROM assessment_material_copies c JOIN tests t ON t.id=c.target_test_id WHERE (c.source_test_id=? OR c.target_test_id=?) AND t.teacher_id=?',id,id,owner).first()
  if(linked)return reply({added:0,id:linked.id,quarter:test.quarter})
  const uuid=randomUUID()
  await db.batch([insert('tests',{...test,id:uuid,created_at:now,updated_at:now}),
   q('DELETE FROM assessment_material_copies WHERE source_test_id=? AND NOT EXISTS(SELECT 1 FROM tests WHERE id=target_test_id)',id),
   insert('assessment_material_copies',{source_test_id:id,target_test_id:uuid,created_at:now}),
   ...sor9.map((t,i)=>insert('tasks',{id:randomUUID(),test_id:uuid,order_index:i+1,question_text:t.question_text,question_type:t.question_type,
    options_json:JSON.stringify(t.options),max_score:t.max_score,descriptor:t.descriptor??null,check_method:t.check_method,tolerance:t.tolerance??0,
    answer_key_json:JSON.stringify(t.answer_key),comment_explanation:t.comment_explanation??null,categories_json:JSON.stringify(t.categories),variant:'1',created_at:now})),
   insert('logic_material_versions',{test_id:uuid,version:3})])
  return reply({added:sor9.length,id:uuid,source_id:id,quarter:test.quarter})
 }
 if(sub==='duplicate'&&method==='POST'){
  const uuid=randomUUID()
  await db.batch([insert('tests',{...test,id:uuid,title:test.title+' (Копия)',is_archived:0,created_at:now,updated_at:now}),
   ...rows.map(t=>insert('tasks',{...t,id:randomUUID(),test_id:uuid,created_at:now}))])
  return reply({id:uuid,message:'Работа успешно скопирована'})
 }
 if(sub==='tasks/reorder'&&method==='POST'){
  const index=new Map(rows.map(x=>[x.id,x]))
  if(!list(b)||b.length!==rows.length||new Set(b).size!==rows.length||b.some(x=>!index.has(x)))return invalid()
  rows=b.map(k=>index.get(k))
 }else if((sub==='tasks'&&method==='POST')||(group==='tasks'&&method==='PUT')){
  if(!b||!strings(b,['question_type'])||typeof b.question_text!=='string'||!Number.isFinite(b.max_score??1)||(b.max_score??1)<0)return invalid()
  const data={question_type:b.question_type,question_text:b.question_text,options_json:JSON.stringify(b.options??[]),answer_key_json:JSON.stringify(b.answer_key??null),
   categories_json:JSON.stringify(b.categories??[]),max_score:b.max_score??1,descriptor:b.descriptor??null,check_method:b.check_method||'exact',
   tolerance:b.tolerance??0,comment_explanation:b.comment_explanation??null,image_url:b.image_url??null,image_size:b.image_size||'100%',image_align:b.image_align||'center',variant:String(b.variant||'1')}
  if(group==='tasks'){
   const target=rows.find(x=>x.id===key)
   if(!target)return missing()
   Object.assign(target,data)
   ops.push(update('tasks',data,'id=? AND test_id=?',key,id))
  }else{
   const after=p.get('after_task_id'),pos=after?rows.findIndex(x=>x.id===after)+1:rows.length
   if(after&&!pos)return missing()
   const row={...data,test_id:id,order_index:pos+1,id:randomUUID(),created_at:now}
   rows.splice(pos,0,row)
   ops.push(insert('tasks',row))
   response={id:row.id,order_index:pos+1}
  }
 }else if(group==='tasks'&&method==='DELETE'){
  ops.push(q('DELETE FROM tasks WHERE test_id=? AND id=?',id,key))
  rows=rows.filter(x=>x.id!==key)
 }else if(!ops.length)return missing()
 rows.forEach((r,i)=>r.order_index=i+1)
 ops.push(q('UPDATE tasks SET order_index=(SELECT key+1 FROM json_each(?) WHERE value=tasks.id) WHERE test_id=?',JSON.stringify(rows.map(x=>x.id)),id))
 ops.push(q('UPDATE tests SET updated_at=? WHERE id=?',now,id))
 const classes=parse(test.class_letters_json,[]).map(l=>(test.grade_level+' '+l).trim())
 const patch={snapshot_tasks_json:snapshot(rows),title:test.title,bg_color:test.bg_color,bg_color_v1:test.bg_color_v1,bg_color_v2:test.bg_color_v2,duration_minutes:test.duration_minutes??45}
 if(classes.length)patch.allowed_classes_json=JSON.stringify(classes)
 ops.push(update('launches',patch,"test_id=? AND teacher_id=? AND status!='finished' RETURNING id",id,owner))
 ops.push(q(deadlines+"(SELECT id FROM launches WHERE test_id=? AND teacher_id=? AND status!='finished')",id,owner))
 const saved=await db.batch(ops)
 for(const l of saved.at(-2).results)await rooms(l.id).publish('launch_settings_updated',{updated:true})
 return reply(response)
}

return {snapshot,deadlines,queries,author}})()
const m_reports=(()=>{
const {Buffer}=lib_buffer
const xml=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function col(i){return (i>=26?col(Math.floor(i/26)-1):'')+String.fromCharCode(65+i%26)}
function zip(files){
 const data=[],index=[]
 let offset=0
 for(const [name,value] of Object.entries(files)){
  const body=Buffer.from(value),path=Buffer.from(name),h=Buffer.alloc(30)
  let crc=-1
  for(const b of body){
   crc^=b
   for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)
  }
  h.writeUInt32LE(0x04034b50)
  h.writeUInt16LE(20,4)
  h.writeUInt16LE(33,12)
  h.writeUInt32LE((~crc)>>>0,14)
  h.writeUInt32LE(body.length,18)
  h.writeUInt32LE(body.length,22)
  h.writeUInt16LE(path.length,26)
  data.push(h,path,body)
  const d=Buffer.alloc(46)
  d.writeUInt32LE(0x02014b50)
  d.writeUInt16LE(20,4)
  h.copy(d,6,4)
  d.writeUInt32LE(offset,42)
  index.push(d,path)
  offset+=h.length+path.length+body.length
 }
 const directory=Buffer.concat(index),end=Buffer.alloc(22)
 end.writeUInt32LE(0x06054b50)
 for(const i of [8,10])end.writeUInt16LE(index.length/2,i)
 end.writeUInt32LE(directory.length,12)
 end.writeUInt32LE(offset,16)
 return Buffer.concat([...data,directory,end])
}
function xlsx(table){
 const root='http://schemas.openxmlformats.org/',ns=root+'spreadsheetml/2006/main',rel=root+'officeDocument/2006/relationships'
 const link=(type,target)=>`<Relationships xmlns="${root}package/2006/relationships"><Relationship Id="rId1" Type="${rel}/${type}" Target="${target}"/></Relationships>`
 const rows=table.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((x,j)=>{
  const tag='<c r="'+col(j)+(i+1)+'"'
  return Number.isFinite(x)?tag+'><v>'+x+'</v></c>':tag+' t="inlineStr"><is><t xml:space="preserve">'+xml(x)+'</t></is></c>'
 }).join('')+'</row>').join('')
 return zip({
  '[Content_Types].xml':`<Types xmlns="${root}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
  '_rels/.rels':link('officeDocument','xl/workbook.xml'),
  'xl/workbook.xml':`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="Данные" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  'xl/_rels/workbook.xml.rels':link('worksheet','worksheets/sheet1.xml'),
  'xl/worksheets/sheet1.xml':`<worksheet xmlns="${ns}"><sheetData>${rows}</sheetData></worksheet>`
 })
}
function download(table,title,type){
 const csv=type==='csv'
 const cell=x=>'"'+(typeof x==='string'&&/^\s*[=+@-]/.test(x)?"'":'')+String(x??'').replaceAll('"','""')+'"'
 const data=csv?'\ufeff'+table.map(row=>row.map(cell).join(';')).join('\r\n'):xlsx(table)
 return new Response(data,{headers:{'Content-Type':csv?'text/csv; charset=utf-8':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent('Results_'+title.replace(/[\s\\/]/g,'_')+'.'+type),'Cache-Control':'no-store'}})
}

return {download}})()
const m_launches=(()=>{
const {download}=m_reports
const {randomUUID}=lib_crypto
const {queries,snapshot,deadlines}=m_author
const {finishSaved}=m_finalize
const {cents}=m_grade
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const fail=(detail='Проверьте параметры',status=400)=>reply({detail},status)
const missing=()=>fail('Запуск не найден',404)
const flags=['manual_approval','publish_scores','publish_answers','publish_comments']
const colors=['bg_color','bg_color_v1','bg_color_v2']
const info=l=>({...l,allowed_classes:JSON.parse(l.allowed_classes_json)})
const done="s.status IN ('submitted','time_expired')"
async function launches(req,db,user,rooms){
 if(!user?.id)return fail('Требуется вход',401)
 const u=new URL(req.url),method=req.method,owner=user.id
 const m=/^\/api\/launches(?:\/([^/]+)(?:\/(status|settings|grading|grade|export.csv|export.xlsx))?)?$/.exec(u.pathname)
 if(!m)return missing()
 const [,id,op]=m,{q,insert,update,all}=queries(db)
 const b=['POST','PUT'].includes(method)?await req.json().catch(()=>null):{}
 if(!b||typeof b!=='object'||Array.isArray(b))return fail()
 const now=new Date().toISOString()
 const base='SELECT l.*,t.subject,t.grade_level,t.quarter,t.exam_type,t.instructions,t.learning_objectives,t.assessment_criteria FROM launches l JOIN tests t ON t.id=l.test_id WHERE l.teacher_id=?'
 const audit=(lid,action,details)=>insert('audit_logs',{id:randomUUID(),launch_id:lid,action,details_json:JSON.stringify(details),created_at:now})
 if(!id&&method==='POST'){
  if(typeof b.test_id!=='string'||!Array.isArray(b.allowed_classes)||!b.allowed_classes.every(x=>typeof x==='string')||!Number.isInteger(b.duration_minutes??45)||(b.duration_minutes??45)<0)return fail()
  const test=await q('SELECT * FROM tests WHERE id=? AND teacher_id=?',b.test_id,owner).first()
  if(!test)return missing()
  const rows=await all('SELECT * FROM tasks WHERE test_id=? ORDER BY order_index',test.id)
  if(!rows.length)return fail('Добавьте задания')
  const lid=randomUUID(),title=b.title?.trim()||test.title
  const row={id:lid,test_id:test.id,teacher_id:owner,title,allowed_classes_json:JSON.stringify(b.allowed_classes),duration_minutes:b.duration_minutes??45,
   scheduled_start:b.scheduled_start??null,scheduled_end:b.scheduled_end??null,timezone:b.timezone||'Asia/Qyzylorda',snapshot_tasks_json:snapshot(rows),created_at:now,
   shuffle_questions:+!!b.shuffle_questions,shuffle_options:+!!(b.shuffle_options??test.shuffle_options),allow_back_nav:+(b.allow_back_nav!==false),show_all_at_once:+(b.show_all_at_once!==false)}
  for(const k of flags)row[k]=+!!b[k]
  for(const k of colors)row[k]=b[k]||test[k]
  await db.batch([insert('launches',row),audit(lid,'create_launch',{title,classes:b.allowed_classes})])
  return reply({launch_id:lid,status:'draft',message:'Запуск работы успешно создан'})
 }
 if(!id&&method==='GET'){
  const tid=u.searchParams.get('test_id')
  const rows=await all(base+' AND (? IS NULL OR l.test_id=?) ORDER BY l.created_at DESC',owner,tid,tid)
  const stats=await all(`SELECT launch_id,count(*) total_attempts,sum(${done}) submitted_count,sum(s.status='in_progress') in_progress_count,
    sum(s.status IN ('in_waiting','waiting_approval')) waiting_count FROM student_attempts s JOIN launches l ON s.launch_id=l.id
    WHERE l.teacher_id=? AND s.status!='removed' GROUP BY launch_id`,owner)
  const index=new Map(stats.map(({launch_id,...data})=>[launch_id,data]))
  return reply(rows.map(l=>({...info(l),stats:index.get(l.id)??{total_attempts:0,submitted_count:0,in_progress_count:0,waiting_count:0}})))
 }
 if(!id)return missing()
 const l=await q(base+' AND l.id=?',owner,id).first()
 if(!l)return missing()
 const tasks=JSON.parse(l.snapshot_tasks_json),room=rooms(id)
 if(!op&&method==='GET')return reply({...info(l),tasks,server_urls:[u.origin]})
 if(!op&&method==='DELETE'){
  await db.batch([q('DELETE FROM logic_attempt_tasks WHERE attempt_id IN (SELECT id FROM student_attempts WHERE launch_id=?)',id),q('DELETE FROM audit_logs WHERE launch_id=?',id),q('DELETE FROM launches WHERE teacher_id=? AND id=?',owner,id)])
  await room.close()
  return reply({deleted:true})
 }
 if(op==='settings'&&method==='PUT'){
  const patch={}
  for(const k of flags)if(b[k]!=null){
   if(typeof b[k]!=='boolean')return fail()
   patch[k]=+b[k]
  }
  for(const k of colors)if(b[k]!=null){
   if(typeof b[k]!=='string')return fail()
   patch[k]=b[k]
  }
  if(b.duration_minutes!=null){
   if(!Number.isInteger(b.duration_minutes)||b.duration_minutes<0)return fail()
   patch.duration_minutes=b.duration_minutes
  }
  if(!Object.keys(patch).length)return reply({ok:true})
  const ops=[update('launches',patch,'id=? AND teacher_id=?',id,owner)]
  if(flags.slice(1).some(k=>k in patch))ops.push(q('UPDATE student_attempts SET publish_results_override=NULL WHERE launch_id=?',id))
  if('duration_minutes' in patch)ops.push(q(deadlines+'(?)',id))
  await db.batch(ops)
  await room.publish('launch_settings_updated',{updated:true})
  return reply({ok:true})
 }
 if(op==='status'&&method==='PUT'){
  const status=b.status
  if(!['draft','waiting','active','closed_entry','finished'].includes(status))return fail('Недопустимый статус проведения')
  let unfinished_fixed=0
  const ops=[]
  if(status==='finished')unfinished_fixed=(await finishSaved(db,l)).length
  if(status==='active'&&!l.manual_approval)ops.push(q("UPDATE student_attempts SET status='approved' WHERE launch_id=? AND status='in_waiting'",id))
  if(status==='waiting')ops.push(q("UPDATE student_attempts SET status='in_waiting' WHERE launch_id=? AND status='approved'",id))
  ops.push(q(`UPDATE launches SET status=?,started_at=?,finished_at=? WHERE id=? AND teacher_id=? AND status=?
   AND (?!='finished' OR NOT EXISTS(SELECT 1 FROM student_attempts WHERE launch_id=? AND status='in_progress')) RETURNING id`,
   status,status==='active'?l.started_at||now:l.started_at,status==='finished'?now:l.finished_at,id,owner,l.status,status,id))
  ops.push(q("INSERT INTO audit_logs(id,launch_id,action,details_json,created_at) SELECT ?,?,'change_status',?,? WHERE changes()=1",randomUUID(),id,JSON.stringify({from:l.status,to:status,unfinished_fixed}),now))
  if(!(await db.batch(ops)).at(-2).results.length)return fail('Статус изменился',409)
  await room.publish('launch_status_changed',{status,unfinished_fixed})
  return reply({status,unfinished_fixed})
 }
 if(op==='grade'&&method==='POST'){
  const t=tasks.find(x=>x.id===b.task_id)
  if(!t||typeof b.attempt_id!=='string'||!Number.isFinite(b.score)||b.score<0||b.score>(t.max_score??1)||typeof (b.teacher_comment??'')!=='string')return fail()
  const saved=await q(`INSERT INTO student_answers(id,attempt_id,task_id,manual_score,final_score,teacher_comment,is_graded,updated_at)
   SELECT ?,s.id,?,?,?,?,1,? FROM student_attempts s WHERE s.id=? AND s.launch_id=? AND ${done} AND (? IN ('all','1,2') OR ?=coalesce(s.variant,'1'))
   ON CONFLICT(attempt_id,task_id) DO UPDATE SET manual_score=excluded.manual_score,final_score=excluded.final_score,
   teacher_comment=excluded.teacher_comment,is_graded=1,updated_at=excluded.updated_at RETURNING id`,randomUUID(),t.id,b.score,b.score,b.teacher_comment??'',now,b.attempt_id,id,t.variant||'1',t.variant||'1').first()
  if(!saved)return missing()
  await room.publish('score_updated',{attempt_id:b.attempt_id,task_id:t.id,score:b.score})
  return reply({ok:true})
 }
 if(['grading','export.csv','export.xlsx'].includes(op)&&method==='GET'){
  const attempts=await all(`SELECT s.id,s.launch_id,s.student_name,s.student_class,s.variant,s.status,s.started_at,s.submitted_at,s.confirmation_code,s.tab_switches_count,s.publish_results_override
    FROM student_attempts s WHERE s.launch_id=? AND ${done} ORDER BY s.student_class,s.student_name`,id)
  const rows=await all(`SELECT b.* FROM student_answers b JOIN student_attempts s ON s.id=b.attempt_id WHERE s.launch_id=? AND ${done}`,id)
  const by=Object.create(null)
  for(const row of rows){
   try{row.answer_parsed=JSON.parse(row.answer_json)}catch{row.answer_parsed=row.answer_json}
   ;(by[row.attempt_id]??=Object.create(null))[row.task_id]=row
  }
  for(const a of attempts)a.total_score=cents(Object.values(by[a.id]||{}).reduce((sum,x)=>sum+(x.final_score??0),0))
  if(op==='grading')return reply({launch:l,tasks,attempts,answers_by_attempt:by})
  const table=[['Класс','ФИО','Вариант',...tasks.map((_,i)=>'Задание '+(i+1)),'Итого','Код подтверждения'],
   ...attempts.map(a=>[a.student_class,a.student_name,a.variant,...tasks.map(t=>by[a.id]?.[t.id]?.final_score??''),a.total_score,a.confirmation_code])]
  return download(table,l.title,op.slice(7))
 }
 return missing()
}

return {launches}})()
const m_password=(()=>{
const {createHmac,pbkdf2}=lib_crypto
const {Buffer}=lib_buffer
// Existing cabinet format: RFC 8018 PBKDF2-HMAC-SHA256, one 32-byte block.
// Keep the original iteration count on runtimes with limited native PBKDF2.
const rounds=310000
function compatibleKey(password,salt){
 const key=Buffer.from(password,'utf8')
 let u
 try{
  u=createHmac('sha256',key).update(salt).update(Buffer.from([0,0,0,1])).digest()
  const block=Buffer.from(u)
  for(let i=1;i<rounds;i++){
   const next=createHmac('sha256',key).update(u).digest()
   u.fill(0)
   u=next
   for(let j=0;j<32;j++)block[j]^=u[j]
  }
  return block
 }finally{key.fill(0);u?.fill(0)}
}
async function derive(password,salt){
 try{
  return await new Promise((resolve,reject)=>pbkdf2(password,salt,rounds,32,'sha256',(e,v)=>e?reject(e):resolve(v)))
 }catch(e){
  if(!/iteration counts above 100000 are not supported/i.test(e.message))throw e
  return compatibleKey(password,salt)
 }
}

return {compatibleKey,derive}})()
const m_password_room=(()=>{
const {Buffer}=lib_buffer
const {compatibleKey}=m_password
// Internal Durable Object binding only. No durable writes, logs, or public route.
class PasswordRoom {
 async fetch(req){
  if(req.method!=='POST'||new URL(req.url).pathname!=='/derive')return new Response(null,{status:404})
  const data=await req.json().catch(()=>null)
  if(typeof data?.password!=='string'||data.password.length>4096||typeof data.salt!=='string'||!/^[0-9a-f]{32}$/.test(data.salt))return new Response(null,{status:400})
  const key=compatibleKey(data.password,Buffer.from(data.salt,'hex'))
  try{return new Response(key,{headers:{'Cache-Control':'no-store'}})}finally{key.fill(0)}
 }
}
async function roomKey(namespace,password,salt){
 const stub=namespace.get(namespace.idFromName('derive-'+salt.toString('hex').slice(0,2)))
 const result=await stub.fetch(new Request('https://internal/derive',{method:'POST',body:JSON.stringify({password,salt:salt.toString('hex')})}))
 if(!result.ok)throw Error('Password service unavailable')
 const key=Buffer.from(await result.arrayBuffer())
 if(key.length!==32)throw Error('Invalid password response')
 return key
}

return {PasswordRoom,roomKey}})()
const m_accounts=(()=>{
const {roomKey}=m_password_room
const {derive}=m_password
const {randomBytes,timingSafeEqual,createHash}=lib_crypto
const {Buffer}=lib_buffer
const lifetime=604800
const cookie='personal_cabinet_session'
const fields='id,username,display_name,first_name,last_name,role,class_name'
const reply=(data,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store',...headers}})
const fail=(detail,status=400)=>reply({detail},status)
const dup=()=>fail('Пользователь с таким email уже зарегистрирован',409)
const digest=t=>createHash('sha256').update(t).digest('hex')
const key=(service,password,salt)=>service?roomKey(service,password,salt):derive(password,salt)
async function encode(p,service){
 const salt=randomBytes(16)
 return salt.toString('hex')+':'+(await key(service,p,salt)).toString('hex')
}
async function valid(p,stored,service){
 const ok=typeof stored==='string'&&/^[a-f0-9]{32}:[a-f0-9]{64}$/i.test(stored)
 const [salt,expected]=ok?stored.split(':'):['00'.repeat(16),'00'.repeat(32)]
 const match=timingSafeEqual(await key(service,p,Buffer.from(salt,'hex')),Buffer.from(expected,'hex'))
 return ok&&match
}
async function accounts(request,db,user,service){
 const url=new URL(request.url),path=url.pathname
 const query=(sql,...args)=>db.prepare(sql).bind(...args)
 const flags='; Path=/; HttpOnly; SameSite=Lax'+(url.protocol==='https:'?'; Secure':'')
 if(path==='/logout'||path==='/api/logout'){
   const token=request.headers.get('Cookie')?.match(/(?:^|;\s*)personal_cabinet_session=([^;]+)/)?.[1]||url.searchParams.get('session_token')
   if(token)await query('DELETE FROM sessions WHERE token_hash=?',digest(token)).run()
   const headers={'Set-Cookie':cookie+'=; Max-Age=0'+flags,'Cache-Control':'no-store'}
   if(path==='/logout'){
     let target='/'
     try{
       const dest=new URL(url.searchParams.get('return_to')||'/',url.origin)
       if(!dest.username&&!dest.password&&[url.origin,'https://alasster.github.io','https://alasster.github.io','https://alasster.github.io'].includes(dest.origin))target=dest.href
     }catch{}
     return new Response(null,{status:303,headers:{...headers,Location:target}})
   }
   return reply({ok:true},200,headers)
 }
 const b=await request.json().catch(()=>null)
 if(path==='/api/login'){
   if(typeof b?.username!=='string'||typeof b?.password!=='string')return fail('Invalid input',422)
   const name=b.username.trim().toLowerCase()
   const row=await query(`SELECT ${fields},password_hash FROM users WHERE username=? OR (student_login=? AND role='user') ORDER BY username=? DESC LIMIT 1`,name,name,name).first()
   if(!await valid(b.password,row?.password_hash,service))return fail('Неверное имя пользователя или пароль',401)
   const {password_hash,...publicUser}=row
   const token=randomBytes(32).toString('base64url')
   await query("INSERT INTO sessions(token_hash,user_id,expires_at,last_seen) VALUES(?,?,unixepoch()+?,unixepoch())",digest(token),row.id,lifetime).run()
   return reply({ok:true,user:publicUser},200,{'Set-Cookie':cookie+'='+token+flags+(row.role==='superadmin'?'; Max-Age='+lifetime:'')})
 }
 const register=path==='/api/register'
 if(!register&&!user)return fail('Требуется авторизация',401)
 if(!['first_name','last_name','email'].every(k=>typeof b?.[k]==='string'))return fail('Invalid input',422)
 const first=b.first_name.trim(),last=b.last_name.trim(),email=b.email.trim().toLowerCase()
 const password=register?b.password:b.new_password??''
 if(!first||!last)return fail('Введите имя и фамилию')
 if([...first].length>80||[...last].length>80)return fail('Имя и фамилия слишком длинные')
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return fail('Введите корректный email')
 if(typeof password!=='string'||typeof (b.class_name??'')!=='string')return fail('Invalid input',422)
 if((register||password)&&[...password].length<8)return fail(register?'Пароль должен содержать минимум 8 символов':'Новый пароль должен содержать минимум 8 символов')
 if(!register&&password!==(b.new_password_confirm??''))return fail('Пароли не совпадают')
 const values=[email,first+' '+last,first,last]
 try{
   if(register){
     // Existing admin roles come from the database. Public registration cannot grant privileges.
     const created=await query("INSERT INTO users(username,display_name,first_name,last_name,password_hash,role) VALUES(?,?,?,?,?,'user') ON CONFLICT(username) DO NOTHING RETURNING id",...values,await encode(password,service)).first()
     return created?reply({ok:true}):dup()
   }
   const hash=password?await encode(password,service):null
   const updated=await query(`UPDATE users SET username=?,display_name=?,first_name=?,last_name=?,class_name=?,password_hash=coalesce(?,password_hash) WHERE id=? RETURNING ${fields}`,...values,(b.class_name??'').trim(),hash,user.id).first()
   return updated?reply(updated):fail('Требуется авторизация',401)
 }catch(e){
   if(String(e.message).includes('UNIQUE constraint failed: users.username'))return dup()
   throw e
 }
}

return {encode,accounts}})()
const m_roster=(()=>{
const {Buffer}=lib_buffer
const {inflateRawSync}=lib_zlib
const {randomInt,randomBytes,createHash}=lib_crypto
const {encode}=m_accounts
const {download}=m_reports
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const bad=(detail='Проверьте список пользователей',status=400)=>reply({detail},status)
const conflict=()=>bad('Список изменился или пользователь уже существует',409)
const alphabet='acdefghjkmnpqrtuvwxy34679'
const password=()=>Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('')
const label=x=>x.replace(/\s/g,'').toUpperCase().replace(/[ABCEHKMOPT]/g,c=>'АВСЕНКМОРТ'['ABCEHKMOPT'.indexOf(c)]).replace(/^(7|8|9|10|11)([АБВГДЕЖЗИКЛМНОПРСТ])$/,'$1 $2')
const key=(last,first,group)=>JSON.stringify([last.trim().toLowerCase(),first.trim().toLowerCase(),label(group)])
const text=x=>[...x.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map(m=>m[1]).join('').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&apos;',"'").replaceAll('&quot;','"').replace(/&#(x?[0-9a-f]+);/gi,(_,n)=>String.fromCodePoint(n.startsWith('x')?parseInt(n.slice(1),16):Number(n))).replaceAll('&amp;','&')
function check(v){if(!v)throw Error('Invalid XLSX')}
// Strict subset for the three-column roster template. No formulas or external links.
async function read(file){
 check(file.size<=2000000&&/\.xlsx$/i.test(file.name))
 const buf=Buffer.from(await file.arrayBuffer()),end=buf.lastIndexOf(Buffer.from([80,75,5,6]))
 check(end>=0)
 const count=buf.readUInt16LE(end+10),files=new Map()
 let pos=buf.readUInt32LE(end+16),total=0
 for(let i=0;i<count;i++){
  check(buf.readUInt32LE(pos)===0x02014b50)
  const mode=buf.readUInt16LE(pos+10),n=buf.readUInt32LE(pos+20),size=buf.readUInt32LE(pos+24),length=buf.readUInt16LE(pos+28),off=buf.readUInt32LE(pos+42)
  total+=size
  check(total<=16000000&&buf.readUInt32LE(off)===0x04034b50)
  const name=buf.toString('utf8',pos+46,pos+46+length)
  pos+=46+length+buf.readUInt16LE(pos+30)+buf.readUInt16LE(pos+32)
  if(!['xl/worksheets/sheet1.xml','xl/sharedStrings.xml'].includes(name))continue
  check(!files.has(name)&&(mode===0||mode===8))
  const start=off+30+buf.readUInt16LE(off+26)+buf.readUInt16LE(off+28)
  const raw=buf.subarray(start,start+n),data=mode===0?raw:inflateRawSync(raw,{maxOutputLength:size+1})
  check(data.length===size)
  files.set(name,data.toString('utf8'))
 }
 const strings=[...(files.get('xl/sharedStrings.xml')||'').matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)].map(m=>text(m[1]))
 const rows=[]
 const sheet=files.get('xl/worksheets/sheet1.xml')
 check(sheet&&!/<f[ >]/.test(sheet))
 for(const r of sheet.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)){
  const index=Number(r[1].match(/\br="(\d+)"/)?.[1])
  check(index>=1&&index<=201)
  const row=['','','']
  for(const c of r[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
   const col=c[1].match(/\br="([ABC])\d+"/)?.[1]
   if(!col)continue
   const body=c[2]||'',v=body.match(/<v>([^<]+)<\/v>/)?.[1]
   row['ABC'.indexOf(col)]=(c[1].includes('t="s"')?strings[Number(v)]:v??text(body)).trim()
  }
  if(row.some(Boolean)&&!(index===1&&/фамил/i.test(row[1])))rows.push(row)
 }
 return rows
}
async function roster(req,db,user,op,service){
 if(user?.role!=='superadmin')return bad('Нет прав',user?403:401)
 if(req.method!==(op==='roster-template'?'GET':'POST'))return bad('Method Not Allowed',405)
 const q=(s,...args)=>db.prepare(s).bind(...args)
 const table=[['Номер','Фамилия Имя','Класс']]
 if(op==='roster-template')return download(table,'template','xlsx')
 table[0].push('Логин','Временный пароль')
 if(op==='export'){
  const b=await req.json().catch(()=>null),ids=b?.ids,issue=b?.issue_for??[]
  if(!Array.isArray(ids)||!ids.length||!ids.every(Number.isSafeInteger)||new Set(ids).size!==ids.length||ids.includes(user.id)||!Array.isArray(issue)||issue.length>200||issue.some(x=>!ids.includes(x)))return bad()
  const rows=(await q(`SELECT u.*,p.user_id imported FROM users u LEFT JOIN provisioned_accounts p ON u.id=p.user_id WHERE u.id IN (SELECT value FROM json_each(?))`,JSON.stringify(ids)).all()).results
  if(rows.length!==ids.length)return conflict()
  const changes=[]
  for(const id of ids){
   const r=rows.find(x=>x.id===id),pw=issue.includes(id)?password():''
   if(pw){
    if(!r.imported||r.role!=='user'||!r.class_name)return conflict()
    changes.push({id,old:r.password_hash,hash:await encode(pw,service),group:r.class_name,name:r.username})
   }
   table.push([table.length,(r.last_name+' '+r.first_name).trim()||r.display_name,r.class_name,r.role==='user'&&r.student_login||r.username,pw])
  }
  const file=download(table,'accounts','xlsx')
  if(changes.length){
   const data=JSON.stringify(changes)
   const [result]=await db.batch([
    q(`WITH incoming AS MATERIALIZED (SELECT u.id,json_extract(j.value,'$.hash') h FROM json_each(?) j JOIN users u ON u.id=json_extract(j.value,'$.id')
     JOIN provisioned_accounts p ON p.user_id=u.id WHERE u.role='user' AND u.password_hash=json_extract(j.value,'$.old') AND u.username=json_extract(j.value,'$.name') AND u.class_name=json_extract(j.value,'$.group'))
     UPDATE users SET password_hash=incoming.h FROM incoming WHERE users.id=incoming.id AND (SELECT count(*) FROM incoming)=? RETURNING id`,data,changes.length),
    q("DELETE FROM sessions WHERE changes()=? AND user_id IN (SELECT json_extract(value,'$.id') FROM json_each(?))",changes.length,data)])
   if(result.results.length!==changes.length)return conflict()
  }
  return file
 }
 const form=await req.formData().catch(()=>null)
 if(!form)return bad()
 const kind=form.get('kind')||'student',confirm=form.get('confirm'),file=form.get('roster')
 if(!['student','user','teacher'].includes(kind)||file&&kind!=='student')return bad()
 let rows
 try{rows=file?await read(file):[['1',form.get('full_name')||'',form.get('group')||'']]}catch{return bad('Проверьте шаблон .xlsx до 2 МБ')}
 if(!rows.length||rows.length>200)return bad()
 const seen=new Set(),numbers=new Set(),entries=[]
 for(const [n,name,cls] of rows){
  if(typeof name!=='string'||typeof cls!=='string')return bad()
  const [last,...parts]=name.trim().split(/\s+/),first=parts.join(' '),group=kind==='student'?label(cls):''
  if(!/^\d{1,8}$/.test(n)||numbers.has(n)||!first||name.length>80||![last,...parts].every(p=>/^\p{L}+(?:[’'-]\p{L}+)*$/u.test(p)))return bad()
  if(kind==='student'&&!/^(7|8|9|10|11) [АБВГДЕЖЗИКЛМНОПРСТ]$/.test(group))return bad()
  const k=key(last,first,group)
  if(seen.has(k))return bad()
  seen.add(k);numbers.add(n);entries.push([n,last,first,group])
 }
 const existing=(await q('SELECT last_name,first_name,class_name,student_login,username FROM users').all()).results
 if(existing.some(x=>seen.has(key(x.last_name,x.first_name,x.class_name))))return conflict()
 const fingerprint=createHash('sha256').update(JSON.stringify([entries,kind])).digest('hex')
 if(!confirm)return reply({preview:entries,fingerprint})
 if(confirm!==fingerprint)return conflict()
 const used=new Set(existing.flatMap(x=>[x.student_login,x.username])),records=[]
 for(const [n,last,first,group] of entries){
  let code=null
  if(kind==='student'){
   for(let i=0;i<100;i++){
    const x=String(randomInt(100000,1000000))
    if(!used.has(x)){code=x;used.add(x);break}
   }
   if(!code)return conflict()
  }
  const email='u'+randomBytes(5).toString('hex')+'@school.invalid',pw=password()
  table.push([n,last+' '+first,group,code||email,pw])
  records.push([email,await encode(pw,service),first+' '+last,first,last,kind==='teacher'?'teacher':'user',group,code])
 }
 const output=download(table,'accounts','xlsx'),data=JSON.stringify(records)
 const [saved]=await db.batch([
  q(`INSERT INTO users(username,password_hash,display_name,first_name,last_name,role,class_name,student_login)
   SELECT ${records[0].map((_,i)=>"json_extract(value,'$["+i+"]')").join(',')} FROM json_each(?) WHERE (SELECT count(*) FROM users)=? RETURNING id`,data,existing.length),
  q("INSERT INTO provisioned_accounts(user_id) SELECT id FROM users WHERE changes()=? AND username IN (SELECT json_extract(value,'$[0]') FROM json_each(?))",records.length,data)])
 return saved.results.length===records.length?output:conflict()
}

return {roster}})()
const m_schedule=(()=>{
const {randomUUID}=lib_crypto
const reply=(d,status=200)=>Response.json(d,{status,headers:{'Cache-Control':'no-store'}})
const bad=()=>reply({detail:'Проверьте параметры'},400)
const conflict=()=>reply({detail:'Расписание изменилось или время занято'},409)
const letterPattern=/^[АБВГДЕЖЗИКЛМНОПРСТ]$/
const keys=(g,q,l)=>[l.file_path,l.href.split('alasster.github.io/').at(-1),'__quarter__|'+g.name+'|'+q.name]
async function plan(req,db,user,catalog,read){
 const path=new URL(req.url).pathname
 if(!user)return reply({detail:'Требуется вход'},401)
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 if(path==='/api/my-lessons'){
  if(user.role!=='user')return reply([])
  if(!Array.isArray(catalog))return reply({detail:'Каталог недоступен'},503)
  const label=user.class_name.replace(/\s/g,'').toUpperCase().replace(/[ABCEHKMOPT]/g,c=>'АВСЕНКМОРТ'['ABCEHKMOPT'.indexOf(c)])
  const m=/^(7|8|9|10|11)([АБВГДЕЖЗИКЛМНОПРСТ])$/.exec(label)
  if(!m)return reply([])
  const [,num,letter]=m,slots=await read.week(db),visible=await read.visibility(db),plans=await read.assignments(db)
  const matches=g=>g.match(/^\d+/)?.[0]===num
  const choices=slots.filter(s=>s.letter===letter&&matches(s.grade)).map(s=>s.grade)
  const out=[]
  for(const g of catalog){
   if(!matches(g.name)||choices.length&&!choices.includes(g.name))continue
   const find=x=>plans.find(p=>p.grade===g.name&&p.letter===x)
   const target=find(letter)??find('')
   for(const group of g.groups)for(const l of group.lessons)
    if(l.file_path===target?.path&&keys(g,group,l).every(k=>visible[k]!==false))out.push({grade:g.name,title:l.title,href:l.href})
  }
  return reply(out)
 }
 const b=await req.json().catch(()=>null)
 if(!b||typeof b!=='object')return bad()
 if(path==='/api/lesson-visibility'){
  if(!['superadmin','admin','teacher'].includes(user.role))return reply({detail:'Нет прав'},403)
  if(typeof b.is_visible!=='boolean')return bad()
  const multiple=Array.isArray(b.relative_paths)&&b.relative_paths.length
  const raw=multiple?b.relative_paths:[b.relative_path||(b.grade&&b.quarter?'__quarter__|'+b.grade+'|'+b.quarter:'')]
  const values=raw.map(x=>typeof x==='string'?x.replaceAll('\\','/').replace(/^\/+|\/+$/g,''):'')
  if(values.some(k=>!(!multiple&&/^__quarter__\|[^|]+\|[^|]+$/.test(k))&&(!/\.html$/i.test(k)||k.startsWith('.')||k.includes('../'))))return bad()
  await q(`INSERT INTO lesson_visibility(relative_path,is_visible) SELECT value,? FROM json_each(?) WHERE 1
   ON CONFLICT(relative_path) DO UPDATE SET is_visible=excluded.is_visible,updated_at=CURRENT_TIMESTAMP`,+b.is_visible,JSON.stringify(values)).run()
  return reply({ok:true,is_visible:b.is_visible,...(multiple?{count:values.length}:{key:values[0]})})
 }
 if(user.role!=='superadmin')return reply({detail:'Нет прав'},403)
 if(!Array.isArray(catalog))return reply({detail:'Каталог недоступен'},503)
 const {grade,letter='',weekday,period,start_min:start,id,revision}=b
 const g=catalog.find(x=>x.name===grade)
 if(path==='/api/teaching-plan'){
  if(!g||letter&&!letterPattern.test(letter))return bad()
  if(!b.path)await q('DELETE FROM cabinet_assignments WHERE grade=? AND letter=?',grade,letter).run()
  else{
   const pair=g.groups.flatMap(group=>group.lessons.map(l=>[group,l])).find(([,l])=>l.file_path===b.path)
   if(!pair)return bad()
   const saved=await q(`INSERT INTO cabinet_assignments(grade,letter,path,changed) SELECT ?,?,?,?
    WHERE NOT EXISTS(SELECT 1 FROM lesson_visibility WHERE relative_path IN (?,?,?) AND is_visible=0)
    ON CONFLICT(grade,letter) DO UPDATE SET path=excluded.path,changed=excluded.changed RETURNING grade`,
    grade,letter,b.path,Date.now()*1000,...keys(g,...pair)).first()
   if(!saved)return reply({detail:'Включите видимость урока и четверти'},409)
  }
  return reply({assignments:await read.assignments(db)})
 }
 if(id&&typeof revision!=='string')return conflict()
 if(b.remove===true){
  if(!id)return bad()
  if(!await q('DELETE FROM cabinet_week WHERE id=? AND revision=? RETURNING id',id,revision).first())return conflict()
 }else{
  const end=start+(weekday===2&&period===8?35:weekday===1&&period===1?30:40)
  if(!g||!/^\d/.test(grade)||!letterPattern.test(letter)||![weekday,period,start].every(Number.isInteger)||weekday<1||weekday>5||period<1||period>14||start<0||end>=1440)return bad()
  const uuid=id||randomUUID(),params=[weekday,period,start,grade,letter,randomUUID()]
  const guard=`NOT EXISTS(SELECT 1 FROM cabinet_week WHERE weekday=? AND id<>? AND
   (period=? OR (period<? AND start_min+CASE WHEN weekday=2 AND period=8 THEN 35 WHEN weekday=1 AND period=1 THEN 30 ELSE 40 END>?) OR (period>? AND start_min<?)))`
  const args=[weekday,uuid,period,period,start,period,end]
  const stmt=id?q('UPDATE cabinet_week SET weekday=?,period=?,start_min=?,grade=?,letter=?,revision=? WHERE id=? AND revision=? AND '+guard+' RETURNING id',...params,id,revision,...args):
   q('INSERT INTO cabinet_week(id,weekday,period,start_min,grade,letter,revision) SELECT ?,?,?,?,?,?,? WHERE '+guard+' RETURNING id',uuid,...params,...args)
  if(!await stmt.first())return conflict()
 }
 return reply({week:await read.week(db)})
}

return {plan}})()
const m_management=(()=>{
const {encode}=m_accounts
const {randomInt,createHash}=lib_crypto
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const fail=(detail='Проверьте данные',status=400)=>reply({detail},status)
const hash=(email,code)=>createHash('sha256').update(email+':'+code).digest('hex')
async function recovery(req,db,send,service){
 const path=new URL(req.url).pathname
 const b=await req.json().catch(()=>null)
 if(typeof b?.email!=='string')return fail()
 const email=b.email.toLowerCase().trim()
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return fail()
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const now=Math.floor(Date.now()/1000)
 if(path==='/api/forgot-password'){
  if(!send)return fail('Почта не настроена',503)
  const code=String(randomInt(1000,10000))
  const created=await q(`INSERT INTO password_resets(email,code_hash,attempts_left,expires_at,created_at)
   SELECT username,?,5,?,? FROM users WHERE username=? AND NOT EXISTS
   (SELECT 1 FROM password_resets WHERE email=? AND created_at>?) RETURNING id`,hash(email,code),now+600,now,email,email,now-60).first()
  if(!created){
   if(!await q('SELECT id FROM users WHERE username=?',email).first())return fail('Пользователь не найден',404)
   return fail('Подождите одну минуту',429)
  }
  await q('DELETE FROM password_resets WHERE email=? AND id<?',email,created.id).run()
  try{
   if(!await send(email,code))throw Error()
  }catch{
   await q('DELETE FROM password_resets WHERE id=?',created.id).run()
   return fail('Письмо не отправлено',503)
  }
  return reply({ok:true,message:'Код отправлен на вашу почту'})
 }
 if(typeof b.code!=='string')return fail()
 const digest=hash(email,b.code.trim())
 const verified=await q(`UPDATE password_resets SET attempts_left=attempts_left-(code_hash<>?)
  WHERE id=(SELECT max(id) FROM password_resets WHERE email=?) AND expires_at>? AND attempts_left>0
  RETURNING id,code_hash`,digest,email,now).first()
 if(!verified||verified.code_hash!==digest)return fail('Код неверен или устарел')
 if(path==='/api/verify-reset-code')return reply({ok:true,message:'Код подтверждён'})
 if(typeof b.password!=='string'||[...b.password].length<8||b.password!==b.password_confirm)return fail()
 const password=await encode(b.password,service)
 const [result]=await db.batch([
  q(`UPDATE users SET password_hash=? WHERE username=? AND EXISTS(SELECT 1 FROM password_resets WHERE id=? AND email=? AND code_hash=? AND attempts_left>0 AND expires_at>unixepoch()) RETURNING id`,password,email,verified.id,email,digest),
  q('DELETE FROM sessions WHERE changes()=1 AND user_id=(SELECT id FROM users WHERE username=?)',email),
  q('DELETE FROM password_resets WHERE id=?',verified.id)])
 return result.results.length?reply({ok:true,message:'Пароль успешно изменён'}):fail('Код устарел')
}
async function manage(req,db,user,id,action,service){
 if(user?.role!=='superadmin')return fail('Недостаточно прав',user?403:401)
 if(req.method!==(action==='password'?'POST':action?'PATCH':'DELETE'))return fail('Method Not Allowed',405)
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const b=action?await req.json().catch(()=>null):{}
 if(!b||typeof b!=='object')return fail()
 if(id===user.id&&(!action||action==='password'||action==='role'&&b.role!=='superadmin'))return fail()
 const clean=k=>typeof b[k]==='string'?b[k].trim():''
 const data={},ops=[]
 if(!action)ops.push(q('DELETE FROM users WHERE id=? RETURNING id',id))
 if(action==='class'||action==='name'&&'class_name' in b)data.class_name=clean('class_name')
 if(action==='name'){
  data.first_name=clean('first_name')
  data.last_name=clean('last_name')
  data.display_name=clean('display_name')||(data.first_name+' '+data.last_name).trim()
  if(!data.display_name)return fail()
 }
 if(action==='role'){
  if(!['user','teacher','admin','superadmin'].includes(b.role))return fail()
  data.role=b.role
 }
 if(action==='password'){
  if(typeof b.new_password!=='string'||[...b.new_password].length<8||b.new_password!==b.new_password_confirm)return fail()
  ops.push(q('UPDATE users SET password_hash=? WHERE id=? RETURNING id',await encode(b.new_password,service),id))
 }
 if(Object.keys(data).length)ops.push(q('UPDATE users SET '+Object.keys(data).map(k=>k+'=?')+' WHERE id=? RETURNING id',...Object.values(data),id))
 if(action==='password'||action==='role')ops.push(q('DELETE FROM sessions WHERE user_id=?',id))
 if(!action||action==='password')ops.unshift(q('DELETE FROM password_resets WHERE email=(SELECT username FROM users WHERE id=?)',id))
 const rows=await db.batch(ops)
 return rows.some(r=>r.results?.length)?reply({ok:true,...data}):fail('Пользователь не найден',404)
}

return {recovery,manage}})()
const m_storage=(()=>{
// Use immutable snapshot IDs, separate for current projects and daily history.
// The caller must batch the metadata and all parts in one D1 transaction.
const size=900000
const schema=`CREATE TABLE IF NOT EXISTS studio_parts (
 user_id INTEGER NOT NULL, snapshot TEXT NOT NULL, part INTEGER NOT NULL,
 payload BLOB NOT NULL, PRIMARY KEY(user_id,snapshot,part))`
function splitProject(text) {
  const bytes=new TextEncoder().encode(text)
  if(!bytes.length || bytes.length>12*1024*1024) throw RangeError('Project size')
  const parts=[]
  for(let offset=0;offset<bytes.length;offset+=size)
    parts.push(bytes.slice(offset,offset+size).buffer)
  return {length:bytes.length,parts}
}
function joinProject(rows,length){
  if(!Number.isSafeInteger(length)||length<=0||length>12*1024*1024 ||
    rows.length!==Math.ceil(length/size)) throw Error('Invalid project manifest')
  const bytes=new Uint8Array(length)
  for(const [i,row] of rows.entries()){
    const chunk=new Uint8Array(row.payload)
    if(row.part!==i || chunk.length!==Math.min(size,length-i*size)) throw Error('Invalid project part')
    bytes.set(chunk,i*size)
  }
  return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)
}
function insertParts(db,user,snapshot,parts){
 return parts.map((buf,i)=>db.prepare('INSERT INTO studio_parts(user_id,snapshot,part,payload) VALUES(?,?,?,?)').bind(user,snapshot,i,buf))
}
async function readProject(db,user,snapshot,length){
 const {results}=await db.prepare('SELECT part,payload FROM studio_parts WHERE user_id=? AND snapshot=? ORDER BY part').bind(user,snapshot).all()
 return joinProject(results,length)
}

return {schema,splitProject,joinProject,insertParts,readProject}})()
const m_studio=(()=>{
const {splitProject,insertParts,readProject}=m_storage
const bytes=s=>new TextEncoder().encode(s).length
const limit=1024*1024
const reply=(payload,status=200)=>Response.json(payload,{status,headers:{'Cache-Control':'no-store'}})
const fail=(status,detail)=>reply({detail},status)
const validName=s=>typeof s==='string'&&[...s].length>=1&&[...s].length<=180&&!/[\x00-\x1f\\]/.test(s)
function encodeProject(p){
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
async function studio(request,db,user,id,history,day){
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

return {encodeProject,studio}})()
const m_progress=(()=>{
// Internal handler. Only pass the account ID from a verified server session.
async function progress(request,db,user,lesson,task){
 const response=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
 const fail=(status,detail)=>response(status,{detail})
 if(!Number.isSafeInteger(user)||user<=0) return fail(401,'Требуется авторизация')
 const read=request.method==='GET'
 if(!read && request.method!=='PATCH') return fail(405,'Method Not Allowed')
 const limit=({1:11,3:13,17:100})[lesson]??10
 if(!Number.isInteger(lesson)||lesson<1||lesson>17||(!read&&(!/^task-[0-9]{3}$/.test(task)||Number(task.slice(5))<1||Number(task.slice(5))>limit)))
   return fail(404,read?'Урок не найден':'Задание не найдено')
 if(read){
   const {results}=await db.prepare('SELECT task_id,code,done,version,updated_at FROM python_task_progress WHERE user_id=? AND lesson_id=?').bind(user,lesson).all()
   return response(200,{user_id:user,tasks:results})
 }
 const p=await request.json().catch(()=>null)
 if(!Number.isSafeInteger(p?.user_id)||p.user_id<1||!Number.isSafeInteger(p.version)||p.version<0||
   (p.code!=null&&typeof p.code!=='string')||(p.done!=null&&typeof p.done!=='boolean')) return fail(422,'Invalid input')
 if(p.user_id!==user) return fail(403,'Аккаунт изменился. Обнови страницу.')
 if(p.code!=null&&new TextEncoder().encode(p.code).length>32768) return fail(413,'Код должен занимать не больше 32 КБ')
 if(p.code==null&&p.done==null) return fail(400,'Нет изменений')
 const key=[user,lesson,task]
 const current=()=>db.prepare('SELECT * FROM python_task_progress WHERE user_id=? AND lesson_id=? AND task_id=?').bind(...key).first()
 const conflict=row=>response(409,{detail:'Решение изменено на другом устройстве',current:row})
 const old=await current()
 if(old&&old.version!==p.version) return conflict(old)
 const code=p.code??old?.code??'',done=Number(p.done??old?.done??0)
 const now=new Date().toISOString().replace('Z','000+00:00')
 const saved=old?
   await db.prepare('UPDATE python_task_progress SET code=?,done=?,version=version+1,updated_at=? WHERE user_id=? AND lesson_id=? AND task_id=? AND version=? RETURNING *').bind(code,done,now,...key,p.version).first():
   await db.prepare('INSERT INTO python_task_progress(user_id,lesson_id,task_id,code,done,version,updated_at) VALUES(?,?,?,?,?,1,?) ON CONFLICT DO NOTHING RETURNING *').bind(...key,code,done,now).first()
 return saved?response(200,{user_id:user,task:saved}):conflict(await current())
}

return {progress}})()
const m_cabinet=(()=>{
const {roster}=m_roster
const {plan}=m_schedule
const {manage,recovery}=m_management
const {accounts}=m_accounts
const {studio}=m_studio
// Isolated handlers for staging. Never accept a user ID from the client as identity.
const {progress}=m_progress
const response=(body,status=200,extra={})=>Response.json(body,{status,headers:{'Cache-Control':'no-store',...extra}})
const forbidden=()=>response({detail:'Недостаточно прав'},403)
const login=()=>response({detail:'Требуется авторизация'},401)
async function session(request,db){
 const cookie=request.headers.get('Cookie')?.match(/(?:^|;\s*)personal_cabinet_session=([^;]+)/)?.[1]
 const token=cookie||new URL(request.url).searchParams.get('session_token')
 if(!token)return null
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))
 const digest=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
 return db.prepare(`SELECT users.id,users.username,users.student_login,users.display_name,users.first_name,users.last_name,users.role,users.class_name
 FROM sessions JOIN users ON users.id=sessions.user_id
 WHERE sessions.token_hash=? AND CAST(sessions.expires_at AS INTEGER)>CAST(strftime('%s','now') AS INTEGER)`).bind(digest).first()
}
const all=async(db,q)=>(await db.prepare(q).all()).results
const assignments=db=>all(db,'SELECT grade,letter,path FROM cabinet_assignments ORDER BY changed DESC,rowid DESC')
const week=db=>all(db,'SELECT id,weekday,period,start_min,grade,letter,revision FROM cabinet_week ORDER BY weekday,start_min')
async function visibility(db){
 return Object.fromEntries((await all(db,'SELECT relative_path,is_visible FROM lesson_visibility')).map(r=>[r.relative_path,Boolean(r.is_visible)]))
}
async function embeds(db){
 return Object.fromEntries((await all(db,'SELECT relative_path,launch_id,exam_url,title,updated_at FROM lesson_sor_embeds')).map(({relative_path,...v})=>[relative_path,v]))
}
function current(rows){
 const grades={'9 класс':'c9','10 ЕМН':'c10emn','10 ОГН':'c10ogn','11 класс':'c11'}
 const result={}
 for(const row of rows){
   const key=grades[row.grade.trim()]
   const path=row.path.replaceAll('\\','/').replace(/^\/+|\/+$/g,'')
   if(!row.letter&&key&&path&&!result[key])result[key]=path
 }
 return result
}
function weekFor(user,slots,plans,visible,catalog){
 if(user.role==='user'){
   const label=user.class_name.replace(/\s/g,'').toUpperCase().replace(/[ABCEHKMOPT]/g,c=>'АВСЕНКМОРТ'['ABCEHKMOPT'.indexOf(c)])
   const match=/^(7|8|9|10|11)([АБВГДЕЖЗИКЛМНОПРСТ])$/.exec(label)
   if(!match)return []
   slots=slots.filter(s=>s.letter===match[2]&&s.grade.match(/^\d+/)?.[0]===match[1])
 }
 const lessons=new Map()
 for(const g of catalog)for(const q of g.groups)for(const l of q.lessons){
   if([l.file_path,l.href.split('alasster.github.io/').at(-1),'__quarter__|'+g.name+'|'+q.name].every(k=>visible[k]!==false))
     lessons.set(l.file_path,{title:l.title,href:l.href,q:q.name,number:l.number})
 }
 return slots.map(({revision,...s})=>{
   const plan=plans.find(p=>p.grade===s.grade&&p.letter===s.letter)??plans.find(p=>p.grade===s.grade&&!p.letter)
   return {...s,lesson:lessons.get(plan?.path)??null}
 })
}
async function cabinet(request,db,catalog,send,service){
 const path=new URL(request.url).pathname
 if(path==='/api/lesson-visibility-public'&&request.method==='GET')
   return response({version:1,lessons:await visibility(db),sor_embeds:await embeds(db),current_lessons:current(await assignments(db))},200,{'Access-Control-Allow-Origin':'*'})
 if(request.method==='POST'&&['/api/forgot-password','/api/verify-reset-code','/api/reset-password'].includes(path))return recovery(request,db,send,service)
 const user=await session(request,db)
 if((path==='/api/my-lessons'&&request.method==='GET')||(path==='/api/lesson-visibility'&&request.method==='PATCH')||(['/api/teaching-plan','/api/teaching-plan/slot'].includes(path)&&request.method==='POST'))return plan(request,db,user,catalog,{week,assignments,visibility})
 if(request.method==='GET'&&path==='/api/lessons-catalog'){
  if(!['teacher','admin','superadmin'].includes(user?.role))return forbidden()
  if(!Array.isArray(catalog))return response({detail:'Каталог недоступен'},503)
  return response({classes:catalog,visibility:await visibility(db)})
 }
 if(request.method==='GET'&&path==='/api/site-overview'){
  if(!user)return login()
  if(!Array.isArray(catalog))return response({detail:'Каталог недоступен'},503)
  const classes=catalog.map(g=>({name:g.name,lessons:g.groups.reduce((n,q)=>n+q.lessons.length,0)}))
  const counts=await db.prepare("SELECT (SELECT count(*) FROM users) users,count(distinct user_id) cabinet_online_users FROM sessions WHERE expires_at>unixepoch() AND last_seen>=unixepoch()-300").bind().first()
  return response({site:'alasster.github.io',lessons:classes.reduce((n,g)=>n+g.lessons,0),classes,...counts,
   online_users:null,analytics_available:false,traffic:{daily:[],monthly:[]},mobile_connect:{lan_ip:null,lan_url:null,internet_url:null}})
 }
 if(request.method==='POST'&&['/api/site/embed_sor','/api/site/remove_sor'].includes(path)){
  if(!['teacher','admin','superadmin'].includes(user?.role))return forbidden()
  const b=await request.json().catch(()=>null)
  if(typeof b?.relative_path!=='string')return response({detail:'Укажите урок'},400)
  const relative_path=b.relative_path.replaceAll('\\','/').replace(/^\/+|\/+$/g,'')
  if(!relative_path||relative_path.includes('..'))return response({detail:'Проверьте путь'},400)
  if(path.endsWith('remove_sor')){
   await db.prepare('DELETE FROM lesson_sor_embeds WHERE relative_path=?').bind(relative_path).run()
   return response({ok:true,relative_path})
  }
  if(!Array.isArray(catalog)||!catalog.some(g=>g.groups.some(q=>q.lessons.some(l=>l.file_path===relative_path))))return response({detail:'Урок не найден'},404)
  const launch_id=typeof b.launch_id==='string'?b.launch_id.trim():'',title=typeof b.title==='string'?b.title.trim():''
  if(!/^[a-zA-Z0-9_-]+$/.test(launch_id)||!relative_path.toLowerCase().endsWith('.html'))return response({detail:'Проверьте запуск'},400)
  const exam_url='/generator/exam/'+launch_id
  await db.prepare('INSERT INTO lesson_sor_embeds(relative_path,launch_id,exam_url,title) VALUES(?,?,?,?) ON CONFLICT(relative_path) DO UPDATE SET launch_id=excluded.launch_id,exam_url=excluded.exam_url,title=excluded.title,updated_at=CURRENT_TIMESTAMP').bind(relative_path,launch_id,exam_url,title).run()
  return response({ok:true,relative_path,launch_id,exam_url,title})
 }
 const rosterOp=/^\/api\/users\/(provision|export|roster-template)$/.exec(path)
 if(rosterOp)return roster(request,db,user,rosterOp[1],service)
 const admin=/^\/api\/users\/(\d+)(?:\/(name|class|password|role))?$/.exec(path)
 if(admin)return manage(request,db,user,Number(admin[1]),admin[2],service)
 if((request.method==='POST'&&['/api/login','/api/logout','/api/register'].includes(path))||
   (request.method==='GET'&&path==='/logout')||(request.method==='PATCH'&&path==='/api/me'))return accounts(request,db,user,service)
 const project=/^\/api\/python-studio(?:\/([^/]+)(?:\/(history)(?:\/([^/]+))?)?)?$/.exec(path)
 if(project)return studio(request,db,user,...project.slice(1))
 const draft=/^\/api\/python-progress\/(\d+)(?:\/([^/]+))?$/.exec(path)
 if(draft&&request.method===(draft[2]?'PATCH':'GET'))return progress(request,db,user?.id,Number(draft[1]),draft[2])
 if(request.method!=='GET')return response({detail:'Method Not Allowed'},405)
 switch(path){
 case '/api/me':return user?response(user):login()
 case '/api/site/sor_embeds':
 case '/api/lesson-visibility':
   if(!['teacher','admin','superadmin'].includes(user?.role))return forbidden()
   return response(path.endsWith('sor_embeds')?{embeds:await embeds(db)}:{lessons:await visibility(db)})
 case '/api/users':
   if(!user)return login()
   if(user.role!=='superadmin')return forbidden()
   return response({users:(await db.prepare("SELECT id,first_name,last_name,username,display_name,role,class_name,CASE WHEN role='user' THEN student_login END AS student_login,created_at,EXISTS(SELECT 1 FROM provisioned_accounts p WHERE p.user_id=users.id) AS provisioned FROM users WHERE id!=? ORDER BY id").bind(user.id).all()).results})
 case '/api/teaching-plan':
   if(!user)return login()
   if(user.role!=='superadmin')return forbidden()
   return response({assignments:await assignments(db),classes:(await all(db,"SELECT DISTINCT class_name FROM users WHERE role='user' AND class_name<>''")).map(r=>r.class_name),week:await week(db)})
 case '/api/class-week':
   if(!user)return response({detail:'Требуется вход'},401)
   if(!['teacher','superadmin','user'].includes(user.role))return forbidden()
   if(!Array.isArray(catalog))return response({detail:'Каталог не подключён'},503)
   return response(weekFor(user,await week(db),await assignments(db),await visibility(db),catalog))
 default:return response({detail:'Not Found'},404)
 }
}

return {session,cabinet}})()
const m_attempt=(()=>{
const {randomUUID,randomBytes}=lib_crypto
const {grade,cents}=m_grade
const {personalized,forVariant,safeTasks}=m_tasks
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
const fail=(status,detail)=>reply({detail},status)
const parse=x=>{try{return JSON.parse(x)}catch{return x}}
const done=a=>['submitted','time_expired'].includes(a.status)
const total=tasks=>cents(tasks.reduce((s,t)=>s+Number(t.max_score??1),0))
function seconds(a){
 const ms=x=>Date.parse(/[zZ]|[+-]\d\d:\d\d$/.test(x)?x:x+'Z')
 return Math.max(0,Math.floor(((a.submitted_at?ms(a.submitted_at):Date.now())-ms(a.started_at))/1000))||0
}
async function answers(db,id){
 const {results}=await db.prepare('SELECT task_id,answer_json,version,final_score,manual_score,teacher_comment,is_graded FROM student_answers WHERE attempt_id=?').bind(id).all()
 return new Map(results.map(r=>[r.task_id,r]))
}
function summary(a,tasks,rows){
 let completed_count=0,score=0
 for(const t of tasks){
  const r=rows.get(t.id)
  if(!r)continue
  if(r.answer_json&&!['""','null','[]','{}'].includes(r.answer_json))completed_count++
  score+=Number(r.final_score??0)
 }
 return {completed_count,total_tasks:tasks.length,max_score:total(tasks),total_score:cents(score),time_spent_seconds:seconds(a)}
}
async function attemptView(db,a,iso){
 const data={server_now:iso,attempt_id:a.id,launch_id:a.launch_id,student_name:a.student_name,student_class:a.student_class,
  variant:a.variant||'1',status:a.status,launch_status:a.launch_status,server_deadline:a.server_deadline,
  extra_time_minutes:a.extra_time_minutes,duration_minutes:a.duration_minutes,confirmation_code:a.confirmation_code,
  show_all_at_once:!!a.show_all_at_once,allow_back_nav:!!a.allow_back_nav,tasks:[],answers:{}}
 if(a.launch_status!=='active'&&!done(a)&&a.status!=='blocked'){
  data.status=a.status==='waiting_approval'?a.status:'in_waiting'
  return reply(data)
 }
 if(['waiting_approval','blocked'].includes(a.status))return reply(data)
 if(a.status==='in_waiting')data.status='approved'
 const full=await personalized(db,a.id,a.snapshot_tasks_json,!done(a))
 const tasks=safeTasks(full,a),rows=await answers(db,a.id)
 const entries=tasks.filter(t=>rows.has(t.id)).map(t=>{const row=rows.get(t.id);return [t.id,{answer:parse(row.answer_json),version:row.version}]})
 const bg_color_v1=a.bg_color_v1||'#fce8e6',bg_color_v2=a.bg_color_v2||'#e6f4ea'
 return reply({...data,...summary(a,tasks,rows),tasks,answers:Object.fromEntries(entries),bg_color_v1,bg_color_v2,bg_color:a.variant==='2'?bg_color_v2:bg_color_v1})
}
async function results(db,a){
 if(!done(a))return fail(403,'Результаты доступны только после сдачи работы')
 const enabled=k=>!!(a.publish_results_override??a[k])
 const publish_scores=enabled('publish_scores'),publish_answers=enabled('publish_answers'),publish_comments=enabled('publish_comments')
 const base={confirmation_code:a.confirmation_code,submitted_at:a.submitted_at}
 if(!publish_scores&&!publish_answers&&!publish_comments)return reply({...base,published:false,message:'Учитель ещё не опубликовал результаты данной работы. Ожидайте публикации.'})
 const full=await personalized(db,a.id,a.snapshot_tasks_json)
 const chosen=forVariant(full,a.variant),list=chosen.length?chosen:full,rows=await answers(db,a.id)
 let score=0
 const tasks=list.map((t,i)=>{
  const r=rows.get(t.id)
  const entry={order_index:i+1,question_text:t.question_text,question_type:t.question_type,max_score:t.max_score??1,student_answer:parse(r?.answer_json??null)}
  if(publish_scores){entry.score=r?.final_score??null;entry.is_graded=!!r?.is_graded;score+=entry.score??0}
  if(publish_answers&&t.question_type!=='python_code'){
   entry.correct_answer=typeof t.answer_key==='string'?parse(t.answer_key):t.answer_key
   entry.explanation=t.comment_explanation??null
  }
  if(publish_comments)entry.teacher_comment=r?.teacher_comment??null
  return entry
 })
 const max_total=total(list)
 return reply({...base,published:true,publish_scores,publish_answers,publish_comments,total_score:publish_scores?score:null,
  max_total,percent:publish_scores?(max_total?Math.round(score/max_total*1000)/10:0):null,tasks})
}
async function submit(db,a,token,body,iso,deadline,notify,closing=false){
 if(!body||typeof body!=='object'||Array.isArray(body))return fail(422,'Invalid input')
 if(!done(a)&&a.status!=='in_progress')return fail(403,'Данная попытка не может быть сдана')
 if(!done(a)&&body.auto_expired&&!(Date.now()>deadline))return reply({status:'in_progress',server_now:iso,server_deadline:a.server_deadline})
 if(!closing&&!done(a)&&Date.now()>deadline+10000)return fail(403,'Время на выполнение работы истекло')
 const full=await personalized(db,a.id,a.snapshot_tasks_json)
 const tasks=forVariant(full,a.variant)
 const receipt=async current=>reply({ok:true,status:'submitted',submitted_at:current.submitted_at,confirmation_code:current.confirmation_code,
  ...summary(current,tasks,await answers(db,current.id))})
 if(done(a))return receipt(a)
 const sent=body.answers??{}
 if(!tasks.length||Object.keys(sent).some(k=>!tasks.some(t=>String(t.id)===k)))return fail(400,'Задание не принадлежит варианту этой попытки')
 const rows=await answers(db,a.id)
 const confirmation='BAG-'+iso.slice(0,4)+'-'+randomBytes(3).toString('hex').toUpperCase()
 const q=(sql,...params)=>db.prepare(sql).bind(...params)
 // Claim once only if all versions and the attempt state are unchanged.
 const versions=JSON.stringify([...rows.values()].map(r=>[r.task_id,r.version]))
 const ops=[q(`UPDATE student_attempts SET status='submitted',submitted_at=?,confirmation_code=?
 WHERE id=? AND attempt_token=? AND status='in_progress' AND server_deadline IS ? AND variant IS ?
 AND (?=1 OR server_deadline IS NULL OR julianday('now')<=julianday(server_deadline)+10.0/86400)
 AND (SELECT count(*) FROM student_answers WHERE attempt_id=?)=?
 AND NOT EXISTS(SELECT 1 FROM json_each(?) j LEFT JOIN student_answers s ON s.attempt_id=? AND s.task_id=json_extract(j.value,'$[0]')
 WHERE s.version IS NOT json_extract(j.value,'$[1]')) RETURNING id`,iso,confirmation,a.id,token,a.server_deadline,a.variant,+closing,a.id,rows.size,versions,a.id)]
 for(const t of tasks){
  const prior=rows.get(t.id),provided=Object.hasOwn(sent,t.id),value=sent[t.id]
  const wrapped=value&&typeof value==='object'&&Object.hasOwn(value,'answer')
  const raw=provided?JSON.stringify(wrapped?value.answer:value):prior?.answer_json??null
  const version=prior?prior.version+Number(provided):wrapped&&Number.isSafeInteger(value.version)?value.version:1
  const method=a.quarter===2&&['multi_choice','ordering'].includes(t.question_type)?'partial':t.check_method
  const [points,graded]=grade(t.question_type||'single_choice',parse(raw),t.answer_key,t.max_score??1,method,t.tolerance)
  ops.push(q(`INSERT INTO student_answers(id,attempt_id,task_id,answer_json,version,auto_score,final_score,is_graded,updated_at)
    SELECT ?,id,?,?,?,?,?,?,? FROM student_attempts WHERE id=? AND confirmation_code=? AND submitted_at=?
    ON CONFLICT(attempt_id,task_id) DO UPDATE SET answer_json=excluded.answer_json,version=excluded.version,
    auto_score=excluded.auto_score,final_score=coalesce(student_answers.manual_score,excluded.final_score),
    is_graded=excluded.is_graded,updated_at=excluded.updated_at`,randomUUID(),t.id,raw,version,points,graded?points:null,Number(graded),iso,a.id,confirmation,iso))
 }
 const out=await db.batch(ops)
 const current=await q('SELECT id,status,started_at,submitted_at,confirmation_code FROM student_attempts WHERE id=? AND attempt_token=?',a.id,token).first()
 if(!current||!done(current))return fail(409,'Ответы или состояние попытки изменились. Обновите страницу.')
 const result=await receipt(current)
 if(out[0].results.length){
  const {total_score}=await result.clone().json()
  await notify(a.launch_id,'student_submitted',{attempt_id:a.id,student_name:a.student_name,student_class:a.student_class,status:'submitted',confirmation_code:confirmation,total_score})
 }
 return result
}

return {attemptView,results,submit}})()
const m_join=(()=>{
const {randomUUID,randomBytes}=lib_crypto
const norm=x=>String(x||'').normalize('NFKC').toLowerCase().trim().replace(/\s+/gu,' ')
const clean=x=>x&&x.trim().length<=128&&/^[a-zA-Z0-9_.~-]+$/.test(x.trim())?x.trim():null
const waiting=['in_waiting','approved','waiting_approval']
const fail=(status,detail)=>Response.json({detail},{status,headers:{'Cache-Control':'no-store'}})
function allowed(value,list){
 const s=value.toUpperCase(),p=s.split(/\s+/)
 return !list.length||list.some(v=>{
  const a=v.trim().toUpperCase(),q=a.split(/\s+/)
  return a&&(s===a||s.startsWith(a+' ')||p[0]===q[0]&&(p.length===1||q.length===1||p.at(-1)===q.at(-1)))
 })
}
function recent(r){
 return [r.created_at,r.started_at,r.submitted_at].some(x=>{
  if(!x)return false
  const when=Date.parse(/[zZ]|[+-]\d\d:\d\d$/.test(x)?x:x+'Z')
  return !Number.isFinite(when)||Date.now()-when<600000
 })
}
function reusable(r,cl){
 return ['submitted','time_expired'].includes(r.status)&&((cl&&r.student_class&&norm(r.student_class)!==cl)||!recent(r))
}
function send(r,device,launch){
 const headers=new Headers({'Cache-Control':'no-store'})
 for(const [name,value,path] of [['bagalau_student_token',r.attempt_token,'/'],['bagalau_join_guard',r.attempt_token,'/api/student/join/'+encodeURIComponent(launch)],['bagalau_device_id',device,'/']]){
  headers.append('Set-Cookie',name+'='+value+'; Path='+path+'; HttpOnly; Secure; SameSite=Lax')
 }
 const {attempt_token,status,student_name,student_class,variant}=r
 return Response.json({attempt_id:r.id,attempt_token,status,student_name,student_class,variant,device_token:device},{headers})
}
async function join(req,db,id,notify){
 const p=await req.json().catch(()=>null)
 if(typeof p?.student_name!=='string'||typeof p.student_class!=='string')return fail(422,'Invalid input')
 const name=p.student_name.trim(),cl=p.student_class.trim()
 if(!name||!cl)return fail(400,'Укажите фамилию, имя и класс')
 const cookies=new Map((req.headers.get('cookie')||'').split(/;\s*/).map(pair=>pair.split('=')))
 const devices=new Set([clean(cookies.get('bagalau_device_id')),clean(req.headers.get('X-Device-Token'))].filter(Boolean))
 const device=[...devices][0]||randomBytes(24).toString('base64url')
 devices.add(device)
 const tokens=new Set([cookies.get('bagalau_student_token'),cookies.get('bagalau_join_guard'),req.headers.get('X-Attempt-Token')].filter(Boolean))
 const same=r=>norm(r.student_name)===norm(name)&&norm(r.student_class)===norm(cl)
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 for(let retry=0;retry<4;retry++){
  const l=await q('SELECT status,manual_approval,snapshot_tasks_json,allowed_classes_json FROM launches WHERE id=?',id).first()
  if(!l)return fail(404,'Работа не найдена')
  if(!allowed(cl,JSON.parse(l.allowed_classes_json)))return fail(400,"Класс '"+cl+"' не входит в список разрешённых для данной работы")
  const closed={draft:'Работа ещё находится в режиме подготовки учителя',closed_entry:'Вход на работу уже закрыт учителем',finished:'Проведение работы уже завершено'}
  if(!['active','waiting'].includes(l.status))return fail(403,closed[l.status]||'Вход закрыт')
  const tasks=JSON.parse(l.snapshot_tasks_json)
  const has=v=>tasks.some(t=>[v,'1,2','all'].includes(String(t.variant||'1')))
  let v=String(p.variant)==='2'?'2':'1'
  if(!has(v)&&has(v==='1'?'2':'1'))v=v==='1'?'2':'1'
  const rows=(await q(`SELECT rowid AS seq,id,attempt_token,student_name,student_class,status,device_token,variant,
  allow_extra_attempt,created_at,started_at,submitted_at FROM student_attempts WHERE launch_id=? AND status!='removed'
  ORDER BY created_at DESC,rowid DESC`,id).all()).results
  const old=rows.find(r=>tokens.has(r.attempt_token)||same(r))
  const extra=old&&same(old)&&old.allow_extra_attempt===1
  if(old&&same(old)&&!extra&&tokens.has(old.attempt_token)){
   if(v!==old.variant){
    if(!waiting.includes(old.status)&&!(old.variant==='2'&&!has('2')))return fail(409,'Вариант уже закреплён за вашей попыткой. Для смены варианта удалите текущую попытку учителем.')
    const changed=await q('UPDATE student_attempts SET variant=? WHERE id=? AND attempt_token=? AND status=? RETURNING id',v,old.id,old.attempt_token,old.status).first()
    if(!changed)continue
   }
   return send({...old,variant:v},device,id)
  }
  // No token is ever returned solely on the strength of a matching name.
  if(old&&same(old)&&!extra&&old.status==='waiting_approval'&&devices.has(old.device_token))return fail(409,'Ожидайте подтверждения учителя')
  let grant
  if(!old){
   const list=(await q("SELECT id,details_json FROM audit_logs WHERE launch_id=? AND action='student_retake_allowed' ORDER BY created_at DESC",id).all()).results
   grant=list.find(r=>{const k=JSON.parse(r.details_json).identity;return k?.[0]===norm(name)&&k?.[1]===norm(cl)})
  }
  const duplicate=Number(!extra&&!grant&&((old&&(same(old)||!reusable(old,norm(cl))))||rows.some(r=>devices.has(r.device_token)&&
   (waiting.includes(r.status)||r.status==='in_progress'||(!reusable(r,norm(cl))&&recent(r)))))||0)
  const status=l.manual_approval||duplicate?'waiting_approval':l.status==='active'?'approved':'in_waiting'
  const attempt=randomUUID(),token=randomBytes(32).toString('base64url'),now=new Date().toISOString()
  const seq=rows.reduce((n,r)=>Math.max(n,r.seq),0)
  const condition=extra?' AND EXISTS(SELECT 1 FROM student_attempts WHERE id=? AND allow_extra_attempt=1)':grant?" AND EXISTS(SELECT 1 FROM audit_logs WHERE id=? AND action='student_retake_allowed')":''
  const insert=q(`INSERT INTO student_attempts(id,launch_id,student_name,student_class,variant,attempt_token,status,user_agent,is_duplicate_flag,device_name,device_token,last_heartbeat,created_at)
   SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM launches WHERE id=? AND status=? AND manual_approval IS ?)
   AND NOT EXISTS(SELECT 1 FROM student_attempts WHERE launch_id=? AND rowid>? AND status!='removed'
    AND (device_token IN (?,?) OR (student_name=? AND student_class=?)))${condition} RETURNING id`,
   attempt,id,name,cl,v,token,status,req.headers.get('User-Agent')||'',duplicate,'',device,now,now,id,l.status,l.manual_approval,id,seq,
   device,[...devices].at(-1),name,cl,...(extra?[old.id]:grant?[grant.id]:[]))
  const ops=[insert]
  if(extra)ops.push(q('UPDATE student_attempts SET allow_extra_attempt=0 WHERE id=? AND EXISTS(SELECT 1 FROM student_attempts WHERE id=?)',old.id,attempt))
  if(grant)ops.push(q("UPDATE audit_logs SET action='student_retake_used' WHERE id=? AND EXISTS(SELECT 1 FROM student_attempts WHERE id=?)",grant.id,attempt))
  if(!(await db.batch(ops))[0].results.length)continue
  await notify(id,'student_joined',{attempt_id:attempt,student_name:name,student_class:cl,variant:v,status,is_duplicate:duplicate})
  return send({id:attempt,attempt_token:token,status,student_name:name,student_class:cl,variant:v},device,id)
 }
 return fail(409,'Обновите страницу и повторите вход')
}

return {join}})()
const m_student=(()=>{
const {attemptView,results,submit}=m_attempt
const {join}=m_join
// Private staging handlers. The legacy content hash is only a change detector.
const {createHash,randomUUID}=lib_crypto
const {cents}=m_grade
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const fail=(n,detail)=>reply({detail},n)
const variant=(task,v)=>[v,'all','1,2'].includes(String(task.variant||'1'))
const sum=tasks=>cents(tasks.reduce((a,t)=>a+Number(t.max_score??1),0))
const instant=s=>s?Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(s)?s:s+'Z'):NaN
const colors=l=>({bg_color_v1:l.bg_color_v1||'#fce8e6',bg_color_v2:l.bg_color_v2||'#e6f4ea'})
async function check(db,id){
 const row=await db.prepare(`SELECT l.id,l.title,l.status,l.allowed_classes_json,l.duration_minutes,l.timezone,
 l.scheduled_start,l.scheduled_end,l.manual_approval,l.bg_color,l.bg_color_v1,l.bg_color_v2,l.snapshot_tasks_json,
 t.subject,t.grade_level,t.exam_type,t.instructions,t.class_letters_json
 FROM launches l JOIN tests t ON l.test_id=t.id WHERE l.id=?`).bind(id).first()
 if(!row)return fail(404,'Работа не найдена. Проверьте адрес ссылки.')
 const {snapshot_tasks_json,allowed_classes_json,...info}=row
 const tasks=JSON.parse(snapshot_tasks_json||'[]')
 for(const v of ['1','2']){
  const selected=tasks.filter(t=>variant(t,v))
  info['task_count_v'+v]=selected.length
  info['max_score_v'+v]=sum(selected)
  info['has_v'+v]=!!selected.length
 }
 return reply({...info,...colors(row),allowed_classes:JSON.parse(allowed_classes_json),class_letters:JSON.parse(row.class_letters_json||'[]'),
  task_count:tasks.length,total_max_score:sum(tasks),has_distinct_variants:info.has_v1&&info.has_v2})
}
async function student(request,db,notify=async()=>{},rooms){
 const url=new URL(request.url)
 const launch=/^\/api\/student\/check\/([^/]+)$/.exec(url.pathname)
 if(launch&&request.method==='GET')return check(db,launch[1])
 const entry=/^\/api\/student\/join\/([^/]+)$/.exec(url.pathname)
 if(entry&&request.method==='POST')return join(request,db,entry[1],notify)
 const action=/^\/api\/student\/(python\/run|stream|save|batch_save|heartbeat|tab-event|start|change-variant|attempt|submit|results)$/.exec(url.pathname)?.[1]
 if(!action)return fail(404,'Not Found')
 if(request.method!==(['stream','attempt','results'].includes(action)?'GET':'POST'))return fail(405,'Method Not Allowed')
 const token=request.headers.get('X-Attempt-Token')||request.headers.get('Cookie')?.match(/(?:^|;\s*)bagalau_student_token=([^;]+)/)?.[1]||url.searchParams.get('token')
 if(!token)return fail(401,'Сессия ученика не найдена. Пожалуйста, войдите в работу снова.')
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 if(action==='heartbeat'){
  const now=Date.now(),iso=new Date(now).toISOString().replace('Z','000+00:00')
  // A teacher can change admission or timing while the client is reconnecting.
  // Update presence and read the current view in one D1 transaction.
  const [,view]=await db.batch([
   q(`UPDATE student_attempts SET last_heartbeat=? WHERE attempt_token=? AND status!='removed'
      AND (last_heartbeat IS NULL OR julianday(last_heartbeat) IS NULL OR julianday(last_heartbeat)<julianday(?))`,iso,token,iso),
   q(`SELECT s.status,s.server_deadline,s.variant,l.status AS launch_status,l.duration_minutes,
      l.bg_color_v1,l.bg_color_v2,l.snapshot_tasks_json FROM student_attempts s JOIN launches l ON l.id=s.launch_id
      WHERE s.attempt_token=? AND s.status!='removed'`,token)
  ])
  const a=view.results[0]
  if(!a)return fail(401,'Сессия недействительна')
  const deadline=instant(a.server_deadline)
  const {bg_color_v1,bg_color_v2}=colors(a)
  const content_hash=createHash('md5').update([a.snapshot_tasks_json,a.duration_minutes,bg_color_v1,bg_color_v2].join(':')).digest('hex').slice(0,12)
  return reply({status:a.status,launch_status:a.launch_status,server_now:iso,server_deadline:a.server_deadline,
   remaining_seconds:Number.isFinite(deadline)?Math.max(0,Math.floor((deadline-now)/1000)):null,
   duration_minutes:a.duration_minutes,bg_color_v1,bg_color_v2,bg_color:a.variant==='2'?bg_color_v2:bg_color_v1,content_hash})
 }
 const a=await q(`SELECT s.id,s.student_name,s.student_class,s.started_at,s.submitted_at,s.confirmation_code,s.publish_results_override,s.launch_id,s.variant,s.status,s.server_deadline,s.extra_time_minutes,l.status AS launch_status,
 l.duration_minutes,l.allow_back_nav,l.show_all_at_once,l.publish_scores,l.publish_answers,l.publish_comments,l.shuffle_options,l.shuffle_questions,(SELECT quarter FROM tests WHERE id=l.test_id) AS quarter,l.bg_color_v1,l.bg_color_v2,l.snapshot_tasks_json FROM student_attempts s JOIN launches l ON l.id=s.launch_id
 WHERE s.attempt_token=? AND s.status!='removed'`,token).first()
 if(!a)return fail(401,'Сессия недействительна')
 const now=Date.now(),iso=new Date(now).toISOString().replace('Z','000+00:00'),deadline=instant(a.server_deadline)
 if(action==='stream')return rooms?rooms(a.launch_id).subscribe(a.id,{status:a.status,launch_status:a.launch_status,server_deadline:a.server_deadline},request.signal):fail(503,'Stream unavailable')
 if(action==='attempt')return attemptView(db,a,iso)
 if(action==='results')return results(db,a)
 if(action==='submit')return submit(db,a,token,await request.json().catch(()=>null),iso,deadline,notify)
 if(action==='start'){
  if(a.status==='in_progress')return reply({ok:true,status:'in_progress'})
  if(!['approved','in_waiting'].includes(a.status))return fail(403,'Вы пока не можете начать работу. Дождитесь разрешения учителя.')
  if(a.launch_status!=='active')return fail(403,'Учитель ещё не активировал проведение работы')
  const minutes=(a.duration_minutes||0)+(a.extra_time_minutes||0)
  const end=minutes>0?new Date(now+minutes*60000).toISOString():null
  const row=await q(`UPDATE student_attempts SET status='in_progress',started_at=?,server_deadline=?
    WHERE id=? AND attempt_token=? AND status IN ('approved','in_waiting') AND extra_time_minutes IS ?
    AND EXISTS(SELECT 1 FROM launches WHERE id=? AND status='active' AND duration_minutes IS ?) RETURNING started_at,server_deadline`,
    iso,end,a.id,token,a.extra_time_minutes,a.launch_id,a.duration_minutes).first()
  if(!row){
   const current=await q('SELECT status FROM student_attempts WHERE id=? AND attempt_token=?',a.id,token).first()
   if(current?.status==='in_progress')return reply({ok:true,status:'in_progress'})
   return fail(409,'Статус изменился')
  }
  await notify(a.launch_id,'student_started',{attempt_id:a.id,status:'in_progress'})
  return reply({ok:true,status:'in_progress',...row})
 }
 const body=await request.json().catch(()=>null)
 if(action==='python/run'){
  if(a.status!=='in_progress'||now>deadline)return fail(403,'Запуск доступен только во время выполнения работы')
  if(typeof body?.answer!=='string'||[...body.answer].length>12000)return fail(400,'Проверьте длину кода')
  const found=JSON.parse(a.snapshot_tasks_json).some(t=>t.id===body.task_id&&variant(t,a.variant||'1')&&t.question_type==='python_code')
  return found?reply({ok:true,engine:'python-studio'}):fail(404,'Задание не найдено')
 }
 if(action==='change-variant'){
  if(!body)return fail(422,'Invalid input')
  const v=String(body.variant)==='2'?'2':'1'
  const row=await q("UPDATE student_attempts SET variant=? WHERE id=? AND attempt_token=? AND status IN ('in_waiting','approved','waiting_approval') RETURNING variant",v,a.id,token).first()
  return row?reply({ok:true,variant:v}):fail(400,'Нельзя сменить вариант после начала выполнения работы')
 }
 if(action==='tab-event'){
  if(typeof body?.event!=='string')return fail(422,'Invalid input')
  const away=Number(body.event==='away')
  const event=await q(`UPDATE student_attempts SET last_heartbeat=?,is_away=?,tab_switches_count=COALESCE(tab_switches_count,0)+?
   WHERE id=? AND attempt_token=? AND status IN ('in_progress','approved','in_waiting') RETURNING tab_switches_count`,iso,away,away,a.id,token).first()
  if(!event)return reply({ok:true})
  const data={...event,is_away:!!away}
  await notify(a.launch_id,'student_tab_switch',{attempt_id:a.id,student_name:a.student_name,event:body.event,...data})
  return reply({ok:true,...data})
 }
 const batch=action==='batch_save'
 if(a.status!=='in_progress')return fail(403,batch?'Попытка не активна':'Сохранение невозможно: попытка не активна')
 if(now>deadline+10000)return fail(403,'Время на выполнение работы истекло')
 const items=batch?body?.answers:[body]
 if(!Array.isArray(items)||items.some(x=>typeof x?.task_id!=='string'||!Number.isSafeInteger(x.version)||!Object.hasOwn(x,'answer')))return fail(422,'Invalid input')
 const allowed=new Set(JSON.parse(a.snapshot_tasks_json).filter(t=>variant(t,a.variant||'1')).map(t=>String(t.id)))
 if(items.some(x=>!allowed.has(x.task_id)))return fail(400,'Задание не принадлежит варианту этой попытки')
 const stamp=iso.slice(0,-6)
 // Conditional UPSERT and version reads share a transaction. Never overwrite a newer answer.
 const guard="id=? AND attempt_token=? AND status='in_progress' AND variant IS ? AND server_deadline IS ? AND (server_deadline IS NULL OR julianday(server_deadline) IS NULL OR julianday('now')<=julianday(server_deadline)+10.0/86400)"
 const params=[a.id,token,a.variant,a.server_deadline]
 const writes=items.map(x=>q(`INSERT INTO student_answers(id,attempt_id,task_id,answer_json,version,updated_at)
  SELECT ?,id,?,?,1,? FROM student_attempts WHERE ${guard}
  ON CONFLICT(attempt_id,task_id) DO UPDATE SET answer_json=excluded.answer_json,updated_at=excluded.updated_at,version=student_answers.version+1
  WHERE student_answers.version<=? RETURNING version`,randomUUID(),x.task_id,JSON.stringify(x.answer),stamp,...params,x.version))
 const out=await db.batch([...writes,
  q('SELECT task_id,version FROM student_answers WHERE attempt_id=?',a.id),
  q('UPDATE student_attempts SET last_saved_at=? WHERE '+guard+(batch?'':' AND (SELECT updated_at FROM student_answers WHERE attempt_id=student_attempts.id AND task_id=?)=?')+' RETURNING id',stamp,...params,...(batch?[]:[items[0].task_id,stamp])),
  q('SELECT id FROM student_attempts WHERE '+guard,...params)])
 if(!out.at(-1).results.length)return fail(403,'Попытка уже завершена')
 const versions=new Map(out.at(-3).results.map(x=>[x.task_id,x.version]))
 if(batch)return reply({ok:true,saved_versions:Object.fromEntries(items.map(x=>[x.task_id,versions.get(x.task_id)]))})
 if(!out[0].results.length)return reply({ok:false,conflict:true,server_version:versions.get(items[0].task_id)})
 return reply({ok:true,version:out[0].results[0].version,saved_at:stamp})
}

return {student}})()
const m_teacher=(()=>{
const {randomBytes,randomUUID}=lib_crypto
const {cents}=m_grade
const reply=(d,status=200)=>Response.json(d,{status,headers:{'Cache-Control':'no-store'}})
const fail=(status,detail)=>reply({detail},status)
const norm=x=>x.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu,' ')
const utc=x=>Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(x)?x:x+'Z')
const tasks=(l,v)=>JSON.parse(l.snapshot_tasks_json||'[]').filter(t=>[v,'all','1,2'].includes(String(t.variant||'1')))
// principal must come from server-side authentication.
async function teacher(req,db,principal,rooms){
 if(!principal?.id)return fail(401,'Требуется вход')
 const m=/^\/api\/launches\/([^/]+)\/(stream|students)(?:\/([^/]+)(?:\/(action|results-visibility))?)?$/.exec(new URL(req.url).pathname)
 if(!m||m[2]==='stream'&&m[3])return fail(404,'Not Found')
 const [,lid,route,id,op]=m
 const removing=route==='students'&&id&&!op&&req.method==='DELETE'
 if(id&&!op&&!removing)return fail(405,'Method Not Allowed')
 if(!removing&&req.method!==(op==='action'?'POST':op?'PUT':'GET'))return fail(405,'Method Not Allowed')
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const launch=await q('SELECT * FROM launches WHERE id=? AND teacher_id=?',lid,principal.id).first()
 if(!launch)return fail(404,'Запуск не найден')
 const room=rooms(lid)
 if(route==='stream')return room.subscribe(null,{status:'connected'},req.signal)
 if(!op&&!removing){
  const rows=(await q(`SELECT s.*,count(CASE WHEN b.answer_json NOT IN ('""','null') THEN 1 END) answered_count,
   sum(coalesce(b.final_score,0)) total_score FROM student_attempts s LEFT JOIN student_answers b ON b.attempt_id=s.id
   WHERE s.launch_id=? AND s.status!='removed' AND coalesce(s.hidden_from_live,0)=0 GROUP BY s.id ORDER BY s.created_at DESC`,lid).all()).results
  const online=room.onlineIds?await room.onlineIds():null
  return reply(rows.map(({attempt_token,device_token,ip_address,user_agent,...a})=>{
   const variant=String(a.variant||'1'),n=tasks(launch,variant).length
   return {...a,variant,task_count:n,total_score:cents(a.total_score||0),is_away:!!a.is_away,
    is_online:(online?online.has(a.id):room.online(a.id))||!!(a.last_heartbeat&&Date.now()-utc(a.last_heartbeat)<=45000),
    progress_pct:n?Math.round(a.answered_count*1000/n)/10:0,
    launch_publish_scores:launch.publish_scores,launch_publish_answers:launch.publish_answers,launch_publish_comments:launch.publish_comments,
    results_published:!!(a.publish_results_override??(launch.publish_scores||launch.publish_answers||launch.publish_comments))}
  }))
 }
 const body=removing?{action:'remove'}:await req.json().catch(()=>null)
 if(!body)return fail(422,'Нет параметров')
 const a=await q('SELECT * FROM student_attempts WHERE id=? AND launch_id=?',id,lid).first()
 if(!a)return fail(404,'Попытка не найдена')
 const where=' WHERE id=? AND launch_id=? AND status=? AND server_deadline IS ? AND variant IS ? AND attempt_token=? AND EXISTS(SELECT 1 FROM launches WHERE id=? AND teacher_id=?) RETURNING id'
 const update=(sql,...args)=>q('UPDATE student_attempts SET '+sql+where,...args,id,lid,a.status,a.server_deadline,a.variant,a.attempt_token,lid,principal.id)
 const finished=['submitted','time_expired'].includes(a.status)
 if(op==='results-visibility'){
  if(!finished)return fail(400,'Результаты можно выдавать только после сдачи работы')
  if(typeof body.enabled!=='boolean')return fail(422,'enabled')
  if(!await update('publish_results_override=?',+body.enabled).first())return fail(409,'Обновите данные')
  await room.publish('student_results_visibility_changed',{attempt_id:id,enabled:body.enabled})
  return reply({ok:true,enabled:body.enabled})
 }
 const {action}=body,info={attempt_id:id,action},out={ok:true},now=new Date().toISOString()
 let change
 if(removing&&['true','1'].includes(new URL(req.url).searchParams.get('permanent'))){
  const result=await db.batch([q('DELETE FROM student_attempts'+where,id,lid,a.status,a.server_deadline,a.variant,a.attempt_token,lid,principal.id),
   q("INSERT INTO audit_logs(id,launch_id,action,details_json,created_at) SELECT ?,?,'student_retake_allowed',?,? WHERE changes()=1",randomUUID(),lid,JSON.stringify({attempt_id:id,identity:[norm(a.student_name),norm(a.student_class)]}),now),
   q('DELETE FROM logic_attempt_tasks WHERE attempt_id=? AND NOT EXISTS(SELECT 1 FROM student_attempts WHERE id=?)',id,id)])
  if(!result[0].results.length)return fail(409,'Обновите данные')
  await room.publish('student_removed',{attempt_id:id})
  await room.disconnect(id)
  return reply({ok:true})
 }
 if(a.status==='removed'||a.hidden_from_live)return fail(409,'Попытка скрыта')
 switch(action){
 case 'admit':case 'block':case 'unblock':{
  if(finished)return fail(409,'Работа уже сдана')
  const states={admit:'approved',block:'blocked',unblock:'in_progress'}
  if(action==='admit'&&!['approved','in_waiting','waiting_approval'].includes(a.status)||action==='unblock'&&a.status!=='blocked')return fail(409,'Статус изменился')
  change=update('status=?',states[action]);break
 }
 case 'set_variant':{
  if(!['approved','in_waiting','waiting_approval'].includes(a.status))return fail(400,'Смена варианта доступна до начала работы')
  const v=String(body.variant??(a.variant==='2'?'1':'2'))
  if(!['1','2'].includes(v)||!tasks(launch,v).length)return fail(400,'Вариант недоступен')
  info.variant=out.variant=v
  change=update('variant=?',v);break
 }
 case 'add_time':{
  const n=body.extra_minutes??5,t=utc(a.server_deadline)
  if(!Number.isSafeInteger(n)||n<=0||!Number.isFinite(+new Date(t+n*60000))||finished)return fail(400,'Проверьте срок работы')
  change=update('server_deadline=?,extra_time_minutes=coalesce(extra_time_minutes,0)+?',new Date(t+n*60000).toISOString(),n);break
 }
 case 'allow_extra_attempt':change=update('allow_extra_attempt=1');break
 case 'reset_session':
  out.new_token=randomBytes(32).toString('base64url')
  out.recovery_url='/exam/'+encodeURIComponent(lid)+'?recovery_token='+out.new_token
  change=update('attempt_token=?',out.new_token);break
 case 'remove':{
  const answered="EXISTS(SELECT 1 FROM student_answers WHERE attempt_id=student_attempts.id AND answer_json NOT IN ('','null'))"
  change=update('hidden_from_live=1,server_deadline=NULL'+(finished||a.submitted_at?'':`,status=CASE WHEN ${answered} THEN 'time_expired' ELSE 'removed' END,submitted_at=CASE WHEN ${answered} THEN ? ELSE NULL END`),...(finished||a.submitted_at?[]:[now]))
  break
 }
 default:return fail(422,'Неизвестное действие')
 }
 const audit=(kind,data)=>q('INSERT INTO audit_logs(id,launch_id,action,details_json,created_at) SELECT ?,?,?,?,? WHERE changes()=1',randomUUID(),lid,kind,JSON.stringify(data),now)
 const ops=[change,audit('student_action',{...info,extra_minutes:action==='add_time'?body.extra_minutes??5:null})]
 if(action==='remove')ops.push(audit('student_retake_allowed',{attempt_id:id,identity:[norm(a.student_name),norm(a.student_class)]}))
 const [result]=await db.batch(ops)
 if(!result.results.length)return fail(409,'Обновите данные')
 if(removing)await room.publish('student_removed',{attempt_id:id})
 else if(action!=='reset_session')await room.publish('student_action_applied',info)
 if(action==="reset_session"||action==="remove")await room.disconnect(id)
 return reply(out)
}

return {teacher}})()
const m_backend=(()=>{

const {content,lessonPage}=m_content
const {ksp,processJob}=m_ksp
const {backup}=m_backup
const {distributedRooms}=m_rooms

const {grade}=m_grade
const {expireNext}=m_finalize
const {teacherAuth,principal}=m_teacher_auth
const {author}=m_author
const {launches}=m_launches
// Development only. Not referenced by the deployed health check.
// Accept local fixtures only. Never bind this entry to production or staging data.
const {cabinet,session}=m_cabinet
const {student}=m_student
const {teacher}=m_teacher
const {localRooms}=m_live
const local=localRooms()
const hub=env=>env.ROOMS?distributedRooms(env.ROOMS):local
const entry={
 async queue(batch,env){
  if(env.LOCAL_FIXTURES!=='yes'||!env.KSP_PROVIDER)throw Error('Missing KSP provider')
  for(const item of batch.messages)await processJob(env.CABINET,item.body.id,env.KSP_PROVIDER)
 },
 async scheduled(event,env){
  if(env.LOCAL_FIXTURES==='yes')return expireNext(env.GENERATOR,hub(env))
 },
 async fetch(req,env){
  const u=new URL(req.url),rooms=hub(env)
  if(env.LOCAL_FIXTURES!=='yes'||!['localhost','127.0.0.1'].includes(u.hostname))return new Response(null,{status:404})
  if(req.headers.has('origin')&&req.headers.get('origin')!==u.origin)return new Response(null,{status:403})
  if(u.pathname==='/api/ksp'||u.pathname.startsWith('/api/ksp/'))return ksp(req,env.CABINET,await session(req,env.CABINET),env.catalog,env.KSP_QUEUE)
  if(u.pathname.startsWith('/static/uploads/'))return content(req,env,null)
  if(['/api/upload/image','/api/site/create_lesson','/api/site/delete_lesson'].includes(u.pathname))
   return content(req,env,await (env.authenticateTeacher?env.authenticateTeacher(req):principal(req,env.GENERATOR)))
  if(u.pathname.endsWith('.html')&&req.method==='GET'&&env.GENERATED_LESSONS==='yes')return lessonPage(req,env.GENERATOR)
  if(u.pathname==='/api/lesson-catalog'&&req.method==='GET')return Response.json(env.PUBLIC_CATALOG??{})
  if(['/api/teacher/login','/api/teacher/logout','/api/teacher/me'].includes(u.pathname))return teacherAuth(req,env.GENERATOR)
  if(u.pathname.startsWith('/api/backup/'))return backup(req,env,await (env.authenticateTeacher?env.authenticateTeacher(req):principal(req,env.GENERATOR)))
  if(u.pathname==='/api/teacher/python/check'&&req.method==='POST'){
   const user=await (env.authenticateTeacher?env.authenticateTeacher(req):principal(req,env.GENERATOR))
   if(!user?.id)return Response.json({detail:'Требуется вход'},{status:401})
   const body=await req.json().catch(()=>null),t=body?.task
   if(t?.question_type!=='python_code'||typeof body.code!=='string'||!Number.isFinite(t.max_score??1)||(t.max_score??1)<0)return Response.json({detail:'Проверьте задание Python'},{status:400})
   const [score,is_graded]=grade('python_code',body.code,t.answer_key,t.max_score??1)
   return Response.json({score,is_graded},{headers:{'Cache-Control':'no-store'}})
  }
  if(u.pathname.startsWith('/api/student/'))return student(req,env.GENERATOR,env.notify||((id,event,data)=>rooms(id).publish(event,data)),rooms)
  if(/^\/api\/(tests|tasks|launches)(\/|$)/.test(u.pathname)){
   const handler=!u.pathname.startsWith('/api/launches')?author:/^\/api\/launches\/[^/]+\/(stream|students)(\/|$)/.test(u.pathname)?teacher:launches
   return handler(req,env.GENERATOR,await (env.authenticateTeacher?env.authenticateTeacher(req):principal(req,env.GENERATOR)),rooms)
  }
  if(u.pathname==='/api/health')return Response.json({ok:true})
  return cabinet(req,env.CABINET,env.catalog,env.sendReset,env.PASSWORDS)
 }
}

return {default:entry}})()
const m_retry=(()=>{
// For an idempotent submit with the same token, or read-only requests only.
// Never retry interactive checks, login, registration or a versioned write.
function retryDelay(value,now,attempt,random=Math.random){
 const n=value?.trim()
 const ms=n&&/^\d+$/.test(n)?Number(n)*1000:n?Date.parse(n)-now:0
 const floor=Number.isFinite(ms)?Math.max(0,ms):0
 return Math.max(floor,1000*2**attempt)+Math.floor(random()*750)
}
async function withBackoff(send,{wait=ms=>new Promise(r=>setTimeout(r,ms)),maxWait=30000,signal,onLimit=()=>{}}={}){
 let budget=maxWait
 for(let n=0;;n++){
  signal?.throwIfAborted()
  const response=await send()
  if(response.status!==429)return response
  const delay=retryDelay(response.headers.get('retry-after'),Date.now(),n)
  const challenge=response.headers.get('cf-mitigated')==='challenge'||/text\/html/i.test(response.headers.get('content-type')||'')
  const retry=!challenge&&delay<=budget&&n<3
  onLimit({delay,retry,challenge})
  if(!retry)return response
  await response.body?.cancel()
  budget-=delay
  await wait(delay)
 }
}
async function submitAttempt(url,token,answers,options={}){
 const body=JSON.stringify({answers})
 const endpoint=new URL(url)
 if(endpoint.protocol!=='https:'||!endpoint.pathname.endsWith('/api/student/submit')||!token)throw Error('Invalid submission endpoint')
 return withBackoff(()=>fetch(endpoint,{method:'POST',redirect:'error',signal:options.signal,headers:{'Content-Type':'application/json','X-Attempt-Token':token},body}),options)
}

return {retryDelay,withBackoff,submitAttempt}})()
const schemas=[["CREATE TABLE IF NOT EXISTS teachers ( id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, full_name TEXT NOT NULL, created_at TEXT NOT NULL )", "CREATE TABLE IF NOT EXISTS tests ( id TEXT PRIMARY KEY, teacher_id TEXT NOT NULL, title TEXT NOT NULL, exam_type TEXT NOT NULL, subject TEXT NOT NULL, grade_level TEXT NOT NULL, quarter INTEGER NOT NULL, section TEXT, instructions TEXT, learning_objectives TEXT, assessment_criteria TEXT, is_archived INTEGER DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, class_letters_json TEXT, variant TEXT DEFAULT '1', bg_color TEXT DEFAULT '#f8fafc', bg_color_v1 TEXT DEFAULT '#fce8e6', bg_color_v2 TEXT DEFAULT '#e6f4ea', has_variants INTEGER DEFAULT 1, shuffle_options INTEGER DEFAULT 0, duration_minutes INTEGER DEFAULT 45, FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE )", "CREATE TABLE IF NOT EXISTS tasks ( id TEXT PRIMARY KEY, test_id TEXT NOT NULL, order_index INTEGER NOT NULL, question_text TEXT NOT NULL, question_type TEXT NOT NULL, options_json TEXT, max_score REAL NOT NULL DEFAULT 1.0, descriptor TEXT, check_method TEXT DEFAULT 'exact', tolerance REAL DEFAULT 0.0, answer_key_json TEXT, comment_explanation TEXT, image_url TEXT, created_at TEXT NOT NULL, image_size TEXT DEFAULT '100%', image_align TEXT DEFAULT 'center', categories_json TEXT, variant TEXT DEFAULT '1', FOREIGN KEY (test_id) REFERENCES tests(id) ON DELETE CASCADE )", "CREATE TABLE IF NOT EXISTS launches ( id TEXT PRIMARY KEY, test_id TEXT NOT NULL, teacher_id TEXT NOT NULL, title TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', allowed_classes_json TEXT NOT NULL, manual_approval INTEGER DEFAULT 0, duration_minutes INTEGER DEFAULT 45, scheduled_start TEXT, scheduled_end TEXT, timezone TEXT DEFAULT 'Asia/Qyzylorda', shuffle_questions INTEGER DEFAULT 0, shuffle_options INTEGER DEFAULT 0, allow_back_nav INTEGER DEFAULT 1, show_all_at_once INTEGER DEFAULT 1, publish_scores INTEGER DEFAULT 0, publish_answers INTEGER DEFAULT 0, publish_comments INTEGER DEFAULT 0, snapshot_tasks_json TEXT NOT NULL, created_at TEXT NOT NULL, started_at TEXT, finished_at TEXT, bg_color TEXT DEFAULT '#f8fafc', bg_color_v1 TEXT DEFAULT '#fce8e6', bg_color_v2 TEXT DEFAULT '#e6f4ea', is_archived INTEGER DEFAULT 0, FOREIGN KEY (test_id) REFERENCES tests(id), FOREIGN KEY (teacher_id) REFERENCES teachers(id) )", "CREATE TABLE IF NOT EXISTS student_attempts ( id TEXT PRIMARY KEY, launch_id TEXT NOT NULL, student_name TEXT NOT NULL, student_class TEXT NOT NULL, attempt_token TEXT UNIQUE NOT NULL, status TEXT NOT NULL DEFAULT 'in_waiting', started_at TEXT, submitted_at TEXT, server_deadline TEXT, extra_time_minutes INTEGER DEFAULT 0, allow_extra_attempt INTEGER DEFAULT 0, ip_address TEXT, user_agent TEXT, is_duplicate_flag INTEGER DEFAULT 0, last_heartbeat TEXT, last_saved_at TEXT, confirmation_code TEXT, created_at TEXT NOT NULL, device_name TEXT, variant TEXT DEFAULT '1', publish_results_override INTEGER DEFAULT NULL, hidden_from_live INTEGER DEFAULT 0, tab_switches_count INTEGER DEFAULT 0, is_away INTEGER DEFAULT 0, device_token TEXT, FOREIGN KEY (launch_id) REFERENCES launches(id) ON DELETE CASCADE )", "CREATE TABLE IF NOT EXISTS student_answers ( id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL, task_id TEXT NOT NULL, answer_json TEXT, version INTEGER DEFAULT 1, auto_score REAL, manual_score REAL, final_score REAL, teacher_comment TEXT, is_graded INTEGER DEFAULT 0, updated_at TEXT NOT NULL, FOREIGN KEY (attempt_id) REFERENCES student_attempts(id) ON DELETE CASCADE, UNIQUE(attempt_id, task_id) )", "CREATE TABLE IF NOT EXISTS legacy_unlinked_answers( id TEXT, attempt_id TEXT, task_id TEXT, answer_json TEXT, version INT, auto_score REAL, manual_score REAL, final_score REAL, teacher_comment TEXT, is_graded INT, updated_at TEXT )", "CREATE TABLE IF NOT EXISTS audit_logs ( id TEXT PRIMARY KEY, launch_id TEXT, action TEXT NOT NULL, details_json TEXT, created_at TEXT NOT NULL )", "CREATE TABLE IF NOT EXISTS class_rosters ( id TEXT PRIMARY KEY, teacher_id TEXT NOT NULL, class_name TEXT NOT NULL, student_name TEXT NOT NULL, created_at TEXT NOT NULL, FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE )", "CREATE TABLE IF NOT EXISTS launches_registry ( launch_id TEXT PRIMARY KEY, db_path TEXT NOT NULL, teacher_id TEXT, created_at TEXT NOT NULL )", "CREATE TABLE IF NOT EXISTS assessment_material_backups (id TEXT PRIMARY KEY, test_id TEXT NOT NULL, tasks_json TEXT NOT NULL, created_at TEXT NOT NULL)", "CREATE TABLE IF NOT EXISTS assessment_material_copies (source_test_id TEXT PRIMARY KEY, target_test_id TEXT NOT NULL, created_at TEXT NOT NULL)", "CREATE TABLE IF NOT EXISTS logic_attempt_tasks (attempt_id TEXT PRIMARY KEY, tasks_json TEXT NOT NULL)", "CREATE TABLE IF NOT EXISTS logic_material_versions (test_id TEXT PRIMARY KEY, version INTEGER NOT NULL)", "CREATE TABLE IF NOT EXISTS authored_material_imports (name TEXT NOT NULL, teacher_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (name, teacher_id))", "CREATE TABLE IF NOT EXISTS logic_score_audit ( version TEXT NOT NULL, answer_id TEXT NOT NULL, attempt_id TEXT NOT NULL, old_row_json TEXT NOT NULL, new_auto_score REAL NOT NULL, changed_at TEXT NOT NULL, PRIMARY KEY(version, answer_id))", "CREATE INDEX IF NOT EXISTS idx_tasks_test_id ON tasks(test_id)", "CREATE INDEX IF NOT EXISTS idx_launches_teacher_id ON launches(teacher_id)", "CREATE INDEX IF NOT EXISTS idx_launches_status ON launches(status)", "CREATE INDEX IF NOT EXISTS idx_attempts_launch_id ON student_attempts(launch_id)", "CREATE INDEX IF NOT EXISTS idx_attempts_token ON student_attempts(attempt_token)", "CREATE INDEX IF NOT EXISTS idx_answers_attempt_id ON student_answers(attempt_id)", "CREATE INDEX IF NOT EXISTS idx_rosters_teacher_class ON class_rosters(teacher_id, class_name)", "CREATE INDEX IF NOT EXISTS idx_attempts_status_deadline ON student_attempts(status, server_deadline)", "CREATE INDEX IF NOT EXISTS idx_tests_teacher ON tests(teacher_id, is_archived)", "CREATE INDEX IF NOT EXISTS idx_attempts_device_token ON student_attempts(launch_id, device_token)"], ["CREATE TABLE IF NOT EXISTS teacher_sessions (\n token_hash TEXT PRIMARY KEY,\n teacher_id TEXT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,\n expires_at INTEGER NOT NULL\n)", "CREATE INDEX IF NOT EXISTS teacher_sessions_expiry ON teacher_sessions(expires_at)"], ["CREATE TABLE IF NOT EXISTS generated_lessons (\n path TEXT PRIMARY KEY, teacher_id TEXT NOT NULL, launch_id TEXT NOT NULL,\n title TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP,\n FOREIGN KEY (launch_id) REFERENCES launches(id) ON DELETE CASCADE\n)"], ["CREATE TABLE IF NOT EXISTS users ( id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, display_name TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP , first_name TEXT NOT NULL DEFAULT '', last_name TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT 'user', class_name TEXT NOT NULL DEFAULT '', student_login TEXT)", "CREATE TABLE IF NOT EXISTS sessions ( token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL , last_seen INTEGER NOT NULL DEFAULT 0)", "CREATE TABLE IF NOT EXISTS materials_folders ( id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, description TEXT DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP )", "CREATE TABLE IF NOT EXISTS materials ( id TEXT PRIMARY KEY, title TEXT NOT NULL, media_type TEXT NOT NULL DEFAULT 'image', folder_name TEXT NOT NULL DEFAULT '\u041e\u0431\u0449\u0438\u0435', file_name TEXT, file_path TEXT, file_size INTEGER DEFAULT 0, mime_type TEXT DEFAULT '', source_url TEXT DEFAULT '', youtube_id TEXT DEFAULT '', youtube_thumbnail TEXT DEFAULT '', google_drive_id TEXT DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP )", "CREATE TABLE IF NOT EXISTS lesson_visibility ( relative_path TEXT PRIMARY KEY, is_visible INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP )", "CREATE TABLE IF NOT EXISTS password_resets ( id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL COLLATE NOCASE, code_hash TEXT NOT NULL, attempts_left INTEGER NOT NULL DEFAULT 5, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')) )", "CREATE TABLE IF NOT EXISTS python_task_progress ( user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, lesson_id INTEGER NOT NULL, task_id TEXT NOT NULL, code TEXT NOT NULL DEFAULT '', done INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL, PRIMARY KEY (user_id, lesson_id, task_id) )", "CREATE TABLE IF NOT EXISTS python_studio_projects ( user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, project_id TEXT NOT NULL, payload TEXT NOT NULL, version INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(user_id, project_id))", "CREATE TABLE IF NOT EXISTS python_studio_history ( user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, project_id TEXT NOT NULL, day TEXT NOT NULL, payload TEXT NOT NULL, saved_at TEXT NOT NULL, PRIMARY KEY(user_id, project_id, day))", "CREATE TABLE IF NOT EXISTS lesson_sor_embeds ( relative_path TEXT PRIMARY KEY, launch_id TEXT NOT NULL, exam_url TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP )", "CREATE TABLE IF NOT EXISTS provisioned_accounts ( user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE )", "CREATE TABLE IF NOT EXISTS cabinet_assignments ( grade TEXT NOT NULL, letter TEXT NOT NULL, path TEXT NOT NULL, changed INTEGER NOT NULL, PRIMARY KEY(grade,letter) )", "CREATE TABLE IF NOT EXISTS cabinet_week ( id TEXT PRIMARY KEY, weekday INTEGER NOT NULL, period INTEGER NOT NULL, start_min INTEGER NOT NULL, grade TEXT NOT NULL, letter TEXT NOT NULL, revision TEXT NOT NULL, UNIQUE(weekday,period) )", "CREATE TABLE IF NOT EXISTS cabinet_migrations (name TEXT PRIMARY KEY)", "CREATE UNIQUE INDEX IF NOT EXISTS users_student_login ON users(student_login)"], ["CREATE TABLE IF NOT EXISTS ksp_jobs (\n lesson TEXT PRIMARY KEY, id TEXT UNIQUE NOT NULL, status TEXT NOT NULL,\n message TEXT NOT NULL, document TEXT, previous_document TEXT,\n updated_at INTEGER NOT NULL DEFAULT (unixepoch())\n)", "CREATE TABLE IF NOT EXISTS ksp_plans (\n id TEXT PRIMARY KEY, lesson TEXT NOT NULL, body TEXT NOT NULL,\n created_at INTEGER NOT NULL DEFAULT (unixepoch())\n)", "CREATE TABLE IF NOT EXISTS ksp_exports (\n plan_id TEXT PRIMARY KEY, state TEXT NOT NULL, document TEXT,\n updated_at INTEGER NOT NULL DEFAULT (unixepoch())\n)", "CREATE INDEX IF NOT EXISTS ksp_exports_document ON ksp_exports(document,state)"]]
// Closed dashboard preview. All routes are fixed scenarios, no arbitrary SQL or proxy.
const backend=m_backend.default
const mark='alasster-v3'
const sha=s=>lib_crypto.createHash('sha256').update(s).digest('hex')
const send=(obj,status=200)=>Response.json(obj,{status,headers:{'X-Fixture-Worker':mark,'Cache-Control':'no-store'}})
async function ui(withBackoff,retryDelay){
 const show=x=>document.querySelector('pre').textContent=JSON.stringify(x,null,2)
 const wait=ms=>new Promise(r=>setTimeout(r,ms))
 const log={};let paused=0
 async function post(action,id,i,token){
  const launch=()=>fetch('/'+action,{method:'POST',headers:{'X-Test':'alasster-v3'},body:JSON.stringify({id,i,token})})
  const resp=action==='submit'?await withBackoff(launch,{onLimit:e=>{log.limits=(log.limits||0)+1}}):await launch()
  const marked=resp.headers.get('X-Fixture-Worker')==='alasster-v3'
  const key=action+' '+resp.status+' '+(marked?'worker':'external')
  log[key]=(log[key]||0)+1
  if(!marked||!resp.ok){
   const detail=marked?(await resp.json()).error:[resp.headers.get('content-type'),(await resp.text()).match(/<title>[^<]{0,115}|Error [0-9]{3,5}|Worker exceeded resource limits|CPU time limit exceeded/gi)?.join(' ')].join(' ')
   const retry=resp.headers.get('retry-after')
   if(resp.status===429)paused=Date.now()+Math.max(60000,Number(retry||0)*1000)
   throw Error([key,detail,retry,resp.headers.get('cf-mitigated')].join(' '))
  }
  return resp.json()
 }
 const buttons=document.querySelectorAll('button')
 for(const b of buttons)b.onclick=async()=>{
  buttons.forEach(x=>x.disabled=true)
  for(const k in log)delete log[k]
  const id=crypto.randomUUID(),n=parseInt(b.textContent,10),limit=b.textContent.endsWith('burst')?90:12
  try{
   if(Date.now()<paused)throw Error('Cooling down')
   paused=0
   if(b.textContent==='cabinet x4'){
    const start=performance.now()
    const results=await Promise.allSettled(Array.from({length:4},()=>post('cabinet',crypto.randomUUID())))
    const ok=results.filter(x=>x.value?.project===1&&x.value?.draft===1&&x.value?.session===true&&x.value?.revoked===true).length
    show({ok,ms:Math.round(performance.now()-start),log,error:results.find(x=>x.reason)?.reason.message})
    return
   }
   if(!n){show(await post(b.textContent,id));return}
   const {launch}=await post('prepare',id)
   const start=performance.now(),times=[],errors=[]
   let cur=0,finished=0
   const worker=async()=>{
    while(cur<n&&!paused){
     const i=cur++,s=performance.now()
     try{
      const {token}=await post('join',launch,i)
      await post('start',launch,i,token)
      await post('heartbeat',launch,i,token)
      await post('save',launch,i,token)
      await post('submit',launch,i,token)
      times.push(Math.round(performance.now()-s))
     }catch(e){errors.push(String(e))}
     finished++
     show({n,finished,log,error:errors[0]})
    }
   }
   await Promise.all(Array.from({length:Math.min(limit,n)},worker))
   times.sort((a,b)=>a-b)
   const out={n,limit,finished,ok:times.length,ms:Math.round(performance.now()-start),p95:times[Math.ceil(.95*times.length)-1],log,error:errors[0]}
   show(out)
   if(!paused)show({...out,db:await post('verify',launch)})
  }catch(e){show({log,error:String(e)})}
  finally{buttons.forEach(x=>x.disabled=false)}
 }
}
const html='<button>schema</button><button>functional</button><button>events</button><button>cabinet</button><button>cabinet x4</button><button>1</button><button>30</button><button>90</button><button>90 burst</button><pre>Ready v5</pre><script>('+ui.toString()+')('+m_retry.withBackoff.toString().replace('retryDelay(', '('+m_retry.retryDelay.toString()+')(')+','+m_retry.retryDelay.toString()+')</script>'
export const PasswordRoom=m_password_room.PasswordRoom
export const LaunchRoom=m_rooms.LaunchRoom
export default {async fetch(r,bindings){
 const db=bindings.LOADTEST,action=new URL(r.url).pathname.slice(1)
 if(!db||bindings.CABINET||bindings.GENERATOR)return send({error:'binding'},403)
 if(!action)return new Response(html,{headers:{'Content-Type':'text/html;charset=utf-8'}})
 if(r.method!=='POST'||r.headers.get('X-Test')!==mark)return send({error:'denied'},403)
 let stage=action
 try{
  const {id,i,token}=await r.json()
  if(!/^[0-9a-f-]{36}$/.test(id))return send({error:'id'},400)
  if(action==='schema'){
   for(const batch of schemas)await db.batch(batch.map(sql=>db.prepare(sql)))
   await db.prepare(m_storage.schema).run()
   return send({ready:true})
  }
  const env={PASSWORDS:bindings.PASSWORDS,ROOMS:bindings.ROOMS,LOCAL_FIXTURES:'yes',GENERATOR:db,CABINET:db,catalog:[],GENERATED_LESSONS:'yes'}
  const headers={}
  const call=async(path,data,method=data?'POST':'GET',binary=false)=>{
   stage=path.replace(/[a-f0-9-]{36}/g,'id')
   const response=await backend.fetch(new Request('https://localhost/api/'+path,{method,headers,body:JSON.stringify(data)}),env)
   if(!response.ok)throw Error('http '+response.status)
   if(binary)return response
   return response.json()
  }
  if(action==='events'){
   if(!bindings.ROOMS)return send({error:'Missing private ROOMS binding'},503)
   const a=m_rooms.distributedRooms(bindings.ROOMS)(id)
   const b=m_rooms.distributedRooms(bindings.ROOMS)(id)
   const streams=[]
   let timer
   const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('event timeout')),8000)})
   const check=async(reader,needle)=>{
    const value=await Promise.race([reader.read(),timeout])
    if(value.done||!new TextDecoder().decode(value.value).includes(needle))throw Error('Incorrect event delivery')
   }
   try{
    for(const peer of [null,'first','second']){
     const stream=await a.subscribe(peer,{status:'connected'})
     const reader=stream.body.getReader()
     streams.push(reader)
     await check(reader,'connected')
    }
    if((await b.onlineIds()).size!==2)throw Error('Peer count')
    await b.publish('student_action_applied',{attempt_id:'first',action:'admit'})
    await check(streams[0],'admit')
    await check(streams[1],'admit')
    await b.publish('launch_status_changed',{status:'active'})
    for(const reader of streams)await check(reader,'launch_status_changed')
    await b.close()
    if((await b.onlineIds()).size!==0)throw Error('Cleanup')
    return send({teacher:true,students:2,privateDelivery:true,cleanup:true})
   }finally{
    clearTimeout(timer)
    await Promise.allSettled(streams.map(r=>r.cancel()))
   }
  }
  if(action==='cabinet'){
   if(!bindings.PASSWORDS)return send({error:'Missing private PASSWORDS binding'},503)
   const email=id+'@example.invalid',password=crypto.randomUUID()
   await call('register',{email,password,first_name:'Demo',last_name:'Test'})
   const login=await call('login',{username:email,password},'POST',true)
   headers.Cookie=login.headers.get('set-cookie').split(';')[0]
   const {id:user_id}=await call('me')
   const draft=await call('python-progress/1/task-001',{user_id,code:'print(1)',version:0},'PATCH')
   const studio=await call('python-studio/'+id,{user_id,version:0,project:{name:'Demo',code:'print(1)'}},'PUT')
   await call('class-week')
   await call('site-overview')
   await call('logout',{},'POST',true)
   const revoked=await backend.fetch(new Request('https://localhost/api/me',{headers}),env)
   if(revoked.status!==401)throw Error('logout')
   return send({draft:draft.task.version,project:studio.project.version,session:true,revoked:true})
  }
  const q=(sql,...args)=>db.prepare(sql).bind(...args)
  const teacher='fixture-v3'
  if(action==='prepare'||action==='functional'){
   const key=crypto.randomUUID()
   await db.batch([q("INSERT OR IGNORE INTO teachers VALUES(?,?,'disabled','Fixture','now')",teacher,teacher),
    q('INSERT INTO teacher_sessions VALUES(?,?,unixepoch()+900)',sha(key),teacher)])
   headers.Authorization='Bearer '+key
   await call('teacher/me')
   const test=await call('tests',{title:'Demo '+id,exam_type:'СОР',grade_level:'9',quarter:2,subject:'CS'})
   const task=await call('tests/'+test.id+'/tasks',{question_type:'single_choice',question_text:'Demo',answer_key:'A',max_score:1})
   const {launch_id:launch}=await call('launches',{test_id:test.id,allowed_classes:[]})
   const path='launches/'+launch
   await call(path+'/status',{status:'active'},'PUT')
   if(action==='prepare'){await call('teacher/logout',{});return send({launch})}
   const check=await call('teacher/python/check',{task:{question_type:'python_code',answer_key:{algorithm:'bubble'},max_score:4},code:'for i in range(len(a)-1):\n    pass'})
   headers['X-Device-Token']=crypto.randomUUID()
   const a=await call('student/join/'+launch,{student_name:'Demo',student_class:'9 А',variant:'1'})
   headers['X-Attempt-Token']=a.attempt_token
   await call('student/start',{})
   await call('student/attempt')
   await call('student/heartbeat',{})
   await call('student/batch_save',{answers:[{task_id:task.id,answer:'A',version:0}]})
   const closed=await call(path+'/status',{status:'finished'},'PUT')
   const grading=await call(path+'/grading')
   const file=await call(path+'/export.xlsx',undefined,'GET',true)
   await call('teacher/logout',{})
   return send({closed,score:grading.attempts[0].total_score,python:check,excel:(await file.arrayBuffer()).byteLength})
  }
  const l=await q("SELECT snapshot_tasks_json FROM launches WHERE id=? AND teacher_id=?",id,teacher).first()
  if(!l)return send({error:'fixture'},404)
  if(action==='verify'){
   const row=await q(`SELECT count(distinct a.id) joined,count(distinct a.confirmation_code) receipts,sum(a.status='submitted') submitted,
    sum(b.answer_json='"A"' AND b.final_score=1) correct,count(a.ip_address) ips FROM student_attempts a LEFT JOIN student_answers b ON a.id=b.attempt_id WHERE a.launch_id=?`,id).first()
   return send(row)
  }
  if(!Number.isInteger(i)||i<0||i>89)return send({error:'index'},400)
  headers['X-Device-Token']=id+'-'+i
  if(action==='join'){
   const a=await call('student/join/'+id,{student_name:'Demo '+i,student_class:'9 А',variant:'1'})
   return send({token:a.attempt_token})
  }
  headers['X-Attempt-Token']=token
  if(action==='start')await call('student/start',{})
  else if(action==='heartbeat'){
   const pulse=await call('student/heartbeat',{})
   if(pulse.status!=='in_progress'||pulse.launch_status!=='active')throw Error('admission')
  }else if(action==='save'){
   const saved=await call('student/save',{task_id:JSON.parse(l.snapshot_tasks_json)[0].id,answer:'A',version:0})
   if(saved.version!==1)throw Error('version')
  }else if(action==='submit'){
   const done=await call('student/submit',{})
   if(!done.confirmation_code||done.total_score!==1)throw Error('score')
  }else return send({error:'route'},404)
  return send({ok:true})
 }catch(e){return send({error:stage+' '+String(e.message).slice(0,110)},500)}
}}
