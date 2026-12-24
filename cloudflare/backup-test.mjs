import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {backup} from './backup.mjs'
function database(){
 const s=new DatabaseSync(':memory:')
 s.exec(readFileSync(new URL('generator.sql',import.meta.url),'utf8'))
 s.exec(readFileSync(new URL("content.sql",import.meta.url),"utf8"))
 return {s,prepare(sql){return {bind(...p){return {all:()=>({results:s.prepare(sql).all(...p)})}}}},batch(ops){
  s.exec('BEGIN')
  try{const result=ops.map(op=>op.all());s.exec('COMMIT');return result}
  catch(e){s.exec('ROLLBACK');throw e}
 }}
}
const files=new Map(),bucket={
 put(key,raw,meta){files.set(key,{key,text:()=>raw,size:raw.length,uploaded:new Date(),...meta})},
 get:k=>files.get(k),list:()=>({objects:[...files.values()]}),delete:k=>files.delete(k)
}
const env={BACKUP_OWNER_ID:'T',PRIVATE_BACKUPS:bucket,GENERATOR:database(),RESTORE_TARGET:database()}
const source=env.GENERATOR.s
source.exec("INSERT INTO teachers VALUES('T','demo','unused','Сынақ','now')")
source.prepare('INSERT INTO tests(id,teacher_id,title,exam_type,subject,grade_level,quarter,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)').run('X','T','A','exam','CS','9',2,'now','now')
const call=async(path,method,status=200,id='T')=>{
 const r=await backup(new Request('https://localhost/api/backup/'+path,{method}),env,{id})
 assert.equal(r.status,status,path)
 return r.json()
}
await call('create','POST',403,'other')
const {filename}=await call('create','POST')
assert.equal((await call('list','GET')).length,1)
const path='restore?backup_name='+filename
const file=[...files.values()][0],original=file.text
file.text=()=>original()+' '
await call(path,'POST',409)
file.text=original
await call(path,'POST')
assert.equal(env.RESTORE_TARGET.s.prepare('SELECT full_name FROM teachers').get().full_name,'Сынақ')
await call(path,'POST',409)
assert.equal(source.prepare('SELECT count(*) n FROM tests').get().n,1)
await call(filename,'DELETE')
assert.equal(files.size,0)
console.log('Backup permissions, integrity, isolated restore, occupied target and deletion OK')
