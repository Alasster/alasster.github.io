import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {cabinet} from './cabinet.mjs'
const s=new DatabaseSync(':memory:')
s.exec(readFileSync(new URL('cabinet.sql',import.meta.url),'utf8'))
const db={prepare(query){return {bind(...args){
 const stmt=s.prepare(query)
 return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>stmt.run(...args)}
}}}}
let checks=0
async function call(path,status,body,cookie='',method=body?'POST':'GET'){
 const r=await cabinet(new Request('https://example.invalid/'+path,{method,headers:{Cookie:cookie},body:body?JSON.stringify(body):undefined}),db,[])
 assert.equal(r.status,status,path)
 checks++
 return r
}
const email='demo@example.invalid',password='Пример-ә-123'
const details={email,first_name:'A',last_name:'B',password,role:'superadmin'}
await call('api/register',200,details)
await call('api/register',409,details)
await call('api/login',401,{username:email,password:'wrong'})
const login=await call('api/login',200,{username:email.toUpperCase(),password})
const user=(await login.json()).user
assert.equal(user.role,'user')
assert.equal('password_hash' in user,false)
const cookie=login.headers.get('Set-Cookie')
assert.ok(cookie.includes('HttpOnly')&&cookie.includes('Secure')&&!cookie.includes('Max-Age'))
const token=cookie.split(';')[0]
await call('api/users',403,null,token)
await call('api/me',200,null,token)
await call('api/me',400,{...details,new_password:password},token,'PATCH')
await call('api/me',200,{...details,class_name:'9 А'},token,'PATCH')
await call('api/logout',200,{},token)
await call('api/me',401,null,token)
const fixture=execFileSync('python',['-c',`import hashlib
s=bytes(range(16))
print(s.hex()+':'+hashlib.pbkdf2_hmac('sha256','Пример-ә-123'.encode(),s,310000).hex())`],{encoding:'utf8'}).trim()
s.prepare("UPDATE users SET password_hash=?,role='superadmin'").run(fixture)
const admin=await call('api/login',200,{username:email,password})
const adminCookie=admin.headers.get('Set-Cookie')
assert.ok(adminCookie.includes('Max-Age=604800'))
await call('api/users',200,null,adminCookie.split(';')[0])
const logout=await call('logout?return_to=//example.org',303,null,adminCookie.split(';')[0])
assert.equal(logout.headers.get('Location'),'/')
console.log(checks,'account checks including Python compatibility OK')
