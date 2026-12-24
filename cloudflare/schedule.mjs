import {randomUUID} from 'node:crypto'
const reply=(d,status=200)=>Response.json(d,{status,headers:{'Cache-Control':'no-store'}})
const bad=()=>reply({detail:'Проверьте параметры'},400)
const conflict=()=>reply({detail:'Расписание изменилось или время занято'},409)
const letterPattern=/^[АБВГДЕЖЗИКЛМНОПРСТ]$/
const keys=(g,q,l)=>[l.file_path,l.href.split('alasster.github.io/').at(-1),'__quarter__|'+g.name+'|'+q.name]
export async function plan(req,db,user,catalog,read){
 const path=new URL(req.url).pathname
 if(!user)return reply({detail:'Требуется вход'},401)
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 if(path==='/api/my-lessons'){
  if(user.role!=='user')return reply([])
  if(!Array.isArray(catalog))return reply({detail:'Каталог недоступен'},503)
  const label=user.class_name.replace(/\s/g,'').toUpperCase().replace(/[ABCEHKMOPT]/g,c=>'АВСЕНКМОРТ'['ABCEHKMOPT'.indexOf(c)])
  const m=/^(7|8|9|10|11)([АБВГДЕЖЗИКЛМНОПРСТ])$/.exec(label)
  if(!m)return reply([])
  const [,num,letter]=m,slots=await read.week(db),visible=await read.visibility(db),plans=await read.assignments(db)
  const matches=g=>g.match(/^\d+/)?.[0]===num
  const choices=slots.filter(s=>s.letter===letter&&matches(s.grade)).map(s=>s.grade)
  const out=[]
  for(const g of catalog){
   if(!matches(g.name)||choices.length&&!choices.includes(g.name))continue
   const find=x=>plans.find(p=>p.grade===g.name&&p.letter===x)
   const target=find(letter)??find('')
   for(const group of g.groups)for(const l of group.lessons)
    if(l.file_path===target?.path&&keys(g,group,l).every(k=>visible[k]!==false))out.push({grade:g.name,title:l.title,href:l.href})
  }
  return reply(out)
 }
 const b=await req.json().catch(()=>null)
 if(!b||typeof b!=='object')return bad()
 if(path==='/api/lesson-visibility'){
  if(!['superadmin','admin','teacher'].includes(user.role))return reply({detail:'Нет прав'},403)
  if(typeof b.is_visible!=='boolean')return bad()
  const multiple=Array.isArray(b.relative_paths)&&b.relative_paths.length
  const raw=multiple?b.relative_paths:[b.relative_path||(b.grade&&b.quarter?'__quarter__|'+b.grade+'|'+b.quarter:'')]
  const values=raw.map(x=>typeof x==='string'?x.replaceAll('\\','/').replace(/^\/+|\/+$/g,''):'')
  if(values.some(k=>!(!multiple&&/^__quarter__\|[^|]+\|[^|]+$/.test(k))&&(!/\.html$/i.test(k)||k.startsWith('.')||k.includes('../'))))return bad()
  await q(`INSERT INTO lesson_visibility(relative_path,is_visible) SELECT value,? FROM json_each(?) WHERE 1
   ON CONFLICT(relative_path) DO UPDATE SET is_visible=excluded.is_visible,updated_at=CURRENT_TIMESTAMP`,+b.is_visible,JSON.stringify(values)).run()
  return reply({ok:true,is_visible:b.is_visible,...(multiple?{count:values.length}:{key:values[0]})})
 }
 if(user.role!=='superadmin')return reply({detail:'Нет прав'},403)
 if(!Array.isArray(catalog))return reply({detail:'Каталог недоступен'},503)
 const {grade,letter='',weekday,period,start_min:start,id,revision}=b
 const g=catalog.find(x=>x.name===grade)
 if(path==='/api/teaching-plan'){
  if(!g||letter&&!letterPattern.test(letter))return bad()
  if(!b.path)await q('DELETE FROM cabinet_assignments WHERE grade=? AND letter=?',grade,letter).run()
  else{
   const pair=g.groups.flatMap(group=>group.lessons.map(l=>[group,l])).find(([,l])=>l.file_path===b.path)
   if(!pair)return bad()
   const saved=await q(`INSERT INTO cabinet_assignments(grade,letter,path,changed) SELECT ?,?,?,?
    WHERE NOT EXISTS(SELECT 1 FROM lesson_visibility WHERE relative_path IN (?,?,?) AND is_visible=0)
    ON CONFLICT(grade,letter) DO UPDATE SET path=excluded.path,changed=excluded.changed RETURNING grade`,
    grade,letter,b.path,Date.now()*1000,...keys(g,...pair)).first()
   if(!saved)return reply({detail:'Включите видимость урока и четверти'},409)
  }
  return reply({assignments:await read.assignments(db)})
 }
 if(id&&typeof revision!=='string')return conflict()
 if(b.remove===true){
  if(!id)return bad()
  if(!await q('DELETE FROM cabinet_week WHERE id=? AND revision=? RETURNING id',id,revision).first())return conflict()
 }else{
  const end=start+(weekday===2&&period===8?35:weekday===1&&period===1?30:40)
  if(!g||!/^\d/.test(grade)||!letterPattern.test(letter)||![weekday,period,start].every(Number.isInteger)||weekday<1||weekday>5||period<1||period>14||start<0||end>=1440)return bad()
  const uuid=id||randomUUID(),params=[weekday,period,start,grade,letter,randomUUID()]
  const guard=`NOT EXISTS(SELECT 1 FROM cabinet_week WHERE weekday=? AND id<>? AND
   (period=? OR (period<? AND start_min+CASE WHEN weekday=2 AND period=8 THEN 35 WHEN weekday=1 AND period=1 THEN 30 ELSE 40 END>?) OR (period>? AND start_min<?)))`
  const args=[weekday,uuid,period,period,start,period,end]
  const stmt=id?q('UPDATE cabinet_week SET weekday=?,period=?,start_min=?,grade=?,letter=?,revision=? WHERE id=? AND revision=? AND '+guard+' RETURNING id',...params,id,revision,...args):
   q('INSERT INTO cabinet_week(id,weekday,period,start_min,grade,letter,revision) SELECT ?,?,?,?,?,?,? WHERE '+guard+' RETURNING id',uuid,...params,...args)
  if(!await stmt.first())return conflict()
 }
 return reply({week:await read.week(db)})
}
