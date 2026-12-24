import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {student} from './student.mjs'
const s=new DatabaseSync(':memory:')
s.exec(readFileSync(new URL('generator.sql',import.meta.url),'utf8'))
s.exec(`INSERT INTO teachers VALUES('T','test','unused','Test','now');
INSERT INTO tests(id,teacher_id,title,exam_type,subject,grade_level,quarter,created_at,updated_at) VALUES('X','T','Test','exam','CS','9',2,'now','now');
INSERT INTO launches(id,test_id,teacher_id,title,status,allowed_classes_json,snapshot_tasks_json,created_at)
VALUES('L','X','T','Test','active','[]','[{"id":"a","variant":"1","answer_key":"PRIVATE"},{"id":"b","variant":"all"},{"id":"c","variant":"2"}]','now');`)
for(const id of ['one','two','removed','late','done']){
 s.prepare("INSERT INTO student_attempts(id,launch_id,student_name,student_class,attempt_token,status,created_at,server_deadline) VALUES(?,'L',?,'9',?,?, 'now',?)")
 .run(id,id,id,id==='removed'?'removed':id==='done'?'submitted':'in_progress',id==='late'?'2020-01-01T00:00:00':null)
}
const db={prepare(query){return {bind(...args){
 const stmt=s.prepare(query)
 return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)})}
}}},batch(all){
 s.exec('begin')
 try{const result=all.map(x=>x.all());s.exec('commit');return result}
 catch(e){s.exec('rollback');throw e}
}}
let n=0
async function call(token,action,body,status=200){
 const headers={'X-Forwarded-For':'192.0.2.1'}
 if(token)headers['X-Attempt-Token']=token
 const r=await student(new Request('https://example.invalid/api/student/'+action,
 {method:action.startsWith('check/')||['attempt','results'].includes(action)?'GET':'POST',body:JSON.stringify(body),headers}),db)
 assert.equal(r.status,status,action)
 n++
 return r.json()
}
const a={task_id:'a',answer:'Әлем',version:0},b={...a,task_id:'b'},c={...a,task_id:'c'}
const info=await call(null,'check/L')
assert.equal(info.task_count_v1,2)
assert(!JSON.stringify(info).includes('PRIVATE'))
await call(null,'check/missing',undefined,404)
for(const token of [null,'fake','removed'])await call(token,'save',a,401)
for(const token of ['late','done'])await call(token,'save',a,403)
await call('one','save',c,400)
await call('one','batch_save',{answers:[a,c]},400)
assert.equal(s.prepare('select count(*) as n from student_answers').get().n,0)
assert.equal((await call('one','save',a)).version,1)
assert.equal((await call('one','save',{...a,answer:'stale'})).server_version,1)
assert.equal((await call('two','save',{...a,answer:'other'})).version,1)
assert.deepEqual((await call('one','batch_save',{answers:[{...a,answer:'stale'},b]})).saved_versions,{a:1,b:1})
assert.equal(s.prepare("select answer_json as x from student_answers where attempt_id='one' and task_id='a'").get().x,JSON.stringify('Әлем'))
const race=await Promise.all([1,2].map(i=>call('one','save',{...a,version:1,answer:i})))
assert.equal(race.filter(r=>r.ok).length,1)
assert.equal(race.find(x=>x.conflict).server_version,2)
assert.equal((await call('one','heartbeat')).content_hash.length,12)
assert.equal((await call('one','tab-event',{event:'away'})).tab_switches_count,1)
assert.equal((await call('one','tab-event',{event:'back'})).is_away,false)
assert.equal(s.prepare("select count(*) n from student_attempts where ip_address is not null").get().n,0)
console.log(n,'student calls passed')
async function enter(i,device='browser-'+i,token){
 const headers={'X-Device-Token':device,'X-Forwarded-For':'192.0.2.20'}
 if(token)headers['X-Attempt-Token']=token
 const r=await student(new Request('https://example.invalid/api/student/join/L',{method:'POST',headers,
 body:JSON.stringify({student_name:'Example '+i,student_class:'9 А',variant:'1'})}),db)
 assert.equal(r.status,200)
 return r.json()
}
const group=await Promise.all(Array.from({length:30},(_,i)=>enter(i)))
assert.equal(new Set(group.map(x=>x.attempt_token)).size,30)
assert(group.every(x=>x.status==='approved'))
const same=await enter(0,'browser-0',group[0].attempt_token)
assert.equal(same.attempt_id,group[0].attempt_id)
const replay=await enter(0,'browser-other')
assert.equal(replay.status,'waiting_approval')
assert.notEqual(replay.attempt_token,group[0].attempt_token)
const another=await enter(44,'browser-1')
assert.equal(another.status,'waiting_approval')
await call(another.attempt_token,'start',{},403)
await call(group[0].attempt_token,'change-variant',{variant:2})
const starts=await Promise.all(group.map(g=>call(g.attempt_token,'start',{})))
assert(starts.every(x=>x.status==='in_progress'&&x.server_deadline))
await call(group[0].attempt_token,'change-variant',{variant:1},400)
await call(group[0].attempt_token,'save',a,400)
await call(group[0].attempt_token,'save',c)
const base=starts[0].server_deadline
await call(group[0].attempt_token,'start',{})
assert.equal((await call(group[0].attempt_token,'heartbeat')).server_deadline,base)
assert.equal(s.prepare('SELECT count(*) AS n FROM student_attempts WHERE ip_address IS NOT NULL').get().n,0)
console.log('30 synthetic same-IP joins, starts, duplicate review and deadline OK')
const token=group[1].attempt_token
const view=await call(token,'attempt')
assert.equal(view.tasks.length,2)
assert(!JSON.stringify(view).includes('PRIVATE'))
assert.equal((await call(another.attempt_token,'attempt')).tasks.length,0)
await call(token,'results',undefined,403)
assert.equal((await call(token,'submit',{auto_expired:true})).status,'in_progress')
await call(token,'submit',{answers:{c:'x'}},400)
const receipts=await Promise.all([1,2].map(()=>call(token,'submit',{answers:{a:{answer:'PRIVATE',version:1}}})))
assert.equal(receipts[0].confirmation_code,receipts[1].confirmation_code)
assert.equal(receipts[0].total_score,1)
assert.equal((await call(token,'results')).published,false)
await call(token,'save',a,403)
s.exec("UPDATE launches SET publish_scores=1 WHERE id='L'")
const visible=await call(token,'results')
assert.equal(visible.total_score,1)
assert(!('correct_answer' in visible.tasks[0]))
s.exec("UPDATE launches SET publish_answers=1 WHERE id='L'")
assert.equal((await call(token,'results')).tasks[0].correct_answer,'PRIVATE')
s.prepare('UPDATE student_attempts SET publish_results_override=0 WHERE attempt_token=?').run(token)
assert.equal((await call(token,'results')).published,false)
console.log('Attempt filtering, submission, repeat receipt and selective publication OK')
// Synthetic classroom, no live database or external calls.
const peers=Array.from({length:90},(_,i)=>'classroom-'+i)
for(const id of peers)s.prepare("INSERT INTO student_attempts(id,launch_id,student_name,student_class,attempt_token,status,created_at) VALUES(?,'L','Demo','9',?,'waiting_approval','now')").run(id,id)
let trips=0
const heart=async id=>{
 const req=new Request('https://localhost/api/student/heartbeat',{method:'POST',headers:{'X-Attempt-Token':id}})
 const res=await student(req,{prepare:db.prepare,batch(stmts){trips++;return db.batch(stmts)}})
 assert.equal(res.status,200)
 const data=await res.json()
 assert(!JSON.stringify(data).includes('PRIVATE'))
 return data
}
const waiting=await Promise.all(peers.map(heart))
assert(waiting.every(x=>x.status==='waiting_approval'))
s.exec("UPDATE student_attempts SET status='approved',server_deadline='2035-01-01T10:00:00Z' WHERE id LIKE 'classroom-%'")
const admitted=await Promise.all(peers.map(heart))
assert(admitted.every(x=>x.status==='approved'&&x.server_deadline==='2035-01-01T10:00:00Z'))
assert.equal(trips,180)
s.exec("UPDATE student_attempts SET last_heartbeat='2035-01-01T09:00:00Z' WHERE id='classroom-0'")
await heart(peers[0])
assert.equal(s.prepare("SELECT last_heartbeat FROM student_attempts WHERE id='classroom-0'").get().last_heartbeat,'2035-01-01T09:00:00Z')
await call('removed','heartbeat',undefined,401)
await call('fake','heartbeat',undefined,401)
console.log('90 waiting + 90 approved, one batch each, stale timestamp and invalid tokens OK')
