import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {progress} from './progress.mjs'
import {schema,splitProject,insertParts,readProject,joinProject} from './storage.mjs'
const sql=new DatabaseSync(':memory:')
sql.exec('CREATE TABLE users(id INTEGER PRIMARY KEY); INSERT INTO users VALUES(1),(2);')
sql.exec(readFileSync(new URL('progress.sql',import.meta.url),'utf8'))
sql.exec(schema)
const db={prepare(query){
 const stmt=sql.prepare(query)
 return {bind(...args){
  const params=args.map(x=>x instanceof ArrayBuffer?new Uint8Array(x):x)
  return {first:async()=>stmt.get(...params)??null,all:async()=>({results:stmt.all(...params)}),run:()=>stmt.run(...params)}
 }}
}}
async function call(status,user,body,lesson=1,task='task-001'){
 const request=new Request('https://example.invalid',{method:body?'PATCH':'GET',body:JSON.stringify(body)})
 const r=await progress(request,db,user,lesson,task)
 assert.equal(r.status,status)
 return r.json()
}
const draft={user_id:1,version:0,code:'print("Әлем")'}
await call(401,null)
await call(403,2,draft)
await call(404,1,draft,1,'task-012')
await call(413,1,{...draft,code:'я'.repeat(16385)})
await call(400,1,{user_id:1,version:0})
await call(422,1,{...draft,version:-1})
assert.equal((await call(200,1,draft)).task.version,1)
assert.equal((await call(409,1,draft)).current.code,draft.code)
assert.equal((await call(200,1,{user_id:1,version:1,done:true})).task.code,draft.code)
assert.equal((await call(200,2)).tasks.length,0)
assert.equal((await call(200,1)).tasks[0].done,1)
await call(200,1,draft,17,'task-100')
console.log('12 progress checks passed')
const text='x'.repeat(899999)+'Ә'+'a'.repeat(12*1024*1024-900001)
const {length,parts}=splitProject(text)
assert.equal(length,12*1024*1024)
for(const stmt of insertParts(db,1,'test',parts))stmt.run()
assert.equal(await readProject(db,1,'test',length),text)
await assert.rejects(readProject(db,2,'test',length))
assert.throws(()=>splitProject(text+'a'))
sql.exec('DELETE FROM studio_parts WHERE part=1')
await assert.rejects(readProject(db,1,'test',length))
console.log('12 MiB round trip, account isolation, overflow and missing part passed')
