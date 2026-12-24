const randomUUID=()=>crypto.randomUUID()
const randomBytes=n=>({toString:format=>{
 const a=crypto.getRandomValues(new Uint8Array(n))
 return format==='hex'?Array.from(a,x=>x.toString(16).padStart(2,'0')).join(''):btoa(String.fromCharCode(...a)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
}})
const unsupported=()=>{throw Error('Outside fixed benchmark')}
const randomInt=unsupported,createHash=unsupported,mshuffle={orderRandom:unsupported,graphFor:unsupported}
const mlogicbank=(()=>{
const descriptors={"single_choice":"За верный ответ — полный балл.","multi_choice":"Доля балла = (верные отметки − лишние отметки) / число верных вариантов; минимум 0. Пропущенный вариант не отменяет верные отметки.","matching":"Баллы пропорциональны числу верных пар.","group_classification":"Баллы пропорциональны числу верно распределённых обозначений.","truth_table":"По {value} балла за каждый полностью верный столбец (S1, S2, S3, Y).","logic_circuit":"По {value} балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}
const bank=[
{"truth_table":{"answer_key":{"00":[0,1,0,0],"01":[0,1,1,1],"10":[0,1,1,1],"11":[1,0,1,0]},"options":["A ∧ B","¬(A ∧ B)","A ∨ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[0,1,1,0],"gates":[{"op":"AND","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"OR","a":"A","b":"B"},{"op":"AND","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ∧ B) ∧ (A ∨ B)"],"comment_explanation":"S1 = A ∧ B; S2 = ¬S1; S3 = A ∨ B; Y = S2 ∧ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,1],"01":[0,1,1,0],"10":[0,1,1,0],"11":[1,0,1,1]},"options":["A ∧ B","¬(A ∧ B)","A ∨ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[1,0,0,1],"gates":[{"op":"AND","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"OR","a":"A","b":"B"},{"op":"XOR","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ∧ B) ⊕ (A ∨ B)"],"comment_explanation":"S1 = A ∧ B; S2 = ¬S1; S3 = A ∨ B; Y = S2 ⊕ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,0],"01":[0,1,1,1],"10":[0,1,1,1],"11":[1,0,0,0]},"options":["A ∧ B","¬(A ∧ B)","A ⊕ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[0,1,1,0],"gates":[{"op":"AND","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"XOR","a":"A","b":"B"},{"op":"AND","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ∧ B) ∧ (A ⊕ B)"],"comment_explanation":"S1 = A ∧ B; S2 = ¬S1; S3 = A ⊕ B; Y = S2 ∧ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,1],"01":[0,1,1,1],"10":[0,1,1,1],"11":[1,0,0,0]},"options":["A ∧ B","¬(A ∧ B)","A ⊕ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[1,1,1,0],"gates":[{"op":"AND","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"XOR","a":"A","b":"B"},{"op":"OR","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ∧ B) ∨ (A ⊕ B)"],"comment_explanation":"S1 = A ∧ B; S2 = ¬S1; S3 = A ⊕ B; Y = S2 ∨ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,1],"01":[0,1,1,0],"10":[0,1,1,0],"11":[1,0,0,0]},"options":["A ∧ B","¬(A ∧ B)","A ⊕ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[1,0,0,0],"gates":[{"op":"AND","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"XOR","a":"A","b":"B"},{"op":"XOR","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ∧ B) ⊕ (A ⊕ B)"],"comment_explanation":"S1 = A ∧ B; S2 = ¬S1; S3 = A ⊕ B; Y = S2 ⊕ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,1],"01":[1,0,0,0],"10":[1,0,0,0],"11":[1,0,1,1]},"options":["A ∨ B","¬(A ∨ B)","A ∧ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[1,0,0,1],"gates":[{"op":"OR","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"AND","a":"A","b":"B"},{"op":"OR","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ∨ B) ∨ (A ∧ B)"],"comment_explanation":"S1 = A ∨ B; S2 = ¬S1; S3 = A ∧ B; Y = S2 ∨ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,1],"01":[1,0,0,0],"10":[1,0,0,0],"11":[1,0,1,1]},"options":["A ∨ B","¬(A ∨ B)","A ∧ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[1,0,0,1],"gates":[{"op":"OR","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"AND","a":"A","b":"B"},{"op":"XOR","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ∨ B) ⊕ (A ∧ B)"],"comment_explanation":"S1 = A ∨ B; S2 = ¬S1; S3 = A ∧ B; Y = S2 ⊕ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,1],"01":[1,0,1,1],"10":[1,0,1,1],"11":[1,0,0,0]},"options":["A ∨ B","¬(A ∨ B)","A ⊕ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[1,1,1,0],"gates":[{"op":"OR","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"XOR","a":"A","b":"B"},{"op":"OR","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ∨ B) ∨ (A ⊕ B)"],"comment_explanation":"S1 = A ∨ B; S2 = ¬S1; S3 = A ⊕ B; Y = S2 ∨ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,1],"01":[1,0,1,1],"10":[1,0,1,1],"11":[1,0,0,0]},"options":["A ∨ B","¬(A ∨ B)","A ⊕ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[1,1,1,0],"gates":[{"op":"OR","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"XOR","a":"A","b":"B"},{"op":"XOR","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ∨ B) ⊕ (A ⊕ B)"],"comment_explanation":"S1 = A ∨ B; S2 = ¬S1; S3 = A ⊕ B; Y = S2 ⊕ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,0],"01":[1,0,0,0],"10":[1,0,0,0],"11":[0,1,1,1]},"options":["A ⊕ B","¬(A ⊕ B)","A ∧ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[0,0,0,1],"gates":[{"op":"XOR","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"AND","a":"A","b":"B"},{"op":"AND","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ⊕ B) ∧ (A ∧ B)"],"comment_explanation":"S1 = A ⊕ B; S2 = ¬S1; S3 = A ∧ B; Y = S2 ∧ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,1],"01":[1,0,0,0],"10":[1,0,0,0],"11":[0,1,1,1]},"options":["A ⊕ B","¬(A ⊕ B)","A ∧ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[1,0,0,1],"gates":[{"op":"XOR","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"AND","a":"A","b":"B"},{"op":"OR","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ⊕ B) ∨ (A ∧ B)"],"comment_explanation":"S1 = A ⊕ B; S2 = ¬S1; S3 = A ∧ B; Y = S2 ∨ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,1],"01":[1,0,0,0],"10":[1,0,0,0],"11":[0,1,1,0]},"options":["A ⊕ B","¬(A ⊕ B)","A ∧ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[1,0,0,0],"gates":[{"op":"XOR","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"AND","a":"A","b":"B"},{"op":"XOR","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ⊕ B) ⊕ (A ∧ B)"],"comment_explanation":"S1 = A ⊕ B; S2 = ¬S1; S3 = A ∧ B; Y = S2 ⊕ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,0],"01":[1,0,1,0],"10":[1,0,1,0],"11":[0,1,1,1]},"options":["A ⊕ B","¬(A ⊕ B)","A ∨ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[0,0,0,1],"gates":[{"op":"XOR","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"OR","a":"A","b":"B"},{"op":"AND","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ⊕ B) ∧ (A ∨ B)"],"comment_explanation":"S1 = A ⊕ B; S2 = ¬S1; S3 = A ∨ B; Y = S2 ∧ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
{"truth_table":{"answer_key":{"00":[0,1,0,1],"01":[1,0,1,1],"10":[1,0,1,1],"11":[0,1,1,0]},"options":["A ⊕ B","¬(A ⊕ B)","A ∨ B","Y"],"comment_explanation":"Для каждого набора A и B сначала вычислите S1, затем S2 и итоговый Y."},"logic_circuit":{"answer_key":{"outputs":[1,1,1,0],"gates":[{"op":"XOR","a":"A","b":"B"},{"op":"NOT","a":"g1","b":""},{"op":"OR","a":"A","b":"B"},{"op":"XOR","a":"g2","b":"g3"}],"output":"g4"},"options":["¬(A ⊕ B) ⊕ (A ∨ B)"],"comment_explanation":"S1 = A ⊕ B; S2 = ¬S1; S3 = A ∨ B; Y = S2 ⊕ S3. По 0.75 балла за верную операцию с верными входными соединениями; для выходного элемента проверяется связь с Y. Ошибка предыдущего элемента повторно не штрафуется."}},
]

return {descriptors,bank}})()
const mcircuit=(()=>{
const ids=['g1','g2','g3','g4']
const inputs=['A','B']
const symmetric=['AND','OR','XOR','EQ']
function permutations(xs){
 return xs.length?xs.flatMap(x=>permutations(xs.filter(y=>y!==x)).map(rest=>[x,...rest])):[[]]
}
const orders=permutations(ids)
const fields=g=>g.op==='NOT'?['a']:['a','b']
function requireValue(ok){if(!ok)throw TypeError('Invalid circuit')}
function parse(obj,key){
 let {gates,output}=obj
 requireValue(Array.isArray(gates)&&gates.length<=4&&gates.every(g=>g&&typeof g==='object'&&!Array.isArray(g)))
 if('wires' in obj){
   requireValue(Array.isArray(obj.wires))
   const nodes=new Map(gates.map((g,i)=>{requireValue('id' in g);return [g.id,i]}))
   const wires=new Map(obj.wires.map(w=>{requireValue('from' in w && 'to' in w);return [w.to,w.from]}))
   requireValue(nodes.size===gates.length&&wires.size===obj.wires.length)
   if(key){
     const built=[],used=new Map(),pending=new Set()
     function visit(id){
       if(inputs.includes(id))return id
       if(used.has(id))return used.get(id)
       requireValue(nodes.has(id)&&!pending.has(id))
       pending.add(id)
       const op=gates[nodes.get(id)].op.toUpperCase()
       const a=visit(wires.get(id+':0')),b=op==='NOT'?'':visit(wires.get(id+':1'))
       built.push({op,a,b})
       pending.delete(id)
       used.set(id,ids[built.length-1])
       return used.get(id)
     }
     output=visit(wires.get('Y:0'))
     gates=built
   }else{
     const source=port=>{const ref=wires.get(port);return ids[nodes.get(ref)]??ref}
     gates=gates.map(g=>({op:String(g.op??'').toUpperCase(),a:source(g.id+':0'),b:source(g.id+':1')}))
     output=source('Y:0')
   }
 }
 if(key){
   const used=new Set()
   function validate(id,limit){
     if(inputs.includes(id))return
     const index=ids.indexOf(id)
     requireValue(index>=0&&index<limit)
     if(used.has(id))return
     used.add(id)
     const gate=gates[index]
     requireValue([...symmetric,'NOT','IMP'].includes(gate.op))
     for(const f of fields(gate))validate(gate[f],index)
   }
   validate(output,4)
   requireValue(used.size===4)
 }
 return {gates,output}
}
function correctGates(answer,key){
 try{
   const a=parse(answer,false),k=parse(key,true)
   return Math.max(...orders.map(order=>order.filter((id,i)=>{
     const g=a.gates[i],expected=k.gates[ids.indexOf(id)]
     if(!g||g.op!==expected.op||(a.output===ids[i])!==(k.output===id))return false
     const actual=fields(g).map(f=>order[ids.indexOf(g[f])]??g[f])
     if(!actual.every(x=>ids.includes(x)||inputs.includes(x)))return false
     const wanted=fields(expected).map(f=>expected[f])
     if(symmetric.includes(g.op)){actual.sort();wanted.sort()}
     return actual.every((v,j)=>v===wanted[j])
   }).length))
 }catch{return 0}
}

return {correctGates}})()
const mpythondefaults=(()=>{
const defaults={
  "bubble": [
    {
      "label": "Внешний цикл",
      "code": "for i in range(len(a) - 1):",
      "points": 1,
      "alternatives": [
        "for i in range(len(a)):",
        "for i in range(1, len(a)):",
        "while i < len(a) - 1:"
      ]
    },
    {
      "label": "Внутренний цикл",
      "code": "for j in range(len(a) - i - 1):",
      "points": 1,
      "alternatives": [
        "for j in range(len(a) - 1):",
        "for j in range(len(a) - i):",
        "while j < len(a) - i - 1:",
        "while j < len(a) - 1:"
      ]
    },
    {
      "label": "Сравнение соседних элементов",
      "code": "if a[j] > a[j + 1]:",
      "points": 1,
      "alternatives": [
        "if a[j + 1] < a[j]:",
        "if a[j] >= a[j + 1]:",
        "if a[j + 1] <= a[j]:"
      ]
    },
    {
      "label": "Обмен соседних элементов",
      "code": "a[j], a[j + 1] = a[j + 1], a[j]",
      "points": 1
    }
  ],
  "selection": [
    {
      "label": "Внешний цикл",
      "code": "for i in range(len(a) - 1):",
      "points": 1,
      "alternatives": [
        "for i in range(len(a)):",
        "while i < len(a) - 1:"
      ]
    },
    {
      "label": "Начальный индекс минимума и просмотр оставшейся части",
      "code": "m = i\nfor j in range(i + 1, len(a)):",
      "points": 1,
      "alternatives": [
        "m = i\nj = i + 1\nwhile j < len(a):"
      ]
    },
    {
      "label": "Сравнение и обновление индекса минимума",
      "code": "if a[j] < a[m]:\n    m = j",
      "points": 1,
      "alternatives": [
        "if a[m] > a[j]:\n    m = j",
        "if a[j] <= a[m]:\n    m = j",
        "if a[m] >= a[j]:\n    m = j"
      ]
    },
    {
      "label": "Обмен текущего элемента с минимумом",
      "code": "a[i], a[m] = a[m], a[i]",
      "points": 1
    }
  ]
}
const builtins=new Set(["ArithmeticError", "AssertionError", "AttributeError", "BaseException", "BaseExceptionGroup", "BlockingIOError", "BrokenPipeError", "BufferError", "BytesWarning", "ChildProcessError", "ConnectionAbortedError", "ConnectionError", "ConnectionRefusedError", "ConnectionResetError", "DeprecationWarning", "EOFError", "Ellipsis", "EncodingWarning", "EnvironmentError", "Exception", "ExceptionGroup", "False", "FileExistsError", "FileNotFoundError", "FloatingPointError", "FutureWarning", "GeneratorExit", "IOError", "ImportError", "ImportWarning", "IndentationError", "IndexError", "InterruptedError", "IsADirectoryError", "KeyError", "KeyboardInterrupt", "LookupError", "MemoryError", "ModuleNotFoundError", "NameError", "None", "NotADirectoryError", "NotImplemented", "NotImplementedError", "OSError", "OverflowError", "PendingDeprecationWarning", "PermissionError", "ProcessLookupError", "RecursionError", "ReferenceError", "ResourceWarning", "RuntimeError", "RuntimeWarning", "StopAsyncIteration", "StopIteration", "SyntaxError", "SyntaxWarning", "SystemError", "SystemExit", "TabError", "TimeoutError", "True", "TypeError", "UnboundLocalError", "UnicodeDecodeError", "UnicodeEncodeError", "UnicodeError", "UnicodeTranslateError", "UnicodeWarning", "UserWarning", "ValueError", "Warning", "ZeroDivisionError", "__build_class__", "__debug__", "__doc__", "__import__", "__loader__", "__name__", "__package__", "__spec__", "abs", "aiter", "all", "anext", "any", "ascii", "bin", "bool", "breakpoint", "bytearray", "bytes", "callable", "chr", "classmethod", "compile", "complex", "copyright", "credits", "delattr", "dict", "dir", "divmod", "enumerate", "eval", "exec", "exit", "filter", "float", "format", "frozenset", "getattr", "globals", "hasattr", "hash", "help", "hex", "id", "input", "int", "isinstance", "issubclass", "iter", "len", "license", "list", "locals", "map", "max", "memoryview", "min", "next", "object", "oct", "open", "ord", "pow", "print", "property", "quit", "range", "repr", "reversed", "round", "set", "setattr", "slice", "sorted", "staticmethod", "str", "sum", "super", "tuple", "type", "vars", "zip"])

return {defaults,builtins}})()
const mfragments=(()=>{
// Structural matching for the sorting rubrics. No eval, no pupil code execution.
const {defaults,builtins}=mpythondefaults
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const ident=/^[\p{L}_][\p{L}\p{N}_]*$/u
const reserved=new Set('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield'.split(' '))
function check(x){if(!x)throw SyntaxError()}
function tokens(line){
 const out=[]
 const lex=/\s+|#.*|[\p{L}_][\p{L}\p{N}_]*|\d+|==|!=|>=|<=|\+=|-=|[-+*/%()\[\],.:=<>]|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/uy
 let i=0
 while(i<line.length){
  lex.lastIndex=i
  const t=lex.exec(line)?.[0]
  check(t)
  if(t.startsWith('#'))break
  if(t.trim())out.push(t)
  i=lex.lastIndex
  check(out.length<1500)
 }
 return out
}
const prec=new Map([['==',1],['!=',1],['<',1],['>',1],['<=',1],['>=',1],['+',2],['-',2],['*',3],['/',3],['%',3]])
function statement(ts){
 let i=0
 const at=()=>ts[i],take=x=>{check(at()===x);i++}
 const name=()=>{const x=ts[i++];check(x&&ident.test(x)&&!reserved.has(x));return ['name',x]}
 function items(end){
  const args=[]
  while(at()!==end){
   args.push(expr())
   if(at()!==',')break
   i++
  }
  take(end)
  return args
 }
 function expr(minimum=1){
  let a
  if(at()==='('){i++;const args=items(')');a=args.length===1?args[0]:['tuple',...args]}
  else if(at()==='['){i++;a=['list',...items(']')]}
  else if(at()==='-'||at()==='+')a=['unary',ts[i++],expr(4)]
  else if(/^\d+$/.test(at()))a=['num',Number(ts[i++])]
  else if(/^['"]/.test(at()))a=['string',ts[i++].slice(1,-1)]
  else a=name()
  for(;;){
   if(at()==='('){i++;a=['call',a,...items(')')]}
   else if(at()==='['){i++;a=['index',a,expr()];take(']')}
   else if(at()==='.'){i++;a=['attr',a,name()[1]]}
   else if(prec.get(at())>=minimum){const op=ts[i++];a=[op,a,expr(prec.get(op)+1)]}
   else break
  }
  return a
 }
 function tuple(){
  const first=expr()
  if(at()!==',')return first
  const a=['tuple',first]
  while(at()===','){i++;a.push(expr())}
  return a
 }
 let node
 if(at()==='for'){i++;const v=name();take('in');node=['for',v,expr()];take(':')}
 else if(at()==='if'||at()==='while'){node=[ts[i++],expr()];take(':')}
 else if(at()==='pass'){i++;node=['pass']}
 else{
  const lhs=tuple()
  if(at()==='='){
   i++
   check(['name','tuple','index','list','attr'].includes(lhs[0]))
   node=['assign',lhs,tuple()]
  }else node=['expr',lhs]
 }
 check(i===ts.length)
 return node
}
function parse(source,strict=false){
 const root=[],stack=[[-1,root]]
 let quoted=null
 for(const raw of source.split(/\r?\n/).slice(0,500)){
  let line=raw.replaceAll('\t','        ')
  if(quoted){
   if(line.includes(quoted))quoted=null
   continue
  }
  const multi=line.match(/"""|'''/)
  if(multi&&!line.slice(0,multi.index).trim().startsWith('#')){
   if(!line.includes(multi[0],multi.index+3))quoted=multi[0]
   continue
  }
  const indent=line.length-line.trimStart().length
  line=line.trim()
  if(!line||line.startsWith('#'))continue
  while(stack.length>1&&stack.at(-1)[0]>=indent)stack.pop()
  const body=stack.at(-1)[1]
  try{
   const ts=tokens(line),colon=ts.indexOf(':')
   const compound=['for','while','if'].includes(ts[0])
   const node=statement(compound&&colon>=0?ts.slice(0,colon+1):ts)
   if(compound){
    const children=colon===ts.length-1?[]:[statement(ts.slice(colon+1))]
    stack.push([indent,children])
    node.push(['body',...children])
    stack.at(-1)[1]=node.at(-1)
   }
   body.push(node)
  }catch(e){
   if(strict)throw e
   body.push(['invalid'])
  }
 }
 return root
}
function groups(nodes){
 const arrays=[nodes]
 for(const n of nodes)if(n.at(-1)?.[0]==='body')arrays.push(...groups(n.at(-1).slice(1)))
 return arrays
}
function aliases(nodes){
 const names=new Map(),seen=new Set()
 for(const group of groups(nodes))for(const n of group){
  if(!['assign','for'].includes(n[0])||n[1][0]!=='name')continue
  const id=n[1][1]
  if(seen.has(id))names.delete(id)
  else if(n[0]==='assign'&&n[2][0]==='call'&&n[2][1][1]==='len')names.set(id,n[2])
  seen.add(id)
 }
 return names
}
function normalize(node,alias){
 if(!Array.isArray(node))return node
 if(node[0]==='name')return alias.get(node[1])??node
 const a=node.map((x,i)=>i===1&&['assign','for'].includes(node[0])&&x[0]==='name'?x:normalize(x,alias))
 if(!['+','-'].includes(a[0]))return a
 const parts=[]
 let total=0
 function flatten(x,sign){
  if(x[0]==='+'||x[0]==='-'){flatten(x[1],sign);flatten(x[2],x[0]==='+'?sign:-sign)}
  else if(x[0]==='num')total+=sign*x[1]
  else parts.push([sign,x])
 }
 flatten(a,1)
 if(!parts.some(([,v])=>v[0]==='call'&&v[1][1]==='len'))return a
 parts.sort(([s,x],[t,y])=>x[0].localeCompare(y[0])||s-t)
 if(total)parts.push([1,['num',total]])
 const [sign,first]=parts.shift()
 return parts.reduce((out,[s,x])=>[s===1?'+':'-',out,x],sign===1?first:['unary','-',first])
}
function swaps(group){
 const out=[]
 for(let i=0;i<group.length;i++){
  const [a,b,c]=group.slice(i,i+3)
  if(a[0]!=='assign')continue
  if(a[1][0]==='name'&&b?.[0]==='assign'&&c?.[0]==='assign'&&b[1][0]==='index'&&c[1][0]==='index'&&eq(a[2],b[1])&&eq(b[2],c[1])&&eq(c[2],a[1]))
   out.push(['assign',['tuple',b[1],c[1]],['tuple',c[1],b[1]]])
 }
 for(const [type,x,y] of [...group,...out])if(type==='assign'&&['list','tuple'].includes(x[0])&&['list','tuple'].includes(y[0])&&x.length===3&&y.length===3&&eq(x[1],y[2])&&eq(x[2],y[1]))
  out.push(['assign',['tuple',x[2],x[1]],['tuple',y[2],y[1]]])
 return out
}
function fragments(source,config){
 if(typeof source!=='string'||source==='')return [0,true]
 const rules=config?.rubric??defaults[config?.algorithm]
 if(!Array.isArray(rules)||!rules.length||rules.length>32||source.length>12000)return [0,false]
 try{
  let limit=150000
  function same(p,a,map){
   check(--limit>=0)
   if(!Array.isArray(p))return p===a
   if(!Array.isArray(a)||p[0]!==a[0])return false
   if(p[0]==='body'&&(p.length===1||p.length===2&&p[1][0]==='pass'))return true
   if(p.length!==a.length)return false
   if(p[0]==='name'){
    if(p[1]==='_')return true
    if(map.has(p[1]))return map.get(p[1])===a[1]
    if([...map.values()].includes(a[1]))return false
    map.set(p[1],a[1]);return true
   }
   if(p[0]==='call'&&p[1][0]==='name'&&a[1][0]==='name'&&(builtins.has(p[1][1])||builtins.has(a[1][1]))&&p[1][1]!==a[1][1])return false
   return p.every((x,i)=>same(x,a[i],map))
  }
  const tree=parse(source),refs=aliases(parse(config.reference_code||''))
  const bodies=[...groups(tree),...groups(normalize(tree,aliases(tree)))]
  const candidates=bodies.flatMap(g=>[...g,...swaps(g)])
  let total=0
  for(const rule of rules){
   const points=Number(rule.points)
   check(points>0&&points<=100)
   const variants=[rule.code,...(rule.alternatives||[])]
   check(variants.length<=12)
   let matched=false
   for(const code of variants){
    check(typeof code==='string'&&code.trim()&&code.length<=8000)
    const raw=parse(code,true)
    check(raw.length)
    for(const pat of [raw,normalize(raw,refs)]){
     if(matched)break
     if(pat.length===1)matched=candidates.some(n=>same(pat[0],n,new Map()))
     else matched=bodies.some(g=>g.some((_,i)=>{
      const names=new Map()
      return pat.every((n,j)=>same(n,g[i+j],names))
     }))
    }
   }
   if(matched)total+=points
  }
  return [total,true]
 }catch{return [0,false]}
}

return {fragments}})()
const mgrade=(()=>{
const {fragments}=mfragments
const {correctGates}=mcircuit
const norm = x => String(x === true ? 'True' : x === false ? 'False' : x === null ? 'None' : x).replace(/[\p{White_Space}\x1c-\x1f]+/gu,' ').replace(/^ | $/g,'')
const lower = x => norm(x).toLowerCase()
const list = x => Array.isArray(x) ? x : [x]
const set = x => new Set(list(x).filter(v=>v!=null).map(lower))
const truth = x => ['верно','истина','true','1','да'].includes(x) ? 'true' :
  ['неверно','ложь','false','0','нет'].includes(x) ? 'false' : x
function number(x) {
  const s=norm(x).replaceAll(',','.').replace(/(?<=\d)_(?=\d)/g,'')
  return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s) ? Number(s) : NaN
}
// Round the exact binary value to cents, ties to even.
function cents(x) {
  if (!Number.isFinite(x) || x<0) throw RangeError('score')
  if (!x) return 0
  const v=new DataView(new ArrayBuffer(8))
  v.setFloat64(0,x)
  const bits=v.getBigUint64(0), exp=bits>>52n
  const n=((bits & ((1n<<52n)-1n)) | (exp?1n<<52n:0n))*100n
  const shift=1075n-(exp||1n)
  if(shift<=0n) return x
  const d=1n<<shift, q=n/d, twice=(n%d)*2n
  return Number(q+BigInt(twice>d || (twice===d && q%2n===1n)))/100
}
function grade(type,a,k,max,method='exact',tol=0) {
  const result=ok=>[ok?max:0,true]
  if(a==null||a==='') return result(false)
  const strict=method==='all_or_nothing'
  switch(type) {
    case 'python_code':{
      const [points,graded]=fragments(a,k)
      return [cents(Math.min(points,max)),graded]
    }
    case 'logic_circuit': return [cents(max*correctGates(a,k)/4),true]
    case 'truth_table': {
      if(!k || typeof k!=='object' || Array.isArray(k) || !Object.keys(k).length ||
         typeof a!=='object' || Array.isArray(a)) return result(false)
      const rows=Object.entries(k), width=rows[0][1].length
      if(!width) throw Error('Invalid truth table')
      let correct=0
      for(let i=0;i<width;i++){
        if(rows.every(([r,expected])=>Array.isArray(a[r]) && a[r].length>i &&
          String(a[r][i])===String(expected[i]))) correct++
      }
      return [cents(max*correct/width),true]
    }
    case 'dropdown': return result(lower(a)!=='' && lower(a)===lower(k))
    case 'matching':
    case 'group_classification':
    case 'boolean_matrix':
    case 'word_bank_cloze':
    case 'fill_blank': {
      const dict=x=>x!==null && typeof x==='object' && !Array.isArray(x)
      const options=x=>(Array.isArray(x)?x:norm(x).split(';')).map(lower)
      if(!dict(k)||!dict(a)) return result(type==='fill_blank' && options(k).includes(lower(a)))
      const entries=Object.entries(k)
      if(!entries.length) return result(false)
      const groups=new Map()
      if(type==='group_classification'){
        for(const [id,value] of Object.entries(a)){
          if(Array.isArray(value)) for(const item of value) groups.set(norm(item),lower(id))
          else groups.set(norm(id),lower(value))
        }
      }
      const count=entries.filter(([id,key])=>{
        const value=type==='group_classification'?groups.get(norm(id)):Object.hasOwn(a,id)?lower(a[id]):''
        if(type==='fill_blank') return options(key).includes(value)
        return value && (type==='word_bank_cloze'?options(key).includes(value):value===lower(key))
      }).length
      return [cents(count/entries.length*max),true]
    }
    case 'odd_one_out':
    case 'highlight_words':
    case 'hotspot': {
      if(type==='hotspot' && k && typeof k==='object' && 'x' in k && 'y' in k){
        const coord=x=>x===null||norm(x)===''?NaN:Number(x)
        const distance=Math.hypot(coord(a.x)-coord(k.x),coord(a.y)-coord(k.y))
        return result(distance<=('radius' in k?coord(k.radius):8))
      }
      const answers=set(a), keys=set(k)
      answers.delete('')
      keys.delete('')
      if(!keys.size) return result(false)
      const hits=[...answers].filter(x=>keys.has(x)).length
      if(strict) return result(hits===keys.size && hits===answers.size)
      return [cents(Math.max(0,2*hits-answers.size)/keys.size*max),true]
    }
    case 'text_manual': return [0,false]
    case 'single_choice': return result(lower(a)===lower(k))
    case 'true_false': return result(truth(lower(a))===truth(lower(k)))
    case 'number': return result(Math.abs(number(a)-number(k))<=Math.abs(Number(tol||0)))
    case 'short_text': {
      const clean=method==='case_sensitive'?norm:lower
      return result((Array.isArray(k)?k:norm(k).split(';')).some(v=>clean(v)&&clean(a)===clean(v)))
    }
    case 'multi_choice': {
      const answers=set(a), keys=set(k)
      if(!keys.size) return result(false)
      const hits=[...answers].filter(x=>keys.has(x)).length
      if(strict) return result(hits===keys.size && hits===answers.size)
      return [cents(Math.max(0,hits-Math.max(0,answers.size-keys.size))/keys.size*max),true]
    }
    case 'ordering': {
      if(!Array.isArray(a)||!Array.isArray(k)||!k.length||a.length!==k.length) return result(false)
      const count=a.filter((v,i)=>norm(v)===norm(k[i])).length
      return strict?result(count===k.length):[cents(count/k.length*max),true]
    }
    case 'adjacency_matrix': {
      const rows=[...'ABCD'].filter(r=>Array.isArray(a[r]) && a[r].length===4 &&
        a[r].every((x,i)=>String(x)===String(k[r][i]))).length
      return [cents(max*rows/4),true]
    }
    default: throw Error('Unported grading type: '+type)
  }
}

return {cents,grade}})()
const mtasks=(()=>{
const {orderRandom,graphFor}=mshuffle
const {bank,descriptors}=mlogicbank

const forVariant=(tasks,v)=>tasks.filter(t=>[String(v||'1'),'all','1,2'].includes(String(t.variant||'1')))
async function personalized(db,id,snapshot,create=false,preloaded){
 const tasks=JSON.parse(snapshot)
 for(const t of tasks)if(t.question_type==='adjacency_matrix')Object.assign(t,graphFor(id+':'+t.id))
 const pair=tasks.filter(t=>['truth_table','logic_circuit'].includes(t.question_type))
 if(!pair.length)return tasks
 const read=()=>db.prepare('SELECT tasks_json FROM logic_attempt_tasks WHERE attempt_id=?').bind(id).first()
 let row=preloaded===undefined?await read():preloaded?{tasks_json:preloaded}:null
 if(!row&&create){
   const {results}=await db.prepare('SELECT task_id FROM student_answers WHERE attempt_id=? AND answer_json IS NOT NULL').bind(id).all()
   const started=results.some(r=>pair.some(t=>t.id===r.task_id))
   const choice=bank[randomInt(bank.length)]
   const saved=pair.map(t=>started?t:{...t,...choice[t.question_type]})
   await db.prepare('INSERT OR IGNORE INTO logic_attempt_tasks(attempt_id,tasks_json) VALUES(?,?)').bind(id,JSON.stringify(saved)).run()
   row=await read()
 }
 if(row){
  const saved=JSON.parse(row.tasks_json)
  const expressions=new Map(tasks.filter(t=>t.question_type==='logic_circuit').map(t=>[t.variant??'1',t.options?.[0]]))
  for(const t of pair){
   const record=saved.find(s=>s.id===t.id)
   if(!record)continue
   const circuit=saved.find(x=>x.question_type==='logic_circuit'&&(x.variant??'1')===(record.variant??'1'))
   const exp=circuit?.options?.[0]||circuit?.question_text?.match(/Y\s*=\s*([^\n.]+)/)?.[1]||null
   const old=expressions.get(t.variant??'1')
   const changes=new Map()
   if(old&&exp)changes.set(old,exp)
   if(t.question_type==='truth_table')for(const [i,col] of (t.options||[]).entries()){
     const replacement=record.options?.[i]
     if(col&&col!=='Y'&&replacement&&col!==replacement)changes.set(col,replacement)
   }
   if(changes.size){
     const keys=[...changes.keys()].sort((a,b)=>b.length-a.length)
     const re=new RegExp(keys.map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'g')
     t.question_text=t.question_text.replace(re,m=>changes.get(m))
   }
   Object.assign(t,{logic_expression:exp,options:record.options||[],answer_key:record.answer_key,comment_explanation:record.comment_explanation??t.comment_explanation})
  }
 }
 if(tasks.length===6&&new Set(tasks.map(t=>t.question_type)).size===6&&tasks.every(t=>Object.hasOwn(descriptors,t.question_type))){
  for(const t of tasks){
   t.descriptor=descriptors[t.question_type].replace('{value}',String((t.max_score??1)/4))
   if(t.question_type==='multi_choice')t.check_method='partial'
   if(t.question_type==='truth_table')t.question_text=t.question_text.replace('За полностью верные столбцы S1, S2, S3 — по 0,5 балла; за Y — 1,5 балла.','Баллы за столбцы начисляются пропорционально числу верных ячеек: S1, S2, S3 — до 0,5 балла; Y — до 1,5 балла.')
  }
 }
 return tasks
}
function safeTasks(tasks,a){
 const list=forVariant(tasks,a.variant)
 if(a.shuffle_questions)orderRandom(a.id+'_questions').shuffle(list)
 return list.map((t,i)=>{
  const kind=t.question_type||'single_choice',key=t.answer_key,seed=a.id+'_'+t.id
  let options=[...(t.options||[])],left=[],right=[],categories=[...(t.categories||[])]
  if(kind==='ordering'&&!options.length&&Array.isArray(key))options=orderRandom(seed).shuffle([...key])
  if(kind==='matching'&&key){
   left=Object.keys(key);right=orderRandom(seed).shuffle([...new Set(Object.values(key))])
  }
  if(kind==='group_classification'&&!options.length&&key)options=Object.keys(key)
  if(kind==='true_false'&&!options.length)options=['Верно','Неверно']
  if(a.shuffle_options){
   if(['single_choice','multi_choice','dropdown','ordering','true_false'].includes(kind))orderRandom(seed+'_options').shuffle(options)
   if(kind==='group_classification')orderRandom(seed+'_options').shuffle(categories)
  }
  return {id:t.id,order_index:i+1,question_text:t.question_text,question_type:kind,logic_expression:t.logic_expression??null,
   options,max_score:t.max_score??1,descriptor:t.descriptor||'',image_url:t.image_url??null,image_size:t.image_size||'100%',
   image_align:t.image_align||'center',categories,match_items_left:left,match_items_right:right,variant:String(t.variant||'1')}
 })
}

return {forVariant,personalized,safeTasks}})()
const mattempt=(()=>{

const {grade,cents}=mgrade
const {personalized,forVariant,safeTasks}=mtasks
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
const fail=(status,detail)=>reply({detail},status)
const parse=x=>{try{return JSON.parse(x)}catch{return x}}
const done=a=>['submitted','time_expired'].includes(a.status)
const total=tasks=>cents(tasks.reduce((s,t)=>s+Number(t.max_score??1),0))
function seconds(a){
 const ms=x=>Date.parse(/[zZ]|[+-]\d\d:\d\d$/.test(x)?x:x+'Z')
 return Math.max(0,Math.floor(((a.submitted_at?ms(a.submitted_at):Date.now())-ms(a.started_at))/1000))||0
}
async function answers(db,id){
 const {results}=await db.prepare('SELECT task_id,answer_json,version,final_score,manual_score,teacher_comment,is_graded FROM student_answers WHERE attempt_id=?').bind(id).all()
 return new Map(results.map(r=>[r.task_id,r]))
}
function summary(a,tasks,rows){
 let completed_count=0,score=0
 for(const t of tasks){
  const r=rows.get(t.id)
  if(!r)continue
  if(r.answer_json&&!['""','null','[]','{}'].includes(r.answer_json))completed_count++
  score+=Number(r.final_score??0)
 }
 return {completed_count,total_tasks:tasks.length,max_score:total(tasks),total_score:cents(score),time_spent_seconds:seconds(a)}
}
async function attemptView(db,a,iso){
 const data={server_now:iso,attempt_id:a.id,launch_id:a.launch_id,student_name:a.student_name,student_class:a.student_class,
  variant:a.variant||'1',status:a.status,launch_status:a.launch_status,server_deadline:a.server_deadline,
  extra_time_minutes:a.extra_time_minutes,duration_minutes:a.duration_minutes,confirmation_code:a.confirmation_code,
  show_all_at_once:!!a.show_all_at_once,allow_back_nav:!!a.allow_back_nav,tasks:[],answers:{}}
 if(a.launch_status!=='active'&&!done(a)&&a.status!=='blocked'){
  data.status=a.status==='waiting_approval'?a.status:'in_waiting'
  return reply(data)
 }
 if(['waiting_approval','blocked'].includes(a.status))return reply(data)
 if(a.status==='in_waiting')data.status='approved'
 const full=await personalized(db,a.id,a.snapshot_tasks_json,!done(a))
 const tasks=safeTasks(full,a),rows=await answers(db,a.id)
 const entries=tasks.filter(t=>rows.has(t.id)).map(t=>{const row=rows.get(t.id);return [t.id,{answer:parse(row.answer_json),version:row.version}]})
 const bg_color_v1=a.bg_color_v1||'#fce8e6',bg_color_v2=a.bg_color_v2||'#e6f4ea'
 return reply({...data,...summary(a,tasks,rows),tasks,answers:Object.fromEntries(entries),bg_color_v1,bg_color_v2,bg_color:a.variant==='2'?bg_color_v2:bg_color_v1})
}
async function results(db,a){
 if(!done(a))return fail(403,'Результаты доступны только после сдачи работы')
 const enabled=k=>!!(a.publish_results_override??a[k])
 const publish_scores=enabled('publish_scores'),publish_answers=enabled('publish_answers'),publish_comments=enabled('publish_comments')
 const base={confirmation_code:a.confirmation_code,submitted_at:a.submitted_at}
 if(!publish_scores&&!publish_answers&&!publish_comments)return reply({...base,published:false,message:'Учитель ещё не опубликовал результаты данной работы. Ожидайте публикации.'})
 const full=await personalized(db,a.id,a.snapshot_tasks_json)
 const chosen=forVariant(full,a.variant),list=chosen.length?chosen:full,rows=await answers(db,a.id)
 let score=0
 const tasks=list.map((t,i)=>{
  const r=rows.get(t.id)
  const entry={order_index:i+1,question_text:t.question_text,question_type:t.question_type,max_score:t.max_score??1,student_answer:parse(r?.answer_json??null)}
  if(publish_scores){entry.score=r?.final_score??null;entry.is_graded=!!r?.is_graded;score+=entry.score??0}
  if(publish_answers&&t.question_type!=='python_code'){
   entry.correct_answer=typeof t.answer_key==='string'?parse(t.answer_key):t.answer_key
   entry.explanation=t.comment_explanation??null
  }
  if(publish_comments)entry.teacher_comment=r?.teacher_comment??null
  return entry
 })
 const max_total=total(list)
 return reply({...base,published:true,publish_scores,publish_answers,publish_comments,total_score:publish_scores?score:null,
  max_total,percent:publish_scores?(max_total?Math.round(score/max_total*1000)/10:0):null,tasks})
}
async function submit(db,a,token,body,iso,deadline,notify,closing=false){
 if(!body||typeof body!=='object'||Array.isArray(body))return fail(422,'Invalid input')
 if(!done(a)&&a.status!=='in_progress')return fail(403,'Данная попытка не может быть сдана')
 if(!done(a)&&body.auto_expired&&!(Date.now()>deadline))return reply({status:'in_progress',server_now:iso,server_deadline:a.server_deadline})
 if(!closing&&!done(a)&&Date.now()>deadline+10000)return fail(403,'Время на выполнение работы истекло')
 const full=await personalized(db,a.id,a.snapshot_tasks_json)
 const tasks=forVariant(full,a.variant)
 const receipt=async current=>reply({ok:true,status:'submitted',submitted_at:current.submitted_at,confirmation_code:current.confirmation_code,
  ...summary(current,tasks,await answers(db,current.id))})
 if(done(a))return receipt(a)
 const sent=body.answers??{}
 if(!tasks.length||Object.keys(sent).some(k=>!tasks.some(t=>String(t.id)===k)))return fail(400,'Задание не принадлежит варианту этой попытки')
 const rows=await answers(db,a.id)
 const confirmation='BAG-'+iso.slice(0,4)+'-'+randomBytes(3).toString('hex').toUpperCase()
 const q=(sql,...params)=>db.prepare(sql).bind(...params)
 // Claim once only if all versions and the attempt state are unchanged.
 const versions=JSON.stringify([...rows.values()].map(r=>[r.task_id,r.version]))
 const ops=[q(`UPDATE student_attempts SET status='submitted',submitted_at=?,confirmation_code=?
 WHERE id=? AND attempt_token=? AND status='in_progress' AND server_deadline IS ? AND variant IS ?
 AND (?=1 OR server_deadline IS NULL OR julianday('now')<=julianday(server_deadline)+10.0/86400)
 AND (SELECT count(*) FROM student_answers WHERE attempt_id=?)=?
 AND NOT EXISTS(SELECT 1 FROM json_each(?) j LEFT JOIN student_answers s ON s.attempt_id=? AND s.task_id=json_extract(j.value,'$[0]')
 WHERE s.version IS NOT json_extract(j.value,'$[1]')) RETURNING id`,iso,confirmation,a.id,token,a.server_deadline,a.variant,+closing,a.id,rows.size,versions,a.id)]
 for(const t of tasks){
  const prior=rows.get(t.id),provided=Object.hasOwn(sent,t.id),value=sent[t.id]
  const wrapped=value&&typeof value==='object'&&Object.hasOwn(value,'answer')
  const raw=provided?JSON.stringify(wrapped?value.answer:value):prior?.answer_json??null
  const version=prior?prior.version+Number(provided):wrapped&&Number.isSafeInteger(value.version)?value.version:1
  const method=a.quarter===2&&['multi_choice','ordering'].includes(t.question_type)?'partial':t.check_method
  const [points,graded]=grade(t.question_type||'single_choice',parse(raw),t.answer_key,t.max_score??1,method,t.tolerance)
  ops.push(q(`INSERT INTO student_answers(id,attempt_id,task_id,answer_json,version,auto_score,final_score,is_graded,updated_at)
    SELECT ?,id,?,?,?,?,?,?,? FROM student_attempts WHERE id=? AND confirmation_code=? AND submitted_at=?
    ON CONFLICT(attempt_id,task_id) DO UPDATE SET answer_json=excluded.answer_json,version=excluded.version,
    auto_score=excluded.auto_score,final_score=coalesce(student_answers.manual_score,excluded.final_score),
    is_graded=excluded.is_graded,updated_at=excluded.updated_at`,randomUUID(),t.id,raw,version,points,graded?points:null,Number(graded),iso,a.id,confirmation,iso))
 }
 const out=await db.batch(ops)
 const current=await q('SELECT id,status,started_at,submitted_at,confirmation_code FROM student_attempts WHERE id=? AND attempt_token=?',a.id,token).first()
 if(!current||!done(current))return fail(409,'Ответы или состояние попытки изменились. Обновите страницу.')
 const result=await receipt(current)
 if(out[0].results.length){
  const {total_score}=await result.clone().json()
  await notify(a.launch_id,'student_submitted',{attempt_id:a.id,student_name:a.student_name,student_class:a.student_class,status:'submitted',confirmation_code:confirmation,total_score})
 }
 return result
}

return {attemptView,results,submit}})()
const mjoin=(()=>{

const norm=x=>String(x||'').normalize('NFKC').toLowerCase().trim().replace(/\s+/gu,' ')
const clean=x=>x&&x.trim().length<=128&&/^[a-zA-Z0-9_.~-]+$/.test(x.trim())?x.trim():null
const waiting=['in_waiting','approved','waiting_approval']
const fail=(status,detail)=>Response.json({detail},{status,headers:{'Cache-Control':'no-store'}})
function allowed(value,list){
 const s=value.toUpperCase(),p=s.split(/\s+/)
 return !list.length||list.some(v=>{
  const a=v.trim().toUpperCase(),q=a.split(/\s+/)
  return a&&(s===a||s.startsWith(a+' ')||p[0]===q[0]&&(p.length===1||q.length===1||p.at(-1)===q.at(-1)))
 })
}
function recent(r){
 return [r.created_at,r.started_at,r.submitted_at].some(x=>{
  if(!x)return false
  const when=Date.parse(/[zZ]|[+-]\d\d:\d\d$/.test(x)?x:x+'Z')
  return !Number.isFinite(when)||Date.now()-when<600000
 })
}
function reusable(r,cl){
 return ['submitted','time_expired'].includes(r.status)&&((cl&&r.student_class&&norm(r.student_class)!==cl)||!recent(r))
}
function send(r,device,launch){
 const headers=new Headers({'Cache-Control':'no-store'})
 for(const [name,value,path] of [['bagalau_student_token',r.attempt_token,'/'],['bagalau_join_guard',r.attempt_token,'/api/student/join/'+encodeURIComponent(launch)],['bagalau_device_id',device,'/']]){
  headers.append('Set-Cookie',name+'='+value+'; Path='+path+'; HttpOnly; Secure; SameSite=Lax')
 }
 const {attempt_token,status,student_name,student_class,variant}=r
 return Response.json({attempt_id:r.id,attempt_token,status,student_name,student_class,variant,device_token:device},{headers})
}
async function join(req,db,id,notify){
 const p=await req.json().catch(()=>null)
 if(typeof p?.student_name!=='string'||typeof p.student_class!=='string')return fail(422,'Invalid input')
 const name=p.student_name.trim(),cl=p.student_class.trim()
 if(!name||!cl)return fail(400,'Укажите фамилию, имя и класс')
 const cookies=new Map((req.headers.get('cookie')||'').split(/;\s*/).map(pair=>pair.split('=')))
 const devices=new Set([clean(cookies.get('bagalau_device_id')),clean(req.headers.get('X-Device-Token'))].filter(Boolean))
 const device=[...devices][0]||randomBytes(24).toString('base64url')
 devices.add(device)
 const tokens=new Set([cookies.get('bagalau_student_token'),cookies.get('bagalau_join_guard'),req.headers.get('X-Attempt-Token')].filter(Boolean))
 const same=r=>norm(r.student_name)===norm(name)&&norm(r.student_class)===norm(cl)
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 for(let retry=0;retry<4;retry++){
  const l=await q('SELECT status,manual_approval,snapshot_tasks_json,allowed_classes_json FROM launches WHERE id=?',id).first()
  if(!l)return fail(404,'Работа не найдена')
  if(!allowed(cl,JSON.parse(l.allowed_classes_json)))return fail(400,"Класс '"+cl+"' не входит в список разрешённых для данной работы")
  const closed={draft:'Работа ещё находится в режиме подготовки учителя',closed_entry:'Вход на работу уже закрыт учителем',finished:'Проведение работы уже завершено'}
  if(!['active','waiting'].includes(l.status))return fail(403,closed[l.status]||'Вход закрыт')
  const tasks=JSON.parse(l.snapshot_tasks_json)
  const has=v=>tasks.some(t=>[v,'1,2','all'].includes(String(t.variant||'1')))
  let v=String(p.variant)==='2'?'2':'1'
  if(!has(v)&&has(v==='1'?'2':'1'))v=v==='1'?'2':'1'
  const rows=(await q(`SELECT rowid AS seq,id,attempt_token,student_name,student_class,status,device_token,variant,
  allow_extra_attempt,created_at,started_at,submitted_at FROM student_attempts WHERE launch_id=? AND status!='removed'
  ORDER BY created_at DESC,rowid DESC`,id).all()).results
  const old=rows.find(r=>tokens.has(r.attempt_token)||same(r))
  const extra=old&&same(old)&&old.allow_extra_attempt===1
  if(old&&same(old)&&!extra&&tokens.has(old.attempt_token)){
   if(v!==old.variant){
    if(!waiting.includes(old.status)&&!(old.variant==='2'&&!has('2')))return fail(409,'Вариант уже закреплён за вашей попыткой. Для смены варианта удалите текущую попытку учителем.')
    const changed=await q('UPDATE student_attempts SET variant=? WHERE id=? AND attempt_token=? AND status=? RETURNING id',v,old.id,old.attempt_token,old.status).first()
    if(!changed)continue
   }
   return send({...old,variant:v},device,id)
  }
  // No token is ever returned solely on the strength of a matching name.
  if(old&&same(old)&&!extra&&old.status==='waiting_approval'&&devices.has(old.device_token))return fail(409,'Ожидайте подтверждения учителя')
  let grant
  if(!old){
   const list=(await q("SELECT id,details_json FROM audit_logs WHERE launch_id=? AND action='student_retake_allowed' ORDER BY created_at DESC",id).all()).results
   grant=list.find(r=>{const k=JSON.parse(r.details_json).identity;return k?.[0]===norm(name)&&k?.[1]===norm(cl)})
  }
  const duplicate=Number(!extra&&!grant&&((old&&(same(old)||!reusable(old,norm(cl))))||rows.some(r=>devices.has(r.device_token)&&
   (waiting.includes(r.status)||r.status==='in_progress'||(!reusable(r,norm(cl))&&recent(r)))))||0)
  const status=l.manual_approval||duplicate?'waiting_approval':l.status==='active'?'approved':'in_waiting'
  const attempt=randomUUID(),token=randomBytes(32).toString('base64url'),now=new Date().toISOString()
  const seq=rows.reduce((n,r)=>Math.max(n,r.seq),0)
  const condition=extra?' AND EXISTS(SELECT 1 FROM student_attempts WHERE id=? AND allow_extra_attempt=1)':grant?" AND EXISTS(SELECT 1 FROM audit_logs WHERE id=? AND action='student_retake_allowed')":''
  const insert=q(`INSERT INTO student_attempts(id,launch_id,student_name,student_class,variant,attempt_token,status,user_agent,is_duplicate_flag,device_name,device_token,last_heartbeat,created_at)
   SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM launches WHERE id=? AND status=? AND manual_approval IS ?)
   AND NOT EXISTS(SELECT 1 FROM student_attempts WHERE launch_id=? AND rowid>? AND status!='removed'
    AND (device_token IN (?,?) OR (student_name=? AND student_class=?)))${condition} RETURNING id`,
   attempt,id,name,cl,v,token,status,req.headers.get('User-Agent')||'',duplicate,'',device,now,now,id,l.status,l.manual_approval,id,seq,
   device,[...devices].at(-1),name,cl,...(extra?[old.id]:grant?[grant.id]:[]))
  const ops=[insert]
  if(extra)ops.push(q('UPDATE student_attempts SET allow_extra_attempt=0 WHERE id=? AND EXISTS(SELECT 1 FROM student_attempts WHERE id=?)',old.id,attempt))
  if(grant)ops.push(q("UPDATE audit_logs SET action='student_retake_used' WHERE id=? AND EXISTS(SELECT 1 FROM student_attempts WHERE id=?)",grant.id,attempt))
  if(!(await db.batch(ops))[0].results.length)continue
  await notify(id,'student_joined',{attempt_id:attempt,student_name:name,student_class:cl,variant:v,status,is_duplicate:duplicate})
  return send({id:attempt,attempt_token:token,status,student_name:name,student_class:cl,variant:v},device,id)
 }
 return fail(409,'Обновите страницу и повторите вход')
}

return {join}})()
const mstudent=(()=>{
const {attemptView,results,submit}=mattempt
const {join}=mjoin
// Private staging handlers. The legacy content hash is only a change detector.

const {cents}=mgrade
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const fail=(n,detail)=>reply({detail},n)
const variant=(task,v)=>[v,'all','1,2'].includes(String(task.variant||'1'))
const sum=tasks=>cents(tasks.reduce((a,t)=>a+Number(t.max_score??1),0))
const instant=s=>s?Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(s)?s:s+'Z'):NaN
const colors=l=>({bg_color_v1:l.bg_color_v1||'#fce8e6',bg_color_v2:l.bg_color_v2||'#e6f4ea'})
async function check(db,id){
 const row=await db.prepare(`SELECT l.id,l.title,l.status,l.allowed_classes_json,l.duration_minutes,l.timezone,
 l.scheduled_start,l.scheduled_end,l.manual_approval,l.bg_color,l.bg_color_v1,l.bg_color_v2,l.snapshot_tasks_json,
 t.subject,t.grade_level,t.exam_type,t.instructions,t.class_letters_json
 FROM launches l JOIN tests t ON l.test_id=t.id WHERE l.id=?`).bind(id).first()
 if(!row)return fail(404,'Работа не найдена. Проверьте адрес ссылки.')
 const {snapshot_tasks_json,allowed_classes_json,...info}=row
 const tasks=JSON.parse(snapshot_tasks_json||'[]')
 for(const v of ['1','2']){
  const selected=tasks.filter(t=>variant(t,v))
  info['task_count_v'+v]=selected.length
  info['max_score_v'+v]=sum(selected)
  info['has_v'+v]=!!selected.length
 }
 return reply({...info,...colors(row),allowed_classes:JSON.parse(allowed_classes_json),class_letters:JSON.parse(row.class_letters_json||'[]'),
  task_count:tasks.length,total_max_score:sum(tasks),has_distinct_variants:info.has_v1&&info.has_v2})
}
async function student(request,db,notify=async()=>{},rooms){
 const url=new URL(request.url)
 const launch=/^\/api\/student\/check\/([^/]+)$/.exec(url.pathname)
 if(launch&&request.method==='GET')return check(db,launch[1])
 const entry=/^\/api\/student\/join\/([^/]+)$/.exec(url.pathname)
 if(entry&&request.method==='POST')return join(request,db,entry[1],notify)
 const action=/^\/api\/student\/(python\/run|stream|save|batch_save|heartbeat|tab-event|start|change-variant|attempt|submit|results)$/.exec(url.pathname)?.[1]
 if(!action)return fail(404,'Not Found')
 if(request.method!==(['stream','attempt','results'].includes(action)?'GET':'POST'))return fail(405,'Method Not Allowed')
 const token=request.headers.get('X-Attempt-Token')||request.headers.get('Cookie')?.match(/(?:^|;\s*)bagalau_student_token=([^;]+)/)?.[1]||url.searchParams.get('token')
 if(!token)return fail(401,'Сессия ученика не найдена. Пожалуйста, войдите в работу снова.')
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 if(action==='heartbeat'){
  const now=Date.now(),iso=new Date(now).toISOString().replace('Z','000+00:00')
  // A teacher can change admission or timing while the client is reconnecting.
  // Update presence and read the current view in one D1 transaction.
  const [,view]=await db.batch([
   q(`UPDATE student_attempts SET last_heartbeat=? WHERE attempt_token=? AND status!='removed'
      AND (last_heartbeat IS NULL OR julianday(last_heartbeat) IS NULL OR julianday(last_heartbeat)<julianday(?))`,iso,token,iso),
   q(`SELECT s.status,s.server_deadline,s.variant,l.status AS launch_status,l.duration_minutes,
      l.bg_color_v1,l.bg_color_v2,l.snapshot_tasks_json FROM student_attempts s JOIN launches l ON l.id=s.launch_id
      WHERE s.attempt_token=? AND s.status!='removed'`,token)
  ])
  const a=view.results[0]
  if(!a)return fail(401,'Сессия недействительна')
  const deadline=instant(a.server_deadline)
  const {bg_color_v1,bg_color_v2}=colors(a)
  const content_hash=createHash('md5').update([a.snapshot_tasks_json,a.duration_minutes,bg_color_v1,bg_color_v2].join(':')).digest('hex').slice(0,12)
  return reply({status:a.status,launch_status:a.launch_status,server_now:iso,server_deadline:a.server_deadline,
   remaining_seconds:Number.isFinite(deadline)?Math.max(0,Math.floor((deadline-now)/1000)):null,
   duration_minutes:a.duration_minutes,bg_color_v1,bg_color_v2,bg_color:a.variant==='2'?bg_color_v2:bg_color_v1,content_hash})
 }
 const a=await q(`SELECT s.id,s.student_name,s.student_class,s.started_at,s.submitted_at,s.confirmation_code,s.publish_results_override,s.launch_id,s.variant,s.status,s.server_deadline,s.extra_time_minutes,l.status AS launch_status,
 l.duration_minutes,l.allow_back_nav,l.show_all_at_once,l.publish_scores,l.publish_answers,l.publish_comments,l.shuffle_options,l.shuffle_questions,(SELECT quarter FROM tests WHERE id=l.test_id) AS quarter,l.bg_color_v1,l.bg_color_v2,l.snapshot_tasks_json FROM student_attempts s JOIN launches l ON l.id=s.launch_id
 WHERE s.attempt_token=? AND s.status!='removed'`,token).first()
 if(!a)return fail(401,'Сессия недействительна')
 const now=Date.now(),iso=new Date(now).toISOString().replace('Z','000+00:00'),deadline=instant(a.server_deadline)
 if(action==='stream')return rooms?rooms(a.launch_id).subscribe(a.id,{status:a.status,launch_status:a.launch_status,server_deadline:a.server_deadline},request.signal):fail(503,'Stream unavailable')
 if(action==='attempt')return attemptView(db,a,iso)
 if(action==='results')return results(db,a)
 if(action==='submit')return submit(db,a,token,await request.json().catch(()=>null),iso,deadline,notify)
 if(action==='start'){
  if(a.status==='in_progress')return reply({ok:true,status:'in_progress'})
  if(!['approved','in_waiting'].includes(a.status))return fail(403,'Вы пока не можете начать работу. Дождитесь разрешения учителя.')
  if(a.launch_status!=='active')return fail(403,'Учитель ещё не активировал проведение работы')
  const minutes=(a.duration_minutes||0)+(a.extra_time_minutes||0)
  const end=minutes>0?new Date(now+minutes*60000).toISOString():null
  const row=await q(`UPDATE student_attempts SET status='in_progress',started_at=?,server_deadline=?
    WHERE id=? AND attempt_token=? AND status IN ('approved','in_waiting') AND extra_time_minutes IS ?
    AND EXISTS(SELECT 1 FROM launches WHERE id=? AND status='active' AND duration_minutes IS ?) RETURNING started_at,server_deadline`,
    iso,end,a.id,token,a.extra_time_minutes,a.launch_id,a.duration_minutes).first()
  if(!row){
   const current=await q('SELECT status FROM student_attempts WHERE id=? AND attempt_token=?',a.id,token).first()
   if(current?.status==='in_progress')return reply({ok:true,status:'in_progress'})
   return fail(409,'Статус изменился')
  }
  await notify(a.launch_id,'student_started',{attempt_id:a.id,status:'in_progress'})
  return reply({ok:true,status:'in_progress',...row})
 }
 const body=await request.json().catch(()=>null)
 if(action==='python/run'){
  if(a.status!=='in_progress'||now>deadline)return fail(403,'Запуск доступен только во время выполнения работы')
  if(typeof body?.answer!=='string'||[...body.answer].length>12000)return fail(400,'Проверьте длину кода')
  const found=JSON.parse(a.snapshot_tasks_json).some(t=>t.id===body.task_id&&variant(t,a.variant||'1')&&t.question_type==='python_code')
  return found?reply({ok:true,engine:'python-studio'}):fail(404,'Задание не найдено')
 }
 if(action==='change-variant'){
  if(!body)return fail(422,'Invalid input')
  const v=String(body.variant)==='2'?'2':'1'
  const row=await q("UPDATE student_attempts SET variant=? WHERE id=? AND attempt_token=? AND status IN ('in_waiting','approved','waiting_approval') RETURNING variant",v,a.id,token).first()
  return row?reply({ok:true,variant:v}):fail(400,'Нельзя сменить вариант после начала выполнения работы')
 }
 if(action==='tab-event'){
  if(typeof body?.event!=='string')return fail(422,'Invalid input')
  const away=Number(body.event==='away')
  const event=await q(`UPDATE student_attempts SET last_heartbeat=?,is_away=?,tab_switches_count=COALESCE(tab_switches_count,0)+?
   WHERE id=? AND attempt_token=? AND status IN ('in_progress','approved','in_waiting') RETURNING tab_switches_count`,iso,away,away,a.id,token).first()
  if(!event)return reply({ok:true})
  const data={...event,is_away:!!away}
  await notify(a.launch_id,'student_tab_switch',{attempt_id:a.id,student_name:a.student_name,event:body.event,...data})
  return reply({ok:true,...data})
 }
 const batch=action==='batch_save'
 if(a.status!=='in_progress')return fail(403,batch?'Попытка не активна':'Сохранение невозможно: попытка не активна')
 if(now>deadline+10000)return fail(403,'Время на выполнение работы истекло')
 const items=batch?body?.answers:[body]
 if(!Array.isArray(items)||items.some(x=>typeof x?.task_id!=='string'||!Number.isSafeInteger(x.version)||!Object.hasOwn(x,'answer')))return fail(422,'Invalid input')
 const allowed=new Set(JSON.parse(a.snapshot_tasks_json).filter(t=>variant(t,a.variant||'1')).map(t=>String(t.id)))
 if(items.some(x=>!allowed.has(x.task_id)))return fail(400,'Задание не принадлежит варианту этой попытки')
 const stamp=iso.slice(0,-6)
 // Conditional UPSERT and version reads share a transaction. Never overwrite a newer answer.
 const guard="id=? AND attempt_token=? AND status='in_progress' AND variant IS ? AND server_deadline IS ? AND (server_deadline IS NULL OR julianday(server_deadline) IS NULL OR julianday('now')<=julianday(server_deadline)+10.0/86400)"
 const params=[a.id,token,a.variant,a.server_deadline]
 const writes=items.map(x=>q(`INSERT INTO student_answers(id,attempt_id,task_id,answer_json,version,updated_at)
  SELECT ?,id,?,?,1,? FROM student_attempts WHERE ${guard}
  ON CONFLICT(attempt_id,task_id) DO UPDATE SET answer_json=excluded.answer_json,updated_at=excluded.updated_at,version=student_answers.version+1
  WHERE student_answers.version<=? RETURNING version`,randomUUID(),x.task_id,JSON.stringify(x.answer),stamp,...params,x.version))
 const out=await db.batch([...writes,
  q('SELECT task_id,version FROM student_answers WHERE attempt_id=?',a.id),
  q('UPDATE student_attempts SET last_saved_at=? WHERE '+guard+(batch?'':' AND (SELECT updated_at FROM student_answers WHERE attempt_id=student_attempts.id AND task_id=?)=?')+' RETURNING id',stamp,...params,...(batch?[]:[items[0].task_id,stamp])),
  q('SELECT id FROM student_attempts WHERE '+guard,...params)])
 if(!out.at(-1).results.length)return fail(403,'Попытка уже завершена')
 const versions=new Map(out.at(-3).results.map(x=>[x.task_id,x.version]))
 if(batch)return reply({ok:true,saved_versions:Object.fromEntries(items.map(x=>[x.task_id,versions.get(x.task_id)]))})
 if(!out[0].results.length)return reply({ok:false,conflict:true,server_version:versions.get(items[0].task_id)})
 return reply({ok:true,version:out[0].results[0].version,saved_at:stamp})
}

return {student}})()
const setup=["CREATE TABLE IF NOT EXISTS teachers ( id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, full_name TEXT NOT NULL, created_at TEXT NOT NULL )", "CREATE TABLE IF NOT EXISTS tests ( id TEXT PRIMARY KEY, teacher_id TEXT NOT NULL, title TEXT NOT NULL, exam_type TEXT NOT NULL, subject TEXT NOT NULL, grade_level TEXT NOT NULL, quarter INTEGER NOT NULL, section TEXT, instructions TEXT, learning_objectives TEXT, assessment_criteria TEXT, is_archived INTEGER DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, class_letters_json TEXT, variant TEXT DEFAULT '1', bg_color TEXT DEFAULT '#f8fafc', bg_color_v1 TEXT DEFAULT '#fce8e6', bg_color_v2 TEXT DEFAULT '#e6f4ea', has_variants INTEGER DEFAULT 1, shuffle_options INTEGER DEFAULT 0, duration_minutes INTEGER DEFAULT 45, FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE )", "CREATE TABLE IF NOT EXISTS tasks ( id TEXT PRIMARY KEY, test_id TEXT NOT NULL, order_index INTEGER NOT NULL, question_text TEXT NOT NULL, question_type TEXT NOT NULL, options_json TEXT, max_score REAL NOT NULL DEFAULT 1.0, descriptor TEXT, check_method TEXT DEFAULT 'exact', tolerance REAL DEFAULT 0.0, answer_key_json TEXT, comment_explanation TEXT, image_url TEXT, created_at TEXT NOT NULL, image_size TEXT DEFAULT '100%', image_align TEXT DEFAULT 'center', categories_json TEXT, variant TEXT DEFAULT '1', FOREIGN KEY (test_id) REFERENCES tests(id) ON DELETE CASCADE )", "CREATE TABLE IF NOT EXISTS launches ( id TEXT PRIMARY KEY, test_id TEXT NOT NULL, teacher_id TEXT NOT NULL, title TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', allowed_classes_json TEXT NOT NULL, manual_approval INTEGER DEFAULT 0, duration_minutes INTEGER DEFAULT 45, scheduled_start TEXT, scheduled_end TEXT, timezone TEXT DEFAULT 'Asia/Qyzylorda', shuffle_questions INTEGER DEFAULT 0, shuffle_options INTEGER DEFAULT 0, allow_back_nav INTEGER DEFAULT 1, show_all_at_once INTEGER DEFAULT 1, publish_scores INTEGER DEFAULT 0, publish_answers INTEGER DEFAULT 0, publish_comments INTEGER DEFAULT 0, snapshot_tasks_json TEXT NOT NULL, created_at TEXT NOT NULL, started_at TEXT, finished_at TEXT, bg_color TEXT DEFAULT '#f8fafc', bg_color_v1 TEXT DEFAULT '#fce8e6', bg_color_v2 TEXT DEFAULT '#e6f4ea', is_archived INTEGER DEFAULT 0, FOREIGN KEY (test_id) REFERENCES tests(id), FOREIGN KEY (teacher_id) REFERENCES teachers(id) )", "CREATE TABLE IF NOT EXISTS student_attempts ( id TEXT PRIMARY KEY, launch_id TEXT NOT NULL, student_name TEXT NOT NULL, student_class TEXT NOT NULL, attempt_token TEXT UNIQUE NOT NULL, status TEXT NOT NULL DEFAULT 'in_waiting', started_at TEXT, submitted_at TEXT, server_deadline TEXT, extra_time_minutes INTEGER DEFAULT 0, allow_extra_attempt INTEGER DEFAULT 0, ip_address TEXT, user_agent TEXT, is_duplicate_flag INTEGER DEFAULT 0, last_heartbeat TEXT, last_saved_at TEXT, confirmation_code TEXT, created_at TEXT NOT NULL, device_name TEXT, variant TEXT DEFAULT '1', publish_results_override INTEGER DEFAULT NULL, hidden_from_live INTEGER DEFAULT 0, tab_switches_count INTEGER DEFAULT 0, is_away INTEGER DEFAULT 0, device_token TEXT, FOREIGN KEY (launch_id) REFERENCES launches(id) ON DELETE CASCADE )", "CREATE TABLE IF NOT EXISTS student_answers ( id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL, task_id TEXT NOT NULL, answer_json TEXT, version INTEGER DEFAULT 1, auto_score REAL, manual_score REAL, final_score REAL, teacher_comment TEXT, is_graded INTEGER DEFAULT 0, updated_at TEXT NOT NULL, FOREIGN KEY (attempt_id) REFERENCES student_attempts(id) ON DELETE CASCADE, UNIQUE(attempt_id, task_id) )", "CREATE TABLE IF NOT EXISTS legacy_unlinked_answers( id TEXT, attempt_id TEXT, task_id TEXT, answer_json TEXT, version INT, auto_score REAL, manual_score REAL, final_score REAL, teacher_comment TEXT, is_graded INT, updated_at TEXT )", "CREATE TABLE IF NOT EXISTS audit_logs ( id TEXT PRIMARY KEY, launch_id TEXT, action TEXT NOT NULL, details_json TEXT, created_at TEXT NOT NULL )", "CREATE TABLE IF NOT EXISTS class_rosters ( id TEXT PRIMARY KEY, teacher_id TEXT NOT NULL, class_name TEXT NOT NULL, student_name TEXT NOT NULL, created_at TEXT NOT NULL, FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE )", "CREATE TABLE IF NOT EXISTS launches_registry ( launch_id TEXT PRIMARY KEY, db_path TEXT NOT NULL, teacher_id TEXT, created_at TEXT NOT NULL )", "CREATE TABLE IF NOT EXISTS assessment_material_backups (id TEXT PRIMARY KEY, test_id TEXT NOT NULL, tasks_json TEXT NOT NULL, created_at TEXT NOT NULL)", "CREATE TABLE IF NOT EXISTS assessment_material_copies (source_test_id TEXT PRIMARY KEY, target_test_id TEXT NOT NULL, created_at TEXT NOT NULL)", "CREATE TABLE IF NOT EXISTS logic_attempt_tasks (attempt_id TEXT PRIMARY KEY, tasks_json TEXT NOT NULL)", "CREATE TABLE IF NOT EXISTS logic_material_versions (test_id TEXT PRIMARY KEY, version INTEGER NOT NULL)", "CREATE TABLE IF NOT EXISTS authored_material_imports (name TEXT NOT NULL, teacher_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (name, teacher_id))", "CREATE TABLE IF NOT EXISTS logic_score_audit ( version TEXT NOT NULL, answer_id TEXT NOT NULL, attempt_id TEXT NOT NULL, old_row_json TEXT NOT NULL, new_auto_score REAL NOT NULL, changed_at TEXT NOT NULL, PRIMARY KEY(version, answer_id))", "CREATE INDEX IF NOT EXISTS idx_tasks_test_id ON tasks(test_id)", "CREATE INDEX IF NOT EXISTS idx_launches_teacher_id ON launches(teacher_id)", "CREATE INDEX IF NOT EXISTS idx_launches_status ON launches(status)", "CREATE INDEX IF NOT EXISTS idx_attempts_launch_id ON student_attempts(launch_id)", "CREATE INDEX IF NOT EXISTS idx_attempts_token ON student_attempts(attempt_token)", "CREATE INDEX IF NOT EXISTS idx_answers_attempt_id ON student_answers(attempt_id)", "CREATE INDEX IF NOT EXISTS idx_rosters_teacher_class ON class_rosters(teacher_id, class_name)", "CREATE INDEX IF NOT EXISTS idx_attempts_status_deadline ON student_attempts(status, server_deadline)", "CREATE INDEX IF NOT EXISTS idx_tests_teacher ON tests(teacher_id, is_archived)", "CREATE INDEX IF NOT EXISTS idx_attempts_device_token ON student_attempts(launch_id, device_token)", "INSERT OR IGNORE INTO teachers VALUES('T','test','unused','Test','now')", "INSERT OR IGNORE INTO tests(id,teacher_id,title,exam_type,subject,grade_level,quarter,created_at,updated_at) VALUES('X','T','Test','exam','CS','9',2,'now','now')", "INSERT OR IGNORE INTO launches(id,test_id,teacher_id,title,status,allowed_classes_json,snapshot_tasks_json,created_at)\nVALUES('L','X','T','Test','active','[]','[{\"id\":\"a\",\"variant\":\"1\",\"answer_key\":\"PRIVATE\"},{\"id\":\"b\",\"variant\":\"all\"},{\"id\":\"c\",\"variant\":\"2\"}]','now')"]
// Never deploy this preview. Use a dedicated blank D1 only.
const html=`<button>1</button><button>30</button><button>60</button><button>90</button><button>Recover</button><pre id="log"></pre><script>
const log=document.querySelector('pre')
async function post(path,token=""){
 const r=await fetch('/'+path,{method:'POST',headers:{'X-Fixture':'loadtest','X-Attempt-Token':token}})
 if(!r.ok)throw Error(r.status+' '+(await r.text()).slice(0,110))
 return r.json()
}
for(const b of document.querySelectorAll('button'))b.onclick=async()=>{
 const buttons=document.querySelectorAll('button')
 buttons.forEach(x=>x.disabled=true)
 try{
 if(b.textContent==='Recover'){
  const before=await post('pending')
  let restored=0
  for(let i=0;i<Math.ceil(before.pending/3);i++){
   log.textContent='Recovered '+restored
   const r=await post('recover')
   restored+=r.count
   if(!r.count)break
   await new Promise(resolve=>setTimeout(resolve,500))
  }
  log.textContent=JSON.stringify({before,restored,after:await post('pending')},null,2)
  return
 }
 const id=crypto.randomUUID(),n=+b.textContent
 log.textContent='setup'
 await post('setup')
 const t=performance.now()
 log.textContent='running '+n
 const a=await Promise.allSettled(Array.from({length:n},async(_,i)=>{
 const s=performance.now()
 const suffix='/'+id+'/'+i
 const {attempt_token}=await post('join'+suffix)
 if(!attempt_token)throw Error('join')
 await post('start'+suffix,attempt_token)
 await post('save'+suffix,attempt_token)
 await post('submit'+suffix,attempt_token)
 return Math.round(performance.now()-s)
 }))
 const times=a.filter(x=>x.status==='fulfilled').map(x=>x.value).sort((x,y)=>x-y)
 log.textContent=JSON.stringify({n,ok:times.length,ms:Math.round(performance.now()-t),p50:times[Math.ceil(times.length*.5)-1],p95:times[Math.ceil(times.length*.95)-1],error:a.find(x=>x.reason)?.reason.message,db:await post('verify/'+id)},null,2)
 }catch(e){log.textContent=String(e)}finally{buttons.forEach(x=>x.disabled=false)}
}
</script>`
export default {async fetch(r,env){
 const db=env.LOADTEST,path=new URL(r.url).pathname
 if(!db||env.GENERATOR||env.CABINET)return new Response('Isolation required',{status:403})
 if(path==='/')return new Response(html,{headers:{'Content-Type':'text/html'}})
 if(r.method!=='POST'||r.headers.get('X-Fixture')!=='loadtest')return new Response(null,{status:403})
 try{
 if(path==='/setup'){
 await db.batch(setup.map(x=>db.prepare(x)))
 return Response.json(true)
 }
 if(path==='/recover'||path==='/pending'){
  const where=` FROM student_attempts a JOIN student_answers b ON a.id=b.attempt_id AND b.task_id='a'
    WHERE a.launch_id='L' AND a.student_name LIKE 'Demo %' AND b.answer_json='"PRIVATE"'`
  if(path==='/pending')return Response.json(await db.prepare(`SELECT count(*) correct,sum(a.status='in_progress') pending,count(distinct a.confirmation_code) receipts,count(a.ip_address) ips`+where).first())
  const {results}=await db.prepare('SELECT a.*'+where+" AND a.status='in_progress' LIMIT 3").all()
  const launch=await db.prepare("SELECT snapshot_tasks_json FROM launches WHERE id='L' AND title='Test'").first()
  if(!launch)throw Error('fixture missing')
  for(const row of results){
   const result=await mattempt.submit(db,{...row,...launch},row.attempt_token,{},new Date().toISOString(),Infinity,async()=>{},true)
   if(!result.ok||(await result.json()).total_score!==1)throw Error('fixture recovery')
  }
  return Response.json({count:results.length})
 }
 const match=path.match(/^\/(join|start|save|submit|verify)\/([a-f0-9-]{36})(?:\/(\d{1,2}))?$/)
 if(!match)return new Response(null,{status:404})
 const [,mode,id,i]=match
 if(mode==='verify')return Response.json(await db.prepare(`SELECT count(distinct a.id) attempts,count(distinct a.confirmation_code) receipts,sum(case when b.task_id='a' and b.answer_json='"PRIVATE"' then 1 else 0 end) answers,count(a.ip_address) ips FROM student_attempts a LEFT JOIN student_answers b ON b.attempt_id=a.id WHERE a.student_name LIKE ? AND a.status='submitted'`).bind('Demo '+id+' %').first())
 const headers={'X-Device-Token':id+'-'+i}
 async function call(action,data){
 const res=await mstudent.student(new Request('https://fixture.invalid/api/student/'+action,{method:'POST',headers,body:JSON.stringify(data)}),db)
 if(!res.ok)throw Error(action+' '+res.status)
 return res.json()
 }
 if(mode==='join'){
  const {attempt_token}=await call('join/L',{student_name:'Demo '+id+' '+i,student_class:'9 А',variant:'1'})
  return Response.json({attempt_token})
 }
 headers['X-Attempt-Token']=r.headers.get('X-Attempt-Token')
 if(mode==='start'&&(await call('start',{})).status!=='in_progress')throw Error('start')
 if(mode==='save'&&(await call('save',{task_id:'a',answer:'PRIVATE',version:0})).version!==1)throw Error('save')
 if(mode==='submit'){
  const done=await call('submit',{answers:{a:{answer:'PRIVATE',version:1}}})
  if(done.total_score!==1||!done.confirmation_code)throw Error('validation')
 }
 return Response.json(true)
 }catch(e){return new Response(e.message,{status:500})}
}}
