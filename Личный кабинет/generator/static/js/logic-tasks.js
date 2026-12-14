/* Shared controls for the student exam and the teacher's interactive preview. */
(() => {
  'use strict';
  const bindings = new Map();
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ops = {AND:'И (∧)', OR:'ИЛИ (∨)', NOT:'НЕ (¬)', XOR:'XOR (⊕)', IMP:'Импликация (→)', EQ:'Эквивалентность (↔)'};
  const positions = {A:[35,90], B:[35,300], g1:[210,90], g2:[390,90], g3:[210,300], g4:[570,200]};
  const blank = () => ({gates:Array.from({length:4},()=>({op:'',a:'',b:''})),output:''});
  const option = (value, label, selected) => `<option value="${esc(value)}" ${value === selected ? 'selected' : ''}>${esc(label)}</option>`;
  function select(items, value, attrs) {
    return `<select class="form-control" style="min-width:0;max-width:100%;padding:8px" ${attrs}>${option('','—',value)}${items.map(([v,label])=>option(v,label,value)).join('')}</select>`;
  }
  function diagram(answer) {
    let wires = '', nodes = '';
    const wire = (source, target, port=0) => {
      if (!positions[source]) return;
      const [sx,sy] = positions[source], [tx,ty] = positions[target];
      const x1=sx+(source==='A'||source==='B'?20:54), x2=tx-54, y2=ty+port;
      wires += `<path d="M${x1} ${sy} C${x1+55} ${sy} ${x2-55} ${y2} ${x2} ${y2}" fill="none" stroke="var(--accent,#536dfe)" stroke-width="2.5"/>`;
    };
    answer.gates.forEach((g,i)=>{
      const name=`g${i+1}`, [x,y]=positions[name];
      wire(g.a,name,g.op==='NOT'?0:-13);
      if(g.op!=='NOT') wire(g.b,name,13);
      nodes += `<g><rect x="${x-54}" y="${y-32}" width="108" height="64" rx="12" fill="var(--surface,#eef1f7)" stroke="#7986cb" stroke-width="2"/><text x="${x}" y="${y-46}" text-anchor="middle" fill="currentColor" font-size="15">S${i+1}</text><text x="${x}" y="${y+6}" text-anchor="middle" fill="currentColor" font-size="18">${esc(g.op?ops[g.op]:'?')}</text></g>`;
    });
    if(positions[answer.output]) {
      const [x,y]=positions[answer.output];
      wires += `<path d="M${x+54} ${y} L710 ${y} L710 200" fill="none" stroke="#536dfe" stroke-width="2.5"/>`;
    }
    return `<svg viewBox="0 0 760 380" role="img" aria-label="Построенная логическая схема" style="display:block;width:100%;min-height:190px">${wires}${nodes}<text x="15" y="96" fill="currentColor" font-size="22">A</text><text x="15" y="306" fill="currentColor" font-size="22">B</text><text x="720" y="206" fill="currentColor" font-size="22">Y</text></svg>`;
  }
  function render(task, saved, onChange, scope='exam') {
    const id = `${scope}:${task.id}`;
    const state = {task, answer:saved && typeof saved === 'object' ? structuredClone(saved) : (task.question_type==='truth_table'?{}:{gates:[],wires:[],nextId:1}), onChange, scope};
    if(task.question_type==='logic_circuit' && !Array.isArray(state.answer.gates)) state.answer={gates:[],wires:[],nextId:1};
    bindings.set(id,state);
    let html='';
    if(task.question_type==='truth_table') {
      const columns=task.options||[];
      html=`<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;text-align:center"><thead><tr>${['A','B',...columns].map(h=>`<th style="padding:10px;border-bottom:2px solid #bbc5db">${esc(h)}</th>`).join('')}</tr></thead><tbody>${['00','01','10','11'].map(row=>`<tr><td style="padding:8px">${row[0]}</td><td style="padding:8px">${row[1]}</td>${columns.map((_,i)=>`<td style="padding:6px">${select([['0','0'],['1','1']],String(state.answer[row]?.[i]??''),`data-row="${row}" data-col="${i}" aria-label="A=${row[0]}, B=${row[1]}, ${esc(columns[i])}"`)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      const expression=task.logic_expression||task.question_text.match(/Y\s*=\s*([^\n.]+)/)?.[1];
      if(expression) html=`<div class="logic-expression q2-cb-formula"><div class="q2-math-display" role="math" aria-label="${esc(expression)}">${formulaHtml(expressionAst(expression))}</div></div>`+html;
    } else if (scope !== 'key') {
      html='<div data-logic-canvas></div>';
      queueMicrotask(()=>mountLessonEditor(id));
    } else {
      html=`<p style="font-size:13px;line-height:1.5">Для каждого элемента S1–S4 выберите операцию и источники сигналов. Вход можно соединить с A, B или выходом предыдущего элемента. Для НЕ нужен один вход.</p>${diagram(state.answer)}<div style="display:grid;gap:12px">${state.answer.gates.map((g,i)=>{
        const sources=[['A','A'],['B','B'],...Array.from({length:i},(_,j)=>[`g${j+1}`,`S${j+1}`])];
        return `<fieldset style="border:1px solid #c2cadd;border-radius:12px;padding:10px;min-width:0"><legend style="padding:0 6px">S${i+1}</legend><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px"><label>Операция${select(Object.entries(ops),g.op,`data-gate="${i}" data-field="op" aria-label="Операция S${i+1}"`)}</label><label>Вход 1${select(sources,g.a,`data-gate="${i}" data-field="a" aria-label="Первый вход S${i+1}"`)}</label>${g.op==='NOT'?'':`<label>Вход 2${select(sources,g.b,`data-gate="${i}" data-field="b" aria-label="Второй вход S${i+1}"`)}</label>`}</div></fieldset>`;
      }).join('')}<label>Выход Y${select([['g1','S1'],['g2','S2'],['g3','S3'],['g4','S4']],state.answer.output,'data-field="output" aria-label="Выход Y"')}</label></div>`;
    }
    return `<div data-logic-id="${esc(id)}" data-logic-kind="${esc(task.question_type)}" style="margin:12px 0">${html}</div>`;
  }
  document.addEventListener('change',event=>{
    const control=event.target;
    if(control.tagName!=='SELECT') return;
    const host=control.closest('[data-logic-id]');
    if(!host) return;
    const state=bindings.get(host.dataset.logicId);
    if(!state) return;
    if(state.task.question_type==='truth_table') {
      const row=control.dataset.row;
      state.answer[row] ||= Array(state.task.options.length).fill('');
      state.answer[row][Number(control.dataset.col)]=control.value;
    } else if(control.dataset.field==='output') state.answer.output=control.value;
    else state.answer.gates[Number(control.dataset.gate)][control.dataset.field]=control.value;
    state.onChange(structuredClone(state.answer));
    if(state.task.question_type==='logic_circuit') host.outerHTML=render(state.task,state.answer,state.onChange,state.scope);
  });
  function normalizeGraph(answer) {
    const byId=Object.fromEntries(answer.gates.map(g=>[g.id,g]));
    const incoming=Object.fromEntries(answer.wires.map(w=>[w.to,w.from]));
    if(Object.keys(byId).length!==4||answer.gates.length!==4||Object.keys(incoming).length!==answer.wires.length) throw Error('shape');
    const gates=[],refs={},visiting=new Set();
    function visit(ref){
      if(ref==='A'||ref==='B') return ref;
      if(refs[ref]) return refs[ref];
      if(visiting.has(ref)||!byId[ref]) throw Error('cycle');
      visiting.add(ref);
      const op=byId[ref].op.toUpperCase(),a=visit(incoming[`${ref}:0`]),b=op==='NOT'?'':visit(incoming[`${ref}:1`]);
      gates.push({op,a,b});refs[ref]=`g${gates.length}`;visiting.delete(ref);return refs[ref];
    }
    const output=visit(incoming['Y:0']);
    if(gates.length!==4) throw Error('unused');
    return {gates,output};
  }
  function expressionAst(text) {
    const tokens=text.replace(/\s/g,'').match(/[AB¬∧∨⊕↔→()]/g)||[];
    let pos=0;
    const operators={'∧':['and',3],'∨':['or',2],'⊕':['xor',2],'↔':['eq',1],'→':['imp',1]};
    function parse(min=0){
      let node,token=tokens[pos++];
      if(token==='¬') node={op:'not',child:parse(4)};
      else if(token==='('){node=parse();if(tokens[pos++]!==')')throw Error('expression');}
      else if(token==='A'||token==='B')node=token;
      else throw Error('expression');
      while(operators[tokens[pos]]&&operators[tokens[pos]][1]>=min){const [op,rank]=operators[tokens[pos++]];node={op,left:node,right:parse(rank+1)};}
      return node;
    }
    const ast=parse();if(pos!==tokens.length)throw Error('expression');return ast;
  }
  function formulaHtml(node) {
    if(typeof node==='string')return esc(node);
    if(node.op==='not')return `<span class="q2-overline">${typeof node.child==='string'?formulaHtml(node.child):`(${formulaHtml(node.child)})`}</span>`;
    const operand=child=>typeof child!=='string'&&child.op!=='not'?`(${formulaHtml(child)})`:formulaHtml(child);
    if(node.op==='and')return operand(node.left)+operand(node.right);
    return `${operand(node.left)} <span class="q2-logic-sign">${({or:'+',xor:'⊕',eq:'↔',imp:'→'})[node.op]}</span> ${operand(node.right)}`;
  }
  function mountLessonEditor(id) {
    const state=bindings.get(id),host=document.querySelector(`[data-logic-id="${CSS.escape(id)}"] [data-logic-canvas]`);
    if(!host||host.dataset.ready)return;
    host.dataset.ready='true';
    let initial=structuredClone(state.answer);
    if(!initial.wires){
      initial={gates:initial.gates.filter(g=>g.op).map((g,i)=>({id:`g${i+1}`,op:g.op.toLowerCase(),x:150+(i%3)*130,y:60+Math.floor(i/3)*140})),wires:[],nextId:5,a:0,b:0,c:0,zoom:0.85};
      state.answer.gates.forEach((g,i)=>{if(!g.op)return; initial.wires.push({from:g.a,to:`g${i+1}:0`});if(g.op!=='NOT')initial.wires.push({from:g.b,to:`g${i+1}:1`});});
      if(state.answer.output)initial.wires.push({from:state.answer.output,to:'Y:0'});
    }
    const expression=state.task.logic_expression||state.task.options?.[0]||state.task.question_text.match(/Y\s*=\s*([^\n.]+)/)?.[1];
    let last=JSON.stringify(initial);
    state.editor=Q2.WIDGETS.circuitBuilder(host,{vars:2,xor:true,eq:true,shape:'rect',assessment:true,tasks:[expressionAst(expression)],initialState:initial,onChange:value=>{
      if(bindings.get(id)!==state||!host.isConnected)return;
      const serialized=JSON.stringify(value);
      if(last===serialized)return;
      last=serialized;state.answer=value;state.onChange(structuredClone(value));
    }});
  }
  function outputs(answer) {
    if(answer?.wires) {try {answer=normalizeGraph(answer);} catch {return null;}}
    if(!answer||!Array.isArray(answer.gates)||answer.gates.length!==4) return null;
    const used=new Set();
    function visit(ref){
      if(ref==='A'||ref==='B') return;
      if(!/^g[1-4]$/.test(ref)) throw Error('output');
      if(used.has(ref)) return;
      used.add(ref);
      const idx=Number(ref[1])-1,g=answer.gates[idx];
      if(!ops[g.op]) throw Error('op');
      for(const source of g.op==='NOT'?[g.a]:[g.a,g.b]){
        if(!['A','B',...Array.from({length:idx},(_,j)=>`g${j+1}`)].includes(source)) throw Error('wire');
        visit(source);
      }
    }
    try {
      visit(answer.output);
      if(used.size!==4) return null;
      return [[0,0],[0,1],[1,0],[1,1]].map(([A,B])=>{
        const values={A,B};
        answer.gates.forEach((g,i)=>{
          const x=values[g.a],y=values[g.b];
          values[`g${i+1}`]=({AND:()=>x&y,OR:()=>x|y,XOR:()=>x^y,NOT:()=>1-x,IMP:()=>(1-x)|y,EQ:()=>Number(x===y)})[g.op]();
        });
        return values[answer.output];
      });
    } catch {return null;}
  }
  function score(task,answer){
    const max=Number(task.max_score),key=task.answer_key;
    if(task.question_type==='truth_table'){
      const rows=Object.keys(key||{}),width=rows.length?key[rows[0]].length:0;
      if(!width) return 0;
      const weights=width===4?[0.5,0.5,0.5,1.5]:Array(width).fill(1);
      const correct=weights.reduce((sum,weight,i)=>sum+weight*rows.filter(r=>Array.isArray(answer?.[r])&&answer[r].length>i&&String(answer[r][i])===String(key[r][i])).length/rows.length,0);
      return Math.round(100*max*correct/weights.reduce((a,b)=>a+b,0))/100;
    }
    if(!answer||!Array.isArray(answer.gates)||answer.gates.length>4||answer.gates.some(g=>!g||typeof g!=='object')||!outputs(key)) return 0;
    let a=structuredClone(answer);
    const k=key.wires?normalizeGraph(key):key;
    if('wires' in a){
      if(!Array.isArray(a.wires)||a.wires.some(w=>!w||typeof w!=='object'))return 0;
      const ids=Object.fromEntries(a.gates.map((g,i)=>[g.id,`g${i+1}`]));
      const incoming=Object.fromEntries(a.wires.map(w=>[w.to,w.from]));
      if(Object.keys(ids).length!==a.gates.length||Object.keys(incoming).length!==a.wires.length)return 0;
      const source=port=>ids[incoming[port]]??incoming[port];
      a={gates:a.gates.map(g=>({op:String(g.op??'').toUpperCase(),a:source(`${g.id}:0`),b:source(`${g.id}:1`)})),output:source('Y:0')};
    }
    while(a.gates.length<4)a.gates.push({});
    const permutations=items=>items.length?items.flatMap((v,i)=>permutations(items.filter((_,j)=>j!==i)).map(rest=>[v,...rest])):[[]];
    let best=0;
    for(const order of permutations([0,1,2,3])){
      const refs=Object.fromEntries(order.map((j,i)=>[`g${i+1}`,`g${j+1}`]));
      let correct=0;
      order.forEach((j,i)=>{
        const g=a.gates[i],e=k.gates[j];
        if(g.op!==e.op||(a.output===`g${i+1}`)!==(k.output===`g${j+1}`))return;
        const fields=e.op==='NOT'?['a']:['a','b'];
        const inputs=fields.map(f=>refs[g[f]]??g[f]),wanted=fields.map(f=>e[f]);
        if(inputs.some(ref=>!['A','B','g1','g2','g3','g4'].includes(ref)))return;
        if(['AND','OR','XOR','EQ'].includes(e.op)){inputs.sort();wanted.sort();}
        if(JSON.stringify(inputs)===JSON.stringify(wanted))correct++;
      });
      best=Math.max(best,correct);
    }
    return Math.round(100*max*best/4)/100;
  }
  function defaults(kind) {
    const gates=[{op:'AND',a:'A',b:'B'},{op:'NOT',a:'g1',b:''},{op:'XOR',a:'A',b:'B'},{op:'OR',a:'g2',b:'g3'}];
    const sample={gates,output:'g4'};
    return kind==='truth_table'
      ? {question_text:'Заполните таблицу для Y = ¬(A ∧ B) ∨ (A ⊕ B). S1 = A ∧ B; S2 = ¬(A ∧ B); S3 = A ⊕ B.',options:['A ∧ B','¬(A ∧ B)','A ⊕ B','Y'],answer_key:{'00':[0,1,0,1],'01':[0,1,1,1],'10':[0,1,1,1],'11':[1,0,0,0]},max_score:3}
      : {question_text:'Постройте схему Y = ¬(A ∧ B) ∨ (A ⊕ B) из четырёх элементов.',options:['¬(A ∧ B) ∨ (A ⊕ B)'],answer_key:{...sample,outputs:outputs(sample)},max_score:3};
  }
  function keyView(task) {
    return '<p style="margin-top:16px;font-weight:700">Эталон для учителя</p>'+render(task,task.answer_key,()=>{},'key').replaceAll('<select ', '<select disabled ');
  }
  function readOnly(kind,answer) {
    if(kind==='logic_circuit') return savedCircuit(answer);
    const width=Object.values(answer||{}).find(Array.isArray)?.length||4;
    const labels=['A','B',...Array.from({length:width-1},(_,i)=>`S${i+1}`),'Y'];
    return `<table style="width:100%;text-align:center;border-collapse:collapse"><thead><tr>${labels.map(h=>`<th style="padding:6px">${h}</th>`).join('')}</tr></thead><tbody>${['00','01','10','11'].map(row=>`<tr><td>${row[0]}</td><td>${row[1]}</td>${Array.from({length:width},(_,i)=>`<td style="padding:6px">${esc(answer?.[row]?.[i]??'—')}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  function savedCircuit(answer) {
    if(!answer||!Array.isArray(answer.gates)||!answer.gates.length)
      return '<p>В сохранённом ответе нет элементов схемы.</p>';
    // Review is not validation: retain incomplete, cyclic and disconnected work.
    const gates=answer.gates.filter(g=>g&&typeof g==='object');
    const graph=Array.isArray(answer.wires);
    const gateIds=gates.map((g,i)=>graph&&g.id?g.id:`g${i+1}`);
    const gateSet=new Set(gateIds);
    const wires=graph?[...answer.wires]:[];
    if(!graph){
      gates.forEach((g,i)=>{
        if(g.a)wires.push({from:g.a,to:`g${i+1}:0`});
        if(g.b&&String(g.op||'').toUpperCase()!=='NOT')wires.push({from:g.b,to:`g${i+1}:1`});
      });
      if(answer.output)wires.push({from:answer.output,to:'Y:0'});
    }
    const parents=Object.fromEntries(gateIds.map(id=>[id,[]]));
    for(const w of wires){
      if(!w||typeof w.to!=='string')continue;
      const target=w.to.slice(0,w.to.lastIndexOf(':'));
      if(gateSet.has(target)&&w.from)parents[target].push(w.from);
    }
    const cols={}, visiting=new Set();
    const getCol=id=>{
      if(!gateSet.has(id))return 0;
      if(cols[id]!=null)return cols[id];
      if(visiting.has(id))return 1;
      visiting.add(id);
      let maxP=0;
      for(const p of parents[id]){
        if(gateSet.has(p))maxP=Math.max(maxP,getCol(p));
      }
      visiting.delete(id);
      return (cols[id]=Math.min(gates.length,maxP+1));
    };
    gateIds.forEach(getCol);
    const maxCol=Math.max(1,...Object.values(cols));
    const byCol=Array.from({length:maxCol+1},()=>[]);
    gateIds.forEach(id=>byCol[cols[id]].push(id));
    const maxRows=Math.max(2,...byCol.map(c=>c.length));
    const height=Math.max(360,maxRows*136+60);
    const width=maxCol<=3?760:170+maxCol*175+60;
    const xMap=maxCol===1?[36,380]:maxCol===2?[36,255,505]:maxCol===3?[36,200,390,580]:Array.from({length:maxCol+1},(_,c)=>c===0?36:170+(c-1)*175);
    const yOut=width-40;
    const points={A:[36,88],B:[36,height-88],Y:[yOut,height/2]};
    for(let c=1;c<=maxCol;c++){
      const ids=byCol[c];
      if(!ids.length)continue;
      const desired=ids.map(id=>{
        const py=parents[id].map(p=>points[p]?.[1]).filter(v=>typeof v==='number');
        return py.length?py.reduce((a,b)=>a+b,0)/py.length:height/2;
      });
      const ordered=ids.map((id,idx)=>({id,y:desired[idx],idx})).sort((a,b)=>a.y-b.y||a.idx-b.idx);
      const minGap=112, topPad=68, botPad=height-68;
      if(ordered.length===1){
        ordered[0].y=Math.max(topPad,Math.min(botPad,ordered[0].y));
      } else {
        const span=botPad-topPad, step=Math.max(minGap,span/ordered.length);
        const total=(ordered.length-1)*minGap;
        ordered.forEach((item,i)=>{
          const evenY=topPad+(span*(i+0.5))/ordered.length;
          item.y=Math.max(topPad,Math.min(botPad,item.y));
          if(i>0&&item.y<ordered[i-1].y+minGap)item.y=ordered[i-1].y+minGap;
          if(ordered[ordered.length-1].y>botPad&&total<=span)item.y=evenY;
        });
        for(let i=ordered.length-2;i>=0;i--){
          if(ordered[i].y>ordered[i+1].y-minGap)ordered[i].y=ordered[i+1].y-minGap;
        }
        if(ordered[0].y<topPad){
          const shift=topPad-ordered[0].y;
          ordered.forEach(item=>{item.y+=shift;});
        }
        void step;
      }
      ordered.forEach(item=>{points[item.id]=[xMap[c],Math.round(item.y)];});
    }
    let paths='';
    for(const wire of wires){
      if(!wire||typeof wire.to!=='string')continue;
      const split=wire.to.lastIndexOf(':'),target=wire.to.slice(0,split),port=wire.to.slice(split+1);
      const from=points[wire.from],to=points[target];
      if(!from||!to)continue;
      const x1=from[0]+(wire.from==='A'||wire.from==='B'?16:56),x2=to[0]-(target==='Y'?14:56);
      const y2=to[1]+(target==='Y'?0:port==='1'?13:-13);
      let d;
      if(x2<=x1+10){
        const loopY=Math.min(from[1],y2)-58;
        d=`M${x1} ${from[1]} C${x1+45} ${loopY} ${x2-45} ${loopY} ${x2} ${y2}`;
      } else {
        const dx=Math.max(42,(x2-x1)*0.45);
        d=`M${x1} ${from[1]} C${x1+dx} ${from[1]} ${x2-dx} ${y2} ${x2} ${y2}`;
      }
      paths+=`<path data-saved-wire d="${d}" fill="none" stroke="var(--accent,#536dfe)" stroke-width="2.4" stroke-linecap="round"/>`;
    }
    const nodes=gates.map((g,i)=>{
      const gid=gateIds[i],[x,y]=points[gid],op=String(g.op||'').toUpperCase();
      const ports=op==='NOT'
        ?`<circle cx="${x-56}" cy="${y-13}" r="3.5" fill="#7986cb"/><circle cx="${x+56}" cy="${y}" r="3.5" fill="#7986cb"/>`
        :`<circle cx="${x-56}" cy="${y-13}" r="3.5" fill="#7986cb"/><circle cx="${x-56}" cy="${y+13}" r="3.5" fill="#7986cb"/><circle cx="${x+56}" cy="${y}" r="3.5" fill="#7986cb"/>`;
      return `<g data-saved-gate><rect x="${x-56}" y="${y-32}" width="112" height="64" rx="12" fill="var(--surface,#eef1f7)" stroke="#7986cb" stroke-width="2"/>${ports}<text x="${x}" y="${y-11}" text-anchor="middle" fill="#64748b" font-size="11" font-weight="700">S${i+1}</text><text x="${x}" y="${y+13}" text-anchor="middle" fill="currentColor" font-size="15" font-weight="700">${esc(ops[op]||op||'?')}</text></g>`;
    }).join('');
    return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Сохранённая схема ученика" style="display:block;width:100%;min-height:190px">${paths}${nodes}<circle cx="${points.A[0]+16}" cy="${points.A[1]}" r="4" fill="#536dfe"/><text x="${points.A[0]}" y="${points.A[1]+6}" text-anchor="middle" fill="currentColor" font-size="17" font-weight="700">A</text><circle cx="${points.B[0]+16}" cy="${points.B[1]}" r="4" fill="#536dfe"/><text x="${points.B[0]}" y="${points.B[1]+6}" text-anchor="middle" fill="currentColor" font-size="17" font-weight="700">B</text><circle cx="${points.Y[0]-14}" cy="${points.Y[1]}" r="4" fill="#536dfe"/><text x="${points.Y[0]+4}" y="${points.Y[1]+6}" text-anchor="middle" fill="currentColor" font-size="17" font-weight="700">Y</text></svg>`;
  }
  const matrixStates = new Map();
  const labels = ['A','B','C','D'];
  function matrixView(answer, disabled=false, id='') {
    return `<table class="adjacency-table"><thead><tr><th></th>${labels.map(x=>`<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${labels.map(row=>`<tr><th scope="row">${row}</th>${labels.map((col,i)=>`<td><select data-matrix-id="${esc(id)}" data-row="${row}" data-col="${i}" aria-label="${row} → ${col}" ${disabled?'disabled':''}><option value="">—</option>${['0','1'].map(v=>`<option value="${v}" ${String(answer?.[row]?.[i]??'')===v?'selected':''}>${v}</option>`).join('')}</select></td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  function graphView(task, answer, onChange, scope) {
    const id = `${scope}-${task.id||'matrix'}`;
    matrixStates.set(id,{answer:structuredClone(answer||{}),onChange});
    let graph;
    try {graph=JSON.parse(task.options[0]);} catch {return '<p>Не удалось прочитать граф.</p>';}
    const pos=[[50,45],[310,45],[50,205],[310,205]];
    const marker=`arrow-${id.replace(/[^a-zA-Z0-9-]/g,'')}`;
    const edges=graph.edges.map(([a,b])=>{
      const [x,y]=pos[a], [tx,ty]=pos[b], length=Math.hypot(tx-x,ty-y);
      const dx=(tx-x)/length, dy=(ty-y)/length;
      return `<line x1="${x+21*dx}" y1="${y+21*dy}" x2="${tx-24*dx}" y2="${ty-24*dy}" stroke="#728298" stroke-width="2" ${graph.directed?`marker-end="url(#${marker})"`:''}/>`;
    }).join('');
    return `<div class="adjacency-layout">${matrixView(answer,scope==='key',id)}<div><p style="text-align:center;font-weight:600">${graph.directed?'Ориентированный':'Неориентированный'} граф</p><svg viewBox="0 0 360 250" role="img" aria-label="Граф с вершинами A, B, C, D"><defs><marker id="${marker}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="#728298"/></marker></defs>${edges}${pos.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="19" fill="#fff0e8" stroke="#d9b8a8"/><text x="${x}" y="${y+5}" text-anchor="middle" font-size="14" fill="#513c34">${labels[i]}</text>`).join('')}</svg></div></div>`;
  }
  document.addEventListener('change',event=>{
    const control=event.target;
    if(!control.matches('select[data-matrix-id]')) return;
    const state=matrixStates.get(control.dataset.matrixId);
    if(!state) return;
    state.answer[control.dataset.row] ||= Array(4).fill('');
    state.answer[control.dataset.row][Number(control.dataset.col)]=control.value;
    state.onChange(structuredClone(state.answer));
  });
  const matrixScore=(task,answer)=>Math.round(labels.filter(row=>Array.isArray(answer?.[row]) && answer[row].length===4 && answer[row].every((v,i)=>String(v)===String(task.answer_key?.[row]?.[i]))).length * Number(task.max_score||0)/4*100)/100;
  function matrixDefaults() {
    return {question_text:'Заполните матрицу смежности. Строка — откуда, столбец — куда. 1 — есть связь, 0 — нет. Петель нет. Для неориентированного графа заполните обе симметричные ячейки.',options:[JSON.stringify({directed:false,edges:[[0,1],[0,2],[1,3],[2,3]]})],answer_key:{A:[0,1,1,0],B:[1,0,0,1],C:[1,0,0,1],D:[0,1,1,0]},max_score:4,check_method:'partial',descriptor:'По 1 баллу за полностью верную строку матрицы, включая диагональ. Максимум 4 балла.'};
  }
  window.LogicTasks={
    snapshot:(taskId,scope='exam')=>{
      const state=bindings.get(`${scope}:${taskId}`);
      return state?structuredClone(state.editor?.getState()??state.answer):undefined;
    },
    render:(t,a,cb,s='exam')=>t.question_type==='adjacency_matrix'?graphView(t,a,cb,s):render(t,a,cb,s),
    score:(t,a)=>t.question_type==='adjacency_matrix'?matrixScore(t,a):score(t,a),
    defaults:kind=>kind==='adjacency_matrix'?matrixDefaults():defaults(kind),
    keyView:t=>t.question_type==='adjacency_matrix'?'<p>Эталон для учителя</p>'+graphView(t,t.answer_key,()=>{},'key'):keyView(t),
    readOnly:(kind,a)=>kind==='adjacency_matrix'?matrixView(a,true):readOnly(kind,a),outputs
  };
})();
