// Private dashboard preview ONLY. Never deploy. No endpoint returns source values.
const tables={
 CABINET:'users sessions materials_folders materials lesson_visibility password_resets python_task_progress python_studio_projects python_studio_history lesson_sor_embeds provisioned_accounts cabinet_assignments cabinet_week cabinet_migrations sqlite_sequence'.split(' '),
 GENERATOR:'teachers tests tasks launches student_attempts student_answers legacy_unlinked_answers audit_logs class_rosters launches_registry assessment_material_backups assessment_material_copies logic_attempt_tasks logic_material_versions authored_material_imports logic_score_audit'.split(' ')
}
async function source(kind,token,queries){
 const url='https://alasster-'+kind.toLowerCase()+'-alasster.aws-eu-central-1.turso.io/v2/pipeline'
 const requests=queries.map(sql=>({type:'execute',stmt:{sql}}))
 requests.push({type:'close'})
 const r=await fetch(url,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({requests})})
 if(!r.ok)throw Error('source HTTP '+r.status)
 const {results}=await r.json()
 return queries.map((_,i)=>{
  const a=results[i]
  if(a?.type!=='ok')throw Error('source query')
  return a.response.result.rows.map(row=>row.map(v=>{
   if(v.type==='null')return null
   if(v.type==='integer'&&Number.isSafeInteger(Number(v.value)))return Number(v.value)
   if(v.type==='text'||v.type==='float')return v.value
   throw Error('unsupported value')
  }))
 })
}
function ensure(ok){if(!ok)throw Error('mismatch')}
async function compareCounts(kind,db,token){
 const names=tables[kind]
 const query=names.map(t=>'SELECT count(*) n FROM '+t).join(' UNION ALL ')
 const [src]=await source(kind,token,[query])
 const dst=[]
 for(let j=0;j<names.length;j+=4){
 const part=names.slice(j,j+4).map(t=>'SELECT count(*) n FROM '+t).join(' UNION ALL ')
 dst.push(...(await db.prepare(part).raw()).flat())
 }
 const original=src.flat()
 return {original,dst,equal:JSON.stringify(dst)===JSON.stringify(original)}
}
async function page(kind,db,token,index,offset,write){
 const table=tables[kind][index]
 ensure(table&&Number.isSafeInteger(offset)&&offset>=0)
 const cols=(await db.prepare('PRAGMA table_info('+table+')').raw()).map(r=>r[1])
 ensure(cols.length&&cols.every(c=>/^\w+$/.test(c)))
 if(!['users','password_resets'].includes(table))cols.unshift('rowid')
 const list=cols.map(x=>'"'+x+'"').join(',')
 const n=table==='tasks'?15:table==='launches'?3:table==='logic_score_audit'?180:400
 const sql='SELECT '+list+' FROM '+table+' ORDER BY rowid LIMIT '+n+' OFFSET '+offset
 const [rows]=await source(kind,token,[sql])
 const raw=JSON.stringify(rows)
 let existing=await db.prepare(sql).raw()
 if(write&&rows.length&&!existing.length&&table!=='sqlite_sequence'){
  const fields=cols.map((_,i)=>"json_extract(value,'$["+i+"]')").join(',')
  const q='INSERT INTO '+table+'('+list+') SELECT '+fields+' FROM json_each(?) ORDER BY key'
  await db.prepare(q).bind(raw).run()
  existing=await db.prepare(sql).raw()
 }
 ensure(JSON.stringify(existing)===raw)
 return {table,rows:rows.length,next:rows.length===n?[index,offset+n]:[index+1,0]}
}
export default {async fetch(req,env){
 if(req.method==='GET'&&new URL(req.url).pathname==='/')return new Response(`<!doctype html><meta charset=utf-8><title>ALASSTER migration</title>
<h3>ALASSTER staging · import</h3><select id="kind"><option>CABINET</option><option>GENERATOR</option></select>
<button type=button id="counts">Count rows</button><button type=button id="copy">Copy missing pages</button><button type=button id="check">Verify rows</button>
<pre id="report">Ready</pre>
<script>
const report=document.getElementById('report')
for(const button of document.querySelectorAll('button'))button.onclick=async()=>{
 const kind=document.getElementById('kind').value
 for(const b of document.querySelectorAll('button'))b.disabled=true
 let at=[0,0],total=0
 try{
 for(let i=0;i<80;i++){
 report.textContent=kind+' '+button.id+' '+at+' · '+total
 const res=await fetch('/'+button.id+'/'+kind+'/'+at.join('/'),{method:'POST',headers:{'X-ALASSTER-Transfer':'one-time'},redirect:'error'})
 if(!res.headers.get('content-type')?.includes('application/json'))throw Error('HTTP '+res.status)
 const data=await res.json()
 if(!res.ok||button.id==='counts'){report.textContent=kind+' '+JSON.stringify(data);break}
 total+=data.done
 if(data.finished){report.textContent=kind+' '+button.id+' verified '+total;break}
 at=data.at
 }
 }catch(e){report.textContent+=' · '+e.message}
 finally{for(const b of document.querySelectorAll('button'))b.disabled=false}
}
</script>`,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'"}})
 const reply=(x,n=200)=>Response.json(x,{status:n,headers:{'Cache-Control':'no-store'}})
 const u=new URL(req.url),[_,action,kind,i='0',off='0']=u.pathname.split('/')
 if(req.headers.get('X-ALASSTER-Transfer')!=='one-time'||req.method!=='POST'||!Object.hasOwn(tables,kind)||!['counts','copy','check'].includes(action))return reply({ok:false},404)
 const db=env[kind],token=env['MIGRATE_'+kind]
 if(!db||!token)return reply({binding:false},503)
 let at=[Number(i),Number(off)],done=0
 try{
  if(action==='counts')return reply(await compareCounts(kind,db,token))
  for(let step=0;step<6&&at[0]<tables[kind].length;step++){
   const r=await page(kind,db,token,...at,action==='copy')
   done+=r.rows;at=r.next
  }
  return reply({done,at,finished:at[0]===tables[kind].length})
 }catch(e){return reply({at,done,reason:/^(mismatch|source HTTP \d+|source query|unsupported value)$/.test(e.message)?e.message:'request failed'},409)}
}}
