import {attemptView,results,submit} from './attempt.mjs'
import {join} from './join.mjs'
// Private staging handlers. The legacy content hash is only a change detector.
import {createHash,randomUUID} from 'node:crypto'
import {cents} from './grade.mjs'
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const fail=(n,detail)=>reply({detail},n)
const variant=(task,v)=>[v,'all','1,2'].includes(String(task.variant||'1'))
const sum=tasks=>cents(tasks.reduce((a,t)=>a+Number(t.max_score??1),0))
const instant=s=>s?Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(s)?s:s+'Z'):NaN
const colors=l=>({bg_color_v1:l.bg_color_v1||'#fce8e6',bg_color_v2:l.bg_color_v2||'#e6f4ea'})
async function check(db,id){
 const row=await db.prepare(`SELECT l.id,l.title,l.status,l.allowed_classes_json,l.duration_minutes,l.timezone,
 l.scheduled_start,l.scheduled_end,l.manual_approval,l.bg_color,l.bg_color_v1,l.bg_color_v2,l.snapshot_tasks_json,
 t.subject,t.grade_level,t.exam_type,t.instructions,t.class_letters_json
 FROM launches l JOIN tests t ON l.test_id=t.id WHERE l.id=?`).bind(id).first()
 if(!row)return fail(404,'Работа не найдена. Проверьте адрес ссылки.')
 const {snapshot_tasks_json,allowed_classes_json,...info}=row
 const tasks=JSON.parse(snapshot_tasks_json||'[]')
 for(const v of ['1','2']){
  const selected=tasks.filter(t=>variant(t,v))
  info['task_count_v'+v]=selected.length
  info['max_score_v'+v]=sum(selected)
  info['has_v'+v]=!!selected.length
 }
 return reply({...info,...colors(row),allowed_classes:JSON.parse(allowed_classes_json),class_letters:JSON.parse(row.class_letters_json||'[]'),
  task_count:tasks.length,total_max_score:sum(tasks),has_distinct_variants:info.has_v1&&info.has_v2})
}
export async function student(request,db,notify=async()=>{},rooms){
 const url=new URL(request.url)
 const launch=/^\/api\/student\/check\/([^/]+)$/.exec(url.pathname)
 if(launch&&request.method==='GET')return check(db,launch[1])
 const entry=/^\/api\/student\/join\/([^/]+)$/.exec(url.pathname)
 if(entry&&request.method==='POST')return join(request,db,entry[1],notify)
 const action=/^\/api\/student\/(python\/run|stream|save|batch_save|heartbeat|tab-event|start|change-variant|attempt|submit|results)$/.exec(url.pathname)?.[1]
 if(!action)return fail(404,'Not Found')
 if(request.method!==(['stream','attempt','results'].includes(action)?'GET':'POST'))return fail(405,'Method Not Allowed')
 const token=request.headers.get('X-Attempt-Token')||request.headers.get('Cookie')?.match(/(?:^|;\s*)bagalau_student_token=([^;]+)/)?.[1]||url.searchParams.get('token')
 if(!token)return fail(401,'Сессия ученика не найдена. Пожалуйста, войдите в работу снова.')
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 if(action==='heartbeat'){
  const now=Date.now(),iso=new Date(now).toISOString().replace('Z','000+00:00')
  // A teacher can change admission or timing while the client is reconnecting.
  // Update presence and read the current view in one D1 transaction.
  const [,view]=await db.batch([
   q(`UPDATE student_attempts SET last_heartbeat=? WHERE attempt_token=? AND status!='removed'
      AND (last_heartbeat IS NULL OR julianday(last_heartbeat) IS NULL OR julianday(last_heartbeat)<julianday(?))`,iso,token,iso),
   q(`SELECT s.status,s.server_deadline,s.variant,l.status AS launch_status,l.duration_minutes,
      l.bg_color_v1,l.bg_color_v2,l.snapshot_tasks_json FROM student_attempts s JOIN launches l ON l.id=s.launch_id
      WHERE s.attempt_token=? AND s.status!='removed'`,token)
  ])
  const a=view.results[0]
  if(!a)return fail(401,'Сессия недействительна')
  const deadline=instant(a.server_deadline)
  const {bg_color_v1,bg_color_v2}=colors(a)
  const content_hash=createHash('md5').update([a.snapshot_tasks_json,a.duration_minutes,bg_color_v1,bg_color_v2].join(':')).digest('hex').slice(0,12)
  return reply({status:a.status,launch_status:a.launch_status,server_now:iso,server_deadline:a.server_deadline,
   remaining_seconds:Number.isFinite(deadline)?Math.max(0,Math.floor((deadline-now)/1000)):null,
   duration_minutes:a.duration_minutes,bg_color_v1,bg_color_v2,bg_color:a.variant==='2'?bg_color_v2:bg_color_v1,content_hash})
 }
 const a=await q(`SELECT s.id,s.student_name,s.student_class,s.started_at,s.submitted_at,s.confirmation_code,s.publish_results_override,s.launch_id,s.variant,s.status,s.server_deadline,s.extra_time_minutes,l.status AS launch_status,
 l.duration_minutes,l.allow_back_nav,l.show_all_at_once,l.publish_scores,l.publish_answers,l.publish_comments,l.shuffle_options,l.shuffle_questions,(SELECT quarter FROM tests WHERE id=l.test_id) AS quarter,l.bg_color_v1,l.bg_color_v2,l.snapshot_tasks_json FROM student_attempts s JOIN launches l ON l.id=s.launch_id
 WHERE s.attempt_token=? AND s.status!='removed'`,token).first()
 if(!a)return fail(401,'Сессия недействительна')
 const now=Date.now(),iso=new Date(now).toISOString().replace('Z','000+00:00'),deadline=instant(a.server_deadline)
 if(action==='stream')return rooms?rooms(a.launch_id).subscribe(a.id,{status:a.status,launch_status:a.launch_status,server_deadline:a.server_deadline},request.signal):fail(503,'Stream unavailable')
 if(action==='attempt')return attemptView(db,a,iso)
 if(action==='results')return results(db,a)
 if(action==='submit')return submit(db,a,token,await request.json().catch(()=>null),iso,deadline,notify)
 if(action==='start'){
  if(a.status==='in_progress')return reply({ok:true,status:'in_progress'})
  if(!['approved','in_waiting'].includes(a.status))return fail(403,'Вы пока не можете начать работу. Дождитесь разрешения учителя.')
  if(a.launch_status!=='active')return fail(403,'Учитель ещё не активировал проведение работы')
  const minutes=(a.duration_minutes||0)+(a.extra_time_minutes||0)
  const end=minutes>0?new Date(now+minutes*60000).toISOString():null
  const row=await q(`UPDATE student_attempts SET status='in_progress',started_at=?,server_deadline=?
    WHERE id=? AND attempt_token=? AND status IN ('approved','in_waiting') AND extra_time_minutes IS ?
    AND EXISTS(SELECT 1 FROM launches WHERE id=? AND status='active' AND duration_minutes IS ?) RETURNING started_at,server_deadline`,
    iso,end,a.id,token,a.extra_time_minutes,a.launch_id,a.duration_minutes).first()
  if(!row){
   const current=await q('SELECT status FROM student_attempts WHERE id=? AND attempt_token=?',a.id,token).first()
   if(current?.status==='in_progress')return reply({ok:true,status:'in_progress'})
   return fail(409,'Статус изменился')
  }
  await notify(a.launch_id,'student_started',{attempt_id:a.id,status:'in_progress'})
  return reply({ok:true,status:'in_progress',...row})
 }
 const body=await request.json().catch(()=>null)
 if(action==='python/run'){
  if(a.status!=='in_progress'||now>deadline)return fail(403,'Запуск доступен только во время выполнения работы')
  if(typeof body?.answer!=='string'||[...body.answer].length>12000)return fail(400,'Проверьте длину кода')
  const found=JSON.parse(a.snapshot_tasks_json).some(t=>t.id===body.task_id&&variant(t,a.variant||'1')&&t.question_type==='python_code')
  return found?reply({ok:true,engine:'python-studio'}):fail(404,'Задание не найдено')
 }
 if(action==='change-variant'){
  if(!body)return fail(422,'Invalid input')
  const v=String(body.variant)==='2'?'2':'1'
  const row=await q("UPDATE student_attempts SET variant=? WHERE id=? AND attempt_token=? AND status IN ('in_waiting','approved','waiting_approval') RETURNING variant",v,a.id,token).first()
  return row?reply({ok:true,variant:v}):fail(400,'Нельзя сменить вариант после начала выполнения работы')
 }
 if(action==='tab-event'){
  if(typeof body?.event!=='string')return fail(422,'Invalid input')
  const away=Number(body.event==='away')
  const event=await q(`UPDATE student_attempts SET last_heartbeat=?,is_away=?,tab_switches_count=COALESCE(tab_switches_count,0)+?
   WHERE id=? AND attempt_token=? AND status IN ('in_progress','approved','in_waiting') RETURNING tab_switches_count`,iso,away,away,a.id,token).first()
  if(!event)return reply({ok:true})
  const data={...event,is_away:!!away}
  await notify(a.launch_id,'student_tab_switch',{attempt_id:a.id,student_name:a.student_name,event:body.event,...data})
  return reply({ok:true,...data})
 }
 const batch=action==='batch_save'
 if(a.status!=='in_progress')return fail(403,batch?'Попытка не активна':'Сохранение невозможно: попытка не активна')
 if(now>deadline+10000)return fail(403,'Время на выполнение работы истекло')
 const items=batch?body?.answers:[body]
 if(!Array.isArray(items)||items.some(x=>typeof x?.task_id!=='string'||!Number.isSafeInteger(x.version)||!Object.hasOwn(x,'answer')))return fail(422,'Invalid input')
 const allowed=new Set(JSON.parse(a.snapshot_tasks_json).filter(t=>variant(t,a.variant||'1')).map(t=>String(t.id)))
 if(items.some(x=>!allowed.has(x.task_id)))return fail(400,'Задание не принадлежит варианту этой попытки')
 const stamp=iso.slice(0,-6)
 // Conditional UPSERT and version reads share a transaction. Never overwrite a newer answer.
 const guard="id=? AND attempt_token=? AND status='in_progress' AND variant IS ? AND server_deadline IS ? AND (server_deadline IS NULL OR julianday(server_deadline) IS NULL OR julianday('now')<=julianday(server_deadline)+10.0/86400)"
 const params=[a.id,token,a.variant,a.server_deadline]
 const writes=items.map(x=>q(`INSERT INTO student_answers(id,attempt_id,task_id,answer_json,version,updated_at)
  SELECT ?,id,?,?,1,? FROM student_attempts WHERE ${guard}
  ON CONFLICT(attempt_id,task_id) DO UPDATE SET answer_json=excluded.answer_json,updated_at=excluded.updated_at,version=student_answers.version+1
  WHERE student_answers.version<=? RETURNING version`,randomUUID(),x.task_id,JSON.stringify(x.answer),stamp,...params,x.version))
 const out=await db.batch([...writes,
  q('SELECT task_id,version FROM student_answers WHERE attempt_id=?',a.id),
  q('UPDATE student_attempts SET last_saved_at=? WHERE '+guard+(batch?'':' AND (SELECT updated_at FROM student_answers WHERE attempt_id=student_attempts.id AND task_id=?)=?')+' RETURNING id',stamp,...params,...(batch?[]:[items[0].task_id,stamp])),
  q('SELECT id FROM student_attempts WHERE '+guard,...params)])
 if(!out.at(-1).results.length)return fail(403,'Попытка уже завершена')
 const versions=new Map(out.at(-3).results.map(x=>[x.task_id,x.version]))
 if(batch)return reply({ok:true,saved_versions:Object.fromEntries(items.map(x=>[x.task_id,versions.get(x.task_id)]))})
 if(!out[0].results.length)return reply({ok:false,conflict:true,server_version:versions.get(items[0].task_id)})
 return reply({ok:true,version:out[0].results[0].version,saved_at:stamp})
}
