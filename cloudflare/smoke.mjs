import worker from './worker.mjs'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
function mock(){
  const db=new DatabaseSync(':memory:')
  return {prepare(sql){return {first:async()=>db.prepare(sql).get()}}}
}
const env={CABINET:mock(),GENERATOR:mock()}
for(const [method,path,bindings,status] of [
 ['GET','/health',env,200],['GET','/health',{},503],
 ['GET','/health',{CABINET:mock()},503],['POST','/health',env,405],
 ['GET','/api/tests',env,404]]){
 const res=await worker.fetch(new Request('https://example.invalid'+path,{method}),bindings)
 assert.equal(res.status,status)
 assert.equal((await res.json()).ok,status===200)
}
console.log('5 local checks passed')
