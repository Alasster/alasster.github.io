import {expireNext} from './finalize.mjs'
import {teacherAuth,principal} from './teacher-auth.mjs'
import {author} from './author.mjs'
import {launches} from './launches.mjs'
// Development only. Not referenced by the deployed health check.
// Accept local fixtures only. Never bind this entry to production or staging data.
import {cabinet} from './cabinet.mjs'
import {student} from './student.mjs'
import {teacher} from './teacher.mjs'
import {localRooms} from './live.mjs'
const rooms=localRooms()
export default {
 async scheduled(event,env){
  if(env.LOCAL_FIXTURES==='yes')return expireNext(env.GENERATOR,rooms)
 },
 async fetch(req,env){
  const u=new URL(req.url)
  if(env.LOCAL_FIXTURES!=='yes'||!['localhost','127.0.0.1'].includes(u.hostname))return new Response(null,{status:404})
  if(req.headers.has('origin')&&req.headers.get('origin')!==u.origin)return new Response(null,{status:403})
  if(['/api/teacher/login','/api/teacher/logout','/api/teacher/me'].includes(u.pathname))return teacherAuth(req,env.GENERATOR)
  if(u.pathname.startsWith('/api/student/'))return student(req,env.GENERATOR,env.notify||((id,event,data)=>rooms(id).publish(event,data)),rooms)
  if(/^\/api\/(tests|tasks|launches)(\/|$)/.test(u.pathname)){
   const handler=!u.pathname.startsWith('/api/launches')?author:/^\/api\/launches\/[^/]+\/(stream|students)(\/|$)/.test(u.pathname)?teacher:launches
   return handler(req,env.GENERATOR,await (env.authenticateTeacher?env.authenticateTeacher(req):principal(req,env.GENERATOR)),rooms)
  }
  if(u.pathname==='/api/health')return Response.json({ok:true})
  return cabinet(req,env.CABINET,env.catalog,env.sendReset)
 }
}
