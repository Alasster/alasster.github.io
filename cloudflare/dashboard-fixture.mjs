import app from './dashboard-preview.mjs'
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
const server=createServer(async(req,res)=>{
 try{
 const result=await app.fetch(new Request('http://localhost'+req.url,{method:req.method,headers:req.headers}),{LOADTEST:db})
 res.writeHead(result.status,Object.fromEntries(result.headers))
 res.end(Buffer.from(await result.arrayBuffer()))
 }catch(e){console.error(e.message);res.writeHead(500);res.end()}
})
server.listen(0,'127.0.0.1',()=>console.log(server.address().port))
