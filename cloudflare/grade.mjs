import {fragments} from './fragments.mjs'
import {correctGates} from './circuit.mjs'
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
export function cents(x) {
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
export function grade(type,a,k,max,method='exact',tol=0) {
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
