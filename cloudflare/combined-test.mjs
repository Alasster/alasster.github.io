import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import app from './combined.mjs'
function fixture(name){
 const s=new DatabaseSync(':memory:')
 s.exec(readFileSync(new URL(name+'.sql',import.meta.url),'utf8'))
 return {s,prepare(q){return {bind:(...v)=>({run:()=>s.prepare(q).run(...v),first:()=>s.prepare(q).get(...v)})}}}
}
const env={CABINET:fixture('cabinet'),GENERATOR:fixture('generator'),LOCAL_FIXTURES:'yes'}
for(const [i,role] of ['user','teacher','admin','superadmin','superadmin'].entries()){
 env.CABINET.s.prepare("INSERT INTO users(username,display_name,password_hash,role) VALUES(?,'demo','!',?)").run('demo'+i,role)
 env.CABINET.s.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,unixepoch()+60)").run(createHash('sha256').update('user'+i).digest('hex'),i+1)
}
env.GENERATOR.s.exec("INSERT INTO teachers VALUES('old','legacy','!','Owner','2024')")
const get=(i,path='/api/teacher/me')=>app.fetch(new Request('https://localhost'+path,{headers:{cookie:'personal_cabinet_session=user'+i}}),env)
assert.equal((await get(99)).status,401)
assert.equal((await get(0)).status,403)
assert.equal((await get(0,'/api/upload/image')).status,403)
assert.equal((await get(1,'/api/teacher/login')).status,404)
assert.equal((await get(3)).status,503)
env.LEGACY_CABINET_ID='4'
env.LEGACY_TEACHER_ID='old'
assert.equal((await (await get(3)).json()).id,'old')
assert.equal((await get(4)).status,503)
for(const i of [1,2,1]){
 const data=await (await get(i)).json()
 assert.equal(data.id,'cabinet_'+(i+1))
 assert(!('password_hash' in data))
}
assert.equal(env.GENERATOR.s.prepare('SELECT count(*) n FROM teachers').get().n,3)
env.CABINET.s.exec('DELETE FROM sessions')
assert.equal((await get(1)).status,401)
console.log('Combined teacher identity, legacy mapping, role isolation and logout OK')
