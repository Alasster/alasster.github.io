// One room per launch. Only authenticated server handlers create subscriptions.
const shared=new Set(['launch_status_changed','launch_settings_updated'])
const personal=new Set(['student_action_applied','student_removed','student_results_visibility_changed'])
const encode=s=>new TextEncoder().encode(s)
export class Room {
 peers=new Set()
 online(id){return [...this.peers].some(p=>p.id===id)}
 subscribe(id,initial,signal){
  const peer={id}
  const close=()=>{
   if(!this.peers.delete(peer))return
   clearInterval(peer.timer)
   signal?.removeEventListener('abort',close)
   try{peer.ctrl.close()}catch{}
  }
  peer.close=close
  peer.send=s=>{
   if(peer.ctrl.desiredSize<=0)return close()
   peer.ctrl.enqueue(encode(s))
  }
  const stream=new ReadableStream({
   start:ctrl=>{
    peer.ctrl=ctrl
    this.peers.add(peer)
    peer.send((id?'retry: 10000\n':'')+'event: connected\ndata: '+JSON.stringify(initial)+'\n\n')
    peer.timer=setInterval(()=>peer.send(': ping\n\n'),25000)
    signal?.addEventListener('abort',close,{once:true})
    if(signal?.aborted)close()
   },cancel:close
  },{highWaterMark:64})
  return new Response(stream,{headers:{'Content-Type':'text/event-stream','Cache-Control':'no-store, no-transform'}})
 }
 close(){for(const p of this.peers)p.close()}
 disconnect(id){for(const p of this.peers)if(p.id===id)p.close()}
 publish(event,data){
  const packet='data: '+JSON.stringify({event,data,timestamp:new Date().toISOString()})+'\n\n'
  for(const p of this.peers)if(!p.id||shared.has(event)||(personal.has(event)&&p.id===data.attempt_id))p.send(packet)
 }
}
export function localRooms(){
 const rooms=new Map()
 return id=>{
  if(!rooms.has(id))rooms.set(id,new Room())
  return rooms.get(id)
 }
}
