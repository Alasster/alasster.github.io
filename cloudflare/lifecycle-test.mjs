import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {student} from './student.mjs'
const s=new DatabaseSync(':memory:')
s.exec(readFileSync(new URL('generator.sql',import.meta.url),'utf8'))
const db={prepare(query){return {bind(...args){
 const stmt=s.prepare(query)
 return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)})}
}}},batch(all){
 s.exec('begin')
 try{const result=all.map(x=>x.all());s.exec('commit');return result}
 catch(e){s.exec('rollback');throw e}
}}
import backend from './backend.mjs'
import {execFileSync} from 'node:child_process'
s.exec("PRAGMA foreign_keys=ON; INSERT INTO teachers VALUES('T','test','unused','Test','now')")
const env={LOCAL_FIXTURES:'yes',GENERATOR:db,authenticateTeacher:()=>({id:'T'})}
async function call(path,method='GET',data,status=200,opts=env){
 const res=await backend.fetch(new Request('http://localhost/api/'+path,{method,body:JSON.stringify(data)}),opts)
 assert.equal(res.status,status,path+' '+method)
 if(path.includes('export.'))return res
 return res.json()
}
const test={title:'Қазақ & CS',exam_type:'exam',grade_level:'9',subject:'CS',quarter:2}
const {id}=await call('tests','POST',test)
const path='tests/'+id
await call(path,'GET',undefined,404,{...env,authenticateTeacher:()=>({id:'other'})})
await call(path,'GET',undefined,401,{...env,authenticateTeacher:null})
const task={question_type:'single_choice',answer_key:'A',question_text:'Test',max_score:2}
const a=await call(path+'/tasks','POST',task)
const b=await call(path+'/tasks','POST',{...task,variant:'2'})
const c=await call(path+'/tasks?after_task_id='+a.id,'POST',task)
assert.deepEqual((await call(path)).tasks.map(t=>t.id),[a.id,c.id,b.id])
await call(path+'/tasks/reorder','POST',[c.id,b.id,a.id])
await call(path+'/tasks/reorder','POST',[c.id,c.id,a.id],422)
await call('tasks/'+c.id,'DELETE')
assert.equal((await call('tests?quarter=2'))[0].total_score,2)
const dup=await call(path+'/duplicate','POST')
await call('tests/'+dup.id,'DELETE')
await call('tests/'+dup.id+'/restore','POST')
await call('tests/'+dup.id+'/permanent','DELETE')
const launch=async()=> 'launches/'+(await call('launches','POST',{test_id:id,allowed_classes:[]})).launch_id
const l=await launch(),l2=await launch()
await call(l+'/status','PUT',{status:'active'})
await call(l2+'/status','PUT',{status:'finished'})
await call('tasks/'+a.id,'PUT',{...task,question_text:'Edited'})
await call(path,'PUT',{...test,title:'Changed'})
assert.equal((await call(l)).tasks[1].question_text,'Edited')
assert.equal((await call(l2)).tasks[1].question_text,'Test')
const lid=l.slice(9)
s.prepare("INSERT INTO student_attempts(id,launch_id,student_name,student_class,attempt_token,status,started_at,created_at) VALUES('S',?,'=Test','9','fixture','in_progress','2025-01-01T00:00:00Z','now')").run(lid)
s.prepare("INSERT INTO student_answers(id,attempt_id,task_id,answer_json,updated_at) VALUES('Y','S',?,'\"A\"','now')").run(a.id)
await call(l+'/settings','PUT',{duration_minutes:30,publish_scores:true})
assert.equal(s.prepare('SELECT server_deadline FROM student_attempts').get().server_deadline,'2025-01-01T00:30:00.000Z')
assert.equal((await call(l+'/status','PUT',{status:'finished'})).unfinished_fixed,1)
assert.equal((await call(l+'/grading')).attempts[0].total_score,2)
const mark={attempt_id:'S',task_id:a.id,score:1.5,teacher_comment:'OK'}
await call(l2+'/grade','POST',mark,404)
await call(l+'/grade','POST',mark)
assert.equal((await call(l+'/grading')).attempts[0].total_score,1.5)
assert.equal((await call('launches?test_id='+id)).length,2)
assert((await (await call(l+'/export.csv')).text()).includes("'=Test"))
const file=await (await call(l+'/export.xlsx')).arrayBuffer()
execFileSync('python3',['-c',`import sys,io,openpyxl
s=openpyxl.load_workbook(io.BytesIO(sys.stdin.buffer.read())).active
assert s['B2'].value=='=Test' and s['B2'].data_type=='s' and s['F2'].value==1.5`],{input:Buffer.from(file)})
await call(l2,'DELETE')
assert.equal(s.prepare('pragma foreign_key_check').all().length,0)
console.log('Authoring, snapshots, closing, manual grading, CSV and XLSX verified')
const sor=await call('tests','POST',{...test,exam_type:'СОР'})
const material='tests/'+sor.id+'/materials/sor9-q2'
const copy=await call(material,'POST')
assert.equal(copy.added,6)
assert.equal((await call(material,'POST')).added,0)
assert.equal((await call('tests/'+sor.id)).tasks.length,0)
assert.equal((await call('tests/'+copy.id)).tasks.length,6)
const py={question_type:'python_code',answer_key:{algorithm:'bubble'},max_score:4,question_text:'Sort'}
const code='for i in range(len(a)-1):\n    pass'
assert.deepEqual(await call('teacher/python/check','POST',{task:py,code}),{score:2,is_graded:true})
const pyId=(await call(path+'/tasks','POST',py)).id
const pyLaunch=await launch()
await call(pyLaunch+'/status','PUT',{status:'active'})
s.prepare("INSERT INTO student_attempts(id,launch_id,student_name,student_class,attempt_token,status,started_at,created_at) VALUES('PY',?,'Example','9','py-fixture','in_progress','2025-01-01T00:00:00Z','now')").run(pyLaunch.slice(9))
const run=async(action,data)=>student(new Request('https://example.invalid/api/student/'+action,{method:'POST',headers:{'X-Attempt-Token':'py-fixture'},body:JSON.stringify(data)}),db)
assert.equal((await run('python/run',{task_id:a.id,answer:code})).status,404)
assert.equal((await run('python/run',{task_id:pyId,answer:code})).status,200)
assert.equal((await (await run('submit',{answers:{[pyId]:{answer:code,version:1}}})).json()).total_score,2)
assert.equal((await run('python/run',{task_id:pyId,answer:code})).status,403)
s.exec(readFileSync(new URL('content.sql',import.meta.url),'utf8'))
env.GENERATED_LESSONS='yes'
const lesson={grade_folder:'9',quarter_folder:'2',lesson_number:'5',launch_id:lid,lesson_title:'<test>'}
const page=await call('site/create_lesson','POST',lesson)
await call('site/create_lesson','POST',lesson,409)
await call('site/create_lesson','POST',{...lesson,grade_folder:'..'},400)
const link='http://localhost/'+page.relative_path
assert.match(await (await backend.fetch(new Request(link),env)).text(),/&lt;test&gt;/)
await call('site/delete_lesson','POST',lesson,404,{...env,authenticateTeacher:()=>({id:'other'})})
await call('site/delete_lesson','POST',lesson)
assert.equal((await backend.fetch(new Request(link),env)).status,404)
const images=new Map()
env.IMAGES={put:(k,body)=>images.set(k,{body}),get:k=>images.get(k)}
const upload=async data=>{
 const body=new FormData()
 body.set('file',new File([data],'fixture.svg'))
 return backend.fetch(new Request('http://localhost/api/upload/image',{method:'POST',body}),env)
}
assert.equal((await upload('unrecognized')).status,400)
const image=await (await upload('<svg xmlns="http://www.w3.org/2000/svg"></svg>')).json()
const photo=await backend.fetch(new Request('http://localhost'+image.url),env)
assert.equal(photo.status,200)
assert.match(photo.headers.get('Content-Security-Policy'),/sandbox/)
console.log('Isolated generated lesson and image storage checks passed')
