import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {cabinet} from './cabinet.mjs'
const s=new DatabaseSync(':memory:')
s.exec(readFileSync(new URL('cabinet.sql',import.meta.url),'utf8'))
const db={prepare(q){
 const stmt=s.prepare(q)
 return {all:async()=>({results:stmt.all()}),bind:(...p)=>({run:()=>stmt.run(...p),first:async()=>stmt.get(...p)??null,all:()=>({results:stmt.all(...p)})})}
}}
for(const [i,role] of ['user','teacher','superadmin','user'].entries()){
 s.prepare("INSERT INTO users(username,password_hash,display_name,role,class_name) VALUES(?,?,?,?,?)").run('test'+i,'unused','Test',role,'9 A')
 s.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').run(createHash('sha256').update('fixture'+i).digest('hex'),i+1,i===3?0:Math.floor(Date.now()/1000)+300)
}
s.exec(`INSERT INTO cabinet_week VALUES('a',1,1,480,'9 класс','А','v'),('b',1,2,540,'9 класс','Б','v'),('c',2,8,720,'10 ЕМН','А','v');
INSERT INTO cabinet_assignments VALUES('9 класс','','default',1),('9 класс','А','override',2);`)
const catalog=[{name:'9 класс',groups:[{name:'I',lessons:['default','override'].map((p,i)=>({title:p,number:i+1,file_path:p,href:'https://alasster.github.io/'+p}))}]}]
db.batch=ops=>{
 s.exec('BEGIN')
 try{const x=ops.map(op=>op.all());s.exec('COMMIT');return x}catch(e){s.exec('ROLLBACK');throw e}
}
let code,count=0
async function call(i,path,b,status=200,method='POST'){
 const req=new Request('https://example.invalid/api/'+path,{method,body:JSON.stringify(b),headers:{Cookie:'personal_cabinet_session=fixture'+i}})
 const r=await cabinet(req,db,catalog,async(_,c)=>{code=c;return true})
 assert.equal(r.status,status,path)
 count++
 return r.json()
}
const slot={grade:'9 класс',letter:'А',weekday:1,period:3,start_min:580}
const p='teaching-plan/slot'
await call(0,p,slot,403)
await call(2,p,{...slot,start_min:579},409)
const row=(await call(2,p,slot)).week.find(x=>x.period===3)
await call(2,p,{...row,revision:'old'},409)
await call(2,p,{...row,remove:true})
await call(2,p,{...row,remove:true},409)
const vis={grade:slot.grade,quarter:'I',is_visible:false}
await call(1,'lesson-visibility',vis,200,'PATCH')
await call(2,'teaching-plan',{...slot,path:'override'},409)
assert.equal((await call(0,'my-lessons',undefined,200,'GET')).length,0)
await call(1,'lesson-visibility',{...vis,is_visible:true},200,'PATCH')
await call(2,'teaching-plan',{...slot,path:'override'})
assert.equal((await call(0,'my-lessons',undefined,200,'GET'))[0].title,'override')
await call(0,'users/2/role',{role:'superadmin'},403,'PATCH')
await call(2,'users/3/role',{role:'user'},400,'PATCH')
await call(2,'users/1/name',{first_name:'Test'},200,'PATCH')
await call(2,'users/1/class',{class_name:'10 А'},200,'PATCH')
await call(2,'users/2/role',{role:'user'},200,'PATCH')
await call(2,'users/2/password',{new_password:'password1',new_password_confirm:'password1'})
await call(2,'users/4',undefined,200,'DELETE')
const email='test@example.invalid'
s.prepare('UPDATE users SET username=? WHERE id=1').run(email)
await call(0,'forgot-password',{email})
await call(0,'forgot-password',{email},429)
await call(0,'verify-reset-code',{email,code:'0000'},400)
await call(0,'verify-reset-code',{email,code})
const reset={email,code,password:'changed123',password_confirm:'changed123'}
await call(0,'reset-password',reset)
await call(0,'reset-password',reset,400)
assert.equal(s.prepare('select count(*) n from sessions where user_id=1').get().n,0)
await call(0,'login',{username:email,password:reset.password})
console.log(count,'schedule, visibility, administration and recovery checks passed')
import {execFileSync} from 'node:child_process'
const file=execFileSync('python3',['-c',`import openpyxl,sys,io
w=openpyxl.Workbook()
w.active.append(['Номер','Фамилия Имя','Класс'])
w.active.append([1,'Тестов Тест','9 А'])
w.active.append([2,'Үлгі Сынақ','10 Б'])
buf=io.BytesIO()
w.save(buf)
sys.stdout.buffer.write(buf.getvalue())`])
const form=new FormData()
form.set('roster',new File([file],'test.xlsx'))
const adminReq=(name,body)=>cabinet(new Request('https://example.invalid/api/users/'+name,{method:body?'POST':'GET',body,headers:{Cookie:'personal_cabinet_session=fixture2'}}),db,catalog)
assert.equal((await adminReq('roster-template')).status,200)
const preview=await (await adminReq('provision',form)).json()
assert.equal(preview.preview?.length,2,preview.detail)
form.set('confirm','wrong')
assert.equal((await adminReq('provision',form)).status,409)
form.set('confirm',preview.fingerprint)
assert.equal((await adminReq('provision',form)).status,200)
assert.equal((await adminReq('provision',form)).status,409)
const ids=s.prepare('SELECT user_id FROM provisioned_accounts').all().map(r=>r.user_id)
assert.equal(ids.length,2)
assert.equal((await adminReq('export',JSON.stringify({ids,issue_for:ids}))).status,200)
assert.equal((await adminReq('export',JSON.stringify({ids:[1],issue_for:[1]}))).status,409)
console.log('Roster import, stale preview, duplicate prevention and restricted account export verified')
catalog[0].groups[0].lessons.push({file_path:'demo.html',title:'D',href:'https://alasster.github.io/demo.html'})
await call(0,'site/embed_sor',{relative_path:'demo.html',launch_id:'L'},403)
await call(2,'site/embed_sor',{relative_path:'demo.html',launch_id:'L'})
assert.equal((await call(2,'site/sor_embeds',undefined,200,'GET')).embeds['demo.html'].launch_id,'L')
await call(2,'site/remove_sor',{relative_path:'demo.html'})
assert.equal((await call(2,'lessons-catalog',undefined,200,'GET')).classes.length,1)
assert.equal((await call(2,'site-overview',undefined,200,'GET')).lessons,3)
import worker from './backend.mjs'
s.exec(readFileSync(new URL('ksp.sql',import.meta.url),'utf8'))
const jobs=[]
const env={LOCAL_FIXTURES:'yes',CABINET:db,catalog,KSP_QUEUE:{send:async msg=>jobs.push({body:msg})}}
const invoke=(suffix='',b,i=2)=>worker.fetch(new Request('http://localhost/api/ksp'+suffix,{headers:{Cookie:'personal_cabinet_session=fixture'+i},method:b?'POST':'GET',body:JSON.stringify(b)}),env)
assert.equal((await invoke('',undefined,0)).status,401)
s.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,1,unixepoch()+300)').run(createHash('sha256').update('fixture0').digest('hex'))
assert.equal((await invoke('',undefined,0)).status,403)
const job={lesson_path:'demo.html'}
const result=await (await invoke('',job)).json()
assert.equal((await (await invoke('',job)).json()).id,result.id)
assert.equal(jobs.length,1)
env.KSP_PROVIDER={generate:async()=>({header:{section:'1',lesson_goals:'2',values:'3',functional_literacy:'4',ai_tools:'5'},stages:[1,2,3,4,5]}),validate:async()=>true,save:async()=>'synthetic'}
await worker.queue({messages:jobs.splice(0)},env)
assert.equal((await (await invoke()).json()).lessons['demo.html'].status,'ready')
const forced=await (await invoke('',{...job,force:true})).json()
env.KSP_PROVIDER.generate=async()=>null
await worker.queue({messages:jobs.splice(0)},env)
assert.equal((await invoke('/'+forced.id+'/document')).headers.get('location'),'https://docs.google.com/document/d/synthetic/export?format=docx')
console.log('KSP queue, deduplication, authorization and preserving ready document on failure OK')
