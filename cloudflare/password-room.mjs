import {Buffer} from 'node:buffer'
import {compatibleKey} from './password.mjs'
// Internal Durable Object binding only. No durable writes, logs, or public route.
export class PasswordRoom {
 async fetch(req){
  if(req.method!=='POST'||new URL(req.url).pathname!=='/derive')return new Response(null,{status:404})
  const data=await req.json().catch(()=>null)
  if(typeof data?.password!=='string'||data.password.length>4096||typeof data.salt!=='string'||!/^[0-9a-f]{32}$/.test(data.salt))return new Response(null,{status:400})
  const key=compatibleKey(data.password,Buffer.from(data.salt,'hex'))
  try{return new Response(key,{headers:{'Cache-Control':'no-store'}})}finally{key.fill(0)}
 }
}
export async function roomKey(namespace,password,salt){
 const stub=namespace.get(namespace.idFromName('derive-'+salt.toString('hex').slice(0,2)))
 const result=await stub.fetch(new Request('https://internal/derive',{method:'POST',body:JSON.stringify({password,salt:salt.toString('hex')})}))
 if(!result.ok)throw Error('Password service unavailable')
 const key=Buffer.from(await result.arrayBuffer())
 if(key.length!==32)throw Error('Invalid password response')
 return key
}
