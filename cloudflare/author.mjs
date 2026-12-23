import {sor9} from './sor9.mjs'
import {randomUUID} from 'node:crypto'
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const missing=()=>reply({detail:'Работа или задание не найдены'},404)
const invalid=()=>reply({detail:'Проверьте параметры работы'},422)
const parse=(s,d)=>s?JSON.parse(s):d
const decode=t=>({...t,options:parse(t.options_json,[]),categories:parse(t.categories_json,[]),answer_key:parse(t.answer_key_json,null),variant:t.variant||'1'})
const view=t=>({...t,class_letters:parse(t.class_letters_json,[]),has_variants:!!t.has_variants,shuffle_options:!!t.shuffle_options})
const strings=(b,names)=>names.every(k=>typeof b[k]==='string'&&b[k].trim())
const list=x=>Array.isArray(x)&&x.every(y=>typeof y==='string')
export const snapshot=rows=>JSON.stringify(rows.map(decode))
export const deadlines=`UPDATE student_attempts SET server_deadline=strftime('%Y-%m-%dT%H:%M:%fZ',started_at,'+'||((SELECT duration_minutes FROM launches WHERE id=launch_id)+coalesce(extra_time_minutes,0))||' minutes')
WHERE started_at IS NOT NULL AND julianday(started_at) IS NOT NULL AND status='in_progress' AND launch_id IN `
export function queries(db){
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const all=async(...args)=>(await q(...args).all()).results
 // Only internal constant table names and whitelisted record keys.
 const insert=(table,row)=>q('INSERT INTO '+table+' ('+Object.keys(row)+') VALUES ('+Object.keys(row).map(()=>'?')+')',...Object.values(row))
 const update=(table,row,where,...args)=>q('UPDATE '+table+' SET '+Object.keys(row).map(k=>k+'=?')+' WHERE '+where,...Object.values(row),...args)
 return {q,all,insert,update}
}
export async function author(req,db,user,rooms){
 if(!user?.id)return reply({detail:'Требуется вход'},401)
 const {q,all,insert,update}=queries(db),u=new URL(req.url),p=u.searchParams,method=req.method
 const m=/^\/api\/(tests|tasks)(?:\/([^/]+)(?:\/(materials\/sor9-q2|restore|permanent|duplicate|tasks|tasks\/reorder))?)?$/.exec(u.pathname)
 if(!m)return missing()
 const [,group,key,sub]=m,owner=user.id,now=new Date().toISOString()
 const b=['POST','PUT'].includes(method)?await req.json().catch(()=>null):null
 if(group==='tests'&&!key&&method==='GET'){
  const args=[owner,Number(['1','true'].includes(p.get('archived')))]
  let where='teacher_id=? AND is_archived=?'
  for(const k of ['subject','quarter','grade_level','exam_type'])if(p.get(k)){where+=' AND '+k+'=?';args.push(p.get(k))}
  if(p.get('search')){where+=' AND (title LIKE ? OR instructions LIKE ?)';args.push(...Array(2).fill('%'+p.get('search').trim()+'%'))}
  const rows=await all(`SELECT t.*,coalesce(s.n,s.total,0) task_count,coalesce(s.points,s.total_points,0) total_score FROM tests t LEFT JOIN
   (SELECT test_id,count(*) total,sum(max_score) total_points,nullif(sum(coalesce(variant,'1') IN ('1','all','1,2')),0) n,
    sum(CASE WHEN coalesce(variant,'1') IN ('1','all','1,2') THEN max_score END) points FROM tasks GROUP BY test_id) s ON s.test_id=t.id
   WHERE ${where} ORDER BY updated_at DESC`,...args)
  return reply(rows.map(view))
 }
 if(group==='tasks'&&(!key||sub))return missing()
 const id=group==='tasks'?(await q('SELECT test_id FROM tasks WHERE id=?',key).first())?.test_id:key
 if(key&&!id)return missing()
 let test=id?await q('SELECT * FROM tests WHERE id=? AND teacher_id=?',id,owner).first():null
 if(id&&!test)return missing()
 const ops=[]
 let response={ok:true}
 if(group==='tests'&&!sub&&((method==='POST'&&!id)||(method==='PUT'&&id))){
  if(!b||!strings(b,['title','exam_type','subject','grade_level'])||!Number.isInteger(b.quarter)||!list(b.class_letters??[])||!Number.isInteger(b.duration_minutes??45)||(b.duration_minutes??45)<0)return invalid()
  const row={title:b.title.trim(),exam_type:b.exam_type,subject:b.subject.trim(),grade_level:b.grade_level.trim(),quarter:b.quarter,
   section:b.section??null,instructions:b.instructions??null,learning_objectives:b.learning_objectives??null,assessment_criteria:b.assessment_criteria??null,
   class_letters_json:JSON.stringify(b.class_letters??[]),variant:String(b.variant||'1'),bg_color:b.bg_color||'#f8fafc',bg_color_v1:b.bg_color_v1||'#fce8e6',
   bg_color_v2:b.bg_color_v2||'#e6f4ea',has_variants:+(b.has_variants!==false),shuffle_options:+!!b.shuffle_options,duration_minutes:b.duration_minutes??45,updated_at:now}
  if(!id){
   const uuid=randomUUID()
   await db.batch([insert('tests',{...row,id:uuid,teacher_id:owner,created_at:now})])
   return reply({id:uuid,message:'Работа успешно создана'})
  }
  test={...test,...row}
  ops.push(update('tests',row,'id=? AND teacher_id=?',id,owner))
 }
 if(!id)return missing()
 if(group==='tests'&&method==='DELETE'&&(!sub||sub==='permanent')){
  if(!sub&&!test.is_archived){
   await db.batch([update('tests',{is_archived:1,updated_at:now},'id=? AND teacher_id=?',id,owner)])
   return reply({archived:true})
  }
  await db.batch([q('DELETE FROM audit_logs WHERE launch_id IN (SELECT id FROM launches WHERE test_id=? AND teacher_id=?)',id,owner),
   q('DELETE FROM logic_attempt_tasks WHERE attempt_id IN (SELECT a.id FROM student_attempts a JOIN launches l ON a.launch_id=l.id WHERE l.test_id=? AND l.teacher_id=?)',id,owner),
   q('DELETE FROM assessment_material_copies WHERE source_test_id=? OR target_test_id=?',id,id),q('DELETE FROM logic_material_versions WHERE test_id=?',id),
   q('DELETE FROM launches WHERE test_id=? AND teacher_id=?',id,owner),q('DELETE FROM tests WHERE id=? AND teacher_id=?',id,owner)])
  return reply({deleted:true,permanent:true})
 }
 if(sub==='restore'&&method==='POST'){
  await db.batch([update('tests',{is_archived:0,updated_at:now},'id=? AND teacher_id=?',id,owner)])
  return reply({restored:true})
 }
 let rows=await all('SELECT * FROM tasks WHERE test_id=? ORDER BY order_index,id',id)
 if(group==='tests'&&!sub&&method==='GET')return reply({...view(test),tasks:rows.map(decode)})
 if(sub==='materials/sor9-q2'&&method==='POST'){
  if(test.grade_level.split(' ')[0]!=='9'||test.exam_type!=='СОР')return reply({detail:'Банк предназначен для СОР 9 класса'},400)
  const linked=await q('SELECT t.id FROM assessment_material_copies c JOIN tests t ON t.id=c.target_test_id WHERE (c.source_test_id=? OR c.target_test_id=?) AND t.teacher_id=?',id,id,owner).first()
  if(linked)return reply({added:0,id:linked.id,quarter:test.quarter})
  const uuid=randomUUID()
  await db.batch([insert('tests',{...test,id:uuid,created_at:now,updated_at:now}),
   q('DELETE FROM assessment_material_copies WHERE source_test_id=? AND NOT EXISTS(SELECT 1 FROM tests WHERE id=target_test_id)',id),
   insert('assessment_material_copies',{source_test_id:id,target_test_id:uuid,created_at:now}),
   ...sor9.map((t,i)=>insert('tasks',{id:randomUUID(),test_id:uuid,order_index:i+1,question_text:t.question_text,question_type:t.question_type,
    options_json:JSON.stringify(t.options),max_score:t.max_score,descriptor:t.descriptor??null,check_method:t.check_method,tolerance:t.tolerance??0,
    answer_key_json:JSON.stringify(t.answer_key),comment_explanation:t.comment_explanation??null,categories_json:JSON.stringify(t.categories),variant:'1',created_at:now})),
   insert('logic_material_versions',{test_id:uuid,version:3})])
  return reply({added:sor9.length,id:uuid,source_id:id,quarter:test.quarter})
 }
 if(sub==='duplicate'&&method==='POST'){
  const uuid=randomUUID()
  await db.batch([insert('tests',{...test,id:uuid,title:test.title+' (Копия)',is_archived:0,created_at:now,updated_at:now}),
   ...rows.map(t=>insert('tasks',{...t,id:randomUUID(),test_id:uuid,created_at:now}))])
  return reply({id:uuid,message:'Работа успешно скопирована'})
 }
 if(sub==='tasks/reorder'&&method==='POST'){
  const index=new Map(rows.map(x=>[x.id,x]))
  if(!list(b)||b.length!==rows.length||new Set(b).size!==rows.length||b.some(x=>!index.has(x)))return invalid()
  rows=b.map(k=>index.get(k))
 }else if((sub==='tasks'&&method==='POST')||(group==='tasks'&&method==='PUT')){
  if(!b||!strings(b,['question_type'])||typeof b.question_text!=='string'||!Number.isFinite(b.max_score??1)||(b.max_score??1)<0)return invalid()
  const data={question_type:b.question_type,question_text:b.question_text,options_json:JSON.stringify(b.options??[]),answer_key_json:JSON.stringify(b.answer_key??null),
   categories_json:JSON.stringify(b.categories??[]),max_score:b.max_score??1,descriptor:b.descriptor??null,check_method:b.check_method||'exact',
   tolerance:b.tolerance??0,comment_explanation:b.comment_explanation??null,image_url:b.image_url??null,image_size:b.image_size||'100%',image_align:b.image_align||'center',variant:String(b.variant||'1')}
  if(group==='tasks'){
   const target=rows.find(x=>x.id===key)
   if(!target)return missing()
   Object.assign(target,data)
   ops.push(update('tasks',data,'id=? AND test_id=?',key,id))
  }else{
   const after=p.get('after_task_id'),pos=after?rows.findIndex(x=>x.id===after)+1:rows.length
   if(after&&!pos)return missing()
   const row={...data,test_id:id,order_index:pos+1,id:randomUUID(),created_at:now}
   rows.splice(pos,0,row)
   ops.push(insert('tasks',row))
   response={id:row.id,order_index:pos+1}
  }
 }else if(group==='tasks'&&method==='DELETE'){
  ops.push(q('DELETE FROM tasks WHERE test_id=? AND id=?',id,key))
  rows=rows.filter(x=>x.id!==key)
 }else if(!ops.length)return missing()
 rows.forEach((r,i)=>r.order_index=i+1)
 ops.push(q('UPDATE tasks SET order_index=(SELECT key+1 FROM json_each(?) WHERE value=tasks.id) WHERE test_id=?',JSON.stringify(rows.map(x=>x.id)),id))
 ops.push(q('UPDATE tests SET updated_at=? WHERE id=?',now,id))
 const classes=parse(test.class_letters_json,[]).map(l=>(test.grade_level+' '+l).trim())
 const patch={snapshot_tasks_json:snapshot(rows),title:test.title,bg_color:test.bg_color,bg_color_v1:test.bg_color_v1,bg_color_v2:test.bg_color_v2,duration_minutes:test.duration_minutes??45}
 if(classes.length)patch.allowed_classes_json=JSON.stringify(classes)
 ops.push(update('launches',patch,"test_id=? AND teacher_id=? AND status!='finished' RETURNING id",id,owner))
 ops.push(q(deadlines+"(SELECT id FROM launches WHERE test_id=? AND teacher_id=? AND status!='finished')",id,owner))
 const saved=await db.batch(ops)
 for(const l of saved.at(-2).results)await rooms(l.id).publish('launch_settings_updated',{updated:true})
 return reply(response)
}
