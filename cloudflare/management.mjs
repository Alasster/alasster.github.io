import {encode} from './accounts.mjs'
import {randomInt,createHash} from 'node:crypto'
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const fail=(detail='Проверьте данные',status=400)=>reply({detail},status)
const hash=(email,code)=>createHash('sha256').update(email+':'+code).digest('hex')
export async function recovery(req,db,send,service){
 const path=new URL(req.url).pathname
 const b=await req.json().catch(()=>null)
 if(typeof b?.email!=='string')return fail()
 const email=b.email.toLowerCase().trim()
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return fail()
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const now=Math.floor(Date.now()/1000)
 if(path==='/api/forgot-password'){
  if(!send)return fail('Почта не настроена',503)
  const code=String(randomInt(1000,10000))
  const created=await q(`INSERT INTO password_resets(email,code_hash,attempts_left,expires_at,created_at)
   SELECT username,?,5,?,? FROM users WHERE username=? AND NOT EXISTS
   (SELECT 1 FROM password_resets WHERE email=? AND created_at>?) RETURNING id`,hash(email,code),now+600,now,email,email,now-60).first()
  if(!created){
   if(!await q('SELECT id FROM users WHERE username=?',email).first())return fail('Пользователь не найден',404)
   return fail('Подождите одну минуту',429)
  }
  await q('DELETE FROM password_resets WHERE email=? AND id<?',email,created.id).run()
  try{
   if(!await send(email,code))throw Error()
  }catch{
   await q('DELETE FROM password_resets WHERE id=?',created.id).run()
   return fail('Письмо не отправлено',503)
  }
  return reply({ok:true,message:'Код отправлен на вашу почту'})
 }
 if(typeof b.code!=='string')return fail()
 const digest=hash(email,b.code.trim())
 const verified=await q(`UPDATE password_resets SET attempts_left=attempts_left-(code_hash<>?)
  WHERE id=(SELECT max(id) FROM password_resets WHERE email=?) AND expires_at>? AND attempts_left>0
  RETURNING id,code_hash`,digest,email,now).first()
 if(!verified||verified.code_hash!==digest)return fail('Код неверен или устарел')
 if(path==='/api/verify-reset-code')return reply({ok:true,message:'Код подтверждён'})
 if(typeof b.password!=='string'||[...b.password].length<8||b.password!==b.password_confirm)return fail()
 const password=await encode(b.password,service)
 const [result]=await db.batch([
  q(`UPDATE users SET password_hash=? WHERE username=? AND EXISTS(SELECT 1 FROM password_resets WHERE id=? AND email=? AND code_hash=? AND attempts_left>0 AND expires_at>unixepoch()) RETURNING id`,password,email,verified.id,email,digest),
  q('DELETE FROM sessions WHERE changes()=1 AND user_id=(SELECT id FROM users WHERE username=?)',email),
  q('DELETE FROM password_resets WHERE id=?',verified.id)])
 return result.results.length?reply({ok:true,message:'Пароль успешно изменён'}):fail('Код устарел')
}
export async function manage(req,db,user,id,action,service){
 if(user?.role!=='superadmin')return fail('Недостаточно прав',user?403:401)
 if(req.method!==(action==='password'?'POST':action?'PATCH':'DELETE'))return fail('Method Not Allowed',405)
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const b=action?await req.json().catch(()=>null):{}
 if(!b||typeof b!=='object')return fail()
 if(id===user.id&&(!action||action==='password'||action==='role'&&b.role!=='superadmin'))return fail()
 const clean=k=>typeof b[k]==='string'?b[k].trim():''
 const data={},ops=[]
 if(!action)ops.push(q('DELETE FROM users WHERE id=? RETURNING id',id))
 if(action==='class'||action==='name'&&'class_name' in b)data.class_name=clean('class_name')
 if(action==='name'){
  data.first_name=clean('first_name')
  data.last_name=clean('last_name')
  data.display_name=clean('display_name')||(data.first_name+' '+data.last_name).trim()
  if(!data.display_name)return fail()
 }
 if(action==='role'){
  if(!['user','teacher','admin','superadmin'].includes(b.role))return fail()
  data.role=b.role
 }
 if(action==='password'){
  if(typeof b.new_password!=='string'||[...b.new_password].length<8||b.new_password!==b.new_password_confirm)return fail()
  ops.push(q('UPDATE users SET password_hash=? WHERE id=? RETURNING id',await encode(b.new_password,service),id))
 }
 if(Object.keys(data).length)ops.push(q('UPDATE users SET '+Object.keys(data).map(k=>k+'=?')+' WHERE id=? RETURNING id',...Object.values(data),id))
 if(action==='password'||action==='role')ops.push(q('DELETE FROM sessions WHERE user_id=?',id))
 if(!action||action==='password')ops.unshift(q('DELETE FROM password_resets WHERE email=(SELECT username FROM users WHERE id=?)',id))
 const rows=await db.batch(ops)
 return rows.some(r=>r.results?.length)?reply({ok:true,...data}):fail('Пользователь не найден',404)
}
