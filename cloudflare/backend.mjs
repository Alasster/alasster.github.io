// Development only. Not referenced by the deployed health check.
// Accept local fixtures only. Never bind this entry to production or staging data.
import {cabinet} from './cabinet.mjs'
import {student} from './student.mjs'
export default {
 async fetch(req,env){
  const u=new URL(req.url)
  if(env.LOCAL_FIXTURES!=='yes'||!['localhost','127.0.0.1'].includes(u.hostname))return new Response(null,{status:404})
  if(req.headers.has('origin')&&req.headers.get('origin')!==u.origin)return new Response(null,{status:403})
  if(u.pathname.startsWith('/api/student/'))return student(req,env.GENERATOR,env.notify)
  if(u.pathname==='/api/health')return Response.json({ok:true})
  return cabinet(req,env.CABINET,env.catalog)
 }
}
