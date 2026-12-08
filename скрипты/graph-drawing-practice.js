/* Lesson 11-q2-7: draw a generated graph; write Python independently. */
(() => {
  'use strict';
  const Q2=window.Q2, key='alasster-11-q2-7-graph-drawing-v2';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pair=(a,b)=>[a,b].sort().join('-');
  function makeTask(seed){
    let value=Number(seed)>>>0;
    const random=()=>{value=(Math.imul(value,1664525)+1013904223)>>>0;return value/4294967296;};
    const count=6+Math.floor(random()*3),labels=Array.from({length:count},(_,i)=>String.fromCharCode(65+i));
    const shuffle=list=>{for(let i=list.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[list[i],list[j]]=[list[j],list[i]];}return list;};
    const order=shuffle([...labels]),edges=[];
    for(let i=1;i<order.length;i++)edges.push(pair(order[i],order[Math.floor(random()*i)]));
    const possible=labels.flatMap((a,i)=>labels.slice(i+1).map(b=>pair(a,b))).filter(e=>!edges.includes(e));
    edges.push(...shuffle(possible).slice(0,3+Math.floor(random()*3)));
    return {seed:String(seed),labels,edges:edges.sort()};
  }
  function blank(task){return {task,nodes:[],edges:[],checked:false};}
  function fresh(){const a=new Uint32Array(1);crypto.getRandomValues(a);return blank(makeTask(100000+a[0]%900000));}
  let state;
  try{
    const saved=JSON.parse(localStorage.getItem(key)||'null');
    if(!saved||!/^\d{6}$/.test(saved.task?.seed))throw Error('no draft');
    const task=makeTask(saved.task.seed);
    if(!Array.isArray(saved.nodes)||!Array.isArray(saved.edges))throw Error('bad draft');
    const nodes=saved.nodes.filter(n=>task.labels.includes(n.id)&&Number.isFinite(n.x)&&Number.isFinite(n.y)).map(n=>({id:n.id,x:Math.max(28,Math.min(772,n.x)),y:Math.max(28,Math.min(412,n.y))}));
    if(new Set(nodes.map(n=>n.id)).size!==nodes.length)throw Error('duplicate');
    const ids=new Set(nodes.map(n=>n.id));
    state={task,nodes,edges:[...new Set(saved.edges.filter(e=>typeof e==='string'&&/^[A-H]-[A-H]$/.test(e)&&e[0]!==e[2]&&ids.has(e[0])&&ids.has(e[2])).map(e=>pair(e[0],e[2])))],checked:saved.checked===true};
  }catch(_){state=fresh();}
  function evaluate(s=state){
    const expected=s.task.edges,ids=s.nodes.map(n=>n.id);
    const vertices=s.task.labels.length===ids.length&&s.task.labels.every(n=>ids.includes(n));
    const missing=expected.filter(e=>!s.edges.includes(e)),extra=s.edges.filter(e=>!expected.includes(e));
    return {vertices,missing,extra,score:Number(vertices)+Number(!missing.length&&!extra.length)};
  }
  function save(){try{localStorage.setItem(key,JSON.stringify(state));}catch(_){}document.dispatchEvent(new CustomEvent('graph-drawing-progress'));}
  function snippet(){const [a,b]=state.task.edges[0].split('-');return `graph = {}\ngraph["${a}"] = []\ngraph["${b}"] = []\ngraph["${a}"].append("${b}")\ngraph["${b}"].append("${a}")`;}
  const rubric=[
    ['Рисунок','Все вершины — 1. Все заданные рёбра без лишних — 1.'],
    ['Словарь','Все вершины стали ключами — 1. Значения — списки — 1.'],
    ['Соседи','Все заданные связи внесены — 1. Каждая связь есть в обе стороны, без лишних — 1.'],
    ['Вывод','Выведены все вершины — 1. У каждой показаны все её соседи — 1.'],
    ['Степени','Выведены степени всех вершин — 1. Все значения верны — 1.']
  ];
  Q2.graphDrawing={makeTask,evaluate,snippet,rubric,getState:()=>structuredClone(state)};
  function chipList(edges){return edges.map(e=>`<span class="gd-chip">${e.replace('-','—')}</span>`).join('');}
  function graphSvg(edit=false){
    const nodes=Object.fromEntries(state.nodes.map(n=>[n.id,n]));
    return `<svg ${edit?'data-canvas tabindex="0"':''} class="gd-canvas" viewBox="0 0 800 440" role="${edit?'group':'img'}" aria-label="${edit?'Редактор графа. В режиме вершин нажмите свободное место, в режиме рёбер — две вершины.':'Нарисованный граф'}"><rect width="800" height="440" rx="18" fill="#fffaf7"/>${state.edges.map(e=>{const a=nodes[e[0]],b=nodes[e[2]];return `<g data-drawn-edge="${e}" ${edit?'role="button" tabindex="0" aria-label="Удалить ребро '+e.replace('-','—')+'"':''}><line class="gd-edge-hit" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/><line class="gd-edge" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/></g>`;}).join('')}${state.nodes.map(n=>`<g data-node="${n.id}" ${edit?`tabindex="0" role="button" aria-label="Вершина ${n.id}"`:''}><circle cx="${n.x}" cy="${n.y}" r="23"/><text x="${n.x}" y="${n.y}" text-anchor="middle" dy="6">${n.id}</text></g>`).join('')}${!state.nodes.length&&edit?'<text class="gd-empty" x="400" y="205" text-anchor="middle">Нажми здесь — появится вершина A</text><text class="gd-empty gd-empty-sub" x="400" y="235" text-anchor="middle">Затем добавь остальные вершины</text>':''}</svg>`;
  }
  Q2.WIDGETS.graphDrawing=function(el){
    let mode='vertex',selected='',notice='',drag=null,suppressClick=false;
    function render(focus){
      const result=evaluate(),next=state.task.labels.find(id=>!state.nodes.some(n=>n.id===id));
      el.innerHTML=`<div class="gd-app"><div class="gd-assignment"><div><span class="gd-kicker">ВАРИАНТ ${state.task.seed}</span><h3>${state.task.labels.length} вершин · ${state.task.edges.length} рёбер</h3><p>Вершины: <b>${state.task.labels.join(', ')}</b>. Граф неориентированный.</p><div class="gd-chips">${chipList(state.task.edges)}</div></div><button type="button" data-action="new">Другой вариант</button></div><div class="gd-toolbar" role="group" aria-label="Инструменты графа">${[['vertex','1. Вершины'],['edge','2. Рёбра'],['move','Переместить'],['delete','Удалить']].map(([value,label])=>`<button type="button" data-mode="${value}" aria-pressed="${mode===value}" class="${mode===value?'is-active':''}">${label}</button>`).join('')}<button type="button" data-action="add" ${next?'':'disabled'}>+ ${next?'Вершина '+next:'Все вершины'}</button></div><p class="gd-hint">${mode==='vertex'?'Нажимай на свободное поле.':mode==='edge'?(selected?'Выбрана '+selected+'. Теперь нажми вторую вершину.':'Нажми две вершины — появится ребро.') :mode==='move'?'Перетаскивай вершины. Клавиатура: выбери вершину и нажимай стрелки.':'Нажми вершину или ребро, чтобы удалить.'}</p>${graphSvg(true)}<div class="gd-status"><span>Вершины: <b>${state.nodes.length} / ${state.task.labels.length}</b></span><span>Нарисовано рёбер: <b>${state.edges.length}</b></span><button type="button" class="gd-primary" data-action="check">Проверить рисунок · 2 балла</button></div><div class="gd-feedback" role="status" aria-live="polite">${notice|| (state.checked?(result.score===2?'✓ Граф построен верно. За рисунок — 2 / 2. Переходи к Python.':`За рисунок ${result.score} / 2. ${result.vertices?'Вершины верны.':'Добавь все вершины.'} Не хватает рёбер: ${result.missing.length}. Лишних: ${result.extra.length}.`):'')}</div><div class="gd-drawn">${state.edges.map(e=>`<button type="button" data-remove-edge="${e}" aria-label="Удалить ребро ${e.replace('-','—')}">${e.replace('-','—')} ×</button>`).join('')}</div><div class="gd-bottom"><button type="button" data-action="download" ${state.nodes.length?'':'disabled'}>Скачать рисунок SVG</button><button type="button" data-action="clear" ${state.nodes.length?'':'disabled'}>Очистить поле</button><small>Положение вершин любое. Вариант и рисунок сохраняются в этом браузере.</small></div></div>`;
      el.querySelector('[data-canvas]').style.touchAction=mode==='move'?'none':'pan-y';
      if(selected)el.querySelector(`[data-node="${selected}"]`)?.classList.add('is-selected');
      if(focus)el.querySelector(focus)?.focus({preventScroll:true});
    }
    function changed(){state.checked=false;notice='';save();}
    function add(x,y){const id=state.task.labels.find(id=>!state.nodes.some(n=>n.id===id));if(!id){notice='Все заданные вершины уже добавлены.';render();return;}if(state.nodes.some(n=>Math.hypot(n.x-x,n.y-y)<52)){notice='Нажми чуть дальше от другой вершины.';render();return;}state.nodes.push({id,x:Math.max(28,Math.min(772,x)),y:Math.max(28,Math.min(412,y))});changed();render(`[data-node="${id}"]`);}
    function onNode(id){
      if(mode==='delete'){state.nodes=state.nodes.filter(n=>n.id!==id);state.edges=state.edges.filter(e=>e[0]!==id&&e[2]!==id);selected='';changed();render();return;}
      if(mode!=='edge')return;
      if(!selected){selected=id;render(`[data-node="${id}"]`);return;}
      if(selected===id){notice='Петли не нужны: выбери другую вершину.';selected='';render(`[data-node="${id}"]`);return;}
      const edge=pair(selected,id);selected='';
      if(state.edges.includes(edge)){notice='Это ребро уже нарисовано.';render(`[data-node="${id}"]`);return;}
      state.edges.push(edge);state.edges.sort();changed();render(`[data-node="${id}"]`);
    }
    function point(svg,event){const p=svg.createSVGPoint();p.x=event.clientX;p.y=event.clientY;return p.matrixTransform(svg.getScreenCTM().inverse());}
    el.addEventListener('click',event=>{
      if(suppressClick){suppressClick=false;return;}
      const tool=event.target.closest('[data-mode]');if(tool){mode=tool.dataset.mode;selected='';notice='';render(`[data-mode="${mode}"]`);return;}
      const remove=event.target.closest('[data-remove-edge]');if(remove){state.edges=state.edges.filter(e=>e!==remove.dataset.removeEdge);changed();render();return;}
      const node=event.target.closest('[data-node]');if(node){onNode(node.dataset.node);return;}
      const edge=event.target.closest('[data-drawn-edge]');if(edge&&mode==='delete'){state.edges=state.edges.filter(e=>e!==edge.dataset.drawnEdge);changed();render();return;}
      const canvas=event.target.closest('[data-canvas]');if(canvas&&mode==='vertex'){const p=point(canvas,event);add(p.x,p.y);return;}
      const action=event.target.closest('[data-action]')?.dataset.action;
      if(action==='add'){const empty=state.task.labels.findIndex(id=>!state.nodes.some(n=>n.id===id)),angle=2*Math.PI*empty/state.task.labels.length-Math.PI/2;add(400+235*Math.cos(angle),220+155*Math.sin(angle));}
      if(action==='check'){selected='';notice='';state.checked=true;save();render('[data-action="check"]');}
      if(action==='clear'&&confirm('Очистить рисунок? Сам вариант останется.')){state.nodes=[];state.edges=[];selected='';changed();render();}
      if(action==='new'&&confirm('Получить новый вариант? Текущий рисунок сбросится.')){state=fresh();selected='';mode='vertex';notice='';save();render();}
      if(action==='download'&&state.nodes.length){const svg=graphSvg().replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ').replace('class="gd-canvas"','style="font-family:Arial"');const styled=svg.replace('<rect','<style>.gd-edge{stroke:#8d9fb6;stroke-width:3}.gd-edge-hit{stroke:transparent;stroke-width:15}circle{fill:#fff0e7;stroke:#ba9282;stroke-width:2}text{fill:#51413d;font-size:20px;font-weight:bold}</style><rect');const url=URL.createObjectURL(new Blob([styled],{type:'image/svg+xml;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`graph-${state.task.seed}.svg`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
    });
    el.addEventListener('keydown',event=>{const node=event.target.closest('[data-node]'),edge=event.target.closest('[data-drawn-edge]');if(node&&['Enter',' '].includes(event.key)){event.preventDefault();onNode(node.dataset.node);}if(edge&&['Delete','Backspace','Enter',' '].includes(event.key)){event.preventDefault();state.edges=state.edges.filter(e=>e!==edge.dataset.drawnEdge);changed();render();}if(node&&mode==='move'&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();const n=state.nodes.find(n=>n.id===node.dataset.node);n.x=Math.max(28,Math.min(772,n.x+(event.key==='ArrowRight'?10:event.key==='ArrowLeft'?-10:0)));n.y=Math.max(28,Math.min(412,n.y+(event.key==='ArrowDown'?10:event.key==='ArrowUp'?-10:0)));save();render(`[data-node="${n.id}"]`);}});
    el.addEventListener('pointerdown',event=>{if(mode!=='move')return;const node=event.target.closest('[data-node]');if(!node)return;event.preventDefault();const svg=node.closest('svg');drag={id:node.dataset.node,svg,pointer:event.pointerId};svg.setPointerCapture(event.pointerId);});
    el.addEventListener('pointermove',event=>{if(!drag||event.pointerId!==drag.pointer)return;const p=point(drag.svg,event),n=state.nodes.find(n=>n.id===drag.id);n.x=Math.max(28,Math.min(772,p.x));n.y=Math.max(28,Math.min(412,p.y));const group=drag.svg.querySelector(`[data-node="${n.id}"]`);group.querySelector("circle").setAttribute("cx",n.x);group.querySelector("circle").setAttribute("cy",n.y);group.querySelector("text").setAttribute("x",n.x);group.querySelector("text").setAttribute("y",n.y);for(const edge of state.edges){if(edge[0]!==n.id&&edge[2]!==n.id)continue;const a=state.nodes.find(n=>n.id===edge[0]),b=state.nodes.find(n=>n.id===edge[2]);drag.svg.querySelectorAll(`[data-drawn-edge="${edge}"] line`).forEach(line=>{line.setAttribute('x1',a.x);line.setAttribute('y1',a.y);line.setAttribute('x2',b.x);line.setAttribute('y2',b.y);});}});
    function endDrag(){if(!drag)return;const id=drag.id;drag=null;suppressClick=true;save();render(`[data-node="${id}"]`);setTimeout(()=>{suppressClick=false;},0);}
    el.addEventListener('pointerup',endDrag);el.addEventListener('pointercancel',endDrag);
    render();
  };
  Q2.WIDGETS.graphPython=function(el){
    function render(){const [a,b]=state.task.edges[0].split('-'),result=evaluate();el.innerHTML=`<div class="gd-python"><div class="gd-assignment"><div><span class="gd-kicker">ТОТ ЖЕ ВАРИАНТ ${state.task.seed}</span><h3>${state.task.labels.length} вершин · ${state.task.edges.length} рёбер</h3><div class="gd-chips">${chipList(state.task.edges)}</div></div><span class="gd-score">Рисунок: ${state.checked?result.score:'—'} / 2</span></div><div class="gd-python-grid"><div>${Q2.block({t:'code',title:`Образец только для первого ребра ${a}—${b}`,code:snippet()})}<p class="gd-note">Сначала создай пустые списки остальных вершин. Потом добавляй соседей. Полного решения здесь нет.</p><details class="gd-help"><summary>Две подсказки</summary><p><code>graph["${a}"]</code> — список соседей ${a}. Степень вершины — длина этого списка. Для длины есть <code>len(...)</code>, для перебора — <code>for</code>.</p></details></div><div class="gd-python-tasks">${[
      ['1. Создай словарь','Все вершины варианта — ключи; значения — пустые списки.'],
      ['2. Добавь всех соседей','Каждое ребро внеси в обе стороны, как в образце.'],
      ['3. Выведи вершины и соседей','У каждой вершины на отдельной строке покажи всех её соседей.'],
      ['4. Выведи все степени','Для каждой вершины выведи её имя и число соседей.']
    ].map(([title,text])=>`<article><span>2 балла</span><h3>${title}</h3><p>${text}</p></article>`).join('')}</div></div><details class="gd-help gd-rubric"><summary>За что учитель ставит все 10 баллов</summary><table><tbody>${rubric.map(([name,text])=>`<tr><th>${name} · 2</th><td>${text}</td></tr>`).join('')}</tbody></table></details><p class="gd-note">Покажи учителю рисунок, свой файл Python и результат запуска. За урок — 10 баллов, отдельно от СОР. Python проверяет учитель.</p></div>`;}
    document.addEventListener('graph-drawing-progress',()=>{if(el.isConnected)render();});render();
  };
})();
