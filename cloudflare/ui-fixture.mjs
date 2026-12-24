import {createInterface} from 'node:readline'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import app from './combined.mjs'
import {resetMailer,planProvider} from './integrations.mjs'
import assert from 'node:assert/strict'
const sql=new DatabaseSync(':memory:')
for(const name of ['cabinet','ksp','generator'])sql.exec(readFileSync(new URL(name+'.sql',import.meta.url),'utf8'))
sql.exec("INSERT INTO users(username,password_hash,display_name,role) VALUES('demo@example.invalid','unused','Demo','teacher')")
const db={prepare(q){
 const bind=(...args)=>({first:()=>sql.prepare(q).get(...args),run:()=>sql.prepare(q).run(...args),all:()=>({results:sql.prepare(q).all(...args)})})
 return {...bind(),bind}
},batch(ops){sql.exec('BEGIN');try{const r=ops.map(o=>o.all());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}}
let code,files=new Map(),docs=0
const http=async(url,{body})=>{
 if(url==='https://api.resend.com/emails'){
  const mail=JSON.parse(body)
  assert.deepEqual(mail.to,['demo@example.invalid'])
  code=mail.text.match(/\d{4}/)[0]
  return Response.json({id:'mail'})
 }
 if(url.startsWith('https://generativelanguage.googleapis.com/')){
  const {generationConfig:{responseSchema:{properties:{header,stages}}}}=JSON.parse(body)
  const make=s=>Object.fromEntries(s.required.map(k=>[k,'Пример <тест> '+k]))
  const plan={header:make(header),stages:Array.from({length:stages.minItems},()=>make(stages.items))}
  return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(plan)}]}}]})
 }
 assert(url.startsWith('https://www.googleapis.com/upload/drive/'))
 assert(body.includes('&lt;тест&gt;')&&body.includes('application/vnd.google-apps.document'))
 return Response.json({id:'file'+(++docs)})
}
const env={LOCAL_FIXTURES:'yes',CABINET:db,GENERATOR:db,
 catalog:[{groups:[{lessons:[{file_path:'10 ОГН/I/1 урок.html'}]}]}],
 IMAGES:{put:(k,b)=>files.set(k,{body:b}),get:k=>files.get(k)},
 sendReset:resetMailer({RESEND_API_KEY:'fixture',RESEND_FROM_EMAIL:'test@example.invalid'},http),
 KSP_PROVIDER:planProvider({GEMINI_API_KEY:'fixture',GEMINI_MODEL:'fixture',folder:'test',accessToken:async()=>'fixture',lesson:async key=>({type:key.startsWith('доп|')?'Доп':'Урок',instructions:key})},http),
 KSP_QUEUE:{send:body=>app.queue({messages:[{body}]},env)}}
for await(const line of createInterface({input:process.stdin})){
 const {url,method,headers,data}=JSON.parse(line)
 assert.equal(new URL(url).origin,'https://localhost')
 const res=await app.fetch(new Request(url,{method,headers,body:data?Buffer.from(data,'base64'):undefined}),env)
 console.log(JSON.stringify({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer()).toString('base64'),code,docs}))
}
