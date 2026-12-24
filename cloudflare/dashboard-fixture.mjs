import dashboard from './dashboard-preview.mjs'
import replay from './ksp-preview.mjs'
const app=process.argv[2]==='ksp'?replay:dashboard
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
const s=new DatabaseSync(':memory:')
const db={prepare(sql){
 const stmt={get:(...a)=>s.prepare(sql).get(...a),all:(...a)=>s.prepare(sql).all(...a),run:(...a)=>s.prepare(sql).run(...a)}
 function bind(...args){args=args.map(x=>x instanceof ArrayBuffer?new Uint8Array(x):x);return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>stmt.run(...args)}}
 return {...bind(),bind}
},batch(ops){s.exec('BEGIN');try{const r=ops.map(x=>x.all());s.exec('COMMIT');return r}catch(e){s.exec('ROLLBACK');throw e}}}
import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
for(const name of ['cabinet','generator','ksp'])s.exec(readFileSync(new URL(name+'.sql',import.meta.url),'utf8'))
if(app===replay){
 const values=keys=>Object.fromEntries(keys.split(' ').map(k=>[k,'Тест '+k]))
 const header={...values('subject date grade curriculum_goal theme section lesson_goals values functional_literacy ai_tools'),teacher:'Тестовый педагог',school:'Тестовая школа'}
 const stages=Array.from({length:5},()=>values('stage_name teacher_actions student_actions assessment resources'))
 s.exec('CREATE TABLE preview_services(action TEXT PRIMARY KEY, value TEXT)')
 s.prepare("INSERT INTO preview_services VALUES('/plan',?)").run(JSON.stringify({header,stages,type:'Урок'}))
}
const server=createServer(async(req,res)=>{
 try{
 const chunks=[];for await(const chunk of req)chunks.push(chunk)
 const result=await app.fetch(new Request('http://localhost'+req.url,{method:req.method,headers:req.headers,body:chunks.length?Buffer.concat(chunks):undefined}),{LOADTEST:db})
 res.writeHead(result.status,Object.fromEntries(result.headers))
 res.end(Buffer.from(await result.arrayBuffer()))
 }catch(e){console.error(e.message);res.writeHead(500);res.end()}
})
server.listen(0,'127.0.0.1',()=>console.log(server.address().port))
