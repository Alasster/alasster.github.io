import worker from './load-preview.mjs'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
const s=new DatabaseSync(':memory:')
const db={prepare(sql){return {sql,first:()=>s.prepare(sql).get(),all:()=>({results:s.prepare(sql).all()}),bind(...args){const stmt=s.prepare(sql);return {all:()=>({results:stmt.all(...args)}),first:()=>stmt.get(...args)}}}},batch(ops){return ops.map(o=>o.sql?s.exec(o.sql):o.all())}}
async function post(path,token=""){
 const r=await worker.fetch(new Request('https://fixture.invalid/'+path,{method:'POST',headers:{'X-Fixture':'loadtest','X-Attempt-Token':token}}),{LOADTEST:db})
 if(!r.ok)throw Error(await r.text())
 return r.json()
}
await post('setup')
await post('setup')
const id=crypto.randomUUID()
await Promise.all(Array.from({length:30},async(_,i)=>{
 const suffix='/'+id+'/'+i
 const {attempt_token}=await post('join'+suffix)
 for(const action of ['start','save','submit'])await post(action+suffix,attempt_token)
}))
assert.deepEqual(await post('verify/'+id),{attempts:30,receipts:30,answers:30,ips:0})
console.log('30 synthetic workflows verified')
const extra='/'+crypto.randomUUID()+'/1'
const {attempt_token}=await post('join'+extra)
await post('start'+extra,attempt_token)
await post('save'+extra,attempt_token)
assert.equal((await post('pending')).pending,1)
assert.equal((await post('recover')).count,1)
assert.equal((await post('recover')).count,0)
assert.equal((await post('pending')).receipts,31)
