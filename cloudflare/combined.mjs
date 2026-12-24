// Combined cabinet/generator mode. Retain the localhost and synthetic-data gates.
import backend from './backend.mjs'
import {session} from './cabinet.mjs'
import {withIntegrations} from './integrations.mjs'
const reply=(detail,status)=>Response.json({detail},{status,headers:{'Cache-Control':'no-store'}})
export async function cabinetTeacher(req,env){
 const u=await session(req,env.CABINET)
 if(!u)return reply('Требуется авторизация',401)
 if(!['teacher','admin','superadmin'].includes(u.role))return reply('Нет доступа',403)
 const q=(sql,...args)=>env.GENERATOR.prepare(sql).bind(...args)
 const select='SELECT id,username,full_name,created_at FROM teachers WHERE '
 const byId=id=>q(select+'id=?',id).first()
 if(u.role==='superadmin'){
  const match=await q(select+'lower(username)=lower(?)',u.username).first()
  if(match)return match
  // Never auto-assign the first historical account to an unrelated superadmin.
  if(String(u.id)===String(env.LEGACY_CABINET_ID)&&env.LEGACY_TEACHER_ID){
   return await byId(env.LEGACY_TEACHER_ID)??reply('Проверьте привязку владельца',503)
  }
  if(await q(select+"id NOT GLOB 'cabinet_*' LIMIT 1").first())return reply('Требуется привязка владельца',503)
 }
 const id='cabinet_'+u.id
 const found=await byId(id)
 if(found)return found
 await q("INSERT INTO teachers(id,username,password_hash,full_name,created_at) VALUES(?,?,'!disabled',?,?) ON CONFLICT(id) DO NOTHING",id,id,u.display_name||u.username,new Date().toISOString()).run()
 return byId(id)
}
export default {
 async fetch(req,env){
  const {hostname,pathname:p,origin}=new URL(req.url)
  if(env.LOCAL_FIXTURES!=='yes'||!['localhost','127.0.0.1'].includes(hostname))return new Response(null,{status:404})
  if(req.headers.has('origin')&&req.headers.get('origin')!==origin)return new Response(null,{status:403})
  if(/^\/api\/teacher\/(login|logout)$/.test(p))return reply('Вход через кабинет',404)
  const bindings=withIntegrations(env)
  if(/^\/api\/(teacher|tests|tasks|launches|backup|upload|site)(\/|$)/.test(p)){
   const teacher=await cabinetTeacher(req,bindings)
   if(teacher instanceof Response)return teacher
   if(p==='/api/teacher/me')return req.method==='GET'?Response.json(teacher,{headers:{'Cache-Control':'no-store'}}):reply('Метод недоступен',405)
   bindings.authenticateTeacher=async()=>teacher
  }
  return backend.fetch(req,bindings)
 },
 queue:(batch,env)=>backend.queue(batch,withIntegrations(env)),
 scheduled:backend.scheduled
}
