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
import {teacher} from './teacher.mjs'
import {localRooms} from './live.mjs'
const rooms=localRooms()
const url='https://localhost/api/'
const get=(path,principal={id:'T'})=>teacher(new Request(url+'launches/L/'+path),db,principal,rooms)
const act=(id,action,body={})=>teacher(new Request(url+'launches/L/students/'+id+'/'+(action?'action':'results-visibility'),{method:action?'POST':'PUT',body:JSON.stringify({action,...body})}),db,{id:'T'},rooms)
const stream=token=>student(new Request(url+'student/stream',{headers:{'X-Attempt-Token':token}}),db,undefined,rooms)
assert.equal((await get('students',null)).status,401)
assert.equal((await get('stream',{id:'U'})).status,404)
assert.equal((await stream('invalid')).status,401)
s.exec("UPDATE student_attempts SET status='waiting_approval' WHERE id='one'")
const readers=await Promise.all([get('stream'),stream('one'),stream('two')].map(async p=>(await p).body.getReader()))
const next=async r=>new TextDecoder().decode((await r.read()).value)
for(const r of readers)assert.match(await next(r),/event: connected/)
const list=await (await get('students')).json()
assert(list.find(x=>x.id==='one').is_online)
assert(!JSON.stringify(list).includes('token'))
assert.equal((await act('one','set_variant')).status,200)
assert.equal((await act('one','admit')).status,200)
rooms('L').publish('launch_settings_updated',{updated:true})
assert.match(await next(readers[0]),/set_variant/)
assert.match(await next(readers[1]),/set_variant/)
assert.match(await next(readers[1]),/admit/)
assert.match(await next(readers[2]),/launch_settings_updated/)
assert.equal((await act('two','set_variant')).status,400)
for(const a of ['block','unblock','allow_extra_attempt'])assert.equal((await act('two',a)).status,200)
assert.equal((await act('late','add_time')).status,200)
assert.equal(s.prepare("select server_deadline from student_attempts where id='late'").get().server_deadline,'2020-01-01T00:05:00.000Z')
assert.equal((await act('two',null,{enabled:true})).status,400)
assert.equal((await act('done',null,{enabled:true})).status,200)
const reset=await (await act('one','reset_session')).json()
assert(reset.new_token)
assert.equal((await stream('one')).status,401)
assert(!rooms('L').online('one'))
assert.equal((await act('two','remove')).status,200)
assert.equal((await act('two','remove')).status,409)
assert.equal(s.prepare("select count(*) n from audit_logs where action='student_retake_allowed'").get().n,1)
assert(!JSON.stringify(s.prepare('select * from audit_logs').all()).includes(reset.new_token))
for(const r of readers)await r.cancel()
assert.equal(rooms('L').peers.size,0)
console.log('Teacher controls, token rotation, classroom SSE isolation and cleanup OK')
const remove=async suffix=>teacher(new Request(url+'launches/L/students/late'+suffix,{method:'DELETE'}),db,{id:'T'},rooms)
assert.equal((await remove('')).status,200)
assert.equal((await remove('?permanent=true')).status,200)
assert.equal(s.prepare("select count(*) n from student_attempts where id='late'").get().n,0)
