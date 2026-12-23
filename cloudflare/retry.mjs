// For an idempotent submit with the same token, or read-only requests only.
// Never retry interactive checks, login, registration or a versioned write.
export function retryDelay(value,now,attempt,random=Math.random){
 const n=value?.trim()
 const ms=n&&/^\d+$/.test(n)?Number(n)*1000:n?Date.parse(n)-now:0
 const floor=Number.isFinite(ms)?Math.max(0,ms):0
 return Math.max(floor,1000*2**attempt)+Math.floor(random()*750)
}
export async function withBackoff(send,{wait=ms=>new Promise(r=>setTimeout(r,ms)),maxWait=30000,signal,onLimit=()=>{}}={}){
 let budget=maxWait
 for(let n=0;;n++){
  signal?.throwIfAborted()
  const response=await send()
  if(response.status!==429)return response
  const delay=retryDelay(response.headers.get('retry-after'),Date.now(),n)
  const challenge=response.headers.get('cf-mitigated')==='challenge'||/text\/html/i.test(response.headers.get('content-type')||'')
  const retry=!challenge&&delay<=budget&&n<3
  onLimit({delay,retry,challenge})
  if(!retry)return response
  await response.body?.cancel()
  budget-=delay
  await wait(delay)
 }
}
export async function submitAttempt(url,token,answers,options={}){
 const body=JSON.stringify({answers})
 const endpoint=new URL(url)
 if(endpoint.protocol!=='https:'||!endpoint.pathname.endsWith('/api/student/submit')||!token)throw Error('Invalid submission endpoint')
 return withBackoff(()=>fetch(endpoint,{method:'POST',redirect:'error',signal:options.signal,headers:{'Content-Type':'application/json','X-Attempt-Token':token},body}),options)
}
