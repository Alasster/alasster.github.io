import {createHmac,pbkdf2} from 'node:crypto'
import {Buffer} from 'node:buffer'
// Existing cabinet format: RFC 8018 PBKDF2-HMAC-SHA256, one 32-byte block.
// Keep the original iteration count on runtimes with limited native PBKDF2.
const rounds=310000
export function compatibleKey(password,salt){
 const key=Buffer.from(password,'utf8')
 let u
 try{
  u=createHmac('sha256',key).update(salt).update(Buffer.from([0,0,0,1])).digest()
  const block=Buffer.from(u)
  for(let i=1;i<rounds;i++){
   const next=createHmac('sha256',key).update(u).digest()
   u.fill(0)
   u=next
   for(let j=0;j<32;j++)block[j]^=u[j]
  }
  return block
 }finally{key.fill(0);u?.fill(0)}
}
export async function derive(password,salt){
 try{
  return await new Promise((resolve,reject)=>pbkdf2(password,salt,rounds,32,'sha256',(e,v)=>e?reject(e):resolve(v)))
 }catch(e){
  if(!/iteration counts above 100000 are not supported/i.test(e.message))throw e
  return compatibleKey(password,salt)
 }
}
