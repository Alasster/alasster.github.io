import {roomKey} from './password-room.mjs'
import {derive} from './password.mjs'
import {randomBytes,timingSafeEqual,createHash} from 'node:crypto'
import {Buffer} from 'node:buffer'
const lifetime=604800
const cookie='personal_cabinet_session'
const fields='id,username,display_name,first_name,last_name,role,class_name'
const reply=(data,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store',...headers}})
const fail=(detail,status=400)=>reply({detail},status)
const dup=()=>fail('Пользователь с таким email уже зарегистрирован',409)
const digest=t=>createHash('sha256').update(t).digest('hex')
const key=(service,password,salt)=>service?roomKey(service,password,salt):derive(password,salt)
export async function encode(p,service){
 const salt=randomBytes(16)
 return salt.toString('hex')+':'+(await key(service,p,salt)).toString('hex')
}
async function valid(p,stored,service){
 const ok=typeof stored==='string'&&/^[a-f0-9]{32}:[a-f0-9]{64}$/i.test(stored)
 const [salt,expected]=ok?stored.split(':'):['00'.repeat(16),'00'.repeat(32)]
 const match=timingSafeEqual(await key(service,p,Buffer.from(salt,'hex')),Buffer.from(expected,'hex'))
 return ok&&match
}
export async function accounts(request,db,user,service){
 const url=new URL(request.url),path=url.pathname
 const query=(sql,...args)=>db.prepare(sql).bind(...args)
 const flags='; Path=/; HttpOnly; SameSite=Lax'+(url.protocol==='https:'?'; Secure':'')
 if(path==='/logout'||path==='/api/logout'){
   const token=request.headers.get('Cookie')?.match(/(?:^|;\s*)personal_cabinet_session=([^;]+)/)?.[1]||url.searchParams.get('session_token')
   if(token)await query('DELETE FROM sessions WHERE token_hash=?',digest(token)).run()
   const headers={'Set-Cookie':cookie+'=; Max-Age=0'+flags,'Cache-Control':'no-store'}
   if(path==='/logout'){
     let target='/'
     try{
       const dest=new URL(url.searchParams.get('return_to')||'/',url.origin)
       if(!dest.username&&!dest.password&&[url.origin,'https://alasster.github.io','https://alasster.github.io','https://alasster.github.io'].includes(dest.origin))target=dest.href
     }catch{}
     return new Response(null,{status:303,headers:{...headers,Location:target}})
   }
   return reply({ok:true},200,headers)
 }
 const b=await request.json().catch(()=>null)
 if(path==='/api/login'){
   if(typeof b?.username!=='string'||typeof b?.password!=='string')return fail('Invalid input',422)
   const name=b.username.trim().toLowerCase()
   const row=await query(`SELECT ${fields},password_hash FROM users WHERE username=? OR (student_login=? AND role='user') ORDER BY username=? DESC LIMIT 1`,name,name,name).first()
   if(!await valid(b.password,row?.password_hash,service))return fail('Неверное имя пользователя или пароль',401)
   const {password_hash,...publicUser}=row
   const token=randomBytes(32).toString('base64url')
   await query("INSERT INTO sessions(token_hash,user_id,expires_at,last_seen) VALUES(?,?,unixepoch()+?,unixepoch())",digest(token),row.id,lifetime).run()
   return reply({ok:true,user:publicUser},200,{'Set-Cookie':cookie+'='+token+flags+(row.role==='superadmin'?'; Max-Age='+lifetime:'')})
 }
 const register=path==='/api/register'
 if(!register&&!user)return fail('Требуется авторизация',401)
 if(!['first_name','last_name','email'].every(k=>typeof b?.[k]==='string'))return fail('Invalid input',422)
 const first=b.first_name.trim(),last=b.last_name.trim(),email=b.email.trim().toLowerCase()
 const password=register?b.password:b.new_password??''
 if(!first||!last)return fail('Введите имя и фамилию')
 if([...first].length>80||[...last].length>80)return fail('Имя и фамилия слишком длинные')
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return fail('Введите корректный email')
 if(typeof password!=='string'||typeof (b.class_name??'')!=='string')return fail('Invalid input',422)
 if((register||password)&&[...password].length<8)return fail(register?'Пароль должен содержать минимум 8 символов':'Новый пароль должен содержать минимум 8 символов')
 if(!register&&password!==(b.new_password_confirm??''))return fail('Пароли не совпадают')
 const values=[email,first+' '+last,first,last]
 try{
   if(register){
     // Existing admin roles come from the database. Public registration cannot grant privileges.
     const created=await query("INSERT INTO users(username,display_name,first_name,last_name,password_hash,role) VALUES(?,?,?,?,?,'user') ON CONFLICT(username) DO NOTHING RETURNING id",...values,await encode(password,service)).first()
     return created?reply({ok:true}):dup()
   }
   const hash=password?await encode(password,service):null
   const updated=await query(`UPDATE users SET username=?,display_name=?,first_name=?,last_name=?,class_name=?,password_hash=coalesce(?,password_hash) WHERE id=? RETURNING ${fields}`,...values,(b.class_name??'').trim(),hash,user.id).first()
   return updated?reply(updated):fail('Требуется авторизация',401)
 }catch(e){
   if(String(e.message).includes('UNIQUE constraint failed: users.username'))return dup()
   throw e
 }
}
