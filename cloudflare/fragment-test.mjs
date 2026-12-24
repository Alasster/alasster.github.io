import assert from 'node:assert/strict'
import {grade} from './grade.mjs'
const bubble=`length = len(data)
for x in range(length-1):
    for y in range(length-1-x):
        if data[y] > data[y+1]:
            tmp = data[y]
            data[y] = data[y+1]
            data[y+1] = tmp`
const selection=`for i in range(len(a)-1):
    m = i
    for j in range(i+1,len(a)):
        if a[j] < a[m]:
            m = j
    a[m], a[i] = a[i], a[m]`
for(const [source,algorithm] of [[bubble,'bubble'],[selection,'selection']]){
 const evaluate=s=>grade('python_code',s,{algorithm},4)
 assert.deepEqual(evaluate(source),[4,true])
 assert.deepEqual(evaluate('"""\n'+source+'\n"""'),[0,true])
 assert.deepEqual(evaluate(source.split('\n').map(s=>'# '+s).join('\n')),[0,true])
 assert.deepEqual(evaluate('for x in other(len(data)-1):'),[0,true])
 assert.deepEqual(evaluate('x'.repeat(12001)),[0,false])
 assert.deepEqual(grade('python_code',source,{algorithm},2),[2,true])
}
assert.deepEqual(grade('python_code','abc',{rubric:[{points:1,code:'def example():'}]},1),[0,false])
console.log('Python sorting: aliases, swaps, builtins, comments, multiline literals, limits and manual review passed')
