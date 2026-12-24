import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {student} from './student.mjs'
const s=new DatabaseSync(':memory:')
s.exec(readFileSync(new URL('generator.sql',import.meta.url),'utf8'))
const db={prepare(query){return {bind(...args){
 const stmt=s.prepare(query)
 return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)})}
}}},batch(all){
 s.exec('begin')
 try{const result=all.map(x=>x.all());s.exec('commit');return result}
 catch(e){s.exec('rollback');throw e}
}}
import api from './backend.mjs'
import {execFileSync} from 'node:child_process'
s.exec(readFileSync(new URL('teacher-auth.sql',import.meta.url),'utf8'))
const hash=execFileSync('python3',['-c',"import hashlib;print(hashlib.pbkdf2_hmac('sha256','fixture'.encode(),b'fixture-salt',100000).hex())"]).toString().trim()
s.prepare("INSERT INTO teachers VALUES('T','demo',?,'Demo','now')").run('fixture-salt:'+hash)
let token=''
async function call(path,b,method=b?'POST':'GET',expected=200){
 const res=await api.fetch(new Request('http://localhost/api/'+path,{method,headers:{Authorization:'Bearer '+token},body:JSON.stringify(b)}),{LOCAL_FIXTURES:'yes',GENERATOR:db})
 assert.equal(res.status,expected,path)
 return res.json()
}
await call('teacher/login',{username:'demo',password:'bad'},'POST',400)
const login=await call('teacher/login',{username:'demo',password:'fixture'})
token=login.token
assert(!login.teacher.password_hash)
assert.equal((await call('teacher/me')).id,'T')
const {id}=await call('tests',{title:'Burst',exam_type:'exam',grade_level:'9',quarter:2,subject:'CS'})
const task=await call('tests/'+id+'/tasks',{question_type:'single_choice',answer_key:'A',question_text:'Demo',max_score:1})
const {launch_id}=await call('launches',{test_id:id,allowed_classes:[]})
const path='launches/'+launch_id
await call(path+'/status',{status:'active'},'PUT')
const users=Array.from({length:90},(_,i)=>async(action,b)=>{
 const res=await student(new Request('https://example.invalid/api/student/'+action,{method:'POST',headers:{'X-Device-Token':'demo-device-'+i,'X-Attempt-Token':keys[i]||''},body:JSON.stringify(b)}),db)
 assert.equal(res.status,200,action)
 return res.json()
})
const keys=[]
await Promise.all(users.map(async(fn,i)=>{
 keys[i]=(await fn('join/'+launch_id,{student_name:'Demo '+i,student_class:'9 А',variant:'1'})).attempt_token
 await fn('start',{})
 await fn('save',{task_id:task.id,answer:'A',version:0})
 if(i<31)await fn('submit',{})
}))
assert.equal((await call(path+'/grading')).attempts.length,31)
const receipts=await Promise.all(users.map(fn=>fn('submit',{})))
assert.equal(new Set(receipts.map(r=>r.confirmation_code)).size,90)
assert(receipts.every(r=>r.total_score===1))
assert.equal(s.prepare('SELECT count(*) n FROM student_answers WHERE version=1').get().n,90)
await call('teacher/logout',{})
await call('tests',undefined,'GET',401)
console.log('Python teacher password compatibility and 31/90 interrupted submissions recovered to 90/90 locally')
const {finishSaved,expireNext}=await import('./finalize.mjs')
const {localRooms}=await import('./live.mjs')
const rooms=localRooms()
const l=s.prepare('SELECT l.*,t.quarter FROM launches l JOIN tests t ON t.id=l.test_id').get()
s.exec("UPDATE student_attempts SET status='in_progress',confirmation_code=NULL,submitted_at=NULL,server_deadline='2020-01-01';UPDATE student_attempts SET server_deadline='2099-01-01' WHERE rowid<=31")
s.exec("UPDATE student_attempts SET server_deadline=datetime('now','-1 second') WHERE rowid=32")
assert.equal(await expireNext(db,rooms),58)
assert.equal(s.prepare('SELECT status FROM student_attempts WHERE rowid=32').get().status,'in_progress')
s.exec("UPDATE student_attempts SET server_deadline=datetime('now','-11 seconds') WHERE rowid=32")
assert.equal(await expireNext(db,rooms),1)
assert.equal(await expireNext(db,rooms),0)
assert.equal((await finishSaved(db,l)).length,31)
assert.equal((await finishSaved(db,l)).length,0)
assert.equal(s.prepare('select count(distinct confirmation_code) n from student_attempts').get().n,90)
assert.equal(s.prepare('select count(*) n from student_answers where final_score=1 and version=1').get().n,90)
console.log('59 expired, 31 teacher-closed, no duplicate answer or version changes')
