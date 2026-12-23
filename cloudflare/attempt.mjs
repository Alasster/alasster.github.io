import {randomUUID,randomBytes} from 'node:crypto'
import {grade,cents} from './grade.mjs'
import {personalized,forVariant,safeTasks} from './tasks.mjs'
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
const fail=(status,detail)=>reply({detail},status)
const parse=x=>{try{return JSON.parse(x)}catch{return x}}
const done=a=>['submitted','time_expired'].includes(a.status)
const total=tasks=>cents(tasks.reduce((s,t)=>s+Number(t.max_score??1),0))
function seconds(a){
 const ms=x=>Date.parse(/[zZ]|[+-]\d\d:\d\d$/.test(x)?x:x+'Z')
 return Math.max(0,Math.floor(((a.submitted_at?ms(a.submitted_at):Date.now())-ms(a.started_at))/1000))||0
}
async function answers(db,id){
 const {results}=await db.prepare('SELECT task_id,answer_json,version,final_score,manual_score,teacher_comment,is_graded FROM student_answers WHERE attempt_id=?').bind(id).all()
 return new Map(results.map(r=>[r.task_id,r]))
}
function summary(a,tasks,rows){
 let completed_count=0,score=0
 for(const t of tasks){
  const r=rows.get(t.id)
  if(!r)continue
  if(r.answer_json&&!['""','null','[]','{}'].includes(r.answer_json))completed_count++
  score+=Number(r.final_score??0)
 }
 return {completed_count,total_tasks:tasks.length,max_score:total(tasks),total_score:cents(score),time_spent_seconds:seconds(a)}
}
export async function attemptView(db,a,iso){
 const data={server_now:iso,attempt_id:a.id,launch_id:a.launch_id,student_name:a.student_name,student_class:a.student_class,
  variant:a.variant||'1',status:a.status,launch_status:a.launch_status,server_deadline:a.server_deadline,
  extra_time_minutes:a.extra_time_minutes,duration_minutes:a.duration_minutes,confirmation_code:a.confirmation_code,
  show_all_at_once:!!a.show_all_at_once,allow_back_nav:!!a.allow_back_nav,tasks:[],answers:{}}
 if(a.launch_status!=='active'&&!done(a)&&a.status!=='blocked'){
  data.status=a.status==='waiting_approval'?a.status:'in_waiting'
  return reply(data)
 }
 if(['waiting_approval','blocked'].includes(a.status))return reply(data)
 if(a.status==='in_waiting')data.status='approved'
 const full=await personalized(db,a.id,a.snapshot_tasks_json,!done(a))
 const tasks=safeTasks(full,a),rows=await answers(db,a.id)
 const entries=tasks.filter(t=>rows.has(t.id)).map(t=>{const row=rows.get(t.id);return [t.id,{answer:parse(row.answer_json),version:row.version}]})
 const bg_color_v1=a.bg_color_v1||'#fce8e6',bg_color_v2=a.bg_color_v2||'#e6f4ea'
 return reply({...data,...summary(a,tasks,rows),tasks,answers:Object.fromEntries(entries),bg_color_v1,bg_color_v2,bg_color:a.variant==='2'?bg_color_v2:bg_color_v1})
}
export async function results(db,a){
 if(!done(a))return fail(403,'Результаты доступны только после сдачи работы')
 const enabled=k=>!!(a.publish_results_override??a[k])
 const publish_scores=enabled('publish_scores'),publish_answers=enabled('publish_answers'),publish_comments=enabled('publish_comments')
 const base={confirmation_code:a.confirmation_code,submitted_at:a.submitted_at}
 if(!publish_scores&&!publish_answers&&!publish_comments)return reply({...base,published:false,message:'Учитель ещё не опубликовал результаты данной работы. Ожидайте публикации.'})
 const full=await personalized(db,a.id,a.snapshot_tasks_json)
 const chosen=forVariant(full,a.variant),list=chosen.length?chosen:full,rows=await answers(db,a.id)
 let score=0
 const tasks=list.map((t,i)=>{
  const r=rows.get(t.id)
  const entry={order_index:i+1,question_text:t.question_text,question_type:t.question_type,max_score:t.max_score??1,student_answer:parse(r?.answer_json??null)}
  if(publish_scores){entry.score=r?.final_score??null;entry.is_graded=!!r?.is_graded;score+=entry.score??0}
  if(publish_answers&&t.question_type!=='python_code'){
   entry.correct_answer=typeof t.answer_key==='string'?parse(t.answer_key):t.answer_key
   entry.explanation=t.comment_explanation??null
  }
  if(publish_comments)entry.teacher_comment=r?.teacher_comment??null
  return entry
 })
 const max_total=total(list)
 return reply({...base,published:true,publish_scores,publish_answers,publish_comments,total_score:publish_scores?score:null,
  max_total,percent:publish_scores?(max_total?Math.round(score/max_total*1000)/10:0):null,tasks})
}
export async function submit(db,a,token,body,iso,deadline,notify,closing=false){
 if(!body||typeof body!=='object'||Array.isArray(body))return fail(422,'Invalid input')
 if(!done(a)&&a.status!=='in_progress')return fail(403,'Данная попытка не может быть сдана')
 if(!done(a)&&body.auto_expired&&!(Date.now()>deadline))return reply({status:'in_progress',server_now:iso,server_deadline:a.server_deadline})
 if(!closing&&!done(a)&&Date.now()>deadline+10000)return fail(403,'Время на выполнение работы истекло')
 const full=await personalized(db,a.id,a.snapshot_tasks_json)
 const tasks=forVariant(full,a.variant)
 const receipt=async current=>reply({ok:true,status:'submitted',submitted_at:current.submitted_at,confirmation_code:current.confirmation_code,
  ...summary(current,tasks,await answers(db,current.id))})
 if(done(a))return receipt(a)
 const sent=body.answers??{}
 if(!tasks.length||Object.keys(sent).some(k=>!tasks.some(t=>String(t.id)===k)))return fail(400,'Задание не принадлежит варианту этой попытки')
 const rows=await answers(db,a.id)
 const confirmation='BAG-'+iso.slice(0,4)+'-'+randomBytes(3).toString('hex').toUpperCase()
 const q=(sql,...params)=>db.prepare(sql).bind(...params)
 // Claim once only if all versions and the attempt state are unchanged.
 const versions=JSON.stringify([...rows.values()].map(r=>[r.task_id,r.version]))
 const ops=[q(`UPDATE student_attempts SET status='submitted',submitted_at=?,confirmation_code=?
 WHERE id=? AND attempt_token=? AND status='in_progress' AND server_deadline IS ? AND variant IS ?
 AND (?=1 OR server_deadline IS NULL OR julianday('now')<=julianday(server_deadline)+10.0/86400)
 AND (SELECT count(*) FROM student_answers WHERE attempt_id=?)=?
 AND NOT EXISTS(SELECT 1 FROM json_each(?) j LEFT JOIN student_answers s ON s.attempt_id=? AND s.task_id=json_extract(j.value,'$[0]')
 WHERE s.version IS NOT json_extract(j.value,'$[1]')) RETURNING id`,iso,confirmation,a.id,token,a.server_deadline,a.variant,+closing,a.id,rows.size,versions,a.id)]
 for(const t of tasks){
  const prior=rows.get(t.id),provided=Object.hasOwn(sent,t.id),value=sent[t.id]
  const wrapped=value&&typeof value==='object'&&Object.hasOwn(value,'answer')
  const raw=provided?JSON.stringify(wrapped?value.answer:value):prior?.answer_json??null
  const version=prior?prior.version+Number(provided):wrapped&&Number.isSafeInteger(value.version)?value.version:1
  const method=a.quarter===2&&['multi_choice','ordering'].includes(t.question_type)?'partial':t.check_method
  // Preserve code for manual review until the full AST grader passes compatibility tests.
  const [points,graded]=t.question_type==='python_code'&&raw&&raw!=='null'&&raw!=='""'?[0,false]:
    grade(t.question_type||'single_choice',parse(raw),t.answer_key,t.max_score??1,method,t.tolerance)
  ops.push(q(`INSERT INTO student_answers(id,attempt_id,task_id,answer_json,version,auto_score,final_score,is_graded,updated_at)
    SELECT ?,id,?,?,?,?,?,?,? FROM student_attempts WHERE id=? AND confirmation_code=? AND submitted_at=?
    ON CONFLICT(attempt_id,task_id) DO UPDATE SET answer_json=excluded.answer_json,version=excluded.version,
    auto_score=excluded.auto_score,final_score=coalesce(student_answers.manual_score,excluded.final_score),
    is_graded=excluded.is_graded,updated_at=excluded.updated_at`,randomUUID(),t.id,raw,version,points,graded?points:null,Number(graded),iso,a.id,confirmation,iso))
 }
 const out=await db.batch(ops)
 const current=await q('SELECT id,status,started_at,submitted_at,confirmation_code FROM student_attempts WHERE id=? AND attempt_token=?',a.id,token).first()
 if(!current||!done(current))return fail(409,'Ответы или состояние попытки изменились. Обновите страницу.')
 const result=await receipt(current)
 if(out[0].results.length){
  const {total_score}=await result.clone().json()
  await notify(a.launch_id,'student_submitted',{attempt_id:a.id,student_name:a.student_name,student_class:a.student_class,status:'submitted',confirmation_code:confirmation,total_score})
 }
 return result
}
