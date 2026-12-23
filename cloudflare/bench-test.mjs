import worker from './load-preview.mjs'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
const s=new DatabaseSync(':memory:')
const db={prepare(sql){return {sql,bind(...args){const stmt=s.prepare(sql);return {all:()=>({results:stmt.all(...args)}),first:()=>stmt.get(...args)}}}},batch(ops){return ops.map(o=>o.sql?s.exec(o.sql):o.all())}}
async function post(path){
 const r=await worker.fetch(new Request('https://fixture.invalid/'+path,{method:'POST',headers:{'X-Fixture':'loadtest'}}),{LOADTEST:db})
 if(!r.ok)throw Error(await r.text())
 return r.json()
}
await post('setup')
await post('setup')
const id=crypto.randomUUID()
await Promise.all(Array.from({length:30},(_,i)=>post('run/'+id+'/'+i)))
assert.deepEqual(await post('verify/'+id),{attempts:30,receipts:30,answers:30,ips:0})
console.log('30 synthetic workflows verified')
