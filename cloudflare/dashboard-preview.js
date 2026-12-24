// Private editor preview only. No production bindings, no external connections.
const app=m_combined.default
const roles=['superadmin','teacher','user']
const send=d=>Response.json(d,{headers:{'Cache-Control':'no-store'}})
const policy="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com; font-src 'self' data: https://fonts.gstatic.com https://cdnjs.cloudflare.com; img-src 'self' data: blob:; connect-src 'self'; form-action 'none'; base-uri 'none'; object-src 'none'"
const asHtml=html=>new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':policy}})
const catalog=[{name:'10 ОГН',groups:[{name:'I четверть',lessons:[{number:1,title:'Логические операции',file_path:'10 ОГН/I/1 урок.html',href:'https://localhost/lesson.html'}]}]}]
async function init(db,role){
 const name='cf-ui-'+role+'@example.invalid',token=crypto.randomUUID()
 const hash=lib_crypto.createHash('sha256').update(token).digest('hex')
 if(role==='superadmin')await db.prepare("INSERT OR IGNORE INTO teachers(id,username,password_hash,full_name,created_at) VALUES('cabinet_demo_owner',?,'!disabled','Demo Owner',datetime('now'))").bind(name).run()
 await db.batch([
 db.prepare("INSERT OR IGNORE INTO users(username,display_name,first_name,last_name,role,password_hash,class_name) VALUES(?,'Тест Кабинет','Тест','Кабинет',?,'!disabled','10 А')").bind(name,role),
 db.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) SELECT ?,id,unixepoch()+900 FROM users WHERE username=? AND role=? AND password_hash='!disabled'").bind(hash,name,role)])
 return token
}
function monitor(role,token){
 const calls=[],errors=[],done=[]
 addEventListener('error',e=>{if(e.message)errors.push(e.message.slice(0,90))})
 addEventListener('unhandledrejection',()=>errors.push('rejection'))
 const original=window.fetch.bind(window)
 window.fetch=async(input,opts={})=>{
  const u=new URL(input.url||input,location.href)
  if(u.origin!==location.origin)throw Error('external')
  const headers=new Headers(opts.headers)
  headers.set('X-Demo',token)
  const r=await original(input,{...opts,headers})
  calls.push(u.pathname+' '+r.status)
  return r
 }
 addEventListener('load',async()=>{
  const wait=ms=>new Promise(r=>setTimeout(r,ms))
  const panel=document.createElement('pre')
  panel.id='probe'
  panel.style='position:fixed;top:0;right:0;z-index:2147483647;background:white;color:black;font:12px monospace;max-width:90vw;white-space:pre-wrap;pointer-events:none'
  document.body.append(panel)
  const report=()=>panel.textContent=JSON.stringify({role,done,calls,errors})
  for(let n=0;n<100&&window.currentCabinetUser?.role!==role;n++)await wait(100)
  if(window.currentCabinetUser?.role!==role)errors.push('identity')
  const menu={superadmin:['overview','profile','lessons','tests','schedule'],teacher:['profile','tests','schedule'],user:['profile','safety','schedule']}
  for(const section of menu[role]){
   const a=document.querySelector('.sidebar-link[href="#'+section+'"]')
   if(!a){errors.push('missing '+section);continue}
   a.click()
   await wait(750)
   if([...document.querySelectorAll('[data-cabinet-section="'+section+'"]')].some(x=>x.getClientRects().length))done.push(section)
   else errors.push('hidden '+section)
   report()
  }
  await wait(1600)
  report()
  panel.textContent+=' END'
 })
}
function menu(){
 document.querySelectorAll('button').forEach(b=>b.onclick=async()=>{
  const action=b.textContent
  if(action==='storage'){
   const data=await (await fetch('/storage',{method:'POST',headers:{'X-Preview':'storage'}})).json()
   document.querySelector('pre').textContent=JSON.stringify(data)
  }else document.querySelector('iframe').src='/screen/'+action
 })
}
export default {async fetch(r,bindings){
 const db=bindings.LOADTEST,p=decodeURIComponent(new URL(r.url).pathname)
 if(!db||bindings.CABINET||bindings.GENERATOR)return new Response(null,{status:403})
 if(p==='/bench'&&r.method==='GET')return bench.fetch(new Request(new URL('/',r.url)),bindings)
 if(r.method==='POST'&&r.headers.get('X-Test')==='alasster-v3')return bench.fetch(r,bindings)
 if(p==='/')return asHtml('<a href="/bench">Load test</a> <button>storage</button>'+roles.map(x=>'<button>'+x+'</button>').join('')+'<pre>UI v1</pre><iframe style="width:100%;height:90vh"></iframe><script>('+menu.toString()+')()</script>')
 if(p==='/storage'&&r.method==='POST'&&r.headers.get('X-Preview')==='storage'){
  try{
   await db.prepare(m_d1_images.imageSchema).run()
   const store=m_d1_images.d1Images(db)
   const name='demo/'+crypto.randomUUID(),bytes=new Uint8Array(524320)
   bytes[0]=17;bytes[524319]=31
   await store.put(name,bytes)
   const back=await store.get(name)
   const f=new FormData()
   f.append('file',new Blob([lib_buffer.Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')]),'test.png')
   const env={IMAGES:store}
   const file=await (await m_content.content(new Request('https://localhost/api/upload/image',{method:'POST',body:f}),env,{id:1})).json()
   const res=await m_content.content(new Request('https://localhost'+file.url),env,null)
   return send({bytes:back.body.length,equal:back.body.equals(bytes),png:res.status,mime:res.headers.get('Content-Type'),size:(await res.arrayBuffer()).byteLength})
  }catch(e){return send({error:String(e.message).slice(0,130)})}
 }
 const role=p.split('/')[2]
 if(p.startsWith('/screen/')&&roles.includes(role)){
  const token=await init(db,role)
  return asHtml(template.replace('<head>','<head><script>('+monitor.toString()+')('+JSON.stringify(role)+','+JSON.stringify(token)+')</script>').replace('<body>','<body data-user-role="'+role+'">'))
 }
 if(Object.hasOwn(assets,p)){
  const stream=new Response(lib_buffer.Buffer.from(assets[p],'base64')).body.pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream,{headers:{'Content-Type':p.endsWith('.css')?'text/css':'application/javascript; charset=utf-8'}})
 }
 if(!/^\/api\/[a-zA-Z0-9_./-]+$/.test(p)&&!/^\/static\/uploads\/[a-zA-Z0-9_.-]+$/.test(p))return new Response(null,{status:404})
 const token=r.headers.get('X-Demo')
 if(!/^\/static\/uploads\//.test(p)&&!/^\/api\/student\//.test(p)&&!/^[a-f0-9-]{36}$/.test(token||''))return new Response(null,{status:403})
 const fwdHeaders=new Headers()
 for(const h of ['content-type','accept','x-student-token','authorization']){
  const v=r.headers.get(h)
  if(v)fwdHeaders.set(h,v)
 }
 const cookies=[]
 if(token)cookies.push('personal_cabinet_session='+token)
 const inCookie=r.headers.get('cookie')||''
 for(const part of inCookie.split(';')){
  const kv=part.trim()
  if(kv.startsWith('bagalau_'))cookies.push(kv)
 }
 if(cookies.length)fwdHeaders.set('Cookie',cookies.join('; '))
 const initReq={method:r.method,headers:fwdHeaders}
 if(r.method!=='GET'&&r.method!=='HEAD')initReq.body=r.body
 const req=new Request('https://localhost'+p+new URL(r.url).search,initReq)
 return app.fetch(req,{LOCAL_FIXTURES:'yes',GENERATOR:db,CABINET:db,IMAGES:m_d1_images.d1Images(db),catalog})
}}
