import app,{PasswordRoom,LaunchRoom} from './full-preview.mjs'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
const s=new DatabaseSync(':memory:')
const db={prepare(sql){
 const stmt={get:(...a)=>s.prepare(sql).get(...a),all:(...a)=>s.prepare(sql).all(...a),run:(...a)=>s.prepare(sql).run(...a)}
 function bind(...args){return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>stmt.run(...args)}}
 return {...bind(),bind}
},batch(ops){s.exec('BEGIN');try{const r=ops.map(x=>x.all());s.exec('COMMIT');return r}catch(e){s.exec('ROLLBACK');throw e}}}
const ns=Class=>{const pool=new Map();return {idFromName:x=>x,get(id){if(!pool.has(id))pool.set(id,new Class());return pool.get(id)}}}
const bindings={LOADTEST:db,PASSWORDS:ns(PasswordRoom),ROOMS:ns(LaunchRoom)}
const post=async(action,id=crypto.randomUUID(),i,token)=>{
 const r=await app.fetch(new Request('https://localhost/'+action,{method:'POST',headers:{'X-Test':'alasster-v3'},body:JSON.stringify({id,i,token})}),bindings)
 const data=await r.json()
 assert.equal(r.status,200,data.error)
 assert.equal(r.headers.get('X-Fixture-Worker'),'alasster-v3')
 return data
}
await post('schema')
await post('schema')
console.log(await post('functional'))
assert.deepEqual(await post('events'),{teacher:true,students:2,privateDelivery:true,cleanup:true})
const sessions=await Promise.all(Array.from({length:4},()=>post('cabinet')))
for(const result of sessions)assert.deepEqual(result,{draft:1,project:1,session:true,revoked:true})
assert.equal(s.prepare('SELECT count(*) n FROM sessions').get().n,0)
console.log('4 isolated registrations, logins, drafts, projects and logouts OK')
const {launch}=await post('prepare')
const tokens=[]
await Promise.all(Array.from({length:90},async(_,i)=>{
 const {token}=await post('join',launch,i)
 tokens[i]=token
 for(const act of ['start','heartbeat','save'])await post(act,launch,i,token)
 // Simulate the preview edge stopping 32 requests before they reach the Worker.
 if(i<58)await post('submit',launch,i,token)
}))
const progress=await post('verify',launch)
assert.equal(progress.joined,90)
assert.equal(progress.receipts,58)
assert.equal(progress.submitted,58)
const saved=s.prepare("SELECT count(DISTINCT a.id) n FROM student_attempts a JOIN student_answers b ON a.id=b.attempt_id WHERE a.launch_id=? AND b.answer_json=? AND b.version=1")
assert.equal(saved.get(launch,'"A"').n,90)
// Explicit resubmission after interruption, including a previously confirmed attempt.
await Promise.all(tokens.slice(57).map((token,j)=>post('submit',launch,j+57,token)))
assert.equal(saved.get(launch,'"A"').n,90)
assert.deepEqual(await post('verify',launch),{joined:90,submitted:90,correct:90,receipts:90,ips:0})
console.log('90 full synthetic submissions OK')
