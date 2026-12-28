import {randomBytes,randomUUID} from 'node:crypto'
import {cents} from './grade.mjs'
const reply=(d,status=200)=>Response.json(d,{status,headers:{'Cache-Control':'no-store'}})
const fail=(status,detail)=>reply({detail},status)
const norm=x=>x.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu,' ')
const utc=x=>Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(x)?x:x+'Z')
const tasks=(l,v)=>JSON.parse(l.snapshot_tasks_json||'[]').filter(t=>[v,'all','1,2'].includes(String(t.variant||'1')))
// principal must come from server-side authentication.
export async function teacher(req,db,principal,rooms){
 if(!principal?.id)return fail(401,'Требуется вход')
 const m=/^\/api\/launches\/([^/]+)\/(stream|students)(?:\/([^/]+)(?:\/(action|results-visibility))?)?$/.exec(new URL(req.url).pathname)
 if(!m||m[2]==='stream'&&m[3])return fail(404,'Not Found')
 const [,lid,route,id,op]=m
 const removing=route==='students'&&id&&!op&&req.method==='DELETE'
 if(id&&!op&&!removing)return fail(405,'Method Not Allowed')
 if(!removing&&req.method!==(op==='action'?'POST':op?'PUT':'GET'))return fail(405,'Method Not Allowed')
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const launch=await q('SELECT * FROM launches WHERE id=? AND teacher_id=?',lid,principal.id).first()
 if(!launch)return fail(404,'Запуск не найден')
 const room=rooms(lid)
 if(route==='stream')return room.subscribe(null,{status:'connected'},req.signal)
 if(!op&&!removing){
  const rows=(await q(`SELECT s.*,count(CASE WHEN b.answer_json NOT IN ('""','null') THEN 1 END) answered_count,
   sum(coalesce(b.final_score,0)) total_score FROM student_attempts s LEFT JOIN student_answers b ON b.attempt_id=s.id
   WHERE s.launch_id=? AND s.status!='removed' AND coalesce(s.hidden_from_live,0)=0 GROUP BY s.id ORDER BY s.created_at DESC`,lid).all()).results
  const online=room.onlineIds?await room.onlineIds():null
  return reply(rows.map(({attempt_token,device_token,ip_address,user_agent,...a})=>{
   const variant=String(a.variant||'1'),vTasks=tasks(launch,variant),n=vTasks.length
   const max_score=cents(vTasks.reduce((sum,t)=>sum+Number(t.max_score||1),0))
   return {...a,variant,task_count:n,max_score,total_score:cents(a.total_score||0),is_away:!!a.is_away,
    is_online:(online?online.has(a.id):room.online(a.id))||!!(a.last_heartbeat&&Date.now()-utc(a.last_heartbeat)<=45000),
    progress_pct:n?Math.round(a.answered_count*1000/n)/10:0,
    launch_publish_scores:launch.publish_scores,launch_publish_answers:launch.publish_answers,launch_publish_comments:launch.publish_comments,
    results_published:!!(a.publish_results_override??(launch.publish_scores||launch.publish_answers||launch.publish_comments))}
  }))
 }
 const body=removing?{action:'remove'}:await req.json().catch(()=>null)
 if(!body)return fail(422,'Нет параметров')
 const a=await q('SELECT * FROM student_attempts WHERE id=? AND launch_id=?',id,lid).first()
 if(!a)return fail(404,'Попытка не найдена')
 const where=' WHERE id=? AND launch_id=? AND status=? AND server_deadline IS ? AND variant IS ? AND attempt_token=? AND EXISTS(SELECT 1 FROM launches WHERE id=? AND teacher_id=?) RETURNING id'
 const update=(sql,...args)=>q('UPDATE student_attempts SET '+sql+where,...args,id,lid,a.status,a.server_deadline,a.variant,a.attempt_token,lid,principal.id)
 const finished=['submitted','time_expired'].includes(a.status)
 if(op==='results-visibility'){
  if(!finished)return fail(400,'Результаты можно выдавать только после сдачи работы')
  if(typeof body.enabled!=='boolean')return fail(422,'enabled')
  if(!await update('publish_results_override=?',+body.enabled).first())return fail(409,'Обновите данные')
  await room.publish('student_results_visibility_changed',{attempt_id:id,enabled:body.enabled})
  return reply({ok:true,enabled:body.enabled})
 }
 const {action}=body,info={attempt_id:id,action},out={ok:true},now=new Date().toISOString()
 let change
 if(removing&&['true','1'].includes(new URL(req.url).searchParams.get('permanent'))){
  const result=await db.batch([q('DELETE FROM student_attempts'+where,id,lid,a.status,a.server_deadline,a.variant,a.attempt_token,lid,principal.id),
   q("INSERT INTO audit_logs(id,launch_id,action,details_json,created_at) SELECT ?,?,'student_retake_allowed',?,? WHERE changes()=1",randomUUID(),lid,JSON.stringify({attempt_id:id,identity:[norm(a.student_name),norm(a.student_class)]}),now),
   q('DELETE FROM logic_attempt_tasks WHERE attempt_id=? AND NOT EXISTS(SELECT 1 FROM student_attempts WHERE id=?)',id,id)])
  if(!result[0].results.length)return fail(409,'Обновите данные')
  await room.publish('student_removed',{attempt_id:id})
  await room.disconnect(id)
  return reply({ok:true})
 }
 if(a.status==='removed'||a.hidden_from_live)return fail(409,'Попытка скрыта')
 switch(action){
 case 'admit':case 'block':case 'unblock':{
  if(finished)return fail(409,'Работа уже сдана')
  const states={admit:'approved',block:'blocked',unblock:'in_progress'}
  if(action==='admit'&&!['approved','in_waiting','waiting_approval'].includes(a.status)||action==='unblock'&&a.status!=='blocked')return fail(409,'Статус изменился')
  if(action==='unblock'&&a.server_deadline){
   const prevBlock=await q("SELECT created_at FROM audit_logs WHERE launch_id=? AND action='student_action' AND details_json LIKE ? AND details_json LIKE '%\"block\"%' ORDER BY created_at DESC LIMIT 1",lid,`%"${id}"%`).first()
   const t=utc(a.server_deadline),bAt=prevBlock?.created_at?utc(prevBlock.created_at):NaN
   if(Number.isFinite(t)&&Number.isFinite(bAt)){
    const pausedMs=Math.max(0,Date.now()-bAt)
    const nextDeadline=new Date(t+pausedMs).toISOString()
    info.server_deadline=out.server_deadline=nextDeadline
    change=update('status=?,server_deadline=?',states[action],nextDeadline);break
   }
  }
  change=update('status=?',states[action]);break
 }
 case 'set_variant':{
  if(!['approved','in_waiting','waiting_approval'].includes(a.status))return fail(400,'Смена варианта доступна до начала работы')
  const v=String(body.variant??(a.variant==='2'?'1':'2'))
  if(!['1','2'].includes(v)||!tasks(launch,v).length)return fail(400,'Вариант недоступен')
  info.variant=out.variant=v
  change=update('variant=?',v);break
 }
 case 'add_time':{
  const n=body.extra_minutes??5,t=a.server_deadline?utc(a.server_deadline):NaN
  if(!Number.isSafeInteger(n)||n<=0||finished)return fail(400,'Проверьте срок работы')
  const nextDeadline=Number.isFinite(t)?new Date(t+n*60000).toISOString():null
  info.extra_minutes=out.extra_minutes=n
  if(nextDeadline)info.server_deadline=out.server_deadline=nextDeadline
  change=nextDeadline
   ?update('server_deadline=?,extra_time_minutes=coalesce(extra_time_minutes,0)+?',nextDeadline,n)
   :update('extra_time_minutes=coalesce(extra_time_minutes,0)+?',n)
  break
 }
 case 'allow_extra_attempt':change=update('allow_extra_attempt=1');break
 case 'reset_session':
  out.new_token=randomBytes(32).toString('base64url')
  out.recovery_url='/exam/'+encodeURIComponent(lid)+'?recovery_token='+out.new_token
  change=update('attempt_token=?',out.new_token);break
 case 'remove':{
  const answered="EXISTS(SELECT 1 FROM student_answers WHERE attempt_id=student_attempts.id AND answer_json NOT IN ('','null'))"
  change=update('hidden_from_live=1,server_deadline=NULL'+(finished||a.submitted_at?'':`,status=CASE WHEN ${answered} THEN 'time_expired' ELSE 'removed' END,submitted_at=CASE WHEN ${answered} THEN ? ELSE NULL END`),...(finished||a.submitted_at?[]:[now]))
  break
 }
 default:return fail(422,'Неизвестное действие')
 }
 const audit=(kind,data)=>q('INSERT INTO audit_logs(id,launch_id,action,details_json,created_at) SELECT ?,?,?,?,? WHERE changes()=1',randomUUID(),lid,kind,JSON.stringify(data),now)
 const ops=[change,audit('student_action',{...info,extra_minutes:action==='add_time'?body.extra_minutes??5:null})]
 if(action==='remove')ops.push(audit('student_retake_allowed',{attempt_id:id,identity:[norm(a.student_name),norm(a.student_class)]}))
 const [result]=await db.batch(ops)
 if(!result.results.length)return fail(409,'Обновите данные')
 if(removing)await room.publish('student_removed',{attempt_id:id})
 else if(action!=='reset_session')await room.publish('student_action_applied',info)
 if(action==="reset_session"||action==="remove")await room.disconnect(id)
 return reply(out)
}
