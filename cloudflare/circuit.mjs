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
export function correctGates(answer,key){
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
