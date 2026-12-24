import {createHash,randomBytes,pbkdf2,timingSafeEqual} from 'node:crypto'
import {Buffer} from 'node:buffer'
const digest=s=>createHash('sha256').update(s).digest('hex')
const cookie='bagalau_teacher_session'
const tokens=req=>[req.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1],req.headers.get('Cookie')?.match(/(?:^|;\s*)bagalau_teacher_session=([^;]+)/)?.[1]].filter(Boolean)
const reply=(d,status=200,token)=>Response.json(d,{status,headers:{'Cache-Control':'no-store',...(token===undefined?{}:{'Set-Cookie':cookie+'='+token+'; HttpOnly; Secure; Path=/; SameSite=Lax; Max-Age='+(token?604800:0)})}})
export async function principal(req,db){
 const token=tokens(req)[0]
 if(!token)return null
 return db.prepare('SELECT t.id,t.username,t.full_name FROM teachers t JOIN teacher_sessions s ON s.teacher_id=t.id WHERE s.token_hash=? AND s.expires_at>unixepoch()').bind(digest(token)).first()
}
export async function teacherAuth(req,db){
 const path=new URL(req.url).pathname
 if(path==='/api/teacher/me'&&req.method==='GET'){
  const user=await principal(req,db)
  return user?reply(user):reply({detail:'Требуется вход'},401)
 }
 if(req.method!=='POST')return reply({detail:'Method Not Allowed'},405)
 if(path==='/api/teacher/logout'){
  const ops=[...new Set(tokens(req))].map(t=>db.prepare('DELETE FROM teacher_sessions WHERE token_hash=?').bind(digest(t)))
  if(ops.length)await db.batch(ops)
  return reply({ok:true},200,'')
 }
 const b=await req.json().catch(()=>null)
 if(typeof b?.username!=='string'||typeof b.password!=='string'||b.password.length>4096)return reply({detail:'Проверьте данные'},422)
 const row=await db.prepare('SELECT id,username,full_name,password_hash FROM teachers WHERE username=?').bind(b.username.trim()).first()
 const [salt,expected]=(row?.password_hash||'').split(':')
 const key=await new Promise((resolve,reject)=>pbkdf2(b.password,salt||'invalid',100000,32,'sha256',(e,v)=>e?reject(e):resolve(v)))
 if(!row||!/^[0-9a-f]{64}$/.test(expected)||!timingSafeEqual(key,Buffer.from(expected,'hex')))return reply({detail:'Неверное имя пользователя или пароль'},400)
 const token=randomBytes(32).toString('base64url')
 await db.batch([db.prepare('DELETE FROM teacher_sessions WHERE expires_at<=unixepoch()').bind(),
  db.prepare('INSERT INTO teacher_sessions(token_hash,teacher_id,expires_at) VALUES(?,?,unixepoch()+604800)').bind(digest(token),row.id)])
 const {password_hash,...teacher}=row
 return reply({teacher,token},200,token)
}
