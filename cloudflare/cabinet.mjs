import {roster} from './roster.mjs'
import {plan} from './schedule.mjs'
import {manage,recovery} from './management.mjs'
import {accounts} from './accounts.mjs'
import {studio} from './studio.mjs'
// Isolated handlers for staging. Never accept a user ID from the client as identity.
import {progress} from './progress.mjs'
const response=(body,status=200,extra={})=>Response.json(body,{status,headers:{'Cache-Control':'no-store',...extra}})
const forbidden=()=>response({detail:'Недостаточно прав'},403)
const login=()=>response({detail:'Требуется авторизация'},401)
export async function session(request,db){
 const cookie=request.headers.get('Cookie')?.match(/(?:^|;\s*)personal_cabinet_session=([^;]+)/)?.[1]
 const token=cookie||new URL(request.url).searchParams.get('session_token')
 if(!token)return null
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))
 const digest=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
 return db.prepare(`SELECT users.id,users.username,users.student_login,users.display_name,users.first_name,users.last_name,users.role,users.class_name
 FROM sessions JOIN users ON users.id=sessions.user_id
 WHERE sessions.token_hash=? AND CAST(sessions.expires_at AS INTEGER)>CAST(strftime('%s','now') AS INTEGER)`).bind(digest).first()
}
const all=async(db,q)=>(await db.prepare(q).all()).results
const assignments=db=>all(db,'SELECT grade,letter,path FROM cabinet_assignments ORDER BY changed DESC,rowid DESC')
const week=db=>all(db,'SELECT id,weekday,period,start_min,grade,letter,revision FROM cabinet_week ORDER BY weekday,start_min')
async function visibility(db){
 return Object.fromEntries((await all(db,'SELECT relative_path,is_visible FROM lesson_visibility')).map(r=>[r.relative_path,Boolean(r.is_visible)]))
}
async function embeds(db){
 return Object.fromEntries((await all(db,'SELECT relative_path,launch_id,exam_url,title,updated_at FROM lesson_sor_embeds')).map(({relative_path,...v})=>[relative_path,v]))
}
function current(rows){
 const grades={'9 класс':'c9','10 ЕМН':'c10emn','10 ОГН':'c10ogn','11 класс':'c11'}
 const result={}
 for(const row of rows){
   const key=grades[row.grade.trim()]
   const path=row.path.replaceAll('\\','/').replace(/^\/+|\/+$/g,'')
   if(!row.letter&&key&&path&&!result[key])result[key]=path
 }
 return result
}
function weekFor(user,slots,plans,visible,catalog){
 if(user.role==='user'){
   const label=user.class_name.replace(/\s/g,'').toUpperCase().replace(/[ABCEHKMOPT]/g,c=>'АВСЕНКМОРТ'['ABCEHKMOPT'.indexOf(c)])
   const match=/^(7|8|9|10|11)([АБВГДЕЖЗИКЛМНОПРСТ])$/.exec(label)
   if(!match)return []
   slots=slots.filter(s=>s.letter===match[2]&&s.grade.match(/^\d+/)?.[0]===match[1])
 }
 const lessons=new Map()
 for(const g of catalog)for(const q of g.groups)for(const l of q.lessons){
   if([l.file_path,l.href.split('alasster.github.io/').at(-1),'__quarter__|'+g.name+'|'+q.name].every(k=>visible[k]!==false))
     lessons.set(l.file_path,{title:l.title,href:l.href,q:q.name,number:l.number})
 }
 return slots.map(({revision,...s})=>{
   const plan=plans.find(p=>p.grade===s.grade&&p.letter===s.letter)??plans.find(p=>p.grade===s.grade&&!p.letter)
   return {...s,lesson:lessons.get(plan?.path)??null}
 })
}
export async function cabinet(request,db,catalog,send,service){
 const path=new URL(request.url).pathname
 if(path==='/api/lesson-visibility-public'&&request.method==='GET'){
   const [lessons,sor_embeds,assigned]=await Promise.all([visibility(db),embeds(db),assignments(db)])
   return response({version:1,lessons,sor_embeds,current_lessons:current(assigned)},200,{'Access-Control-Allow-Origin':'*'})
 }
 if(request.method==='POST'&&['/api/forgot-password','/api/verify-reset-code','/api/reset-password'].includes(path))return recovery(request,db,send,service)
 const user=await session(request,db)
 if((path==='/api/my-lessons'&&request.method==='GET')||(path==='/api/lesson-visibility'&&request.method==='PATCH')||(['/api/teaching-plan','/api/teaching-plan/slot'].includes(path)&&request.method==='POST'))return plan(request,db,user,catalog,{week,assignments,visibility})
 if(request.method==='GET'&&path==='/api/lessons-catalog'){
  if(!['teacher','admin','superadmin'].includes(user?.role))return forbidden()
  if(!Array.isArray(catalog))return response({detail:'Каталог недоступен'},503)
  return response({classes:catalog,visibility:await visibility(db)})
 }
 if(request.method==='GET'&&path==='/api/site-overview'){
  if(!user)return login()
  if(!Array.isArray(catalog))return response({detail:'Каталог недоступен'},503)
  const classes=catalog.map(g=>({name:g.name,lessons:g.groups.reduce((n,q)=>n+q.lessons.length,0)}))
  const counts=await db.prepare("SELECT (SELECT count(*) FROM users) users,count(distinct user_id) cabinet_online_users FROM sessions WHERE expires_at>unixepoch() AND last_seen>=unixepoch()-300").bind().first()
  return response({site:'alasster.github.io',lessons:classes.reduce((n,g)=>n+g.lessons,0),classes,...counts,
   online_users:null,analytics_available:false,traffic:{daily:[],monthly:[]},mobile_connect:{lan_ip:null,lan_url:null,internet_url:null}})
 }
 if(request.method==='POST'&&['/api/site/embed_sor','/api/site/remove_sor'].includes(path)){
  if(!['teacher','admin','superadmin'].includes(user?.role))return forbidden()
  const b=await request.json().catch(()=>null)
  if(typeof b?.relative_path!=='string')return response({detail:'Укажите урок'},400)
  const relative_path=b.relative_path.replaceAll('\\','/').replace(/^\/+|\/+$/g,'')
  if(!relative_path||relative_path.includes('..'))return response({detail:'Проверьте путь'},400)
  if(path.endsWith('remove_sor')){
   await db.prepare('DELETE FROM lesson_sor_embeds WHERE relative_path=?').bind(relative_path).run()
   return response({ok:true,relative_path})
  }
  if(!Array.isArray(catalog)||!catalog.some(g=>g.groups.some(q=>q.lessons.some(l=>l.file_path===relative_path))))return response({detail:'Урок не найден'},404)
  const launch_id=typeof b.launch_id==='string'?b.launch_id.trim():'',title=typeof b.title==='string'?b.title.trim():''
  if(!/^[a-zA-Z0-9_-]+$/.test(launch_id)||!relative_path.toLowerCase().endsWith('.html'))return response({detail:'Проверьте запуск'},400)
  const exam_url='/generator/exam/'+launch_id
  await db.prepare('INSERT INTO lesson_sor_embeds(relative_path,launch_id,exam_url,title) VALUES(?,?,?,?) ON CONFLICT(relative_path) DO UPDATE SET launch_id=excluded.launch_id,exam_url=excluded.exam_url,title=excluded.title,updated_at=CURRENT_TIMESTAMP').bind(relative_path,launch_id,exam_url,title).run()
  return response({ok:true,relative_path,launch_id,exam_url,title})
 }
 const rosterOp=/^\/api\/users\/(provision|export|roster-template)$/.exec(path)
 if(rosterOp)return roster(request,db,user,rosterOp[1],service)
 const admin=/^\/api\/users\/(\d+)(?:\/(name|class|password|role))?$/.exec(path)
 if(admin)return manage(request,db,user,Number(admin[1]),admin[2],service)
 if((request.method==='POST'&&['/api/login','/api/logout','/api/register'].includes(path))||
   (request.method==='GET'&&path==='/logout')||(request.method==='PATCH'&&path==='/api/me'))return accounts(request,db,user,service)
 const project=/^\/api\/python-studio(?:\/([^/]+)(?:\/(history)(?:\/([^/]+))?)?)?$/.exec(path)
 if(project)return studio(request,db,user,...project.slice(1))
 const draft=/^\/api\/python-progress\/(\d+)(?:\/([^/]+))?$/.exec(path)
 if(draft&&request.method===(draft[2]?'PATCH':'GET'))return progress(request,db,user?.id,Number(draft[1]),draft[2])
 if(request.method!=='GET')return response({detail:'Method Not Allowed'},405)
 switch(path){
 case '/api/me':return user?response(user):login()
 case '/api/site/sor_embeds':
 case '/api/lesson-visibility':
   if(!['teacher','admin','superadmin'].includes(user?.role))return forbidden()
   return response(path.endsWith('sor_embeds')?{embeds:await embeds(db)}:{lessons:await visibility(db)})
 case '/api/users':
   if(!user)return login()
   if(user.role!=='superadmin')return forbidden()
   return response({users:(await db.prepare("SELECT u.id,u.first_name,u.last_name,u.username,u.display_name,u.role,u.class_name,CASE WHEN u.role='user' THEN u.student_login END AS student_login,u.created_at,CASE WHEN p.user_id IS NOT NULL THEN 1 ELSE 0 END AS provisioned FROM users u LEFT JOIN (SELECT DISTINCT user_id FROM provisioned_accounts) p ON p.user_id=u.id WHERE u.id!=? ORDER BY u.id").bind(user.id).all()).results})
 case '/api/teaching-plan':{
   if(!user)return login()
   if(user.role!=='superadmin')return forbidden()
   const [assigned,classRows,wk]=await Promise.all([assignments(db),all(db,"SELECT DISTINCT class_name FROM users WHERE role='user' AND class_name<>''"),week(db)])
   return response({assignments:assigned,classes:classRows.map(r=>r.class_name),week:wk})
 }
 case '/api/class-week':{
   if(!user)return response({detail:'Требуется вход'},401)
   if(!['teacher','superadmin','user'].includes(user.role))return forbidden()
   if(!Array.isArray(catalog))return response({detail:'Каталог не подключён'},503)
   const [wk,assigned,vis]=await Promise.all([week(db),assignments(db),visibility(db)])
   return response(weekFor(user,wk,assigned,vis,catalog))
 }
 default:return response({detail:'Not Found'},404)
 }
}
