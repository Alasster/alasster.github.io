import {readFileSync} from 'node:fs'
import {Script,runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
import {buildExamClient} from './exam-client.mjs'
const raw=readFileSync(process.argv[2]||new URL('../Личный кабинет/generator/static/js/student.js',import.meta.url),'utf8')
const built=buildExamClient(raw)
new Script(built)
const body=built.slice(built.indexOf('let pendingSubmission ='),built.indexOf('function showSubmissionSuccessScreen('))
const receipt=()=>Response.json({status:'submitted',confirmation_code:'TEST'})
async function run(responses){
 const waits=[],bodies=[],deleted=[]
 let success=false,error=''
 const env={getStudentToken:()=> 'fixture',document:{getElementById:()=>({})},saveDebounceTimers:{},collectAllAnswers:()=>({one:'A'}),
  fetch:async(url,init)=>{bodies.push(init.body);return responses.shift()},AbortController,clearTimeout(){},
  setTimeout(fn,ms){if(ms!==75000){waits.push(ms);fn()}},clearSubmissionErrorBanner(){},
  showSubmissionErrorBanner:msg=>{error=msg},showSubmissionSuccessScreen:()=>{success=true},
  timerInterval:null,heartbeatInterval:null,currentAttempt:{id:'x'},launchId:'L',
  localStorage:{setItem(){},removeItem:k=>deleted.push(k)}}
 await runInNewContext(body+'\nPromise.all([submitWork(),submitWork()])',env,{timeout:1500})
 assert.equal(new Set(bodies).size,1)
 assert.equal(deleted.length,Number(success))
 return {waits,calls:bodies.length,success,error}
}
const back=await run([new Response(null,{status:429,headers:{'Retry-After':'4'}}),receipt()])
assert.equal(back.calls,2)
assert(back.waits[0]>=4000&&back.success)
for(const r of [new Response(null,{status:429,headers:{'cf-mitigated':'challenge'}}),new Response(null,{status:429,headers:{'retry-after':'200'}}),Response.json({detail:'Expired'},{status:403})]){
 const result=await run([r])
 assert(!result.success&&result.error&&result.calls===1)
}
const invalid=await run([Response.json({}),Response.json({}),Response.json({})])
assert.equal(invalid.success,false)
console.log('Student client: simultaneous clicks, throttling, challenge stop, invalid receipt and draft preservation OK')
