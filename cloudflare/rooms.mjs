import {Room} from './live.mjs'
// Internal binding only. The public router never forwards requests to this endpoint.
export class LaunchRoom {
 room=new Room()
 async fetch(req){
  if(req.method!=='POST')return new Response(null,{status:405})
  const {op,id,data,event}=await req.json()
  switch(op){
   case 'subscribe':return this.room.subscribe(id,data,req.signal)
   case 'online':return Response.json([...new Set([...this.room.peers].map(p=>p.id).filter(Boolean))])
   case 'publish':this.room.publish(event,data);break
   case 'disconnect':this.room.disconnect(id);break
   case 'close':this.room.close();break
   default:return new Response(null,{status:400})
  }
  return new Response(null,{status:204})
 }
}
export function distributedRooms(namespace){
 return name=>{
  const send=async(op,fields={},signal)=>{
   const stub=namespace.get(namespace.idFromName(name))
   const res=await stub.fetch(new Request('https://rooms.internal/',{method:'POST',body:JSON.stringify({op,...fields}),signal}))
   if(!res.ok)throw Error('Room unavailable')
   return res
  }
  return {
   subscribe:(id,data,signal)=>send('subscribe',{id,data},signal),
   onlineIds:async()=>new Set(await (await send('online')).json()),
   publish:(event,data)=>send('publish',{event,data}),
   disconnect:id=>send('disconnect',{id}),
   close:()=>send('close')
  }
 }
}
