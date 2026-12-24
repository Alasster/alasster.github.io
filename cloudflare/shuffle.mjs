// Reproduce Python random.Random for presentation order only. Never use for tokens.
import {createHash} from 'node:crypto'
import {Buffer} from 'node:buffer'
export function orderRandom(seed,graph=false){
 const text=Buffer.from(seed)
 const material=graph?createHash('sha256').update(text).digest():Buffer.concat([text,createHash('sha512').update(text).digest()])
 const key=[]
 for(let i=material.length;i>0;i-=4)key.push(material.readUIntBE(Math.max(0,i-4),Math.min(4,i)))
 while(key.length>1&&key.at(-1)===0)key.pop()
 const a=new Uint32Array(624)
 a[0]=19650218
 for(let j=1;j<624;j++)a[j]=Math.imul(1812433253,a[j-1]^(a[j-1]>>>30))+j
 let i=1
 for(const pass of [0,1]){
  for(let j=0;j<(pass?623:Math.max(624,key.length));j++){
   const k=j%key.length
   a[i]=(a[i]^Math.imul(a[i-1]^(a[i-1]>>>30),pass?1566083941:1664525))+(pass?-i:key[k]+k)
   if(++i===624){a[0]=a[623];i=1}
  }
 }
 i=624;a[0]=0x80000000
 function word(){
  if(i===624){
   for(let j=0;j<624;j++){
    const x=(a[j]&0x80000000)|(a[(j+1)%624]&0x7fffffff)
    a[j]=a[(j+397)%624]^(x>>>1)^((x&1)?0x9908b0df:0)
   }
   i=0
  }
  let y=a[i++]
  y^=y>>>11;y^=(y<<7)&0x9d2c5680;y^=(y<<15)&0xefc60000
  return (y^(y>>>18))>>>0
 }
 function pick(n){
  if(!(n>0&&n<2**32))throw RangeError()
  let x
  do{x=word()>>>Math.clz32(n)}while(x>=n)
  return x
 }
 function shuffle(list){
  for(let j=list.length-1;j>0;j--){const k=pick(j+1);[list[j],list[k]]=[list[k],list[j]]}
  return list
 }
 return {pick,shuffle}
}
export function graphFor(seed){
 const {pick,shuffle}=orderRandom(seed,true)
 const directed=pick(2)===0,order=shuffle([0,1,2,3])
 const edges=[1,2,3].map(i=>[order[i],order[pick(i)]].sort())
 const remaining=[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]].filter(p=>!edges.some(e=>String(e)===String(p)))
 for(let count=1+pick(2);count>0;count--){
  const j=pick(remaining.length)
  edges.push(remaining[j]);remaining[j]=remaining.at(-1);remaining.pop()
 }
 const labels='ABCD',key=Object.fromEntries([...labels].map(c=>[c,[0,0,0,0]]))
 for(const edge of edges){
  if(directed&&pick(2)===0)edge.reverse()
  const [from,to]=edge
  key[labels[from]][to]=1
  if(!directed)key[labels[to]][from]=1
 }
 return {answer_key:key,options:[JSON.stringify({directed,edges}).replaceAll(',',', ').replaceAll(':',': ')]}
}
