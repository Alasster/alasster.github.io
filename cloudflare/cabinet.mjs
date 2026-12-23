import {plan} from './schedule.mjs'
import {manage,recovery} from './management.mjs'
import {accounts} from './accounts.mjs'
import {studio} from './studio.mjs'
// Isolated handlers for staging. Never accept a user ID from the client as identity.
import {progress} from './progress.mjs'
const response=(body,status=200,extra={})=>Response.json(body,{status,headers:{'Cache-Control':'no-store',...extra}})
const forbidden=()=>response({detail:'Недостаточно прав'},403)
const login=()=>response({detail:'Требуется авторизация'},401)
async function session(request,db){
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
   if([l.file_path,l.href.split('alasster.site/').at(-1),'__quarter__|'+g.name+'|'+q.name].every(k=>visible[k]!==false))
     lessons.set(l.file_path,{title:l.title,href:l.href,q:q.name,number:l.number})
 }
 return slots.map(({revision,...s})=>{
   const plan=plans.find(p=>p.grade===s.grade&&p.letter===s.letter)??plans.find(p=>p.grade===s.grade&&!p.letter)
   return {...s,lesson:lessons.get(plan?.path)??null}
 })
}
export async function cabinet(request,db,catalog,send){
 const path=new URL(request.url).pathname
 if(path==='/api/lesson-visibility-public'&&request.method==='GET')
   return response({version:1,lessons:await visibility(db),sor_embeds:await embeds(db),current_lessons:current(await assignments(db))},200,{'Access-Control-Allow-Origin':'*'})
 if(request.method==='POST'&&['/api/forgot-password','/api/verify-reset-code','/api/reset-password'].includes(path))return recovery(request,db,send)
 const user=await session(request,db)
 if((path==='/api/my-lessons'&&request.method==='GET')||(path==='/api/lesson-visibility'&&request.method==='PATCH')||(['/api/teaching-plan','/api/teaching-plan/slot'].includes(path)&&request.method==='POST'))return plan(request,db,user,catalog,{week,assignments,visibility})
 const admin=/^\/api\/users\/(\d+)(?:\/(name|class|password|role))?$/.exec(path)
 if(admin)return manage(request,db,user,Number(admin[1]),admin[2])
 if((request.method==='POST'&&['/api/login','/api/logout','/api/register'].includes(path))||
   (request.method==='GET'&&path==='/logout')||(request.method==='PATCH'&&path==='/api/me'))return accounts(request,db,user)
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
   return response({users:(await db.prepare("SELECT id,first_name,last_name,username,display_name,role,class_name,CASE WHEN role='user' THEN student_login END AS student_login,created_at,EXISTS(SELECT 1 FROM provisioned_accounts p WHERE p.user_id=users.id) AS provisioned FROM users WHERE id!=? ORDER BY id").bind(user.id).all()).results})
 case '/api/teaching-plan':
   if(!user)return login()
   if(user.role!=='superadmin')return forbidden()
   return response({assignments:await assignments(db),classes:(await all(db,"SELECT DISTINCT class_name FROM users WHERE role='user' AND class_name<>''")).map(r=>r.class_name),week:await week(db)})
 case '/api/class-week':
   if(!user)return response({detail:'Требуется вход'},401)
   if(!['teacher','superadmin','user'].includes(user.role))return forbidden()
   if(!Array.isArray(catalog))return response({detail:'Каталог не подключён'},503)
   return response(weekFor(user,await week(db),await assignments(db),await visibility(db),catalog))
 default:return response({detail:'Not Found'},404)
 }
}
