// Test Worker only. Do not bind to a production database or publish this with a demo router.
import {timingSafeEqual,randomBytes,createHash} from 'node:crypto'
import {Buffer} from 'node:buffer'
import {driveOAuth} from './integrations.mjs'
const base='https://alasster-loadtest.alasster.workers.dev'
const route='/oauth/google'
const redirect=base+route+'/callback'
const scope='https://www.googleapis.com/auth/drive.file'
const cookie='__Host-drive_demo'
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; form-action 'self' https://accounts.google.com; frame-ancestors 'none'; base-uri 'none'",'X-Content-Type-Options':'nosniff'}
const message=(status,text,extra={})=>new Response(text,{status,headers:{...headers,'Content-Type':'text/plain; charset=utf-8',...extra}})
const nonce=()=>randomBytes(32).toString('base64url')
const digest=s=>createHash('sha256').update(s).digest('base64url')
const vaultKey=env=>crypto.subtle.importKey('raw',Buffer.from(env.DRIVE_VAULT_KEY,'base64url'),'AES-GCM',false,['encrypt','decrypt'])
const algo=(iv,id)=>({name:'AES-GCM',iv,additionalData:Buffer.from(redirect+'|'+id)})
function isolated(env){
 return !!env.LOADTEST&&!env.CABINET&&!env.GENERATOR&&!!env.GOOGLE_DRIVE_CLIENT_ID&&!!env.GOOGLE_DRIVE_CLIENT_SECRET&&
 /^[A-Za-z0-9_-]{43}$/.test(env.DRIVE_VAULT_KEY||'')
}
export async function testDriveToken(env,http=fetch){
 if(!isolated(env))return
 const row=await env.LOADTEST.prepare('SELECT * FROM drive_authorization WHERE id=1').first()
 if(!row||row.client_id!==env.GOOGLE_DRIVE_CLIENT_ID)return
 const secret=await crypto.subtle.decrypt(algo(Buffer.from(row.iv,'base64url'),row.client_id),await vaultKey(env),Buffer.from(row.ciphertext,'base64url'))
 return driveOAuth({...env,GOOGLE_DRIVE_REFRESH_TOKEN:Buffer.from(secret).toString('utf8')},http)
}
export async function handleSetup(req,env,http=fetch){
 const u=new URL(req.url),db=env.LOADTEST,key=env.DRIVE_SETUP_SECRET,client_id=env.GOOGLE_DRIVE_CLIENT_ID
 if(!isolated(env)||!key||key.length<32||u.origin!==base||env.DRIVE_SETUP_ENABLED!=='yes')return message(404,'')
 const q=(text,...params)=>db.prepare(text).bind(...params)
 try{
  if(await q('SELECT id FROM drive_authorization WHERE id=1').first())return message(409,'Подключение уже сохранено.')
  if(u.pathname===route+'/connect'&&req.method==='GET'){
   const n=nonce()
   const page='<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ALASSTER · Google Диск</title><h1>Тестовый кабинет</h1><p>Google Диск · Доступ к файлам приложения</p><label>Одноразовый ключ настройки <input type="password" autocomplete="off"></label> <button>Подключить Google Диск</button><p role="status"></p><script nonce="'+n+'">('+connect.toString()+')()</script></html>'
   return message(200,page,{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'nonce-"+n+"'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"})
  }
  if(u.pathname===route+'/start'&&req.method==='POST'){
   if(req.headers.get('origin')!==base||!timingSafeEqual(Buffer.from(digest(req.headers.get('authorization')||'')),Buffer.from(digest('Bearer '+key))))return message(403,'Доступ закрыт.')
   const state=nonce(),browser=nonce(),verifier=nonce()
   await db.batch([q('DELETE FROM drive_pending WHERE expires_at<=unixepoch()'),q('INSERT INTO drive_pending VALUES(?,?,?,unixepoch()+600)',state,digest(browser),verifier)])
   const params=new URLSearchParams({client_id,redirect_uri:redirect,response_type:'code',scope,state,code_challenge:digest(verifier),code_challenge_method:'S256',access_type:'offline',prompt:'consent'})
   return message(200,'https://accounts.google.com/o/oauth2/v2/auth?'+params,{'Set-Cookie':cookie+'='+browser+'; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age=600'})
  }
  if(u.pathname!==route+'/callback'||req.method!=='GET')return message(404,'')
  const state=u.searchParams.get('state'),browser=req.headers.get('cookie')?.split(/;\s*/).find(s=>s.startsWith(cookie+'='))?.slice(cookie.length+1)
  if(!browser||!state||u.searchParams.getAll('state').length!==1)return message(400,'Недействительный запрос.')
  const saved=await q('DELETE FROM drive_pending WHERE state=? AND browser_hash=? AND expires_at>unixepoch() RETURNING verifier',state,digest(browser)).first()
  if(!saved)return message(400,'Запрос уже использован или устарел.')
  const clear={'Set-Cookie':cookie+'=; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age=0'}
  if(u.searchParams.has('error')||u.searchParams.getAll('code').length!==1||!u.searchParams.get('code'))return message(400,'Подключение отменено.',clear)
  const body=new URLSearchParams({client_id,client_secret:env.GOOGLE_DRIVE_CLIENT_SECRET,code:u.searchParams.get('code'),code_verifier:saved.verifier,grant_type:'authorization_code',redirect_uri:redirect})
  const res=await http('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body,redirect:'error',signal:AbortSignal.timeout(15000)})
  if(!res.ok)return message(502,'Google не подтвердил подключение.',clear)
  const result=await res.json()
  if(result.scope!==scope||typeof result.refresh_token!=='string'||!result.refresh_token)return message(403,'Проверьте разрешение drive.file и офлайн-доступ.',clear)
  const iv=randomBytes(12)
  const encrypted=await crypto.subtle.encrypt(algo(iv,client_id),await vaultKey(env),Buffer.from(result.refresh_token))
  const added=await q('INSERT OR IGNORE INTO drive_authorization(id,client_id,iv,ciphertext) VALUES(1,?,?,?) RETURNING id',client_id,iv.toString('base64url'),Buffer.from(encrypted).toString('base64url')).first()
  return added?message(200,'Google Диск подключён к тестовому Worker.',clear):message(409,'Подключение уже сохранено.',clear)
 }catch{return message(503,'Подключение недоступно. Проверьте настройки стенда.')}
}
function connect(){
 const input=document.querySelector('input'),button=document.querySelector('button')
 button.onclick=async()=>{
  button.disabled=true
  const auth='Bearer '+input.value
  input.value=''
  try{
   const response=await fetch('/oauth/google/start',{method:'POST',headers:{Authorization:auth},redirect:'error'})
   if(!response.ok)throw Error()
   const target=new URL(await response.text())
   if(target.origin!=='https://accounts.google.com'||target.pathname!=='/o/oauth2/v2/auth')throw Error()
   location.assign(target.href)
  }catch{
   document.querySelector('[role=status]').textContent='Проверьте ключ и настройки стенда.'
   button.disabled=false
  }
 }
}
export default {fetch:(req,env)=>handleSetup(req,env)}
