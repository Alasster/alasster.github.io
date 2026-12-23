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
const catalog=[{name:'9 класс',groups:[{name:'I',lessons:['default','override'].map((p,i)=>({title:p,number:i+1,file_path:p,href:'https://alasster.site/'+p}))}]}]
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
