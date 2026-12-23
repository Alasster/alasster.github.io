import {LaunchRoom,distributedRooms} from './rooms.mjs'
import assert from 'node:assert/strict'
const map=new Map()
const ns={idFromName:n=>n,get(id){if(!map.has(id))map.set(id,new LaunchRoom());return map.get(id)}}
const a=distributedRooms(ns)('demo'),b=distributedRooms(ns)('demo'),c=distributedRooms(ns)('other')
const read=async r=>new TextDecoder().decode((await r.read()).value)
const readers=await Promise.all(Array.from({length:90},async(_,i)=>{
 const r=(await a.subscribe('p'+i,{status:'waiting_approval'})).body.getReader()
 assert.match(await read(r),/connected/)
 return r
}))
assert.equal((await b.onlineIds()).size,90)
assert.equal((await c.onlineIds()).size,0)
await c.publish('launch_settings_updated',{updated:true})
await b.publish('student_tab_switch',{attempt_id:'p3'})
await b.publish('student_action_applied',{attempt_id:'p3',action:'admit'})
await b.publish('launch_status_changed',{status:'active'})
for(const [i,r] of readers.entries()){
 if(i===3)assert.match(await read(r),/admit/)
 assert.match(await read(r),/launch_status_changed/)
}
await b.disconnect('p3')
assert((await readers[3].read()).done)
await Promise.all(readers.map(r=>r.cancel()))
assert.equal((await a.onlineIds()).size,0)
console.log('90 local SSE subscriptions across two simulated Worker clients, isolation and cleanup passed')
