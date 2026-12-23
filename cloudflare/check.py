import sys, json, subprocess, pathlib
here=pathlib.Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'Личный кабинет'/'generator'))
from evaluator import evaluate_answer
cases=[]
matrix={r:[0,1,0,1] for r in 'ABCD'}
for m in [1,2,2.675,4.5,5,10]:
 for mode in ['exact','case_sensitive','all_or_nothing']:
  for t,k,values in [
    ("truth_table",matrix,[{},matrix,{"A":[1,1,0,1],**{r:matrix[r] for r in "BCD"}},{"A":[]}]),
    ('dropdown','A',['A','б',' ']),
    ('matching',{'a':'Е','b':'Ж'},[{}, {'a':'е'}, {'a':'Е','b':'ж'}]),
    ('group_classification',{'a':'1','b':'2'},[{}, {'1':['a']},{'a':'1','b':'2'}]),
    ('boolean_matrix',{'a':True},[{}, {'a':'true'}, {'a':0}]),
    ('word_bank_cloze',{'a':'x;y','b':['b']},[{}, {'a':'Y'}, {'a':'x','b':'B'}]),
    ('fill_blank',{'a':'x;y'},[{}, {'a':'Y'}]),
    ('fill_blank','a;b',['A','x']),
    ('hotspot',{'x':0,'y':0},[{}, {'x':8,'y':0},{'x':9,'y':0}]),
    *[(kind,['A','B'],[['a','B'],['a','x'],['a'],[' ']]) for kind in ['hotspot','odd_one_out','highlight_words']],
    ('text_manual','',['',None,'Ответ']),
    ('number',1.5,['','1,5','1.51','abc','1.52','15e-1']),
    ('short_text','Әлем;Мир',['әлем',' Мир ','МИР','мир!']),
    ('single_choice','Ақ үй',['ақ   үй','Б','Ақ\tүй']),
    ('true_false',True,['да','нет','1',True,False,'верно']),
    ('multi_choice',['A','B','C'],[[],['A','X'],['a','a','B'],['a','b','c','D'],['a','b','c']]),
    ('ordering',[1,2,3],[[1,3,2],[1,2,3],[],['1','2','3']]),
    ('adjacency_matrix',matrix,[{},matrix,{'A':matrix['A']}])]:
   for a in values:
    args=[t,a,k,m,mode,.015]
    cases.append([args,evaluate_answer(*args)])
subprocess.run(['node','--input-type=module','-e',"""
import {grade} from './grade.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const cases=JSON.parse(fs.readFileSync(0,'utf8'))
for(const [args,expected] of cases) assert.deepEqual(grade(...args),expected,JSON.stringify(args))
console.log(cases.length,'matched')
"""],input=json.dumps(cases),text=True,cwd=here,check=True)
