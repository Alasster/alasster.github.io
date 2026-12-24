import {randomUUID} from 'node:crypto'
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const fail=(status,detail)=>reply({detail},status)
const safe=s=>typeof s==='string'&&s.length>0&&s.length<=160&&!s.startsWith('.')&&!/[\\/?#%\x00-\x1f]/.test(s)
const types={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',bmp:'image/bmp',svg:'image/svg+xml'}
function validImage(bytes,ext){
 const text=new TextDecoder().decode(bytes.slice(0,512))
 switch(ext){
 case 'png':return [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)
 case 'jpg':case 'jpeg':return bytes[0]===255&&bytes[1]===216&&bytes[2]===255
 case 'gif':return /^GIF8[79]a/.test(text)
 case 'webp':return text.startsWith('RIFF')&&text.slice(8,12)==='WEBP'
 case 'bmp':return text.startsWith('BM')
 case 'svg':return /^\s*(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(text)
 default:return false
 }
}
export async function content(req,env,user){
 const p=new URL(req.url).pathname
 const match=/^\/static\/uploads\/([a-f0-9]{20,32}\.(png|jpg|jpeg|gif|webp|bmp|svg))$/.exec(p)
 if(match&&req.method==='GET'){
  if(!env.IMAGES)return fail(503,'Хранилище недоступно')
  let file
  try{file=await env.IMAGES.get('uploads/'+match[1])}
  catch{return fail(503,'Ошибка чтения изображения')}
  if(!file)return fail(404,'Файл не найден')
  return new Response(file.body,{headers:{'Content-Type':types[match[2]],'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; sandbox",'X-Content-Type-Options':'nosniff'}})
 }
 if(!user?.id)return fail(401,'Требуется вход')
 if(req.method!=='POST')return fail(405,'Метод недоступен')
 if(p==='/api/upload/image'){
  if(!env.IMAGES)return fail(503,'Хранилище недоступно')
  const form=await req.formData().catch(()=>null),file=form?.get('file')
  if(!file?.name||!file.size||file.size>12000000)return fail(400,'Проверьте файл изображения')
  const ext=file.name.split('.').at(-1).toLowerCase()
  const bytes=new Uint8Array(await file.arrayBuffer())
  if(!validImage(bytes,ext))return fail(400,'Формат изображения не совпадает')
  const filename=randomUUID().replaceAll('-','')+'.'+ext
  try{await env.IMAGES.put('uploads/'+filename,bytes,{httpMetadata:{contentType:types[ext]}})}catch{return fail(503,'Изображение не сохранено')}
  return reply({ok:true,filename,url:'/static/uploads/'+filename})
 }
 const b=await req.json().catch(()=>null)
 if(!b)return fail(400,'Укажите урок')
 const q=(sql,...args)=>env.GENERATOR.prepare(sql).bind(...args)
 const parts=[b.grade_folder,b.quarter_folder,b.lesson_number].map(x=>typeof x==='string'?x.trim():'')
 if(parts[2]&&!parts[2].endsWith('.html'))parts[2]+='.html'
 const deleting=p==='/api/site/delete_lesson'
 const path=deleting&&b.relative_path?b.relative_path:parts.join('/')
 if(typeof path!=='string'||path.split('/').length!==3||!path.split('/').every(safe)||!path.endsWith('.html'))return fail(400,'Проверьте путь урока')
 if(deleting){
  const row=await q('DELETE FROM generated_lessons WHERE path=? AND teacher_id=? RETURNING path',path,user.id).first()
  if(!row)return fail(404,'Урок не найден')
  return reply({ok:true,deleted_file:true,relative_path:path})
 }
 if(typeof b.launch_id!=='string')return fail(400,'Укажите запуск')
 if(!await q('SELECT id FROM launches WHERE id=? AND teacher_id=?',b.launch_id,user.id).first())return fail(404,'Запуск не найден')
 const title=typeof b.lesson_title==='string'&&b.lesson_title.trim()||parts.join(' · ')
 const saved=await q('INSERT INTO generated_lessons(path,teacher_id,launch_id,title) VALUES(?,?,?,?) ON CONFLICT(path) DO NOTHING RETURNING path',path,user.id,b.launch_id,title).first()
 if(!saved)return fail(409,'Страница уже существует')
 return reply({ok:true,relative_path:path,file_name:parts[2],message:'Урок создан в тестовом каталоге'})
}
export async function lessonPage(req,db){
 const url=new URL(req.url)
 let path
 try{path=decodeURIComponent(url.pathname.slice(1))}catch{return fail(400,'Некорректный путь')}
 const row=await db.prepare('SELECT title,launch_id FROM generated_lessons WHERE path=?').bind(path).first()
 if(!row)return fail(404,'Урок не найден')
 const title=row.title.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 return new Response(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><h1>${title}</h1><a href="/generator/exam/${encodeURIComponent(row.launch_id)}">Открыть работу</a></html>`,{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; base-uri 'none'"}})
}
