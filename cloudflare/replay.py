"""Offline differential check. Only aggregate counts may reach stdout."""
import asyncio,collections,json,pathlib,sqlite3,subprocess,sys
here=pathlib.Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'Личный кабинет'/'generator'))
from evaluator import evaluate_answer
from logic_materials import tasks_for_attempt
class Reader:
    async def execute(self,q,p):
        if not q.startswith('SELECT '):raise ValueError('read only')
        row=db.execute(q,p).fetchone()
        class Result:
            async def fetchone(self):return row
        return Result()
async def main():
    cases=[]
    skipped=collections.Counter()
    for row in db.execute('SELECT s.id,s.variant,l.snapshot_tasks_json,t.quarter FROM student_attempts s JOIN launches l ON l.id=s.launch_id JOIN tests t ON l.test_id=t.id'):
        key=row['id']
        tasks={t['id']:t for t in await tasks_for_attempt(Reader(),key,row['snapshot_tasks_json'])}
        for tid,raw in db.execute('SELECT task_id,answer_json FROM student_answers WHERE attempt_id=?',(key,)):
            t=tasks.get(tid)
            if not t or str(t.get('variant') or '1') not in (str(row['variant'] or '1'),'all','1,2'):
                skipped['outside_variant']+=1
                continue
            kind=t['question_type']
            if kind=='python_code':
                skipped[kind]+=1
                continue
            try: answer=json.loads(raw) if raw else None
            except ValueError:answer=raw
            method='partial' if row['quarter']==2 and kind in ('multi_choice','ordering') else t.get('check_method','exact')
            args=[kind,answer,t.get('answer_key'),float(t.get('max_score',1)),method,float(t.get('tolerance') or 0)]
            cases.append([args,evaluate_answer(*args)])
    assert len(cases)+sum(skipped.values())==db.execute('select count(*) from student_answers').fetchone()[0]
    print('skipped',dict(skipped),flush=True)
    subprocess.run(['node','--input-type=module','-e',"""
import {grade} from './grade.mjs'
import fs from 'node:fs'
const cases=JSON.parse(fs.readFileSync(0,'utf8')), errors=new Map()
for(const [args,expected] of cases){
 let ok=false
 try{ok=JSON.stringify(grade(...args))===JSON.stringify(expected)}catch{}
 if(!ok)errors.set(args[0],1+(errors.get(args[0])||0))
}
console.log('compared',cases.length,'mismatches by type',Object.fromEntries(errors))
if(errors.size)process.exitCode=1
"""],input=json.dumps(cases,allow_nan=False),text=True,cwd=here,check=True)
if __name__=='__main__':
    db=sqlite3.connect(pathlib.Path(sys.argv[1]).resolve().as_uri()+'?mode=ro&immutable=1',uri=True)
    db.row_factory=sqlite3.Row
    asyncio.run(main())
