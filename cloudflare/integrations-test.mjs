import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {normalize,prepareLesson,validateAssessment} from './ksp-policy.mjs'
import {resetMailer,withIntegrations} from './integrations.mjs'
import {content} from './content.mjs'
const expected=
["933935adacccf23c36fb3b80e55075717dcd205b0bf7055b0d122d27a4eb756b", "8ba94ea3b95cce515364fb2996dcb71987dcc0fb54cd8314041b300d2365b5c4", "513c92206d8a880e60bb946860470ca262782e213793ea7f913e5782d45deaf4", "e15968259acdf2bc8268ae4cd04ef45d7b15454d3cd87b3541c33f28a7c70ca0"]
const base=Object.fromEntries('title date number quarter section content grade_label subject ru kz teacher school'.split(' ').map(k=>[k,'Тест '+k]))
base.goals=['Тест goals']
for(const [i,variant] of [{},{key:'доп|a',assessment_type:'sor'},{assessment_type:'sor'},{assessment_type:'soch',class_name:'10 ЕМН'}].entries()){
 const {instructions,type}=prepareLesson({...base,...variant})
 assert.equal(createHash('sha256').update(instructions).digest('hex'),expected[i])
 const plan=normalize({type,header:{},stages:Array.from({length:[5,5,4,3][i]},()=>({student_actions:'Учащиеся самостоятельно выполняют '+type+' за 20 минут',teacher_actions:'На ноутбуках'}))})
 assert(validateAssessment(plan))
 assert(!plan.stages[0].teacher_actions.includes('ноутбук'))
 if(i>=2){plan.stages[1].student_actions='Обсуждение';assert(!validateAssessment(plan))}
}
assert.equal(withIntegrations({}).KSP_PROVIDER,undefined)
assert.equal(resetMailer({}),undefined)
const mail=resetMailer({RESEND_API_KEY:'fixture',RESEND_FROM_EMAIL:'demo@example.invalid'},async()=>new Response(null,{status:429}))
assert.equal(await mail('a@example.invalid,b@example.invalid','1234'),false)
await assert.rejects(mail('a@example.invalid','1234'),/429/)
const images={IMAGES:{get(){throw Error()},put(){throw Error()}}}
const form=new FormData()
form.append('file',new Blob(['<svg />']),'a.svg')
assert.equal((await content(new Request('https://localhost/api/upload/image',{method:'POST',body:form}),images,{id:1})).status,503)
assert.equal((await content(new Request('https://localhost/static/uploads/'+'a'.repeat(32)+'.svg'),images,null)).status,503)
console.log('4 Python prompt hashes, assessment checks, mail and storage failures OK')
