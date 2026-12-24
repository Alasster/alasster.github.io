import {randomUUID,randomBytes} from 'node:crypto'
const norm=x=>String(x||'').normalize('NFKC').toLowerCase().trim().replace(/\s+/gu,' ')
const clean=x=>x&&x.trim().length<=128&&/^[a-zA-Z0-9_.~-]+$/.test(x.trim())?x.trim():null
const waiting=['in_waiting','approved','waiting_approval']
const fail=(status,detail)=>Response.json({detail},{status,headers:{'Cache-Control':'no-store'}})
function allowed(value,list){
 const s=value.toUpperCase(),p=s.split(/\s+/)
 return !list.length||list.some(v=>{
  const a=v.trim().toUpperCase(),q=a.split(/\s+/)
  return a&&(s===a||s.startsWith(a+' ')||p[0]===q[0]&&(p.length===1||q.length===1||p.at(-1)===q.at(-1)))
 })
}
function recent(r){
 return [r.created_at,r.started_at,r.submitted_at].some(x=>{
  if(!x)return false
  const when=Date.parse(/[zZ]|[+-]\d\d:\d\d$/.test(x)?x:x+'Z')
  return !Number.isFinite(when)||Date.now()-when<600000
 })
}
function reusable(r,cl){
 return ['submitted','time_expired'].includes(r.status)&&((cl&&r.student_class&&norm(r.student_class)!==cl)||!recent(r))
}
function send(r,device,launch){
 const headers=new Headers({'Cache-Control':'no-store'})
 for(const [name,value,path] of [['bagalau_student_token',r.attempt_token,'/'],['bagalau_join_guard',r.attempt_token,'/api/student/join/'+encodeURIComponent(launch)],['bagalau_device_id',device,'/']]){
  headers.append('Set-Cookie',name+'='+value+'; Path='+path+'; HttpOnly; Secure; SameSite=Lax')
 }
 const {attempt_token,status,student_name,student_class,variant}=r
 return Response.json({attempt_id:r.id,attempt_token,status,student_name,student_class,variant,device_token:device},{headers})
}
export async function join(req,db,id,notify){
 const p=await req.json().catch(()=>null)
 if(typeof p?.student_name!=='string'||typeof p.student_class!=='string')return fail(422,'Invalid input')
 const name=p.student_name.trim(),cl=p.student_class.trim()
 if(!name||!cl)return fail(400,'Укажите фамилию, имя и класс')
 const cookies=new Map((req.headers.get('cookie')||'').split(/;\s*/).map(pair=>pair.split('=')))
 const devices=new Set([clean(cookies.get('bagalau_device_id')),clean(req.headers.get('X-Device-Token'))].filter(Boolean))
 const device=[...devices][0]||randomBytes(24).toString('base64url')
 devices.add(device)
 const tokens=new Set([cookies.get('bagalau_student_token'),cookies.get('bagalau_join_guard'),req.headers.get('X-Attempt-Token')].filter(Boolean))
 const same=r=>norm(r.student_name)===norm(name)&&norm(r.student_class)===norm(cl)
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 for(let retry=0;retry<4;retry++){
  const l=await q('SELECT status,manual_approval,snapshot_tasks_json,allowed_classes_json FROM launches WHERE id=?',id).first()
  if(!l)return fail(404,'Работа не найдена')
  if(!allowed(cl,JSON.parse(l.allowed_classes_json)))return fail(400,"Класс '"+cl+"' не входит в список разрешённых для данной работы")
  const closed={draft:'Работа ещё находится в режиме подготовки учителя',closed_entry:'Вход на работу уже закрыт учителем',finished:'Проведение работы уже завершено'}
  if(!['active','waiting'].includes(l.status))return fail(403,closed[l.status]||'Вход закрыт')
  const tasks=JSON.parse(l.snapshot_tasks_json)
  const has=v=>tasks.some(t=>[v,'1,2','all'].includes(String(t.variant||'1')))
  let v=String(p.variant)==='2'?'2':'1'
  if(!has(v)&&has(v==='1'?'2':'1'))v=v==='1'?'2':'1'
  const rows=(await q(`SELECT rowid AS seq,id,attempt_token,student_name,student_class,status,device_token,variant,
  allow_extra_attempt,created_at,started_at,submitted_at FROM student_attempts WHERE launch_id=? AND status!='removed'
  ORDER BY created_at DESC,rowid DESC`,id).all()).results
  const old=rows.find(r=>tokens.has(r.attempt_token)||same(r))
  const extra=old&&same(old)&&old.allow_extra_attempt===1
  if(old&&same(old)&&!extra&&tokens.has(old.attempt_token)){
   if(v!==old.variant){
    if(!waiting.includes(old.status)&&!(old.variant==='2'&&!has('2')))return fail(409,'Вариант уже закреплён за вашей попыткой. Для смены варианта удалите текущую попытку учителем.')
    const changed=await q('UPDATE student_attempts SET variant=? WHERE id=? AND attempt_token=? AND status=? RETURNING id',v,old.id,old.attempt_token,old.status).first()
    if(!changed)continue
   }
   return send({...old,variant:v},device,id)
  }
  // No token is ever returned solely on the strength of a matching name.
  if(old&&same(old)&&!extra&&old.status==='waiting_approval'&&devices.has(old.device_token))return fail(409,'Ожидайте подтверждения учителя')
  let grant
  if(!old){
   const list=(await q("SELECT id,details_json FROM audit_logs WHERE launch_id=? AND action='student_retake_allowed' ORDER BY created_at DESC",id).all()).results
   grant=list.find(r=>{const k=JSON.parse(r.details_json).identity;return k?.[0]===norm(name)&&k?.[1]===norm(cl)})
  }
  const duplicate=Number(!extra&&!grant&&((old&&(same(old)||!reusable(old,norm(cl))))||rows.some(r=>devices.has(r.device_token)&&
   (waiting.includes(r.status)||r.status==='in_progress'||(!reusable(r,norm(cl))&&recent(r)))))||0)
  const status=l.manual_approval||duplicate?'waiting_approval':l.status==='active'?'approved':'in_waiting'
  const attempt=randomUUID(),token=randomBytes(32).toString('base64url'),now=new Date().toISOString()
  const seq=rows.reduce((n,r)=>Math.max(n,r.seq),0)
  const condition=extra?' AND EXISTS(SELECT 1 FROM student_attempts WHERE id=? AND allow_extra_attempt=1)':grant?" AND EXISTS(SELECT 1 FROM audit_logs WHERE id=? AND action='student_retake_allowed')":''
  const insert=q(`INSERT INTO student_attempts(id,launch_id,student_name,student_class,variant,attempt_token,status,user_agent,is_duplicate_flag,device_name,device_token,last_heartbeat,created_at)
   SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM launches WHERE id=? AND status=? AND manual_approval IS ?)
   AND NOT EXISTS(SELECT 1 FROM student_attempts WHERE launch_id=? AND rowid>? AND status!='removed'
    AND (device_token IN (?,?) OR (student_name=? AND student_class=?)))${condition} RETURNING id`,
   attempt,id,name,cl,v,token,status,req.headers.get('User-Agent')||'',duplicate,'',device,now,now,id,l.status,l.manual_approval,id,seq,
   device,[...devices].at(-1),name,cl,...(extra?[old.id]:grant?[grant.id]:[]))
  const ops=[insert]
  if(extra)ops.push(q('UPDATE student_attempts SET allow_extra_attempt=0 WHERE id=? AND EXISTS(SELECT 1 FROM student_attempts WHERE id=?)',old.id,attempt))
  if(grant)ops.push(q("UPDATE audit_logs SET action='student_retake_used' WHERE id=? AND EXISTS(SELECT 1 FROM student_attempts WHERE id=?)",grant.id,attempt))
  if(!(await db.batch(ops))[0].results.length)continue
  await notify(id,'student_joined',{attempt_id:attempt,student_name:name,student_class:cl,variant:v,status,is_duplicate:duplicate})
  return send({id:attempt,attempt_token:token,status,student_name:name,student_class:cl,variant:v},device,id)
 }
 return fail(409,'Обновите страницу и повторите вход')
}
