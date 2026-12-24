// Internal handler. Only pass the account ID from a verified server session.
export async function progress(request,db,user,lesson,task){
 const response=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
 const fail=(status,detail)=>response(status,{detail})
 if(!Number.isSafeInteger(user)||user<=0) return fail(401,'Требуется авторизация')
 const read=request.method==='GET'
 if(!read && request.method!=='PATCH') return fail(405,'Method Not Allowed')
 const limit=({1:11,3:13,17:100})[lesson]??10
 if(!Number.isInteger(lesson)||lesson<1||lesson>17||(!read&&(!/^task-[0-9]{3}$/.test(task)||Number(task.slice(5))<1||Number(task.slice(5))>limit)))
   return fail(404,read?'Урок не найден':'Задание не найдено')
 if(read){
   const {results}=await db.prepare('SELECT task_id,code,done,version,updated_at FROM python_task_progress WHERE user_id=? AND lesson_id=?').bind(user,lesson).all()
   return response(200,{user_id:user,tasks:results})
 }
 const p=await request.json().catch(()=>null)
 if(!Number.isSafeInteger(p?.user_id)||p.user_id<1||!Number.isSafeInteger(p.version)||p.version<0||
   (p.code!=null&&typeof p.code!=='string')||(p.done!=null&&typeof p.done!=='boolean')) return fail(422,'Invalid input')
 if(p.user_id!==user) return fail(403,'Аккаунт изменился. Обнови страницу.')
 if(p.code!=null&&new TextEncoder().encode(p.code).length>32768) return fail(413,'Код должен занимать не больше 32 КБ')
 if(p.code==null&&p.done==null) return fail(400,'Нет изменений')
 const key=[user,lesson,task]
 const current=()=>db.prepare('SELECT * FROM python_task_progress WHERE user_id=? AND lesson_id=? AND task_id=?').bind(...key).first()
 const conflict=row=>response(409,{detail:'Решение изменено на другом устройстве',current:row})
 const old=await current()
 if(old&&old.version!==p.version) return conflict(old)
 const code=p.code??old?.code??'',done=Number(p.done??old?.done??0)
 const now=new Date().toISOString().replace('Z','000+00:00')
 const saved=old?
   await db.prepare('UPDATE python_task_progress SET code=?,done=?,version=version+1,updated_at=? WHERE user_id=? AND lesson_id=? AND task_id=? AND version=? RETURNING *').bind(code,done,now,...key,p.version).first():
   await db.prepare('INSERT INTO python_task_progress(user_id,lesson_id,task_id,code,done,version,updated_at) VALUES(?,?,?,?,?,1,?) ON CONFLICT DO NOTHING RETURNING *').bind(...key,code,done,now).first()
 return saved?response(200,{user_id:user,task:saved}):conflict(await current())
}
