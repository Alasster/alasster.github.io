import pathlib,sys,json,subprocess,random
here=pathlib.Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'Личный кабинет'/'generator'))
from graph_materials import graph_task
data=[]
for i in range(300):
    seed='Әлем_'+str(i)
    graph=graph_task(seed)
    order=list(range(i%41))
    random.Random(seed).shuffle(order)
    data.append([seed,order,graph['answer_key'],graph['options']])
subprocess.run(['node','--input-type=module','-e',"""
import {orderRandom,graphFor} from './shuffle.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
for(const [seed,order,answer_key,options] of JSON.parse(fs.readFileSync(0,'utf8'))){
 assert.deepEqual(orderRandom(seed).shuffle([...order.keys()]),order)
 assert.deepEqual(graphFor(seed),{answer_key,options})
}
console.log('300 graph and shuffle fixtures match Python')
"""],cwd=here,input=json.dumps(data),text=True,check=True)
