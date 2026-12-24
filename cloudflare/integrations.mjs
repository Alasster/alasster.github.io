import {prepareLesson,normalize,validateAssessment} from './ksp-policy.mjs'
// Supply secrets at runtime only. Lesson prompts come from a trusted catalog, never a client.
async function post(http,url,headers,body,timeout){
 const res=await http(url,{method:'POST',headers,body,redirect:'error',signal:AbortSignal.timeout(timeout)})
 if(!res.ok)throw Error('Provider HTTP '+res.status)
 return res.json()
}
export function resetMailer({RESEND_API_KEY,RESEND_FROM_EMAIL},http=fetch){
 if(!RESEND_API_KEY||!RESEND_FROM_EMAIL)return undefined
 return async(email,code)=>{
  if(!/^\d{4}$/.test(code)||!/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(email))return false
  const data=await post(http,'https://api.resend.com/emails',{
   Authorization:'Bearer '+RESEND_API_KEY,'Content-Type':'application/json'
  },JSON.stringify({from:RESEND_FROM_EMAIL,to:[email],subject:'ALASSTER — восстановление пароля',
   text:'Код для смены пароля — '+code+'. Он действует 10 минут. Если вы не запрашивали код, проигнорируйте письмо.'}),9000)
  return typeof data?.id==='string'&&data.id.length>0
 }
}
const header=['school','section','teacher','subject','date','grade','theme','curriculum_goal','lesson_goals','values','functional_literacy','ai_tools']
const labels=['Школа','Раздел','Педагог','Предмет','Дата','Класс','Тема','Цель обучения','Цели урока','Ценности','Функциональная грамотность','Инструменты ИИ']
const stage=['stage_name','teacher_actions','student_actions','assessment','resources']
const columns=['Этап','Действия педагога','Действия учащихся','Оценивание','Ресурсы']
const object=keys=>({type:'OBJECT',required:keys,properties:Object.fromEntries(keys.map(k=>[k,{type:'STRING'}]))})
const valid=(row,keys)=>keys.every(k=>typeof row?.[k]==='string'&&row[k].trim())
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('\n','<br>')
const row=values=>'<tr>'+values.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>'
function html(plan){
 return '<html><head><meta charset="utf-8"></head><body><h1>Краткосрочный план урока</h1><table border="1">'+
 header.map((k,i)=>row([labels[i],plan.header[k]])).join('')+'</table><h2>Ход урока</h2><table border="1">'+
 row(columns)+plan.stages.map(s=>row(stage.map(k=>s[k]))).join('')+'</table></body></html>'
}
export function driveOAuth(env,http=fetch){
 const {GOOGLE_DRIVE_CLIENT_ID:client_id,GOOGLE_DRIVE_CLIENT_SECRET:client_secret,GOOGLE_DRIVE_REFRESH_TOKEN:refresh_token}=env
 if(![client_id,client_secret,refresh_token].every(v=>typeof v==='string'&&v.trim()))return
 let token,expires=0,refreshing
 async function refresh(){
  const body=new URLSearchParams({client_id,client_secret,refresh_token,grant_type:'refresh_token'})
  const result=await post(http,'https://oauth2.googleapis.com/token',{'Content-Type':'application/x-www-form-urlencoded'},body,15000)
  if(typeof result?.access_token!=='string'||!result.access_token.trim())throw Error('Drive authorization failed')
  token=result.access_token
  expires=Date.now()+Math.max(0,Math.min(Number(result.expires_in)||0,3600)-60)*1000
  return token
 }
 return async()=>{
  if(token&&Date.now()<expires)return token
  refreshing??=refresh().finally(()=>{refreshing=undefined})
  return refreshing
 }
}
export function driveUploader({folder,accessToken},http=fetch){
 if(!/^[-\w]+$/.test(folder||'')||typeof accessToken!=='function')return
 const upload=async(plan,id)=>{
   let token
   try{token=await accessToken()}catch{}
   if(!token)throw Object.assign(Error('Missing Drive authorization'),{beforeUpload:true})
   const boundary='ksp_'+crypto.randomUUID()
   const meta={name:'КСП '+plan.header.theme,mimeType:'application/vnd.google-apps.document',parents:[folder],appProperties:{job:id}}
   const body=['--'+boundary,'Content-Type: application/json; charset=UTF-8','',JSON.stringify(meta),'--'+boundary,'Content-Type: text/html; charset=UTF-8','',html(plan),'--'+boundary+'--',''].join('\r\n')
   const result=await post(http,'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id',
    {Authorization:'Bearer '+token,'Content-Type':'multipart/related; boundary='+boundary},body,60000)
   return result.id
 }
 upload.find=async id=>{
   if(!/^[a-f0-9-]{36}$/.test(id))return null
   const token=await accessToken()
   if(!token)return null
   const mime='application/vnd.google-apps.document'
   const q=`trashed = false and '${folder}' in parents and mimeType = '${mime}' and appProperties has { key='job' and value='${id}' }`
   const params=new URLSearchParams({q,spaces:'drive',pageSize:'2',supportsAllDrives:'true',includeItemsFromAllDrives:'true',
    fields:'incompleteSearch,nextPageToken,files(id,parents,mimeType,trashed,appProperties)'})
   const res=await http('https://www.googleapis.com/drive/v3/files?'+params,{
    method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)})
   if(!res.ok)return null
   const page=await res.json()
   if(page.incompleteSearch||page.nextPageToken||!Array.isArray(page.files)||page.files.length!==1)return null
   const file=page.files[0]
   return file?.appProperties?.job===id&&file.trashed===false&&file.mimeType===mime&&
    Array.isArray(file.parents)&&file.parents.includes(folder)&&/^[-\w]+$/.test(file.id||'')?file.id:null
 }
 return upload
}
export function planProvider({GEMINI_API_KEY,GEMINI_MODEL,folder,accessToken,lesson},http=fetch){
 if(!GEMINI_API_KEY||!/^[-.\w]+$/.test(GEMINI_MODEL||'')||!lesson)return
 const count=t=>t==='СОЧ'?3:t==='СОР'?4:5
 return {
  async generate(key){
   const source=await lesson(key)
   if(!source?.instructions?.trim())throw Error('Missing lesson instructions')
   const n=count(source.type)
   const schema={type:'OBJECT',required:['header','stages'],properties:{header:object(header),stages:{type:'ARRAY',items:object(stage),minItems:n,maxItems:n}}}
   const data=await post(http,'https://generativelanguage.googleapis.com/v1beta/models/'+GEMINI_MODEL+':generateContent',
    {'x-goog-api-key':GEMINI_API_KEY,'Content-Type':'application/json'},
    JSON.stringify({contents:[{parts:[{text:source.instructions}]}],generationConfig:{temperature:0.25,responseMimeType:'application/json',responseSchema:schema}}),90000)
   const plan=JSON.parse(data.candidates[0].content.parts[0].text)
   return normalize({header:plan.header,stages:plan.stages,type:source.type})
  },
  validate(p){
   return valid(p.header,header)&&Array.isArray(p.stages)&&p.stages.length===count(p.type)&&p.stages.every(s=>valid(s,stage))&&validateAssessment(p)&&
    !/(?:^|[^а-яё])(?:ООП|ЗПР)(?![а-яё])|особым[и]? образовательн/i.test(JSON.stringify(p))
  },
  save:driveUploader({folder,accessToken},http)
 }
}
export function withIntegrations(env,http=fetch){
 const {KSP_SOURCES,DRIVE_FOLDER,driveToken}=env
 const lesson=KSP_SOURCES&& (async key=>{
  const source=await KSP_SOURCES.get(key,'json')
  if(!source)throw Error('Missing lesson')
  return prepareLesson({...source,key})
 })
 return {...env,sendReset:env.sendReset??resetMailer(env,http),
  KSP_PROVIDER:env.KSP_PROVIDER??planProvider({...env,folder:DRIVE_FOLDER,accessToken:driveToken??driveOAuth(env,http),lesson},http)}
}
