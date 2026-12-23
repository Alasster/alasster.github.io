import {Buffer} from 'node:buffer'
import {inflateRawSync} from 'node:zlib'
import {randomInt,randomBytes,createHash} from 'node:crypto'
import {encode} from './accounts.mjs'
import {download} from './reports.mjs'
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const bad=(detail='Проверьте список пользователей',status=400)=>reply({detail},status)
const conflict=()=>bad('Список изменился или пользователь уже существует',409)
const alphabet='acdefghjkmnpqrtuvwxy34679'
const password=()=>Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('')
const label=x=>x.replace(/\s/g,'').toUpperCase().replace(/[ABCEHKMOPT]/g,c=>'АВСЕНКМОРТ'['ABCEHKMOPT'.indexOf(c)]).replace(/^(7|8|9|10|11)([АБВГДЕЖЗИКЛМНОПРСТ])$/,'$1 $2')
const key=(last,first,group)=>JSON.stringify([last.trim().toLowerCase(),first.trim().toLowerCase(),label(group)])
const text=x=>[...x.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map(m=>m[1]).join('').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&apos;',"'").replaceAll('&quot;','"').replace(/&#(x?[0-9a-f]+);/gi,(_,n)=>String.fromCodePoint(n.startsWith('x')?parseInt(n.slice(1),16):Number(n))).replaceAll('&amp;','&')
function check(v){if(!v)throw Error('Invalid XLSX')}
// Strict subset for the three-column roster template. No formulas or external links.
async function read(file){
 check(file.size<=2000000&&/\.xlsx$/i.test(file.name))
 const buf=Buffer.from(await file.arrayBuffer()),end=buf.lastIndexOf(Buffer.from([80,75,5,6]))
 check(end>=0)
 const count=buf.readUInt16LE(end+10),files=new Map()
 let pos=buf.readUInt32LE(end+16),total=0
 for(let i=0;i<count;i++){
  check(buf.readUInt32LE(pos)===0x02014b50)
  const mode=buf.readUInt16LE(pos+10),n=buf.readUInt32LE(pos+20),size=buf.readUInt32LE(pos+24),length=buf.readUInt16LE(pos+28),off=buf.readUInt32LE(pos+42)
  total+=size
  check(total<=16000000&&buf.readUInt32LE(off)===0x04034b50)
  const name=buf.toString('utf8',pos+46,pos+46+length)
  pos+=46+length+buf.readUInt16LE(pos+30)+buf.readUInt16LE(pos+32)
  if(!['xl/worksheets/sheet1.xml','xl/sharedStrings.xml'].includes(name))continue
  check(!files.has(name)&&(mode===0||mode===8))
  const start=off+30+buf.readUInt16LE(off+26)+buf.readUInt16LE(off+28)
  const raw=buf.subarray(start,start+n),data=mode===0?raw:inflateRawSync(raw,{maxOutputLength:size+1})
  check(data.length===size)
  files.set(name,data.toString('utf8'))
 }
 const strings=[...(files.get('xl/sharedStrings.xml')||'').matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)].map(m=>text(m[1]))
 const rows=[]
 const sheet=files.get('xl/worksheets/sheet1.xml')
 check(sheet&&!/<f[ >]/.test(sheet))
 for(const r of sheet.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)){
  const index=Number(r[1].match(/\br="(\d+)"/)?.[1])
  check(index>=1&&index<=201)
  const row=['','','']
  for(const c of r[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
   const col=c[1].match(/\br="([ABC])\d+"/)?.[1]
   if(!col)continue
   const body=c[2]||'',v=body.match(/<v>([^<]+)<\/v>/)?.[1]
   row['ABC'.indexOf(col)]=(c[1].includes('t="s"')?strings[Number(v)]:v??text(body)).trim()
  }
  if(row.some(Boolean)&&!(index===1&&/фамил/i.test(row[1])))rows.push(row)
 }
 return rows
}
export async function roster(req,db,user,op,service){
 if(user?.role!=='superadmin')return bad('Нет прав',user?403:401)
 if(req.method!==(op==='roster-template'?'GET':'POST'))return bad('Method Not Allowed',405)
 const q=(s,...args)=>db.prepare(s).bind(...args)
 const table=[['Номер','Фамилия Имя','Класс']]
 if(op==='roster-template')return download(table,'template','xlsx')
 table[0].push('Логин','Временный пароль')
 if(op==='export'){
  const b=await req.json().catch(()=>null),ids=b?.ids,issue=b?.issue_for??[]
  if(!Array.isArray(ids)||!ids.length||!ids.every(Number.isSafeInteger)||new Set(ids).size!==ids.length||ids.includes(user.id)||!Array.isArray(issue)||issue.length>200||issue.some(x=>!ids.includes(x)))return bad()
  const rows=(await q(`SELECT u.*,p.user_id imported FROM users u LEFT JOIN provisioned_accounts p ON u.id=p.user_id WHERE u.id IN (SELECT value FROM json_each(?))`,JSON.stringify(ids)).all()).results
  if(rows.length!==ids.length)return conflict()
  const changes=[]
  for(const id of ids){
   const r=rows.find(x=>x.id===id),pw=issue.includes(id)?password():''
   if(pw){
    if(!r.imported||r.role!=='user'||!r.class_name)return conflict()
    changes.push({id,old:r.password_hash,hash:await encode(pw,service),group:r.class_name,name:r.username})
   }
   table.push([table.length,(r.last_name+' '+r.first_name).trim()||r.display_name,r.class_name,r.role==='user'&&r.student_login||r.username,pw])
  }
  const file=download(table,'accounts','xlsx')
  if(changes.length){
   const data=JSON.stringify(changes)
   const [result]=await db.batch([
    q(`WITH incoming AS MATERIALIZED (SELECT u.id,json_extract(j.value,'$.hash') h FROM json_each(?) j JOIN users u ON u.id=json_extract(j.value,'$.id')
     JOIN provisioned_accounts p ON p.user_id=u.id WHERE u.role='user' AND u.password_hash=json_extract(j.value,'$.old') AND u.username=json_extract(j.value,'$.name') AND u.class_name=json_extract(j.value,'$.group'))
     UPDATE users SET password_hash=incoming.h FROM incoming WHERE users.id=incoming.id AND (SELECT count(*) FROM incoming)=? RETURNING id`,data,changes.length),
    q("DELETE FROM sessions WHERE changes()=? AND user_id IN (SELECT json_extract(value,'$.id') FROM json_each(?))",changes.length,data)])
   if(result.results.length!==changes.length)return conflict()
  }
  return file
 }
 const form=await req.formData().catch(()=>null)
 if(!form)return bad()
 const kind=form.get('kind')||'student',confirm=form.get('confirm'),file=form.get('roster')
 if(!['student','user','teacher'].includes(kind)||file&&kind!=='student')return bad()
 let rows
 try{rows=file?await read(file):[['1',form.get('full_name')||'',form.get('group')||'']]}catch{return bad('Проверьте шаблон .xlsx до 2 МБ')}
 if(!rows.length||rows.length>200)return bad()
 const seen=new Set(),numbers=new Set(),entries=[]
 for(const [n,name,cls] of rows){
  if(typeof name!=='string'||typeof cls!=='string')return bad()
  const [last,...parts]=name.trim().split(/\s+/),first=parts.join(' '),group=kind==='student'?label(cls):''
  if(!/^\d{1,8}$/.test(n)||numbers.has(n)||!first||name.length>80||![last,...parts].every(p=>/^\p{L}+(?:[’'-]\p{L}+)*$/u.test(p)))return bad()
  if(kind==='student'&&!/^(7|8|9|10|11) [АБВГДЕЖЗИКЛМНОПРСТ]$/.test(group))return bad()
  const k=key(last,first,group)
  if(seen.has(k))return bad()
  seen.add(k);numbers.add(n);entries.push([n,last,first,group])
 }
 const existing=(await q('SELECT last_name,first_name,class_name,student_login,username FROM users').all()).results
 if(existing.some(x=>seen.has(key(x.last_name,x.first_name,x.class_name))))return conflict()
 const fingerprint=createHash('sha256').update(JSON.stringify([entries,kind])).digest('hex')
 if(!confirm)return reply({preview:entries,fingerprint})
 if(confirm!==fingerprint)return conflict()
 const used=new Set(existing.flatMap(x=>[x.student_login,x.username])),records=[]
 for(const [n,last,first,group] of entries){
  let code=null
  if(kind==='student'){
   for(let i=0;i<100;i++){
    const x=String(randomInt(100000,1000000))
    if(!used.has(x)){code=x;used.add(x);break}
   }
   if(!code)return conflict()
  }
  const email='u'+randomBytes(5).toString('hex')+'@school.invalid',pw=password()
  table.push([n,last+' '+first,group,code||email,pw])
  records.push([email,await encode(pw,service),first+' '+last,first,last,kind==='teacher'?'teacher':'user',group,code])
 }
 const output=download(table,'accounts','xlsx'),data=JSON.stringify(records)
 const [saved]=await db.batch([
  q(`INSERT INTO users(username,password_hash,display_name,first_name,last_name,role,class_name,student_login)
   SELECT ${records[0].map((_,i)=>"json_extract(value,'$["+i+"]')").join(',')} FROM json_each(?) WHERE (SELECT count(*) FROM users)=? RETURNING id`,data,existing.length),
  q("INSERT INTO provisioned_accounts(user_id) SELECT id FROM users WHERE changes()=? AND username IN (SELECT json_extract(value,'$[0]') FROM json_each(?))",records.length,data)])
 return saved.results.length===records.length?output:conflict()
}
