import {readFileSync} from 'node:fs'
import {Script,runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
import {buildExamClient} from './exam-client.mjs'
const raw=readFileSync(process.argv[2]||new URL('../Личный кабинет/generator/static/js/student.js',import.meta.url),'utf8')
const built=buildExamClient(raw)
new Script(built)
const body=built.slice(built.indexOf('let pendingSubmission ='),built.indexOf('function showSubmissionSuccessScreen('))
const receipt=()=>Response.json({status:'submitted',confirmation_code:'TEST'})
async function run(responses,auto=false,random=0.5){
 const waits=[],bodies=[],deleted=[]
 let success=false,error=''
 const env={auto,Math:{ceil:Math.ceil,floor:Math.floor,max:Math.max,random:()=>random},getStudentToken:()=> 'fixture',document:{getElementById:()=>({})},saveDebounceTimers:{},collectAllAnswers:()=>({one:'A'}),
  fetch:async(url,init)=>{bodies.push(init.body);return responses.shift()},AbortController,clearTimeout(){},
  setTimeout(fn,ms){if(ms!==75000){waits.push(ms);fn()}},clearSubmissionErrorBanner(){},
  showSubmissionErrorBanner:msg=>{error=msg},showSubmissionSuccessScreen:()=>{success=true},
  timerInterval:null,heartbeatInterval:null,currentAttempt:{id:'x'},launchId:'L',
  localStorage:{setItem(){},removeItem:k=>deleted.push(k)}}
 await runInNewContext(body+'\nPromise.all([submitWork(auto),submitWork(auto)])',env,{timeout:1500})
 assert.equal(new Set(bodies).size,1)
 assert.equal(deleted.length,Number(success))
 return {waits,calls:bodies.length,success,error}
}
const back=await run([new Response(null,{status:429,headers:{'Retry-After':'4'}}),receipt()])
assert.equal(back.calls,2)
assert(back.waits[0]>=4000&&back.success)
for(const r of [new Response(null,{status:403,headers:{"cf-mitigated":"challenge"}}),new Response(null,{status:429,headers:{'cf-mitigated':'challenge'}}),new Response(null,{status:429,headers:{'retry-after':'200'}}),Response.json({detail:'Expired'},{status:403})]){
 const result=await run([r])
 assert(!result.success&&result.error&&result.calls===1)
}
const invalid=await run([Response.json({}),Response.json({}),Response.json({})])
assert.equal(invalid.success,false)
console.log('Student client: simultaneous clicks, throttling, challenge stop, invalid receipt and draft preservation OK')

const group=await Promise.all(Array.from({length:90},(_,i)=>run([receipt()],true,i/90)))
assert(group.every(x=>x.success&&x.calls===1&&x.waits.length===1&&x.waits[0]<3000))
assert.equal(new Set(group.map(x=>x.waits[0])).size,90)
assert.deepEqual((await run([receipt()])).waits,[])
assert(built.includes('timerSyncPending || pendingSubmission'))
console.log('90 timer submissions with simulated jitter, no duplicate requests, manual submit immediate')
