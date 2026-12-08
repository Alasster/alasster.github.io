/* Lesson 11-q2-7: draw a generated graph; write Python independently. */
(() => {
  'use strict';
  const Q2=window.Q2, key='alasster-11-q2-7-graph-drawing-v3';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pair=(a,b)=>[a,b].sort().join('-');
  function makeTask(seed){
    let value=Number(seed)>>>0;
    const random=()=>{value=(Math.imul(value,1664525)+1013904223)>>>0;return value/4294967296;};
    const count=6+Math.floor(random()*3),labels=Array.from({length:count},(_,i)=>String.fromCharCode(65+i));
    const shuffle=list=>{for(let i=list.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[list[i],list[j]]=[list[j],list[i]];}return list;};
    const possible=labels.flatMap((a,i)=>labels.slice(i+1).map(b=>pair(a,b)));
    const edges=shuffle(possible).slice(0,4+Math.floor(random()*3));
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
  function snippet(){const [a,b]=state.task.edges[0].split('-');const keys=[a,b,state.task.labels.find(n=>n!==a&&n!==b)].sort();return 'graph = {'+keys.map(n=>'"'+n+'": []').join(', ')+'}\n'+'graph["'+a+'"].append("'+b+'")';}
  const rubric=[
    ['Рисунок','Все вершины — 1. Все заданные рёбра без лишних — 1.'],
    ['Словарь','Все вершины стали ключами — 1. Значения — списки — 1.'],
    ['Соседи','Все заданные связи внесены — 1. Каждая связь есть в обе стороны, без лишних — 1.'],
    ['Вывод','Выведены все вершины — 1. У каждой показаны все её соседи — 1.'],
    ['Степени','Выведены степени всех вершин — 1. Все значения верны — 1.']
  ];
  Q2.graphDrawing={makeTask,evaluate,snippet,rubric,getState:()=>structuredClone(state)};
  Q2.WIDGETS.graphDrawing=function(el){
    let mode='vertex',selected='',notice='',drag=null,suppress=false;
    const history=[];
    const snapshot=()=>({nodes:state.nodes.map(n=>({...n})),edges:[...state.edges]});
    function remember(before=snapshot()){history.push(before);if(history.length>80)history.shift();}
    function render(focus){
      const result=evaluate(),nodes=Object.fromEntries(state.nodes.map(n=>[n.id,n]));
      const [first,last]=state.task.edges[0].split('-');
      const diagram='<svg data-canvas tabindex="0" class="gd-canvas" viewBox="0 0 800 440" role="group" aria-label="Поле графа"><rect width="800" height="440" rx="14"/>'+
        state.edges.map(e=>'<line x1="'+nodes[e[0]].x+'" y1="'+nodes[e[0]].y+'" x2="'+nodes[e[2]].x+'" y2="'+nodes[e[2]].y+'"/>').join('')+
        state.nodes.map(n=>'<g data-node="'+n.id+'" role="button" tabindex="0" aria-label="Вершина '+n.id+'" class="'+(selected===n.id?'is-selected':'')+'"><circle cx="'+n.x+'" cy="'+n.y+'" r="25"/><text x="'+n.x+'" y="'+(n.y+7)+'" text-anchor="middle">'+n.id+'</text></g>').join('')+
        (!state.nodes.length?'<text class="gd-empty" x="400" y="225" text-anchor="middle">Нажми на поле — появится A</text>':'')+'</svg>';
      el.innerHTML='<div class="gd-app"><div class="gd-draw"><header><span class="gd-id">ВАРИАНТ '+state.task.seed+'</span><h3>'+state.task.labels.length+' вершин · '+state.task.edges.length+' рёбер</h3><p>Вершины: <b>'+state.task.labels.join(', ')+'</b></p><div class="gd-pairs">'+state.task.edges.map(e=>'<span>'+e.replace('-','—')+'</span>').join('')+'</div></header>'+
        '<div class="gd-toolbar"><button type="button" data-mode="vertex" aria-pressed="'+(mode==='vertex')+'" class="'+(mode==='vertex'?'is-active':'')+'">Добавить вершины</button><button type="button" data-mode="edge" aria-pressed="'+(mode==='edge')+'" class="'+(mode==='edge'?'is-active':'')+'">Соединить</button><button type="button" data-undo '+(!history.length&&!selected?'disabled':'')+'>↶ Отмена</button><button type="button" data-clear '+(!state.nodes.length?'disabled':'')+'>Очистить</button></div>'+
        '<div class="gd-hint" role="status" aria-live="polite">'+(notice||(selected?'Теперь нажми вторую вершину.':mode==='vertex'?'Нажимай на поле. Вершины можно перетаскивать.':'Нажми две вершины.'))+'</div>'+diagram+
        '<footer class="gd-status"><span>Вершины '+state.nodes.length+'/'+state.task.labels.length+' · Рёбра '+state.edges.length+'/'+state.task.edges.length+(result.extra.length?' · Лишних: '+result.extra.length:'')+'</span><b>'+(result.score===2?'✓ Граф верный · ':'')+result.score+'/2 балла</b></footer></div>'+
        '<div class="gd-side"><header><h3>Дальше — сам в Python</h3><span>Ещё 8 баллов</span></header>'+Q2.block({t:'code',title:'Только первое ребро '+first+'—'+last,code:snippet(),compact:true})+
        '<div class="gd-tasks">'+[
          ['Создай словарь','В образце 3 вершины. Добавь остальные ключи сам.'],
          ['Добавь всех соседей','Каждое заданное ребро — в обе стороны.'],
          ['Выведи вершины и соседей','Начни цикл. Вывод внутри напиши сам.'],
          ['Выведи все степени','Для каждой вершины покажи число её соседей.']
        ].map(([title,text],i)=>'<article><b>'+(i+1)+'. '+title+'</b><span>2 б.</span><p>'+text+'</p>'+(i===2?'<code class="gd-loop">for vertex in graph:</code>':'')+'</article>').join('')+'</div>'+
        '<p class="gd-note">Без связей? Вершина всё равно нужна в словаре, её степень — 0. Для вывода пригодится <code>for</code>, для длины — <code>len(...)</code>.</p>'+
        '<div class="gd-total">Рисунок 2 + Python 8 = <b>10 баллов за урок</b><small>Код и результат запуска покажи учителю. СОР отдельно.</small></div></div></div>';
      if(focus)el.querySelector(focus)?.focus({preventScroll:true});
    }
    function point(svg,e){const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(svg.getScreenCTM().inverse());}
    function add(x,y){
      const id=state.task.labels.find(id=>!state.nodes.some(n=>n.id===id));
      if(!id){notice='Все вершины уже добавлены. Теперь соедини их.';render();return;}
      x=Math.max(28,Math.min(772,x));y=Math.max(28,Math.min(412,y));
      if(state.nodes.some(n=>Math.hypot(n.x-x,n.y-y)<55)){notice='Нажми дальше от другой вершины.';render();return;}
      remember();state.nodes.push({id,x,y});notice='';save();render('[data-node="'+id+'"]');
    }
    function onNode(id){
      if(mode!=='edge')return;
      if(!selected){selected=id;notice='';render('[data-node="'+id+'"]');return;}
      if(selected===id){selected='';notice='Выбери две разные вершины.';render('[data-node="'+id+'"]');return;}
      const edge=pair(selected,id);selected='';
      if(state.edges.includes(edge)){notice='Такое ребро уже есть.';render('[data-node="'+id+'"]');return;}
      remember();state.edges.push(edge);state.edges.sort();notice='';save();render('[data-node="'+id+'"]');
    }
    function undo(){
      if(selected){selected='';notice='';render('[data-undo]');return;}
      const before=history.pop();if(!before)return;state.nodes=before.nodes;state.edges=before.edges;notice='';save();render('[data-undo]');
    }
    el.addEventListener('click',e=>{
      if(suppress){suppress=false;return;}
      const tool=e.target.closest('[data-mode]');if(tool){mode=tool.dataset.mode;selected='';notice='';render('[data-mode="'+mode+'"]');return;}
      if(e.target.closest('[data-undo]')){undo();return;}
      if(e.target.closest('[data-clear]')){if(!state.nodes.length)return;remember();state.nodes=[];state.edges=[];selected='';notice='';save();render('[data-clear]');return;}
      const node=e.target.closest('[data-node]');if(node){onNode(node.dataset.node);return;}
      const canvas=e.target.closest('[data-canvas]');if(canvas&&mode==='vertex'){const p=point(canvas,e);add(p.x,p.y);}
    });
    el.addEventListener('keydown',e=>{
      const node=e.target.closest('[data-node]');
      if(node&&['Enter',' '].includes(e.key)){e.preventDefault();onNode(node.dataset.node);}
      else if(e.target.matches('[data-canvas]')&&mode==='vertex'&&['Enter',' '].includes(e.key)){e.preventDefault();const i=state.nodes.length,angle=2*Math.PI*i/state.task.labels.length-Math.PI/2;add(400+240*Math.cos(angle),220+160*Math.sin(angle));}
      else if(node&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();remember();const n=state.nodes.find(n=>n.id===node.dataset.node);n.x=Math.max(28,Math.min(772,n.x+(e.key==='ArrowRight'?10:e.key==='ArrowLeft'?-10:0)));n.y=Math.max(28,Math.min(412,n.y+(e.key==='ArrowDown'?10:e.key==='ArrowUp'?-10:0)));save();render('[data-node="'+n.id+'"]');}
      else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo();}
    });
    el.addEventListener('pointerdown',e=>{const node=e.target.closest('[data-node]');if(node)drag={id:node.dataset.node,svg:node.closest('svg'),pointer:e.pointerId,x:e.clientX,y:e.clientY,before:snapshot(),moved:false};});
    el.addEventListener('pointermove',e=>{
      if(!drag||drag.pointer!==e.pointerId)return;
      if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return;
      if(!drag.moved){drag.moved=true;drag.svg.setPointerCapture(e.pointerId);}
      const p=point(drag.svg,e),n=state.nodes.find(n=>n.id===drag.id);n.x=Math.max(28,Math.min(772,p.x));n.y=Math.max(28,Math.min(412,p.y));
      const group=drag.svg.querySelector('[data-node="'+n.id+'"]');group.querySelector('circle').setAttribute('cx',n.x);group.querySelector('circle').setAttribute('cy',n.y);group.querySelector('text').setAttribute('x',n.x);group.querySelector('text').setAttribute('y',n.y+7);
      drag.svg.querySelectorAll('line').forEach((line,i)=>{const edge=state.edges[i],a=state.nodes.find(n=>n.id===edge[0]),b=state.nodes.find(n=>n.id===edge[2]);line.setAttribute('x1',a.x);line.setAttribute('y1',a.y);line.setAttribute('x2',b.x);line.setAttribute('y2',b.y);});
    });
    function endDrag(){if(!drag)return;const d=drag;drag=null;if(!d.moved)return;remember(d.before);selected='';notice='';suppress=true;save();render('[data-node="'+d.id+'"]');setTimeout(()=>{suppress=false;},0);}
    el.addEventListener('pointerup',endDrag);el.addEventListener('pointercancel',endDrag);
    render();
  };
})();
