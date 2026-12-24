// Editor preview only. Never deploy. Reads the single synthetic lesson plan already in LOADTEST.
// No access to real accounts, provider keys, queue binding or external services.
const key='10 ОГН/CF-тест/1 урок.html'
const catalog=[{groups:[{lessons:[{file_path:key}]}]}]
const status=async db=>db.prepare("SELECT id,status,document FROM ksp_jobs WHERE lesson=?").bind(key).first()
const read=async(db,id,role='teacher',op='view')=>m_ksp.ksp(new Request('https://localhost/api/ksp/'+id+'/'+op),db,{role},catalog)
const verify=async db=>{
 const row=await db.prepare("SELECT value FROM preview_services WHERE action='/plan'").first()
 if(!row)throw Error('No fixture')
 const plan=JSON.parse(row.value)
 if(plan.header?.teacher!=='Тестовый педагог'||plan.header?.school!=='Тестовая школа'||plan.stages?.length!==5)throw Error('Not the expected fixture')
 for(const sql of schema)await db.prepare(sql).run()
 let current=await status(db)
 if(!current){
  const jobs=[]
  await m_ksp.ksp(new Request('https://localhost/api/ksp',{method:'POST',body:JSON.stringify({lesson_path:key})}),db,{role:'teacher'},catalog,{send:job=>jobs.push(job)})
  if(jobs.length!==1)throw Error('Queue setup')
  current=await status(db)
 }
 if(current.status==='queued'){
  const provider=m_integrations.planProvider({GEMINI_API_KEY:'unused',GEMINI_MODEL:'unused',lesson:async()=>null},async()=>{throw Error('Network disabled')})
  await m_ksp.processJob(db,current.id,{generate:async()=>plan,validate:provider.validate})
  current=await status(db)
 }
 if(!current.document?.startsWith('d1:'))throw Error('No validated D1 copy')
 const copy=await db.prepare('SELECT body FROM ksp_plans WHERE id=?').bind(current.document.slice(3)).first()
 const teacher=await read(db,current.id),student=await read(db,current.id,'user')
 const download=await read(db,current.id,'teacher','document')
 const text=await teacher.text()
 return {same:row.value===copy.body,stages:(text.match(/<section>/g)||[]).length,teacher:teacher.status,student:student.status,download:download.status,identical:text===await download.text()}
}
async function client(){
 const output=document.querySelector('pre')
 document.querySelector('#verify').onclick=async()=>{
  const data=await (await fetch('/verify',{method:'POST',headers:{'X-Demo':'plan'}})).json()
  output.textContent=JSON.stringify(data)
  await window.KspButtons.refresh(true)
 }
}
export default {async fetch(req,env){
 const db=env.LOADTEST,p=new URL(req.url).pathname
 if(!db||env.CABINET||env.GENERATOR)return new Response(null,{status:403})
 const deny=()=>new Response(null,{status:404})
 if(p==='/')return new Response('<!doctype html><meta charset="utf-8"><button id="verify">Проверить копию</button><pre>КСП D1</pre><div id="lesson-catalog-grid"><button class="lesson-ksp-button" data-lesson-path="'+key+'">КСП</button></div><script>window.currentUserRole="teacher";</script><script src="/client.js"></script><script>('+client.toString()+')()</script>',{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'"}})
 if(p==='/client.js')return new Response(uiCode,{headers:{'Content-Type':'application/javascript; charset=utf-8'}})
 if(p==='/verify'&&req.method==='POST'&&req.headers.get('X-Demo')==='plan'){
  try{return Response.json(await verify(db))}catch(e){return Response.json({error:e.message.slice(0,100)},{status:500})}
 }
 if(req.method!=='GET')return deny()
 if(p==='/api/ksp'){
  const data=await (await m_ksp.ksp(req,db,{role:'teacher'},catalog)).json()
  return Response.json({lessons:{[key]:data.lessons[key]}},{headers:{'Cache-Control':'no-store'}})
 }
 const current=await status(db)
 if(current?.status==='ready'&&current.document?.startsWith('d1:')&&p==='/api/ksp/'+current.id+'/view')return read(db,current.id)
 return deny()
}}
