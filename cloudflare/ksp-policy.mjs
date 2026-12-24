import {templates,timing,descriptors} from './ksp-templates.mjs'
export function lessonType(s){
 if(s.is_variative||s.key?.startsWith('доп|'))return 'Доп'
 const title=s.title||''
 if(s.class_name==='10 ЕМН'&&(s.assessment_type==='soch'||/(?<![\p{L}\d_])СОЧ(?![\p{L}\d_])|суммативн\p{L}*\s+(?:работа|оценивание)\s+за\s+(?:\d+\s*)?четверть/iu.test(title)))return 'СОЧ'
 if(s.assessment_type!=='soch'&&(s.assessment_type==='sor'||/(?<![\p{L}\d_])СОР(?![\p{L}\d_])/iu.test(title)))return 'СОР'
 return 'Урок'
}
export function prepareLesson(s){
 const type=lessonType(s)
 const fields={...s,grade_label:s.grade_label||s.class_name,subject:s.subject||'Информатика',
  content:[...s.content].slice(0,25000).join(''),goals:s.goals.join(' ')}
 const instructions=templates[type].replace(/@@([a-z_]+)@@/g,(_,k)=>{
  if(fields[k]==null)throw Error('Missing KSP field '+k)
  return String(fields[k])
 })
 return {type,instructions}
}
function clean(s){
 return s.replace(/(?<![\p{L}\d_])(?:интерактивн\p{L}*\s+доск|смарт[- ]доск)\p{L}*/giu,'платформу alasster.github.io')
 .replace(/(?<![\p{L}\d_])(?:на|к)\s+доск[еу](?![\p{L}\d_])/giu,'к платформе alasster.github.io')
 .replace(/(?<![\p{L}\d_])у\s+доски(?![\p{L}\d_])/giu,'на платформе alasster.github.io')
 .replace(/(?<![\p{L}\d_])на\s+ноутбук\p{L}*/giu,'на рабочих местах на платформе alasster.github.io')
 .replace(/(?<![\p{L}\d_])ноутбук\p{L}*/giu,'рабочие места')
 .replace(/(?<![\p{L}\d_])утвержд[её]нн\p{L}*\s+((?:задани|вариант|критери)\p{L}*)/giu,'$1')
 .replace(/(?<![\p{L}\d_])бланк\p{L}*\s+ответов(?![\p{L}\d_])/giu,'электронную форму на сайте alasster.github.io')
 .replace(/(?<![\p{L}\d_])разда[её]т\s+(?:варианты\s+и\s+)?бланк\p{L}*/giu,'открывает доступ к заданиям на сайте alasster.github.io')
}
export function normalize(plan){
 const rows=plan.stages,names=timing[plan.type]
 if(!Array.isArray(rows)||!names||rows.length!==names.length)throw Error('Invalid lesson stages')
 for(const item of [plan.header,...rows]){
  for(const key of Object.keys(item))if(typeof item[key]==='string')item[key]=clean(item[key])
 }
 rows.forEach((r,i)=>r.stage_name=names[i])
 if(plan.type==='СОЧ'){
  const [a,b,c]=rows
  if(!a.assessment?.trim())a.assessment='Устная обратная связь, готовность к работе на платформе.'
  const v=b.assessment?.trim()
  if(!v||v.length>260||/утвержд[её]нн|бланк/i.test(v))b.assessment=descriptors
  if(!c.assessment?.trim()||c.assessment.trim().length>220)c.assessment='Фиксация завершения и отправки электронной работы на платформе alasster.github.io.'
 }
 return plan
}
export function validateAssessment(plan){
 if(!['СОР','СОЧ'].includes(plan.type))return true
 const {teacher_actions:t,student_actions:s}=plan.stages[1]
 if(!/самостоятельн|индивидуальн/i.test(s)||!/выполн/i.test(s))return false
 if(plan.type==='СОЧ')return /СОЧ|суммативн/i.test(s)
 return /СОР|суммативн/i.test(s)&&/20\s*мин/i.test(s)&&
 !/актуализация знаний|объяснение нового материала|учитель\s+объясняет\s+нов|учащиеся\s+изучают\s+нов/i.test(t+'\n'+s)
}
