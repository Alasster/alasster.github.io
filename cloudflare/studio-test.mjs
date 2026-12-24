import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {studio} from './studio.mjs'
import {schema} from './storage.mjs'
const sql=new DatabaseSync(':memory:')
sql.exec(readFileSync(new URL('cabinet.sql',import.meta.url),'utf8'))
sql.exec(schema)
sql.exec("INSERT INTO users(username,password_hash,display_name) VALUES('test','unused','T'),('other','unused','O')")
function prepare(s,args=[]){
 const stmt=sql.prepare(s)
 const all=()=>({results:stmt.all(...args)})
 return {bind:(...a)=>prepare(s,a.map(x=>x instanceof ArrayBuffer?new Uint8Array(x):x)),all,first:()=>stmt.get(...args)??null}
}
const db={prepare,batch(stmts){
 sql.exec('begin')
 try{const r=stmts.map(s=>s.all());sql.exec('commit');return r}
 catch(e){sql.exec('rollback');throw e}
}}
const id=crypto.randomUUID()
let checks=0
async function call(status,user,body,...path){
 const req=new Request('https://example.invalid/',{method:body?'PUT':'GET',body:body?JSON.stringify(body):undefined})
 const res=await studio(req,db,user&&{id:user},...path)
 assert.equal(res.status,status)
 checks++
 return res.json()
}
const saved={user_id:1,version:0,project:{name:'Тест',code:'print("Ә")',files:{'a.txt':'QQ=='}}}
await call(401,null)
await call(403,2,saved,id)
await call(400,1,saved,'bad')
await call(413,1,{...saved,project:{...saved.project,files:{'../a':'QQ=='}}},id)
assert.equal((await call(200,1,saved,id)).project.version,1)
await call(409,1,saved,id)
assert.equal((await call(200,1,{...saved,version:1},id)).project.version,1)
const big={...saved,version:1,project:{...saved.project,files:{'image':Buffer.alloc(1048576,123).toString('base64')}}}
assert.equal((await call(200,1,big,id)).project.version,2)
const h=await call(200,1,null,id,'history')
assert.equal(h.history.length,1)
const day=h.history[0].day
assert.deepEqual((await call(200,1,null,id,'history',day)).project.files,big.project.files)
await call(404,2,null,id,'history',day)
assert.equal((await call(200,2)).projects.length,0)
assert.deepEqual((await call(200,1)).projects[0].files,big.project.files)
const race=await Promise.all([1,2].map(i=>studio(new Request('https://example.invalid/',{method:'PUT',body:JSON.stringify({...saved,version:2,project:{name:'Test',code:String(i)}})}),db,{id:1},id)))
assert.deepEqual(race.map(x=>x.status).sort(),[200,409])
assert.equal((await call(200,1)).projects[0].version,3)
console.log(checks,'studio checks plus concurrent update OK')
