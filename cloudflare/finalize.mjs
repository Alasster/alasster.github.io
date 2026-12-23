import {randomBytes,randomUUID} from 'node:crypto'
import {personalized,forVariant} from './tasks.mjs'
import {grade} from './grade.mjs'
// Bounded SQL count per class. No copied answer text is written back.
// Each chunk claims only attempts whose saved versions still match.
export async function finishSaved(db,launch,expired=false){
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const filter=expired?" AND julianday(s.server_deadline)<=julianday('now')":''
 const attempts=(await q(`SELECT s.id,s.variant,s.server_deadline,p.tasks_json FROM student_attempts s
  LEFT JOIN logic_attempt_tasks p ON p.attempt_id=s.id WHERE s.launch_id=? AND s.status='in_progress'${filter} ORDER BY s.id LIMIT 120`,launch.id).all()).results
 const closed=[]
 for(let i=0;i<attempts.length;i+=20){
  const chunk=attempts.slice(i,i+20)
  const rows=(await q('SELECT attempt_id,task_id,answer_json,version FROM student_answers WHERE attempt_id IN (SELECT value FROM json_each(?))',JSON.stringify(chunk.map(a=>a.id))).all()).results
  const now=new Date().toISOString(),claims=[],scores=[]
  for(const a of chunk){
   const tasks=forVariant(await personalized(db,a.id,launch.snapshot_tasks_json,false,a.tasks_json),a.variant)
   if(!tasks.length)continue
   const prior=new Map(rows.filter(r=>r.attempt_id===a.id).map(r=>[r.task_id,r]))
   const receipt='BAG-'+now.slice(0,4)+'-'+randomBytes(3).toString('hex').toUpperCase()
   claims.push({id:a.id,v:a.variant,d:a.server_deadline,r:receipt,versions:[...prior.values()].map(b=>[b.task_id,b.version])})
   for(const t of tasks){
    const raw=prior.get(t.id)?.answer_json??null
    let value
    try{value=JSON.parse(raw)}catch{value=raw}
    const method=launch.quarter===2&&['multi_choice','ordering'].includes(t.question_type)?'partial':t.check_method
    const [points,graded]=t.question_type==='python_code'&&value?[0,false]:grade(t.question_type||'single_choice',value,t.answer_key,t.max_score??1,method,t.tolerance)
    scores.push([randomUUID(),a.id,t.id,points,+graded,receipt])
   }
  }
  if(!claims.length)continue
  const [result]=await db.batch([
   q(`WITH pending AS (SELECT value AS p FROM json_each(?))
    UPDATE student_attempts AS s SET status=?,submitted_at=?,confirmation_code=json_extract(p,'$.r')
    FROM pending WHERE s.id=json_extract(p,'$.id') AND s.launch_id=? AND s.status='in_progress' ${filter}
    AND s.variant IS json_extract(p,'$.v') AND s.server_deadline IS json_extract(p,'$.d')
    AND EXISTS(SELECT 1 FROM launches WHERE id=? AND snapshot_tasks_json=? AND status=?)
    AND (SELECT count(*) FROM student_answers WHERE attempt_id=s.id)=json_array_length(p,'$.versions')
    AND NOT EXISTS(SELECT 1 FROM json_each(p,'$.versions') j LEFT JOIN student_answers b
      ON b.attempt_id=s.id AND b.task_id=json_extract(j.value,'$[0]') WHERE b.version IS NOT json_extract(j.value,'$[1]'))
    RETURNING id`,JSON.stringify(claims),expired?'time_expired':'submitted',now,launch.id,launch.id,launch.snapshot_tasks_json,launch.status),
   q(`INSERT INTO student_answers(id,attempt_id,task_id,auto_score,is_graded,final_score,updated_at)
    SELECT json_extract(j.value,'$[0]'),s.id,json_extract(j.value,'$[2]'),json_extract(j.value,'$[3]'),json_extract(j.value,'$[4]'),
    CASE WHEN json_extract(j.value,'$[4]') THEN json_extract(j.value,'$[3]') END,?
    FROM json_each(?) j JOIN student_attempts s ON s.id=json_extract(j.value,'$[1]')
    WHERE s.confirmation_code=json_extract(j.value,'$[5]') AND s.submitted_at=?
    ON CONFLICT(attempt_id,task_id) DO UPDATE SET auto_score=excluded.auto_score,
    is_graded=CASE WHEN student_answers.manual_score IS NULL THEN excluded.is_graded ELSE 1 END,
    final_score=coalesce(student_answers.manual_score,excluded.final_score),updated_at=excluded.updated_at`,now,JSON.stringify(scores),now)
  ])
  closed.push(...result.results.map(r=>r.id))
 }
 return closed
}
export async function expireNext(db,rooms){
 const launch=await db.prepare(`SELECT l.*,t.quarter FROM launches l JOIN tests t ON l.test_id=t.id
  JOIN student_attempts s ON s.launch_id=l.id WHERE s.status='in_progress' AND julianday(s.server_deadline)<=julianday('now')
  ORDER BY julianday(s.server_deadline) LIMIT 1`).bind().first()
 if(!launch)return 0
 const ids=await finishSaved(db,launch,true)
 for(const id of ids)await rooms(launch.id).publish('student_time_expired',{attempt_id:id,status:'time_expired'})
 return ids.length
}
