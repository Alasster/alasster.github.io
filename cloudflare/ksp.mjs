import {planPage} from './ksp-page.mjs'
import {randomUUID} from 'node:crypto'
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const fail=(status,detail)=>reply({detail},status)
const docs='https://docs.google.com/document/d/'
function view({id,status,message,document}){
 const out={id,status,message}
 if(status==='ready'&&document){
  out.url='/api/ksp/'+id+'/document'
  out.view_url='/api/ksp/'+id+'/google-docs'
  if(document.startsWith('d1:')){
   out.storage='d1'
   out.view_url='/api/ksp/'+id+'/view'
  }else{
   out.storage='drive'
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
  const {results}=await q('SELECT * FROM ksp_jobs').all()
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
 const job=await q("SELECT document FROM ksp_jobs WHERE id=? AND status='ready'",m[1]).first()
 if(!job?.document)return fail(404,'Документ недоступен')
 if(job.document.startsWith('d1:')){
  const row=await q('SELECT body FROM ksp_plans WHERE id=?',job.document.slice(3)).first()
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
  if(provider.save){
   try{
    const doc=await provider.save(plan,id,job.lesson)
    if(typeof doc==='string'&&/^[-\w]+$/.test(doc))
     await db.prepare("UPDATE ksp_jobs SET document=?,message='КСП сохранён в Google Диске',updated_at=unixepoch() WHERE id=? AND document=?").bind(doc,id,file).run()
   }catch{
    await db.prepare("UPDATE ksp_jobs SET message='КСП сохранён в кабинете. Google Диск недоступен' WHERE id=? AND document=?").bind(id,file).run()
   }
  }
  return true
 }catch{await failed(db,id);return false}
}
