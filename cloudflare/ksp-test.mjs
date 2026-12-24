import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {ksp,processJob} from './ksp.mjs'
import {planProvider} from './integrations.mjs'
const s=new DatabaseSync(':memory:')
s.exec(readFileSync(new URL('ksp.sql',import.meta.url),'utf8'))
const db={prepare(sql){return {first:()=>s.prepare(sql).get(),run:()=>s.prepare(sql).run(),bind:(...args)=>({first:()=>s.prepare(sql).get(...args),run:()=>s.prepare(sql).run(...args),all:()=>({results:s.prepare(sql).all(...args)})})}},
 batch(ops){s.exec('BEGIN');try{const r=ops.map(o=>o.all());s.exec('COMMIT');return r}catch(e){s.exec('ROLLBACK');throw e}}}
const path='10 ОГН/I/1 урок.html',catalog=[{groups:[{lessons:[{file_path:path}]}]}]
const inbox=[]
const invoke=(suffix='',data,role='teacher')=>ksp(new Request('https://localhost/api/ksp'+suffix,{method:data?'POST':'GET',body:JSON.stringify(data)}),db,role?{role}:null,catalog,{send:m=>inbox.push(m)})
const plan={header:{theme:'<b>И & ИЛИ</b>',section:'1',lesson_goals:'2',values:'3',functional_literacy:'4',ai_tools:'5'},stages:Array.from({length:5},(_,i)=>({stage_name:'Этап '+i,student_actions:'**Тест** <script>bad()</script>'}))}
const provider={generate:async()=>plan,validate:async()=>true,save:async()=>{throw Error('provider unavailable')}}
const start=async()=>{const job=await (await invoke('',{lesson_path:path,force:true})).json();assert.equal(inbox.shift().id,job.id);return job.id}
const id=await start()
assert.equal(await processJob(db,id,provider),true)
assert.equal(await processJob(db,id,provider),false)
const read=async()=>(await (await invoke()).json()).lessons[path]
const state=await read()
assert.equal(state.storage,'d1')
assert.equal(state.google_docs_url,undefined)
for(const op of ['view','google-docs','document']){
 const target='/'+id+'/'+op
 assert.equal((await invoke(target,undefined,'user')).status,403)
 assert.equal((await invoke(target,undefined,null)).status,401)
 const response=await invoke(target)
 assert.equal(response.status,200)
 assert.equal(response.headers.get('cache-control'),'private, no-store')
 assert.equal(response.headers.has('content-disposition'),op==='document')
 const doc=await response.text()
 assert(doc.includes('<strong>Тест</strong>')&&!doc.includes('<script>'))
 assert.equal(doc.match(/<section>/g).length,5)
}
const failed=await start()
assert.equal(await processJob(db,failed,{...provider,generate:async()=>null}),false)
assert.equal((await invoke('/'+failed+'/view')).status,200)
assert.equal(s.prepare('SELECT count(*) n FROM ksp_plans').get().n,1)
const then=await start()
assert.equal(await processJob(db,then,{...provider,save:undefined}),true)
assert.equal(s.prepare('SELECT count(*) n FROM ksp_plans').get().n,2)
assert.equal(planProvider({GEMINI_API_KEY:'fixture',GEMINI_MODEL:'fixture',lesson:async()=>null}).save,undefined)
assert.equal((await read()).storage,'d1')
console.log('D1 KSP view, download, role checks, no Drive, failed Drive, duplicate and restore OK')
import preview from './ksp-preview.mjs'
const fixture={header:{school:'Тестовая школа',teacher:'Тестовый педагог',subject:'Тест',date:'01.01',grade:'10',curriculum_goal:'Логика',...plan.header},stages:plan.stages.map(st=>({...st,teacher_actions:'Вопрос',assessment:'Оценка',resources:'Ресурс'})),type:'Урок'}
s.exec('CREATE TABLE preview_services (action TEXT PRIMARY KEY, value TEXT)')
s.prepare("INSERT INTO preview_services VALUES('/plan',?)").run(JSON.stringify(fixture))
const check=()=>preview.fetch(new Request('https://localhost/verify',{method:'POST',headers:{'X-Demo':'plan'}}),{LOADTEST:db})
for(let i=0;i<2;i++){
 const response=await check()
 const r=await response.json()
 assert.deepEqual(r,{same:true,stages:5,teacher:200,student:403,download:200,identical:true})
}
const list=await (await preview.fetch(new Request('https://localhost/api/ksp'),{LOADTEST:db})).json()
assert.equal(Object.keys(list.lessons).length,1)
const visible=Object.values(list.lessons)[0]
assert.equal((await preview.fetch(new Request('https://localhost'+visible.view_url),{LOADTEST:db})).status,200)
assert.equal((await preview.fetch(new Request('https://localhost'+visible.view_url),{LOADTEST:db,CABINET:db})).status,403)
console.log('Private replay twice, unchanged content, role and binding checks OK')
import {exportStoredPlan} from './ksp.mjs'
import {driveOAuth,driveUploader} from './integrations.mjs'
const secrets={GOOGLE_DRIVE_CLIENT_ID:'demo-client',GOOGLE_DRIVE_CLIENT_SECRET:'demo-secret',GOOGLE_DRIVE_REFRESH_TOKEN:'demo-refresh'}
assert.equal(driveOAuth({}),undefined)
let tokens=0,writes=0
const mock=async(url,req)=>{
 assert.equal(req.redirect,'error')
 if(url==='https://oauth2.googleapis.com/token'){
  tokens++
  assert.equal(req.body.get('grant_type'),'refresh_token')
  return Response.json({access_token:'demo-token',expires_in:3600})
 }
 assert.equal(req.headers.Authorization,'Bearer demo-token')
 assert(url.startsWith('https://www.googleapis.com/upload/drive/'))
 assert(!req.body.includes('demo-secret')&&!req.body.includes('demo-refresh'))
 assert(req.body.includes('Тестовая школа')&&req.body.includes('demo-folder'))
 writes++
 return Response.json({id:'demo-file'})
}
const token=driveOAuth(secrets,mock)
await Promise.all([token(),token()])
const upload=driveUploader({folder:'demo-folder',accessToken:token},mock)
assert.equal(await exportStoredPlan(db,id,upload),false)
assert.equal(await exportStoredPlan(db,visible.id,null),false)
const results=await Promise.all([exportStoredPlan(db,visible.id,upload),exportStoredPlan(db,visible.id,upload)])
assert.equal(results.filter(Boolean).length,1)
assert.equal(await exportStoredPlan(db,visible.id,upload),false)
assert.equal(tokens,1)
assert.equal(writes,1)
assert.equal(s.prepare('SELECT body FROM ksp_plans WHERE id=?').get(visible.id).body,JSON.stringify(fixture))
assert.equal(s.prepare('SELECT state FROM ksp_exports WHERE plan_id=?').get(id).state,'unconfirmed')
console.log('Offline OAuth, token reuse, single export, source retained OK')
const published=(await (await invoke()).json()).lessons['10 ОГН/CF-тест/1 урок.html']
assert.equal(published.storage,'drive')
assert.equal(published.google_docs_url,'https://docs.google.com/document/d/demo-file/edit')
assert.equal(published.copy_url,'/api/ksp/'+visible.id+'/view')
const copy=published.copy_url.slice('/api/ksp'.length)
assert.equal((await invoke(copy,undefined,'user')).status,403)
assert.match(await (await invoke(copy)).text(),/Тестовая школа/)
assert.equal((await invoke('/'+visible.id+'/google-docs')).status,302)
s.prepare("UPDATE ksp_jobs SET lesson='other' WHERE id=?").run(visible.id)
assert.equal((await invoke(copy)).status,404)
assert.equal((await (await invoke()).json()).lessons.other.copy_url,undefined)
console.log('Drive link and separate lesson-scoped D1 copy, role checks OK')
// A failed token request is safe to retry. A timed-out upload is not.
const retryId=await start()
await processJob(db,retryId,{...provider,generate:async()=>fixture,save:undefined})
let sends=0,reads=0,authorized=false
const candidate={id:'matched-doc',parents:['demo-folder'],mimeType:'application/vnd.google-apps.document',trashed:false,appProperties:{job:retryId}}
let page={files:[]}
const transient=driveUploader({folder:'demo-folder',accessToken:async()=>authorized?'fixture':null},async(url,req)=>{
 if(req.method==='POST'){sends++;throw Error('timeout after send')}
 reads++
 assert.equal(req.method,'GET')
 assert.equal(new URL(url).pathname,'/drive/v3/files')
 const query=new URL(url).searchParams.get('q')
 assert(query.includes(retryId)&&query.includes("'demo-folder' in parents"))
 return Response.json(page)
})
const attempt=()=>exportStoredPlan(db,retryId,transient)
assert.equal(await attempt(),false)
assert.equal(sends,0)
authorized=true
for(const response of [{files:[]},{files:[candidate,candidate]},{files:[candidate],nextPageToken:'later'},
 {files:[candidate],incompleteSearch:true},...[
 {parents:['other']},{trashed:true},{appProperties:{job:'other'}},{mimeType:'text/plain'}].map(x=>({files:[{...candidate,...x}]}))]){
 page=response
 assert.equal(await attempt(),false)
 assert.equal((await read()).storage,'d1')
}
page={files:[candidate]}
assert.equal(await attempt(),true)
assert.equal(await attempt(),false)
assert.equal(sends,1)
assert.equal(reads,9)
assert.equal((await read()).google_docs_url,'https://docs.google.com/document/d/matched-doc/edit')
console.log('Drive lost-response recovery, wrong folder, ambiguous results and safe token retry OK')
