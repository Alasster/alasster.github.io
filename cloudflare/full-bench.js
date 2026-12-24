// Closed dashboard preview. All routes are fixed scenarios, no arbitrary SQL or proxy.
const backend=m_backend.default
const mark='alasster-v3'
const sha=s=>lib_crypto.createHash('sha256').update(s).digest('hex')
const send=(obj,status=200)=>Response.json(obj,{status,headers:{'X-Fixture-Worker':mark,'Cache-Control':'no-store'}})
async function ui(withBackoff,retryDelay){
 const show=x=>document.querySelector('pre').textContent=JSON.stringify(x,null,2)
 const wait=ms=>new Promise(r=>setTimeout(r,ms))
 const log={};let paused=0
 async function post(action,id,i,token){
  const launch=()=>fetch('/'+action,{method:'POST',headers:{'X-Test':'alasster-v3'},body:JSON.stringify({id,i,token})})
  const resp=action==='submit'?await withBackoff(launch,{onLimit:e=>{log.limits=(log.limits||0)+1}}):await launch()
  const marked=resp.headers.get('X-Fixture-Worker')==='alasster-v3'
  const key=action+' '+resp.status+' '+(marked?'worker':'external')
  log[key]=(log[key]||0)+1
  if(!marked||!resp.ok){
   const detail=marked?(await resp.json()).error:[resp.headers.get('content-type'),(await resp.text()).match(/<title>[^<]{0,115}|Error [0-9]{3,5}|Worker exceeded resource limits|CPU time limit exceeded/gi)?.join(' ')].join(' ')
   const retry=resp.headers.get('retry-after')
   if(resp.status===429)paused=Date.now()+Math.max(60000,Number(retry||0)*1000)
   throw Error([key,detail,retry,resp.headers.get('cf-mitigated')].join(' '))
  }
  return resp.json()
 }
 const buttons=document.querySelectorAll('button')
 for(const b of buttons)b.onclick=async()=>{
  buttons.forEach(x=>x.disabled=true)
  for(const k in log)delete log[k]
  const id=crypto.randomUUID(),n=parseInt(b.textContent,10),limit=b.textContent.endsWith('burst')?90:12
  try{
   if(Date.now()<paused)throw Error('Cooling down')
   paused=0
   if(b.textContent==='cabinet x4'){
    const start=performance.now()
    const results=await Promise.allSettled(Array.from({length:4},()=>post('cabinet',crypto.randomUUID())))
    const ok=results.filter(x=>x.value?.project===1&&x.value?.draft===1&&x.value?.session===true&&x.value?.revoked===true).length
    show({ok,ms:Math.round(performance.now()-start),log,error:results.find(x=>x.reason)?.reason.message})
    return
   }
   if(!n){show(await post(b.textContent,id));return}
   const {launch}=await post('prepare',id)
   const start=performance.now(),times=[],errors=[]
   let cur=0,finished=0
   const worker=async()=>{
    while(cur<n&&!paused){
     const i=cur++,s=performance.now()
     try{
      const {token}=await post('join',launch,i)
      await post('start',launch,i,token)
      await post('heartbeat',launch,i,token)
      await post('save',launch,i,token)
      await post('submit',launch,i,token)
      times.push(Math.round(performance.now()-s))
     }catch(e){errors.push(String(e))}
     finished++
     show({n,finished,log,error:errors[0]})
    }
   }
   await Promise.all(Array.from({length:Math.min(limit,n)},worker))
   times.sort((a,b)=>a-b)
   const out={n,limit,finished,ok:times.length,ms:Math.round(performance.now()-start),p95:times[Math.ceil(.95*times.length)-1],log,error:errors[0]}
   show(out)
   if(!paused)show({...out,db:await post('verify',launch)})
  }catch(e){show({log,error:String(e)})}
  finally{buttons.forEach(x=>x.disabled=false)}
 }
}
const html='<button>schema</button><button>functional</button><button>events</button><button>cabinet</button><button>cabinet x4</button><button>1</button><button>30</button><button>90</button><button>90 burst</button><pre>Ready v5</pre><script>('+ui.toString()+')('+m_retry.withBackoff.toString().replace('retryDelay(', '('+m_retry.retryDelay.toString()+')(')+','+m_retry.retryDelay.toString()+')</script>'
export const PasswordRoom=m_password_room.PasswordRoom
export const LaunchRoom=m_rooms.LaunchRoom
export default {async fetch(r,bindings){
 const db=bindings.LOADTEST,action=new URL(r.url).pathname.slice(1)
 if(!db||bindings.CABINET||bindings.GENERATOR)return send({error:'binding'},403)
 if(!action)return new Response(html,{headers:{'Content-Type':'text/html;charset=utf-8'}})
 if(r.method!=='POST'||r.headers.get('X-Test')!==mark)return send({error:'denied'},403)
 let stage=action
 try{
  const {id,i,token}=await r.json()
  if(!/^[0-9a-f-]{36}$/.test(id))return send({error:'id'},400)
  if(action==='schema'){
   for(const batch of schemas)await db.batch(batch.map(sql=>db.prepare(sql)))
   await db.prepare(m_storage.schema).run()
   return send({ready:true})
  }
  const env={PASSWORDS:bindings.PASSWORDS,ROOMS:bindings.ROOMS,LOCAL_FIXTURES:'yes',GENERATOR:db,CABINET:db,catalog:[],GENERATED_LESSONS:'yes'}
  const headers={}
  const call=async(path,data,method=data?'POST':'GET',binary=false)=>{
   stage=path.replace(/[a-f0-9-]{36}/g,'id')
   const response=await backend.fetch(new Request('https://localhost/api/'+path,{method,headers,body:JSON.stringify(data)}),env)
   if(!response.ok)throw Error('http '+response.status)
   if(binary)return response
   return response.json()
  }
  if(action==='events'){
   if(!bindings.ROOMS)return send({error:'Missing private ROOMS binding'},503)
   const a=m_rooms.distributedRooms(bindings.ROOMS)(id)
   const b=m_rooms.distributedRooms(bindings.ROOMS)(id)
   const streams=[]
   let timer
   const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('event timeout')),8000)})
   const check=async(reader,needle)=>{
    const value=await Promise.race([reader.read(),timeout])
    if(value.done||!new TextDecoder().decode(value.value).includes(needle))throw Error('Incorrect event delivery')
   }
   try{
    for(const peer of [null,'first','second']){
     const stream=await a.subscribe(peer,{status:'connected'})
     const reader=stream.body.getReader()
     streams.push(reader)
     await check(reader,'connected')
    }
    if((await b.onlineIds()).size!==2)throw Error('Peer count')
    await b.publish('student_action_applied',{attempt_id:'first',action:'admit'})
    await check(streams[0],'admit')
    await check(streams[1],'admit')
    await b.publish('launch_status_changed',{status:'active'})
    for(const reader of streams)await check(reader,'launch_status_changed')
    await b.close()
    if((await b.onlineIds()).size!==0)throw Error('Cleanup')
    return send({teacher:true,students:2,privateDelivery:true,cleanup:true})
   }finally{
    clearTimeout(timer)
    await Promise.allSettled(streams.map(r=>r.cancel()))
   }
  }
  if(action==='cabinet'){
   if(!bindings.PASSWORDS)return send({error:'Missing private PASSWORDS binding'},503)
   const email=id+'@example.invalid',password=crypto.randomUUID()
   await call('register',{email,password,first_name:'Demo',last_name:'Test'})
   const login=await call('login',{username:email,password},'POST',true)
   headers.Cookie=login.headers.get('set-cookie').split(';')[0]
   const {id:user_id}=await call('me')
   const draft=await call('python-progress/1/task-001',{user_id,code:'print(1)',version:0},'PATCH')
   const studio=await call('python-studio/'+id,{user_id,version:0,project:{name:'Demo',code:'print(1)'}},'PUT')
   await call('class-week')
   await call('site-overview')
   await call('logout',{},'POST',true)
   const revoked=await backend.fetch(new Request('https://localhost/api/me',{headers}),env)
   if(revoked.status!==401)throw Error('logout')
   return send({draft:draft.task.version,project:studio.project.version,session:true,revoked:true})
  }
  const q=(sql,...args)=>db.prepare(sql).bind(...args)
  const teacher='fixture-v3'
  if(action==='prepare'||action==='functional'){
   const key=crypto.randomUUID()
   await db.batch([q("INSERT OR IGNORE INTO teachers VALUES(?,?,'disabled','Fixture','now')",teacher,teacher),
    q('INSERT INTO teacher_sessions VALUES(?,?,unixepoch()+900)',sha(key),teacher)])
   headers.Authorization='Bearer '+key
   await call('teacher/me')
   const test=await call('tests',{title:'Demo '+id,exam_type:'СОР',grade_level:'9',quarter:2,subject:'CS'})
   const task=await call('tests/'+test.id+'/tasks',{question_type:'single_choice',question_text:'Demo',answer_key:'A',max_score:1})
   const {launch_id:launch}=await call('launches',{test_id:test.id,allowed_classes:[]})
   const path='launches/'+launch
   await call(path+'/status',{status:'active'},'PUT')
   if(action==='prepare'){await call('teacher/logout',{});return send({launch})}
   const check=await call('teacher/python/check',{task:{question_type:'python_code',answer_key:{algorithm:'bubble'},max_score:4},code:'for i in range(len(a)-1):\n    pass'})
   headers['X-Device-Token']=crypto.randomUUID()
   const a=await call('student/join/'+launch,{student_name:'Demo',student_class:'9 А',variant:'1'})
   headers['X-Attempt-Token']=a.attempt_token
   await call('student/start',{})
   await call('student/attempt')
   await call('student/heartbeat',{})
   await call('student/batch_save',{answers:[{task_id:task.id,answer:'A',version:0}]})
   const closed=await call(path+'/status',{status:'finished'},'PUT')
   const grading=await call(path+'/grading')
   const file=await call(path+'/export.xlsx',undefined,'GET',true)
   await call('teacher/logout',{})
   return send({closed,score:grading.attempts[0].total_score,python:check,excel:(await file.arrayBuffer()).byteLength})
  }
  const l=await q("SELECT snapshot_tasks_json FROM launches WHERE id=? AND teacher_id=?",id,teacher).first()
  if(!l)return send({error:'fixture'},404)
  if(action==='verify'){
   const row=await q(`SELECT count(distinct a.id) joined,count(distinct a.confirmation_code) receipts,sum(a.status='submitted') submitted,
    sum(b.answer_json='"A"' AND b.final_score=1) correct,count(a.ip_address) ips FROM student_attempts a LEFT JOIN student_answers b ON a.id=b.attempt_id WHERE a.launch_id=?`,id).first()
   return send(row)
  }
  if(!Number.isInteger(i)||i<0||i>89)return send({error:'index'},400)
  headers['X-Device-Token']=id+'-'+i
  if(action==='join'){
   const a=await call('student/join/'+id,{student_name:'Demo '+i,student_class:'9 А',variant:'1'})
   return send({token:a.attempt_token})
  }
  headers['X-Attempt-Token']=token
  if(action==='start')await call('student/start',{})
  else if(action==='heartbeat'){
   const pulse=await call('student/heartbeat',{})
   if(pulse.status!=='in_progress'||pulse.launch_status!=='active')throw Error('admission')
  }else if(action==='save'){
   const saved=await call('student/save',{task_id:JSON.parse(l.snapshot_tasks_json)[0].id,answer:'A',version:0})
   if(saved.version!==1)throw Error('version')
  }else if(action==='submit'){
   const done=await call('student/submit',{})
   if(!done.confirmation_code||done.total_score!==1)throw Error('score')
  }else return send({error:'route'},404)
  return send({ok:true})
 }catch(e){return send({error:stage+' '+String(e.message).slice(0,110)},500)}
}}
