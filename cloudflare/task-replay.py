"""Compare personalized tasks without emitting any answer keys or identities."""
import asyncio,json,pathlib,subprocess,sys,sqlite3
here=pathlib.Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'Личный кабинет'/'generator'))
from logic_materials import tasks_for_attempt
db=sqlite3.connect(pathlib.Path(sys.argv[1]).resolve().as_uri()+'?mode=ro&immutable=1',uri=True)
db.row_factory=sqlite3.Row
class DB:
 async def execute(self,sql,args):
  row=db.execute(sql,args).fetchone()
  class Result:
   async def fetchone(self):return row
  return Result()
async def run():
 launches=dict(db.execute('SELECT id,snapshot_tasks_json FROM launches'))
 records=[]
 for aid,lid,overlay in db.execute('select a.id,a.launch_id,l.tasks_json from student_attempts a left join logic_attempt_tasks l on l.attempt_id=a.id'):
  tasks=await tasks_for_attempt(DB(),aid,launches[lid])
  records.append([aid,lid,overlay,[[t.get(k) for k in ['answer_key','options','question_text','logic_expression','descriptor']] for t in tasks]])
 subprocess.run(['node','--input-type=module','-e',"""
import fs from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {personalized} from './tasks.mjs'
const [launches,cases]=JSON.parse(fs.readFileSync(0,'utf8'))
const mismatches={}
for(const [id,lid,value,want] of cases){
 const db={prepare:()=>({bind:()=>({first:()=>value?{tasks_json:value}:null})})}
 const tasks=await personalized(db,id,launches[lid])
 for(const [i,t] of tasks.entries())for(const [j,key] of ['answer_key','options','question_text','logic_expression','descriptor'].entries()){
   if(!isDeepStrictEqual(t[key]??null,want[i][j]))mismatches[key]=(mismatches[key]||0)+1
 }
}
console.log(cases.length,'attempts; differences',mismatches)
if(Object.keys(mismatches).length)process.exitCode=1
"""],cwd=here,input=json.dumps([launches,records],ensure_ascii=False),text=True,check=True)
asyncio.run(run())
