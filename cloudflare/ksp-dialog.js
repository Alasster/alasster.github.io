// Keep the authenticated request in the cabinet, including on mobile.
async function openCabinetPlan(job,trigger){
 const dialog=document.createElement('dialog')
 dialog.setAttribute('aria-label','Краткосрочный план урока')
 dialog.style.cssText='width:min(98vw,1050px);height:92vh;max-width:98vw;max-height:96vh;border:0;border-radius:16px;padding:0;box-shadow:0 12px 46px #10243833;background:white;color:#142f46'
 const controls=document.createElement('div')
 controls.style.cssText='display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:12px 18px;border-bottom:1px solid #d9e2eb'
 const state=document.createElement('span')
 state.setAttribute('role','status')
 state.textContent='Открываем КСП…'
 state.style.marginRight='auto'
 const close=document.createElement('button')
 close.type='button'
 close.textContent='Закрыть'
 close.className='button button-ghost'
 close.onclick=()=>dialog.close()
 controls.append(state,close)
 dialog.append(controls)
 document.body.append(dialog)
 const controller=new AbortController()
 let url
 const timer=setTimeout(()=>controller.abort(),15000)
 dialog.addEventListener('close',()=>{
  controller.abort()
  if(url)URL.revokeObjectURL(url)
  dialog.remove()
  trigger.focus()
 },{once:true})
 dialog.showModal()
 try{
  if(!/^[a-f0-9-]+$/.test(job.id)||job.view_url!=='/api/ksp/'+job.id+'/view')throw Error()
  const result=await fetch(job.view_url,{cache:'no-store',redirect:'error',signal:controller.signal})
  if(!result.ok||!result.headers.get('Content-Type')?.startsWith('text/html'))throw Error()
  const text=await result.text()
  if(!dialog.open)return
  const frame=document.createElement('iframe')
  frame.title='Содержимое КСП'
  frame.setAttribute('sandbox','')
  frame.style.cssText='display:block;width:100%;height:calc(100% - 74px);border:0;min-height:300px'
  frame.srcdoc=text
  const download=document.createElement('a')
  download.textContent='Скачать HTML'
  download.download='КСП.html'
  url=URL.createObjectURL(new Blob([text],{type:'text/html;charset=utf-8'}))
  download.href=url
  controls.insertBefore(download,close)
  state.textContent='КСП из кабинета'
  dialog.append(frame)
 }catch{
  if(dialog.open)state.textContent='Не удалось открыть КСП. Проверьте вход в кабинет и повторите попытку.'
 }finally{clearTimeout(timer)}
}
