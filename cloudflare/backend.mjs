export {PasswordRoom} from './password-room.mjs'
import {content,lessonPage} from './content.mjs'
import {ksp,processJob} from './ksp.mjs'
import {backup} from './backup.mjs'
import {distributedRooms} from './rooms.mjs'
export {LaunchRoom} from './rooms.mjs'
import {grade} from './grade.mjs'
import {expireNext} from './finalize.mjs'
import {teacherAuth,principal} from './teacher-auth.mjs'
import {author} from './author.mjs'
import {launches} from './launches.mjs'
// Development only. Not referenced by the deployed health check.
// Accept local fixtures only. Never bind this entry to production or staging data.
import {cabinet,session} from './cabinet.mjs'
import {student} from './student.mjs'
import {teacher} from './teacher.mjs'
import {localRooms} from './live.mjs'
const local=localRooms()
const hub=env=>env.ROOMS?distributedRooms(env.ROOMS):local
export default {
 async queue(batch,env){
  if(env.LOCAL_FIXTURES!=='yes'||!env.KSP_PROVIDER)throw Error('Missing KSP provider')
  for(const item of batch.messages)await processJob(env.CABINET,item.body.id,env.KSP_PROVIDER)
 },
 async scheduled(event,env){
  if(env.LOCAL_FIXTURES==='yes')return expireNext(env.GENERATOR,hub(env))
 },
 async fetch(req,env){
  const u=new URL(req.url),rooms=hub(env)
  if(env.LOCAL_FIXTURES!=='yes'||!['localhost','127.0.0.1'].includes(u.hostname))return new Response(null,{status:404})
  if(req.headers.has('origin')&&req.headers.get('origin')!==u.origin)return new Response(null,{status:403})
  if(u.pathname==='/api/ksp'||u.pathname.startsWith('/api/ksp/'))return ksp(req,env.CABINET,await session(req,env.CABINET),env.catalog,env.KSP_QUEUE)
  if(u.pathname.startsWith('/static/uploads/'))return content(req,env,null)
  if(['/api/upload/image','/api/site/create_lesson','/api/site/delete_lesson'].includes(u.pathname))
   return content(req,env,await (env.authenticateTeacher?env.authenticateTeacher(req):principal(req,env.GENERATOR)))
  if(u.pathname.endsWith('.html')&&req.method==='GET'&&env.GENERATED_LESSONS==='yes')return lessonPage(req,env.GENERATOR)
  if(u.pathname==='/api/lesson-catalog'&&req.method==='GET')return Response.json(env.PUBLIC_CATALOG??{})
  if(['/api/teacher/login','/api/teacher/logout','/api/teacher/me'].includes(u.pathname))return teacherAuth(req,env.GENERATOR)
  if(u.pathname.startsWith('/api/backup/'))return backup(req,env,await (env.authenticateTeacher?env.authenticateTeacher(req):principal(req,env.GENERATOR)))
  if(u.pathname==='/api/teacher/python/check'&&req.method==='POST'){
   const user=await (env.authenticateTeacher?env.authenticateTeacher(req):principal(req,env.GENERATOR))
   if(!user?.id)return Response.json({detail:'Требуется вход'},{status:401})
   const body=await req.json().catch(()=>null),t=body?.task
   if(t?.question_type!=='python_code'||typeof body.code!=='string'||!Number.isFinite(t.max_score??1)||(t.max_score??1)<0)return Response.json({detail:'Проверьте задание Python'},{status:400})
   const [score,is_graded]=grade('python_code',body.code,t.answer_key,t.max_score??1)
   return Response.json({score,is_graded},{headers:{'Cache-Control':'no-store'}})
  }
  if(u.pathname.startsWith('/api/student/'))return student(req,env.GENERATOR,env.notify||((id,event,data)=>rooms(id).publish(event,data)),rooms)
  if(/^\/api\/(tests|tasks|launches)(\/|$)/.test(u.pathname)){
   const handler=!u.pathname.startsWith('/api/launches')?author:/^\/api\/launches\/[^/]+\/(stream|students)(\/|$)/.test(u.pathname)?teacher:launches
   return handler(req,env.GENERATOR,await (env.authenticateTeacher?env.authenticateTeacher(req):principal(req,env.GENERATOR)),rooms)
  }
  if(u.pathname==='/api/health')return Response.json({ok:true})
  return cabinet(req,env.CABINET,env.catalog,env.sendReset,env.PASSWORDS)
 }
}
