// Only synthetic data, read-only UI. Never pass the full environment into this router.
const demoHost='https://alasster-loadtest.alasster.workers.dev'
const demoDigest='086df9797847f60b9e3e4e489cbc6ebd355dad213fdb3e756fb0910f5c5c4535'
const demoEnd=Date.parse('2026-12-28T19:00:00Z')
const gateHeaders={'Cache-Control':'private, no-store','Content-Type':'text/html;charset=utf-8','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"}
function gate(content,status=200){
 return new Response(`<!doctype html><html lang="ru"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>ALASSTER · Стенд</title><style>body{font:17px system-ui;background:#edf3f8;color:#14294b;margin:10vh auto;width:min(90%,460px)}main{background:white;padding:28px;border-radius:24px;box-shadow:0 12px 40px #1232}a,button,input{display:block;box-sizing:border-box;width:100%;margin:12px 0;padding:13px;border:1px solid #ccd9ea;border-radius:12px;font:inherit;text-decoration:none}a,button{background:#1855ad;color:white;cursor:pointer}small{color:#455c76}</style><main><small>ALASSTER · ТЕСТОВЫЙ СТЕНД</small>${content}</main></html>`,{status,headers:gateHeaders})
}
const loginForm='<h1>Вход на стенд</h1><form method=post action="/enter"><label>Временный код<input type=password name=code required maxlength=32 autocomplete=off></label><button>Войти</button></form><small>Здесь не нужен пароль от рабочего сайта.</small>'
const valid=code=>/^[a-f0-9]{32}$/.test(code)&&lib_crypto.createHash('sha256').update(code).digest('hex')===demoDigest
export default {async fetch(r,env){
 const u=new URL(r.url),p=u.pathname
 if(u.origin!==demoHost||!env.LOADTEST||env.CABINET||env.GENERATOR||Date.now()>=demoEnd)return new Response(null,{status:404})
 const code=r.headers.get('cookie')?.match(/(?:^|;\s*)__Host-alasdemo=([^;]+)/)?.[1]||''
 if(r.method==='GET'&&p==='/'&&u.searchParams.has('code')){
  const value=u.searchParams.get('code')?.trim()||''
  if(valid(value))return new Response(null,{status:303,headers:{Location:'/','Cache-Control':'no-store','Set-Cookie':'__Host-alasdemo='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=3600'}})
 }
 if(r.method!=='GET'&&r.method!=='HEAD'){
  const orig=r.headers.get('Origin')
  if(orig&&orig!=='null'&&orig!==demoHost)return new Response(null,{status:403})
 }
 if(r.method==='POST'&&(p==='/enter'||p==='/exit')){
  const orig=r.headers.get('Origin')
  if(orig&&orig!=='null'&&orig!==demoHost)return new Response(null,{status:403})
  if(p==='/enter'&&(!r.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')||Number(r.headers.get('content-length')||Infinity)>150))return new Response(null,{status:400})
  const value=p==='/enter'?new URLSearchParams(await r.text()).get('code')?.trim():''
  if(p==='/enter'&&!valid(value))return gate(loginForm+'<p>Проверь код.</p>',403)
  return new Response(null,{status:303,headers:{Location:'/','Cache-Control':'no-store','Set-Cookie':'__Host-alasdemo='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+(value?3600:0)}})
 }
 if(!valid(code))return r.method==='GET'?(p==='/'?gate(loginForm):new Response(null,{status:303,headers:{Location:'/','Cache-Control':'no-store'}})):new Response(null,{status:403})
 if(p==='/'&&r.method==='GET')return gate('<h1>Выбери кабинет (интерактивный тест)</h1><p>Работает на изолированной тестовой базе D1. Рабочий сайт, Render и Turso не затронуты.</p><a href="/demo/teacher">Учитель</a><a href="/demo/user">Ученик</a><a href="/demo/superadmin">Администратор</a><form action="/exit" method=post><button>Выйти</button></form>')
 const role=p.split('/')[2]
 if(r.method==='GET'&&roles.includes(role)&&p==='/demo/'+role){
  const token=await init(env.LOADTEST,role)
  const script=`<script>const originalFetch=window.fetch.bind(window);window.fetch=(input,opts={})=>{const u=new URL(input.url||input,location.href);if(u.origin!==location.origin)return Promise.reject(Error('external'));const headers=new Headers(opts.headers);headers.set('X-Demo',${JSON.stringify(token)});return originalFetch(input,{...opts,headers})}</script>`
  const page=asHtml(template.replace('<head>','<head>'+script).replace('<body>','<body data-user-role="'+role+'">'))
  page.headers.set('X-Frame-Options','DENY')
  return page
 }
 let path;try{path=decodeURIComponent(p)}catch{return new Response(null,{status:400})}
 if(!Object.hasOwn(assets,path)&&!/^\/api\/[a-zA-Z0-9_./-]+$/.test(p)&&!/^\/static\/uploads\/[a-zA-Z0-9_.-]+$/.test(p))return new Response(null,{status:404})
 if(/^\/api\/backup(\/|$)/.test(p))return new Response(null,{status:404})
 const result=await preview.fetch(r,{LOADTEST:env.LOADTEST})
 const out=new Response(result.body,result)
 out.headers.set('Cache-Control','private, no-store')
 return out
}}
