import {orderRandom,graphFor} from './shuffle.mjs'
import {bank,descriptors} from './logic-bank.mjs'
import {randomInt} from 'node:crypto'
export const forVariant=(tasks,v)=>tasks.filter(t=>[String(v||'1'),'all','1,2'].includes(String(t.variant||'1')))
export async function personalized(db,id,snapshot,create=false,preloaded){
 const tasks=JSON.parse(snapshot)
 for(const t of tasks)if(t.question_type==='adjacency_matrix')Object.assign(t,graphFor(id+':'+t.id))
 const pair=tasks.filter(t=>['truth_table','logic_circuit'].includes(t.question_type))
 if(!pair.length)return tasks
 const read=()=>db.prepare('SELECT tasks_json FROM logic_attempt_tasks WHERE attempt_id=?').bind(id).first()
 let row=preloaded===undefined?await read():preloaded?{tasks_json:preloaded}:null
 if(!row&&create){
   const {results}=await db.prepare('SELECT task_id FROM student_answers WHERE attempt_id=? AND answer_json IS NOT NULL').bind(id).all()
   const started=results.some(r=>pair.some(t=>t.id===r.task_id))
   const choice=bank[randomInt(bank.length)]
   const saved=pair.map(t=>started?t:{...t,...choice[t.question_type]})
   await db.prepare('INSERT OR IGNORE INTO logic_attempt_tasks(attempt_id,tasks_json) VALUES(?,?)').bind(id,JSON.stringify(saved)).run()
   row=await read()
 }
 if(row){
  const saved=JSON.parse(row.tasks_json)
  const expressions=new Map(tasks.filter(t=>t.question_type==='logic_circuit').map(t=>[t.variant??'1',t.options?.[0]]))
  for(const t of pair){
   const record=saved.find(s=>s.id===t.id)
   if(!record)continue
   const circuit=saved.find(x=>x.question_type==='logic_circuit'&&(x.variant??'1')===(record.variant??'1'))
   const exp=circuit?.options?.[0]||circuit?.question_text?.match(/Y\s*=\s*([^\n.]+)/)?.[1]||null
   const old=expressions.get(t.variant??'1')
   const changes=new Map()
   if(old&&exp)changes.set(old,exp)
   if(t.question_type==='truth_table')for(const [i,col] of (t.options||[]).entries()){
     const replacement=record.options?.[i]
     if(col&&col!=='Y'&&replacement&&col!==replacement)changes.set(col,replacement)
   }
   if(changes.size){
     const keys=[...changes.keys()].sort((a,b)=>b.length-a.length)
     const re=new RegExp(keys.map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'g')
     t.question_text=t.question_text.replace(re,m=>changes.get(m))
   }
   Object.assign(t,{logic_expression:exp,options:record.options||[],answer_key:record.answer_key,comment_explanation:record.comment_explanation??t.comment_explanation})
  }
 }
 if(tasks.length===6&&new Set(tasks.map(t=>t.question_type)).size===6&&tasks.every(t=>Object.hasOwn(descriptors,t.question_type))){
  for(const t of tasks){
   t.descriptor=descriptors[t.question_type].replace('{value}',String((t.max_score??1)/4))
   if(t.question_type==='multi_choice')t.check_method='partial'
   if(t.question_type==='truth_table')t.question_text=t.question_text.replace('За полностью верные столбцы S1, S2, S3 — по 0,5 балла; за Y — 1,5 балла.','Баллы за столбцы начисляются пропорционально числу верных ячеек: S1, S2, S3 — до 0,5 балла; Y — до 1,5 балла.')
  }
 }
 return tasks
}
export function safeTasks(tasks,a){
 const list=forVariant(tasks,a.variant)
 if(a.shuffle_questions)orderRandom(a.id+'_questions').shuffle(list)
 return list.map((t,i)=>{
  const kind=t.question_type||'single_choice',key=t.answer_key,seed=a.id+'_'+t.id
  let options=[...(t.options||[])],left=[],right=[],categories=[...(t.categories||[])]
  if(kind==='ordering'&&!options.length&&Array.isArray(key))options=orderRandom(seed).shuffle([...key])
  if(kind==='matching'&&key){
   left=Object.keys(key);right=orderRandom(seed).shuffle([...new Set(Object.values(key))])
  }
  if(kind==='group_classification'&&!options.length&&key)options=Object.keys(key)
  if(kind==='true_false'&&!options.length)options=['Верно','Неверно']
  if(a.shuffle_options){
   if(['single_choice','multi_choice','dropdown','ordering','true_false'].includes(kind))orderRandom(seed+'_options').shuffle(options)
   if(kind==='group_classification')orderRandom(seed+'_options').shuffle(categories)
  }
  return {id:t.id,order_index:i+1,question_text:t.question_text,question_type:kind,logic_expression:t.logic_expression??null,
   options,max_score:t.max_score??1,descriptor:t.descriptor||'',image_url:t.image_url??null,image_size:t.image_size||'100%',
   image_align:t.image_align||'center',categories,match_items_left:left,match_items_right:right,variant:String(t.variant||'1')}
 })
}
