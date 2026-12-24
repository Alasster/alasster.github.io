// Structural matching for the sorting rubrics. No eval, no pupil code execution.
import {defaults,builtins} from './python-defaults.mjs'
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
export function fragments(source,config){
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
