// Use immutable snapshot IDs, separate for current projects and daily history.
// The caller must batch the metadata and all parts in one D1 transaction.
const size=900000
export const schema=`CREATE TABLE IF NOT EXISTS studio_parts (
 user_id INTEGER NOT NULL, snapshot TEXT NOT NULL, part INTEGER NOT NULL,
 payload BLOB NOT NULL, PRIMARY KEY(user_id,snapshot,part))`
export function splitProject(text) {
  const bytes=new TextEncoder().encode(text)
  if(!bytes.length || bytes.length>12*1024*1024) throw RangeError('Project size')
  const parts=[]
  for(let offset=0;offset<bytes.length;offset+=size)
    parts.push(bytes.slice(offset,offset+size).buffer)
  return {length:bytes.length,parts}
}
export function joinProject(rows,length){
  if(!Number.isSafeInteger(length)||length<=0||length>12*1024*1024 ||
    rows.length!==Math.ceil(length/size)) throw Error('Invalid project manifest')
  const bytes=new Uint8Array(length)
  for(const [i,row] of rows.entries()){
    const chunk=new Uint8Array(row.payload)
    if(row.part!==i || chunk.length!==Math.min(size,length-i*size)) throw Error('Invalid project part')
    bytes.set(chunk,i*size)
  }
  return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)
}
export function insertParts(db,user,snapshot,parts){
 return parts.map((buf,i)=>db.prepare('INSERT INTO studio_parts(user_id,snapshot,part,payload) VALUES(?,?,?,?)').bind(user,snapshot,i,buf))
}
export async function readProject(db,user,snapshot,length){
 const {results}=await db.prepare('SELECT part,payload FROM studio_parts WHERE user_id=? AND snapshot=? ORDER BY part').bind(user,snapshot).all()
 return joinProject(results,length)
}
