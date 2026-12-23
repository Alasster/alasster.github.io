import {download} from './reports.mjs'
import {randomUUID} from 'node:crypto'
import {queries,snapshot,deadlines} from './author.mjs'
import {submit} from './attempt.mjs'
import {cents} from './grade.mjs'
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const fail=(detail='Проверьте параметры',status=400)=>reply({detail},status)
const missing=()=>fail('Запуск не найден',404)
const flags=['manual_approval','publish_scores','publish_answers','publish_comments']
const colors=['bg_color','bg_color_v1','bg_color_v2']
const info=l=>({...l,allowed_classes:JSON.parse(l.allowed_classes_json)})
const done="s.status IN ('submitted','time_expired')"
export async function launches(req,db,user,rooms){
 if(!user?.id)return fail('Требуется вход',401)
 const u=new URL(req.url),method=req.method,owner=user.id
 const m=/^\/api\/launches(?:\/([^/]+)(?:\/(status|settings|grading|grade|export.csv|export.xlsx))?)?$/.exec(u.pathname)
 if(!m)return missing()
 const [,id,op]=m,{q,insert,update,all}=queries(db)
 const b=['POST','PUT'].includes(method)?await req.json().catch(()=>null):{}
 if(!b||typeof b!=='object'||Array.isArray(b))return fail()
 const now=new Date().toISOString()
 const base='SELECT l.*,t.subject,t.grade_level,t.quarter,t.exam_type,t.instructions,t.learning_objectives,t.assessment_criteria FROM launches l JOIN tests t ON t.id=l.test_id WHERE l.teacher_id=?'
 const audit=(lid,action,details)=>insert('audit_logs',{id:randomUUID(),launch_id:lid,action,details_json:JSON.stringify(details),created_at:now})
 if(!id&&method==='POST'){
  if(typeof b.test_id!=='string'||!Array.isArray(b.allowed_classes)||!b.allowed_classes.every(x=>typeof x==='string')||!Number.isInteger(b.duration_minutes??45)||(b.duration_minutes??45)<0)return fail()
  const test=await q('SELECT * FROM tests WHERE id=? AND teacher_id=?',b.test_id,owner).first()
  if(!test)return missing()
  const rows=await all('SELECT * FROM tasks WHERE test_id=? ORDER BY order_index',test.id)
  if(!rows.length)return fail('Добавьте задания')
  const lid=randomUUID(),title=b.title?.trim()||test.title
  const row={id:lid,test_id:test.id,teacher_id:owner,title,allowed_classes_json:JSON.stringify(b.allowed_classes),duration_minutes:b.duration_minutes??45,
   scheduled_start:b.scheduled_start??null,scheduled_end:b.scheduled_end??null,timezone:b.timezone||'Asia/Qyzylorda',snapshot_tasks_json:snapshot(rows),created_at:now,
   shuffle_questions:+!!b.shuffle_questions,shuffle_options:+!!(b.shuffle_options??test.shuffle_options),allow_back_nav:+(b.allow_back_nav!==false),show_all_at_once:+(b.show_all_at_once!==false)}
  for(const k of flags)row[k]=+!!b[k]
  for(const k of colors)row[k]=b[k]||test[k]
  await db.batch([insert('launches',row),audit(lid,'create_launch',{title,classes:b.allowed_classes})])
  return reply({launch_id:lid,status:'draft',message:'Запуск работы успешно создан'})
 }
 if(!id&&method==='GET'){
  const tid=u.searchParams.get('test_id')
  const rows=await all(base+' AND (? IS NULL OR l.test_id=?) ORDER BY l.created_at DESC',owner,tid,tid)
  const stats=await all(`SELECT launch_id,count(*) total_attempts,sum(${done}) submitted_count,sum(s.status='in_progress') in_progress_count,
    sum(s.status IN ('in_waiting','waiting_approval')) waiting_count FROM student_attempts s JOIN launches l ON s.launch_id=l.id
    WHERE l.teacher_id=? AND s.status!='removed' GROUP BY launch_id`,owner)
  const index=new Map(stats.map(({launch_id,...data})=>[launch_id,data]))
  return reply(rows.map(l=>({...info(l),stats:index.get(l.id)??{total_attempts:0,submitted_count:0,in_progress_count:0,waiting_count:0}})))
 }
 if(!id)return missing()
 const l=await q(base+' AND l.id=?',owner,id).first()
 if(!l)return missing()
 const tasks=JSON.parse(l.snapshot_tasks_json),room=rooms(id)
 if(!op&&method==='GET')return reply({...info(l),tasks,server_urls:[u.origin]})
 if(!op&&method==='DELETE'){
  await db.batch([q('DELETE FROM audit_logs WHERE launch_id=?',id),q('DELETE FROM launches WHERE teacher_id=? AND id=?',owner,id)])
  room.close()
  return reply({deleted:true})
 }
 if(op==='settings'&&method==='PUT'){
  const patch={}
  for(const k of flags)if(b[k]!=null){
   if(typeof b[k]!=='boolean')return fail()
   patch[k]=+b[k]
  }
  for(const k of colors)if(b[k]!=null){
   if(typeof b[k]!=='string')return fail()
   patch[k]=b[k]
  }
  if(b.duration_minutes!=null){
   if(!Number.isInteger(b.duration_minutes)||b.duration_minutes<0)return fail()
   patch.duration_minutes=b.duration_minutes
  }
  if(!Object.keys(patch).length)return reply({ok:true})
  const ops=[update('launches',patch,'id=? AND teacher_id=?',id,owner)]
  if(flags.slice(1).some(k=>k in patch))ops.push(q('UPDATE student_attempts SET publish_results_override=NULL WHERE launch_id=?',id))
  if('duration_minutes' in patch)ops.push(q(deadlines+'(?)',id))
  await db.batch(ops)
  await room.publish('launch_settings_updated',{updated:true})
  return reply({ok:true})
 }
 if(op==='status'&&method==='PUT'){
  const status=b.status
  if(!['draft','waiting','active','closed_entry','finished'].includes(status))return fail('Недопустимый статус проведения')
  let unfinished_fixed=0
  const ops=[]
  if(status==='finished'){
   const pending=await all("SELECT * FROM student_attempts WHERE launch_id=? AND status='in_progress'",id)
   for(const a of pending){
    const res=await submit(db,{...a,snapshot_tasks_json:l.snapshot_tasks_json},a.attempt_token,{},now,Infinity,async()=>{},true)
    if(!res.ok)return fail('Обновите список попыток и повторите завершение',409)
    unfinished_fixed++
   }
  }
  if(status==='active'&&!l.manual_approval)ops.push(q("UPDATE student_attempts SET status='approved' WHERE launch_id=? AND status='in_waiting'",id))
  if(status==='waiting')ops.push(q("UPDATE student_attempts SET status='in_waiting' WHERE launch_id=? AND status='approved'",id))
  ops.push(q(`UPDATE launches SET status=?,started_at=?,finished_at=? WHERE id=? AND teacher_id=? AND status=?
   AND (?!='finished' OR NOT EXISTS(SELECT 1 FROM student_attempts WHERE launch_id=? AND status='in_progress')) RETURNING id`,
   status,status==='active'?l.started_at||now:l.started_at,status==='finished'?now:l.finished_at,id,owner,l.status,status,id))
  ops.push(q("INSERT INTO audit_logs(id,launch_id,action,details_json,created_at) SELECT ?,?,'change_status',?,? WHERE changes()=1",randomUUID(),id,JSON.stringify({from:l.status,to:status,unfinished_fixed}),now))
  if(!(await db.batch(ops)).at(-2).results.length)return fail('Статус изменился',409)
  await room.publish('launch_status_changed',{status,unfinished_fixed})
  return reply({status,unfinished_fixed})
 }
 if(op==='grade'&&method==='POST'){
  const t=tasks.find(x=>x.id===b.task_id)
  if(!t||typeof b.attempt_id!=='string'||!Number.isFinite(b.score)||b.score<0||b.score>(t.max_score??1)||typeof (b.teacher_comment??'')!=='string')return fail()
  const saved=await q(`INSERT INTO student_answers(id,attempt_id,task_id,manual_score,final_score,teacher_comment,is_graded,updated_at)
   SELECT ?,s.id,?,?,?,?,1,? FROM student_attempts s WHERE s.id=? AND s.launch_id=? AND ${done} AND (? IN ('all','1,2') OR ?=coalesce(s.variant,'1'))
   ON CONFLICT(attempt_id,task_id) DO UPDATE SET manual_score=excluded.manual_score,final_score=excluded.final_score,
   teacher_comment=excluded.teacher_comment,is_graded=1,updated_at=excluded.updated_at RETURNING id`,randomUUID(),t.id,b.score,b.score,b.teacher_comment??'',now,b.attempt_id,id,t.variant||'1',t.variant||'1').first()
  if(!saved)return missing()
  await room.publish('score_updated',{attempt_id:b.attempt_id,task_id:t.id,score:b.score})
  return reply({ok:true})
 }
 if(['grading','export.csv','export.xlsx'].includes(op)&&method==='GET'){
  const attempts=await all(`SELECT s.id,s.launch_id,s.student_name,s.student_class,s.variant,s.status,s.started_at,s.submitted_at,s.confirmation_code,s.tab_switches_count,s.publish_results_override
    FROM student_attempts s WHERE s.launch_id=? AND ${done} ORDER BY s.student_class,s.student_name`,id)
  const rows=await all(`SELECT b.* FROM student_answers b JOIN student_attempts s ON s.id=b.attempt_id WHERE s.launch_id=? AND ${done}`,id)
  const by=Object.create(null)
  for(const row of rows){
   try{row.answer_parsed=JSON.parse(row.answer_json)}catch{row.answer_parsed=row.answer_json}
   ;(by[row.attempt_id]??=Object.create(null))[row.task_id]=row
  }
  for(const a of attempts)a.total_score=cents(Object.values(by[a.id]||{}).reduce((sum,x)=>sum+(x.final_score??0),0))
  if(op==='grading')return reply({launch:l,tasks,attempts,answers_by_attempt:by})
  const table=[['Класс','ФИО','Вариант',...tasks.map((_,i)=>'Задание '+(i+1)),'Итого','Код подтверждения'],
   ...attempts.map(a=>[a.student_class,a.student_name,a.variant,...tasks.map(t=>by[a.id]?.[t.id]?.final_score??''),a.total_score,a.confirmation_code])]
  return download(table,l.title,op.slice(7))
 }
 return missing()
}
