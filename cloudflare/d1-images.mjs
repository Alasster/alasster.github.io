import {createHash} from 'node:crypto'
import {Buffer} from 'node:buffer'
const digest=b=>createHash('sha256').update(b).digest('hex')
const chunk=512*1024
export const imageSchema='CREATE TABLE IF NOT EXISTS preview_images (name TEXT NOT NULL, part INTEGER NOT NULL, bytes BLOB NOT NULL, checksum TEXT NOT NULL, total INTEGER NOT NULL, PRIMARY KEY(name,part))'
export function d1Images(db){
 return {
  async put(name,bytes){
   if(!bytes.length||bytes.length>12000000)throw Error('Invalid image size')
   const sum=digest(bytes),ops=[]
   for(let i=0;i<bytes.length;i+=chunk){
    const buf=Uint8Array.from(bytes.subarray(i,i+chunk))
    ops.push(db.prepare('INSERT INTO preview_images VALUES(?,?,?,?,?)').bind(name,i/chunk,buf.buffer,sum,bytes.length))
   }
   await db.batch(ops)
  },
  async get(name){
   const {results}=await db.prepare('SELECT * FROM preview_images WHERE name=? ORDER BY part').bind(name).all()
   if(!results.length)return null
   const body=Buffer.concat(results.map((r,i)=>{
    if(r.part!==i||r.checksum!==results[0].checksum||r.total!==results[0].total)throw Error('Missing part')
    return Buffer.from(r.bytes)
   }))
   if(body.length!==results[0].total||digest(body)!==results[0].checksum)throw Error('Damaged image')
   return {body}
  }
 }
}
