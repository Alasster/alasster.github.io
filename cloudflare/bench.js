// Never deploy this preview. Use a dedicated blank D1 only.
const html=`<button>1</button><button>30</button><button>60</button><button>90</button><button>Recover</button><pre id="log"></pre><script>
const log=document.querySelector('pre')
async function post(path,token=""){
 const r=await fetch('/'+path,{method:'POST',headers:{'X-Fixture':'loadtest','X-Attempt-Token':token}})
 if(!r.ok)throw Error(r.status+' '+(await r.text()).slice(0,110))
 return r.json()
}
for(const b of document.querySelectorAll('button'))b.onclick=async()=>{
 const buttons=document.querySelectorAll('button')
 buttons.forEach(x=>x.disabled=true)
 try{
 if(b.textContent==='Recover'){
  const before=await post('pending')
  let restored=0
  for(let i=0;i<Math.ceil(before.pending/3);i++){
   log.textContent='Recovered '+restored
   const r=await post('recover')
   restored+=r.count
   if(!r.count)break
   await new Promise(resolve=>setTimeout(resolve,500))
  }
  log.textContent=JSON.stringify({before,restored,after:await post('pending')},null,2)
  return
 }
 const id=crypto.randomUUID(),n=+b.textContent
 log.textContent='setup'
 await post('setup')
 const t=performance.now()
 log.textContent='running '+n
 const a=await Promise.allSettled(Array.from({length:n},async(_,i)=>{
 const s=performance.now()
 const suffix='/'+id+'/'+i
 const {attempt_token}=await post('join'+suffix)
 if(!attempt_token)throw Error('join')
 await post('start'+suffix,attempt_token)
 await post('save'+suffix,attempt_token)
 await post('submit'+suffix,attempt_token)
 return Math.round(performance.now()-s)
 }))
 const times=a.filter(x=>x.status==='fulfilled').map(x=>x.value).sort((x,y)=>x-y)
 log.textContent=JSON.stringify({n,ok:times.length,ms:Math.round(performance.now()-t),p50:times[Math.ceil(times.length*.5)-1],p95:times[Math.ceil(times.length*.95)-1],error:a.find(x=>x.reason)?.reason.message,db:await post('verify/'+id)},null,2)
 }catch(e){log.textContent=String(e)}finally{buttons.forEach(x=>x.disabled=false)}
}
</script>`
export default {async fetch(r,env){
 const db=env.LOADTEST,path=new URL(r.url).pathname
 if(!db||env.GENERATOR||env.CABINET)return new Response('Isolation required',{status:403})
 if(path==='/')return new Response(html,{headers:{'Content-Type':'text/html'}})
 if(r.method!=='POST'||r.headers.get('X-Fixture')!=='loadtest')return new Response(null,{status:403})
 try{
 if(path==='/setup'){
 await db.batch(setup.map(x=>db.prepare(x)))
 return Response.json(true)
 }
 if(path==='/recover'||path==='/pending'){
  const where=` FROM student_attempts a JOIN student_answers b ON a.id=b.attempt_id AND b.task_id='a'
    WHERE a.launch_id='L' AND a.student_name LIKE 'Demo %' AND b.answer_json='"PRIVATE"'`
  if(path==='/pending')return Response.json(await db.prepare(`SELECT count(*) correct,sum(a.status='in_progress') pending,count(distinct a.confirmation_code) receipts,count(a.ip_address) ips`+where).first())
  const {results}=await db.prepare('SELECT a.*'+where+" AND a.status='in_progress' LIMIT 3").all()
  const launch=await db.prepare("SELECT snapshot_tasks_json FROM launches WHERE id='L' AND title='Test'").first()
  if(!launch)throw Error('fixture missing')
  for(const row of results){
   const result=await mattempt.submit(db,{...row,...launch},row.attempt_token,{},new Date().toISOString(),Infinity,async()=>{},true)
   if(!result.ok||(await result.json()).total_score!==1)throw Error('fixture recovery')
  }
  return Response.json({count:results.length})
 }
 const match=path.match(/^\/(join|start|save|submit|verify)\/([a-f0-9-]{36})(?:\/(\d{1,2}))?$/)
 if(!match)return new Response(null,{status:404})
 const [,mode,id,i]=match
 if(mode==='verify')return Response.json(await db.prepare(`SELECT count(distinct a.id) attempts,count(distinct a.confirmation_code) receipts,sum(case when b.task_id='a' and b.answer_json='"PRIVATE"' then 1 else 0 end) answers,count(a.ip_address) ips FROM student_attempts a LEFT JOIN student_answers b ON b.attempt_id=a.id WHERE a.student_name LIKE ? AND a.status='submitted'`).bind('Demo '+id+' %').first())
 const headers={'X-Device-Token':id+'-'+i}
 async function call(action,data){
 const res=await mstudent.student(new Request('https://fixture.invalid/api/student/'+action,{method:'POST',headers,body:JSON.stringify(data)}),db)
 if(!res.ok)throw Error(action+' '+res.status)
 return res.json()
 }
 if(mode==='join'){
  const {attempt_token}=await call('join/L',{student_name:'Demo '+id+' '+i,student_class:'9 А',variant:'1'})
  return Response.json({attempt_token})
 }
 headers['X-Attempt-Token']=r.headers.get('X-Attempt-Token')
 if(mode==='start'&&(await call('start',{})).status!=='in_progress')throw Error('start')
 if(mode==='save'&&(await call('save',{task_id:'a',answer:'PRIVATE',version:0})).version!==1)throw Error('save')
 if(mode==='submit'){
  const done=await call('submit',{answers:{a:{answer:'PRIVATE',version:1}}})
  if(done.total_score!==1||!done.confirmation_code)throw Error('validation')
 }
 return Response.json(true)
 }catch(e){return new Response(e.message,{status:500})}
}}
