import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import handler from './import-preview.mjs'
import assert from 'node:assert/strict'
for(const [i,kind] of ['CABINET','GENERATOR'].entries()){
 const src=new DatabaseSync(process.argv[2+i],{readOnly:true})
 const dst=new DatabaseSync(':memory:')
 dst.exec(readFileSync(new URL(kind.toLowerCase()+'.sql',import.meta.url),'utf8'))
 function raw(db,sql,...args){const st=db.prepare(sql);st.setReturnArrays(true);return st.all(...args)}
 globalThis.fetch=async(url,opt)=>{
   const results=JSON.parse(opt.body).requests.filter(r=>r.type==='execute').map(r=>{
     assert.match(r.stmt.sql,/^SELECT /)
     const rows=raw(src,r.stmt.sql).map(row=>row.map(v=>({type:v===null?'null':typeof v==='string'?'text':Number.isInteger(v)?'integer':'float',value:v})))
     return {type:'ok',response:{result:{rows}}}
   })
   return Response.json({results})
 }
 const env={[kind]:{prepare:q=>({raw:()=>raw(dst,q),bind:x=>({run:()=>dst.prepare(q).run(x)})})},['MIGRATE_'+kind]:'fixture'}
 async function run(action,at=[0,0]){
  const r=await handler.fetch(new Request('https://example.invalid/'+action+'/'+kind+'/'+at.join('/'),{method:'POST',headers:{'X-ALASSTER-Transfer':'one-time'}}),env)
  const json=await r.json()
  assert.equal(r.status,200,JSON.stringify(json));return json
 }
 for(const mode of ['copy','copy','check']){
  let at=[0,0],total=0
  for(let n=0;n<100;n++){
   const data=await run(mode,at)
   total+=data.done;at=data.at
   if(data.finished)break
  }
  assert.equal((await run('counts')).equal,true)
  console.log(kind,mode,total)
 }
}
