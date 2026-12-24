import stage from './stage.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
const s=new DatabaseSync(':memory:')
for(const name of ['cabinet','generator','ksp'])s.exec(readFileSync(new URL(name+'.sql',import.meta.url),'utf8'))
const db={prepare(sql){return {bind(...params){return {run:()=>s.prepare(sql).run(...params),first:()=>s.prepare(sql).get(...params),all:()=>({results:s.prepare(sql).all(...params)})}}}},batch:ops=>ops.map(x=>x.all())}
const origin='https://alasster-loadtest.alasster.workers.dev'
const get=(path,headers={},method='GET',body)=>stage.fetch(new Request(origin+path,{headers,method,body}),{LOADTEST:db})
for(const p of ['/demo/teacher','/api/me','/bench','/screen/superadmin','/storage'])assert.equal((await get(p)).status,403)
const login=code=>get('/enter',{origin,'content-type':'application/x-www-form-urlencoded','content-length':'37'},'POST','code='+code)
assert.equal((await login('0'.repeat(32))).status,403)
const loginRes=await login(readFileSync(process.argv[2],'utf8').trim())
assert.equal(loginRes.status,303)
const cookie=loginRes.headers.get('set-cookie').split(';')[0]
for(const role of ['superadmin','user','teacher']){
 const html=await (await get('/demo/'+role,{cookie})).text()
 const token=html.match(/headers.set\('X-Demo',"([a-f0-9-]+)"\)/)[1]
 const h={cookie,'X-Demo':token}
 const me=await get('/api/me',h)
 assert.equal((await me.json()).role,role)
 assert.equal((await get('/api/me',h,'PATCH')).status,405)
}
assert.equal((await get(encodeURI("/site/стили/q2.css"),{cookie})).status,200)
for(const p of ['/bench','/screen/superadmin','/storage','/api/backup/list'])assert.equal((await get(p,{cookie})).status,404)
assert.equal((await get('/submit',{origin,cookie,'X-Test':'alasster-v3'},'POST')).status,405)
console.log('Stage gate, roles, denied writes and private benchmark isolation OK')
