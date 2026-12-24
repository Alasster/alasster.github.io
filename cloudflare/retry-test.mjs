import {withBackoff,retryDelay} from './retry.mjs'
import {compatibleKey} from './password.mjs'
import {pbkdf2Sync} from 'node:crypto'
import assert from 'node:assert/strict'
assert.equal(retryDelay('7',0,0,()=>0),7000)
assert.equal(retryDelay(new Date(9000).toUTCString(),0,0,()=>0),9000)
let calls=0,delays=[]
const r=await withBackoff(async()=>++calls===3?Response.json({ok:true}):new Response(null,{status:429,headers:{'Retry-After':'2'}}),{wait:async n=>delays.push(n)})
assert.equal(r.status,200)
assert.equal(delays.length,2)
assert(delays.every(n=>n>=2000))
for(const headers of [{'cf-mitigated':'challenge'},{'Content-Type':'text/html'},{'Retry-After':'300'}]){
 calls=0
 await withBackoff(async()=>{calls++;return new Response(null,{status:429,headers})})
 assert.equal(calls,1)
}
for(const pw of ['fixture-Ә','длинный пароль'.repeat(7)]){
 const salt=Buffer.alloc(16,1)
 assert.deepEqual(compatibleKey(pw,salt),pbkdf2Sync(pw,salt,310000,32,'sha256'))
}
console.log('Retry-After, challenge stop, retry budget and 310000-round password compatibility OK')
import {PasswordRoom,roomKey} from './password-room.mjs'
const instance=new PasswordRoom()
const passwords={idFromName:id=>id,get:()=>instance}
const salt=Buffer.alloc(16,9)
assert.deepEqual(await roomKey(passwords,'example-123',salt),pbkdf2Sync('example-123',salt,310000,32,'sha256'))
assert.equal((await instance.fetch(new Request('https://internal/derive'))).status,404)
console.log('Private password binding matches native PBKDF2')
