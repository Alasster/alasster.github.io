import {Buffer} from 'node:buffer'
const xml=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function col(i){return (i>=26?col(Math.floor(i/26)-1):'')+String.fromCharCode(65+i%26)}
function zip(files){
 const data=[],index=[]
 let offset=0
 for(const [name,value] of Object.entries(files)){
  const body=Buffer.from(value),path=Buffer.from(name),h=Buffer.alloc(30)
  let crc=-1
  for(const b of body){
   crc^=b
   for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)
  }
  h.writeUInt32LE(0x04034b50)
  h.writeUInt16LE(20,4)
  h.writeUInt16LE(33,12)
  h.writeUInt32LE((~crc)>>>0,14)
  h.writeUInt32LE(body.length,18)
  h.writeUInt32LE(body.length,22)
  h.writeUInt16LE(path.length,26)
  data.push(h,path,body)
  const d=Buffer.alloc(46)
  d.writeUInt32LE(0x02014b50)
  d.writeUInt16LE(20,4)
  h.copy(d,6,4)
  d.writeUInt32LE(offset,42)
  index.push(d,path)
  offset+=h.length+path.length+body.length
 }
 const directory=Buffer.concat(index),end=Buffer.alloc(22)
 end.writeUInt32LE(0x06054b50)
 for(const i of [8,10])end.writeUInt16LE(index.length/2,i)
 end.writeUInt32LE(directory.length,12)
 end.writeUInt32LE(offset,16)
 return Buffer.concat([...data,directory,end])
}
function xlsx(table){
 const root='http://schemas.openxmlformats.org/',ns=root+'spreadsheetml/2006/main',rel=root+'officeDocument/2006/relationships'
 const link=(type,target)=>`<Relationships xmlns="${root}package/2006/relationships"><Relationship Id="rId1" Type="${rel}/${type}" Target="${target}"/></Relationships>`
 const rows=table.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((x,j)=>{
  const tag='<c r="'+col(j)+(i+1)+'"'
  return Number.isFinite(x)?tag+'><v>'+x+'</v></c>':tag+' t="inlineStr"><is><t xml:space="preserve">'+xml(x)+'</t></is></c>'
 }).join('')+'</row>').join('')
 return zip({
  '[Content_Types].xml':`<Types xmlns="${root}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
  '_rels/.rels':link('officeDocument','xl/workbook.xml'),
  'xl/workbook.xml':`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="Данные" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  'xl/_rels/workbook.xml.rels':link('worksheet','worksheets/sheet1.xml'),
  'xl/worksheets/sheet1.xml':`<worksheet xmlns="${ns}"><sheetData>${rows}</sheetData></worksheet>`
 })
}
export function download(table,title,type){
 const csv=type==='csv'
 const cell=x=>'"'+(typeof x==='string'&&/^\s*[=+@-]/.test(x)?"'":'')+String(x??'').replaceAll('"','""')+'"'
 const data=csv?'\ufeff'+table.map(row=>row.map(cell).join(';')).join('\r\n'):xlsx(table)
 return new Response(data,{headers:{'Content-Type':csv?'text/csv; charset=utf-8':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent('Results_'+title.replace(/[\s\\/]/g,'_')+'.'+type),'Cache-Control':'no-store'}})
}
