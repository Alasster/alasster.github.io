import {planPage} from './ksp-page.mjs'
import {randomUUID} from 'node:crypto'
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
export async function ksp(req,db,user,catalog,queue){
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
export async function processJob(db,id,provider){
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
export async function exportStoredPlan(db,id,upload){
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
export async function reconcileStoredPlan(db,id,upload){
 if(typeof upload?.find!=='function')return false
 const pending=await db.prepare(`SELECT plan_id FROM ksp_exports WHERE plan_id=? AND
  (state='unconfirmed' OR (state='sending' AND updated_at<unixepoch()-180))`).bind(id).first()
 if(!pending)return false
 try{
  const doc=await upload.find(id)
  return typeof doc==='string'&&/^[-\w]+$/.test(doc)&&await confirmExport(db,id,doc)
 }catch{return false}
}
