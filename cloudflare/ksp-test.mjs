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
