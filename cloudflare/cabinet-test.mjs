import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {cabinet} from './cabinet.mjs'
const s=new DatabaseSync(':memory:')
s.exec(readFileSync(new URL('cabinet.sql',import.meta.url),'utf8'))
const db={prepare(q){
 const stmt=s.prepare(q)
 return {all:async()=>({results:stmt.all()}),bind:(...p)=>({first:async()=>stmt.get(...p)??null,all:async()=>({results:stmt.all(...p)})})}
}}
for(const [i,role] of ['user','teacher','superadmin','user'].entries()){
 s.prepare("INSERT INTO users(username,password_hash,display_name,role,class_name) VALUES(?,?,?,?,?)").run('test'+i,'unused','Test',role,'9 A')
 s.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').run(createHash('sha256').update('fixture'+i).digest('hex'),i+1,i===3?0:Math.floor(Date.now()/1000)+300)
}
s.exec(`INSERT INTO cabinet_week VALUES('a',1,1,480,'9 класс','А','v'),('b',1,2,540,'9 класс','Б','v'),('c',2,8,720,'10 ЕМН','А','v');
INSERT INTO cabinet_assignments VALUES('9 класс','','default',1),('9 класс','А','override',2);`)
const catalog=[{name:'9 класс',groups:[{name:'I',lessons:['default','override'].map((p,i)=>({title:p,number:i+1,file_path:p,href:'https://alasster.github.io/'+p}))}]}]
let checks=0
async function call(id,name,status=200,body){
 const headers=id==null?{}:{Cookie:'personal_cabinet_session=fixture'+id}
 const req=new Request('https://example.invalid/api/'+name,{headers,method:body?'PATCH':'GET',body:JSON.stringify(body)})
 const r=await cabinet(req,db,catalog)
 assert.equal(r.status,status,name)
 checks++
 return r.json()
}
await call(null,'me',401)
await call(3,'me',401)
assert.equal('password_hash' in await call(0,'me'),false)
await call(0,'teaching-plan',403)
await call(1,'teaching-plan',403)
assert.equal((await call(2,'teaching-plan')).week.length,3)
await call(0,'lesson-visibility',403)
await call(1,'lesson-visibility')
await call(0,'site/sor_embeds',403)
await call(1,'site/sor_embeds')
assert.equal((await call(null,'lesson-visibility-public')).current_lessons.c9,'default')
const slots=await call(0,'class-week')
assert.equal(slots.length,1)
assert.equal(slots[0].lesson.title,'override')
assert.equal('revision' in slots[0],false)
assert.equal((await call(1,'class-week')).length,3)
s.exec("INSERT INTO lesson_visibility(relative_path,is_visible) VALUES('__quarter__|9 класс|I',0)")
assert.equal((await call(0,'class-week'))[0].lesson,null)
await call(0,'python-progress/1/task-001',200,{user_id:1,version:0,code:'x=5'})
assert.equal((await call(1,'python-progress/1')).tasks.length,0)
assert.equal((await call(0,'python-progress/1')).tasks[0].code,'x=5')
console.log(checks,'cabinet checks passed')
