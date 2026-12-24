import { LIMITS, encoder, id, datedName, validPath, toBase64, fromBase64, packText, errorExplanation, highlightPython, errorSuggestion, errorExcerpt } from './core.js?v=20261202-err2';
import { launchGame, prewarmGame, GAME_EXAMPLE } from './game-launcher.js';

const $ = name => document.getElementById(name);
const urlParams = new URLSearchParams(location.search);
const isEmbedded = urlParams.get('embedded') === '1';
const embeddedLesson = urlParams.get('lesson') || '0';
if (urlParams.get('pip') === '1') document.body.classList.add('is-pip');
if (isEmbedded) document.body.classList.add('is-embedded');
const editor = $('codeEditor');
const runs = new Map(), undo = new Map(), views = new Map();
const FONT_SIZES = [13, 15, 17, 20, 24, 28, 32, 36, 40, 44, 50];
function defaultFontSize() {
  try {
    const v = Number(localStorage.getItem('python-studio-font-size'));
    if (FONT_SIZES.includes(v)) return v;
  } catch (_) {}
  return 15;
}
let projects = [], userProjects = [], activeId = '', owner = 'guest', user = null, base = '', generation = 0;
const ICONS={plus:'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',folder:'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',clip:'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>',download:'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',cross:'<i data-flaticon="cross" aria-hidden="true"></i>'};
let storageSequence=0, localTimer, localPending=false, editorPaintQueued=false;
const cachedEngines=new Map();
let warmWorker=null;
const isText=p=>!p || !/\.py$/i.test(p.name);
let localOK = true, syncing = false, syncTimer, refreshBusy = false, paintScheduled = false, fileEditing = null;
const key = () => isEmbedded ? `python-studio-embedded:${owner}:L${embeddedLesson}` : `python-studio-v2:${owner}`;
const active = () => projects.find(p => p.id === activeId);
const lessonSubscribers = new Set();
let lessonNoticeQueued = false;
let lessonPaused = false;
function publishLessonState() {
  if (!lessonSubscribers.size || lessonNoticeQueued) return;
  lessonNoticeQueued = true;
  queueMicrotask(() => {
    lessonNoticeQueued = false;
    const p = active();
    if (p) for (const callback of lessonSubscribers) callback({owner, project:p.id, code:p.code});
  });
}
window.PythonStudio = {
  ready: false,
  get owner() { return owner; },
  subscribe(callback) { lessonSubscribers.add(callback); return () => lessonSubscribers.delete(callback); },
  setLessonCode(number, code, lessonFiles = {}) {
    if (!Number.isInteger(number) || number < 1 || number > 17 || typeof code !== 'string' || encoder.encode(code).length > LIMITS.code) throw Error('Некорректный код урока');
    const storageKey = `python-studio-lesson:${owner}:${number}`;
    const projectId = readStorage(storageKey);
    let p = projects.find(item => item.id === projectId && !item.deleted);
    if (!p) {
      const files = Object.fromEntries(Object.entries(lessonFiles).filter(([name, value]) => validPath(name) && typeof value === 'string').map(([name, value]) => [name, packText(value)]));
      const blank = isEmbedded && projects.length === 1 && !projects[0].deleted && !projects[0].archived && projects[0].name === 'main.py' && !projects[0].code && !Object.keys(projects[0].files || {}).length ? projects[0] : null;
      if (blank) {
        blank.name = `Урок ${number}.py`;
        blank.code = code;
        blank.files = files;
        p = blank;
        activeId = p.id;
        changed(p);
        render();
      } else {
        p = newProject(code, `Урок ${number}.py`, files);
        if (!p) throw Error('Нет места для нового проекта урока');
      }
      try { backingStore().setItem(storageKey, p.id); } catch (_) {}
    } else {
      if (runs.has(p.id) && p.code !== code) stop(p);
      const needsSave = p.archived || p.code !== code;
      p.archived = false;
      if (needsSave) { p.code = code; changed(p); }
      activeId = p.id;
      render();
    }
    saveLocal();
    return p.id;
  },
  run: () => runActive(),
  focus: () => editor.focus({preventScroll:true}),
  flush: () => saveLocal(),
  pause() {
    for (const p of projects) stop(p);
    clearEngines(); saveLocal(); lessonPaused = true; generation++;
    clearTimeout(localTimer); clearTimeout(syncTimer);
  },
  async resume() {
    lessonPaused = false;
    await loadOwner(owner);
    refreshAccount();
  }
};
const state = p => { if (!views.has(p.id)) views.set(p.id, { output:'', status:'Готово', error:null, line:null, scroll:0 }); return views.get(p.id); };
const button = (text, action, label) => { const b=document.createElement('button'); b.type='button'; b.textContent=text; if(label)b.setAttribute('aria-label',label); b.onclick=action; return b; };
const dateText = stamp => new Intl.DateTimeFormat('ru-RU', {timeZone:'Asia/Qyzylorda',dateStyle:'medium',timeStyle:'short'}).format(new Date(stamp));
function notice(text) { $('notice').textContent=text; $('notice').hidden=!text; }
const isGuest = () => owner === 'guest';
const backingStore = () => (isGuest() || isEmbedded) ? sessionStorage : localStorage;
function readStorage(name, fallback=null, store=backingStore()) { try { const value=store.getItem(name); return value===null?fallback:value; } catch (_) { localOK=false; return fallback; } }
function clearLegacyGuestPersistence() {
  try {
    for (const k of ['python-studio-v2:guest', 'python_playground_code_v1', 'python_playground_vfs_v1', 'py_user_projects_guest']) {
      localStorage.removeItem(k);
    }
  } catch (_) {}
  database().then(db => {
    const tx = db.transaction('workspaces', 'readwrite');
    tx.objectStore('workspaces').delete('python-studio-v2:guest');
  }).catch(() => {});
}

let workspaceDB;
function database(){
  return workspaceDB ||= new Promise((resolve,reject)=>{
    let request;try{request=indexedDB.open('python-studio-v2',1);}catch(error){reject(error);return;}
    request.onupgradeneeded=()=>request.result.createObjectStore('workspaces');
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(Error('Хранилище занято другой вкладкой'));
  });
}
async function readWorkspace(storageKey){try{const db=await database();return await new Promise((resolve,reject)=>{const r=db.transaction('workspaces').objectStore('workspaces').get(storageKey);r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error);});}catch(_){return null;}}
async function writeWorkspace(storageKey,data){const db=await database();return new Promise((resolve,reject)=>{const tx=db.transaction('workspaces','readwrite');tx.objectStore('workspaces').put(data,storageKey);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}

function saveLocal() {
  if (lessonPaused) return;
  clearTimeout(localTimer);localPending=false;
  const data=structuredClone({projects,activeId,stamp:Date.now()}),storageKey=key(),sequence=++storageSequence;
  if (isGuest() || isEmbedded) {
    let ok=false;
    try{sessionStorage.setItem(storageKey,JSON.stringify(data));ok=true;}catch(_){}
    localOK=ok;paintSave();
    if(!ok && !isEmbedded)notice('Не удалось сохранить во вкладке: нет места. Скачай файл перед закрытием страницы.');
    return;
  }
  let immediate=false;
  try{localStorage.setItem(storageKey,JSON.stringify(data));immediate=true;}catch(_){}
  localOK=immediate;paintSave();
  writeWorkspace(storageKey,data).then(()=>{if(storageKey===key()&&sequence===storageSequence){localOK=true;paintSave();}}).catch(()=>{
    if(storageKey===key()&&sequence===storageSequence&&!immediate){localOK=false;notice('Не удалось сохранить копию в браузере: хранение запрещено или нет места. Скачай «Копию проекта» перед закрытием страницы.');paintSave();}
  });
}

function userInitials(u) {
  if (!u) return '';
  if (u.first_name && u.last_name) {
    const f = String(u.first_name).trim(), l = String(u.last_name).trim();
    if (f && l) return (Array.from(f)[0] + Array.from(l)[0]).toLocaleUpperCase('ru');
  }
  const name = String(u.display_name || u.username || '').trim();
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length > 1) return (Array.from(parts[0])[0] + Array.from(parts[1])[0]).toLocaleUpperCase('ru');
  if (parts.length === 1) return Array.from(parts[0].split('@')[0]).slice(0, 2).join('').toLocaleUpperCase('ru') || 'ЛК';
  return 'ЛК';
}
function paintSave() {
  const dirty=projects.some(p=>p.dirty), blocked=projects.some(p=>p.blocked);
  $('saveStatus').textContent=owner==='guest' ? (localPending?'Сохраняем…':localOK?'Только до закрытия вкладки':'Не сохранено — скачай файл') :
    blocked?'Не всё сохранено в аккаунте':syncing?'Сохраняем в аккаунте…':dirty?'Есть локальные изменения':localOK?'Сохранено в аккаунте':'Сохранено в аккаунте · нет локальной копии';
  const accBtn = $('accountButton');
  if (user) {
    const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.display_name || user.username || 'Аккаунт';
    const roleMap = { superadmin: 'СУПЕР-АДМИН', admin: 'АДМИНИСТРАТОР', teacher: 'УЧИТЕЛЬ', user: 'УЧЕНИК' };
    accBtn.textContent = userInitials(user);
    accBtn.title = fullName;
    accBtn.setAttribute('aria-label', 'Профиль — ' + fullName);
    accBtn.classList.add('is-logged');
    if ($('accountMenuName')) $('accountMenuName').textContent = fullName;
    if ($('accountMenuRole')) $('accountMenuRole').textContent = roleMap[user.role] || '';
    if ($('accountCabinetLink') && base) $('accountCabinetLink').href = base + '/';
  } else {
    accBtn.textContent = 'Войти';
    accBtn.title = 'Войти в личный кабинет';
    accBtn.setAttribute('aria-label', 'Войти в личный кабинет');
    accBtn.classList.remove('is-logged');
    if ($('accountMenu')) { $('accountMenu').hidden = true; accBtn.setAttribute('aria-expanded', 'false'); }
  }
  const guest = isGuest();
  const minimalUI = guest || isEmbedded;
  document.body.classList.toggle('is-guest', guest);
  if (minimalUI) {
    toggleSidebar(false);
    document.documentElement.dataset.style = 'default';
    const cur = active();
    if (cur && cur.timeLimit !== 10) cur.timeLimit = 10;
  } else {
    try { applyStyle(localStorage.getItem('python-studio-style') || 'default'); } catch (_) {}
  }
  if ($('guestSettingsControl')) $('guestSettingsControl').hidden = !minimalUI;
  if ($('libraryDetails')) { $('libraryDetails').hidden = minimalUI; if (minimalUI) $('libraryDetails').open = false; }
  if ($('projectCreateSection')) $('projectCreateSection').hidden = minimalUI;
  syncGuestSettingsUI();
}
function changed(p) {
  publishLessonState();
  p.updated_at=new Date().toISOString(); p.dirty=true; p.revision=(p.revision||0)+1; delete p.blocked;
  localPending=true;clearTimeout(localTimer);localTimer=setTimeout(saveLocal,180);paintSave();scheduleSync();
}
function normalize(data, fresh=false) {
  if(!data || typeof data.code!=='string' || encoder.encode(data.code).length>LIMITS.code) throw Error('Код должен занимать не больше 256 КБ.');
  if(validName(data.name??datedName()))throw Error('Некорректное имя программы.');
  const files=Object.create(null); let total=0;
  for(const [name,value] of Object.entries(data.files||{})) {
    if(!validPath(name)||typeof value!=='string')throw Error('В проекте есть некорректное имя файла.');
    const bytes=fromBase64(value); total+=bytes.length;
    if(bytes.length>LIMITS.file||total>LIMITS.files)throw Error('Один файл — до 2 МБ, все файлы вкладки — до 8 МБ.');
    Object.defineProperty(files,name,{value,enumerable:true,writable:true,configurable:true});
  }
  if(Object.keys(files).length>100)throw Error('В одной вкладке может быть не больше 100 файлов.');
  const now=new Date().toISOString();
  return {id:fresh?id():data.id||id(), name:typeof data.name==='string'?data.name.slice(0,180):datedName(), code:data.code,
    files,stdin:typeof data.stdin==='string'?data.stdin.slice(0,LIMITS.code):'',batchMode:!!data.batchMode,
    fontSize:FONT_SIZES.includes(+data.fontSize)?+data.fontSize:defaultFontSize(),timeLimit:[10,30,60].includes(+data.timeLimit)?+data.timeLimit:10,
    split:Number.isFinite(+data.split)?Math.max(25,Math.min(80,+data.split)):60,
    archived:!!data.archived,deleted:!!data.deleted,version:fresh?0:data.version||0,dirty:fresh||!!data.dirty,revision:data.revision||0,
    created_at:fresh?now:data.created_at||now,updated_at:fresh?now:data.updated_at||now,blocked:data.blocked||''};
}
function newProject(code='', name='main.py', files={}) {
  if(projects.filter(p=>!p.deleted).length>=128){notice('Достигнут лимит 128 работ. Можно продолжить существующую работу или сохранить копии на компьютер.');return;}
  const dot=name.lastIndexOf('.'),stem=dot>0?name.slice(0,dot):name,ext=dot>0?name.slice(dot):'';
  let suffix=2;while(projects.some(p=>!p.archived&&!p.deleted&&p.name===name))name=stem+' ('+suffix+++')'+ext;
  const p=normalize({code,name,files},true); projects.push(p); activeId=p.id;changed(p);render();return p;
}
const legacyLessonIds = new Set();
function collectLegacyLessonIds() {
  if (isEmbedded) return;
  const prefix = `python-studio-lesson:${owner}:`;
  for (const store of [localStorage, sessionStorage]) {
    try {
      for (let i = 0; i < store.length; i++) {
        const k = store.key(i);
        if (k && k.startsWith(prefix)) {
          const pid = store.getItem(k);
          if (pid) legacyLessonIds.add(pid);
        }
      }
    } catch (_) {}
  }
}
function purgeLegacyLessonTabs() {
  if (isEmbedded || !legacyLessonIds.size) return false;
  let removed = false;
  for (const p of projects) {
    if (legacyLessonIds.has(p.id) && !p.deleted) {
      p.deleted = true; p.archived = true; p.dirty = owner !== 'guest'; p.revision = (p.revision || 0) + 1;
      removed = true;
    }
  }
  const prefix = `python-studio-lesson:${owner}:`;
  for (const store of [localStorage, sessionStorage]) {
    try {
      const toRemove = [];
      for (let i = 0; i < store.length; i++) {
        const k = store.key(i);
        if (k && k.startsWith(prefix)) toRemove.push(k);
      }
      for (const k of toRemove) store.removeItem(k);
    } catch (_) {}
  }
  return removed;
}
async function loadOwner(nextOwner) {
  owner=nextOwner;projects=[];activeId='';undo.clear();views.clear();legacyLessonIds.clear();
  collectLegacyLessonIds();
  if (owner==='guest' || isEmbedded) {
    if (owner==='guest') clearLegacyGuestPersistence();
    try {
      const cached=JSON.parse(readStorage(key(),'null',sessionStorage));
      if(cached){projects=cached.projects.filter(p=>!p.deleted&&!p.archived).map(p=>normalize(p));activeId=cached.activeId;}
    } catch(_){}
  } else {
    const stored=await readWorkspace(key());
    try {let cached=JSON.parse(readStorage(key(),'null',localStorage));if(stored&&(!cached||(stored.stamp||0)>=(cached.stamp||0)))cached=stored;if(cached){projects=cached.projects.map(p=>normalize(p));activeId=cached.activeId;}}
    catch(_){notice('Не удалось прочитать локальное сохранение. Старые данные не удалены.');}
  }
  const purged = purgeLegacyLessonTabs();
  if(!projects.some(p=>!p.archived&&!p.deleted)) {
    const existing=(owner==='guest'||isEmbedded)?null:projects.find(p=>!p.deleted);
    if(existing){existing.archived=false;activeId=existing.id;}
    else newProject();
  }
  if(!projects.some(p=>p.id===activeId&&!p.deleted&&!p.archived))activeId=projects.find(p=>!p.deleted&&!p.archived).id;
  if(purged){saveLocal();scheduleSync(0);}
  loadUserProjects();renderUserProjects();
  render();
}
function history(p) {if(!undo.has(p.id))undo.set(p.id,{entries:[{code:p.code,start:0,end:0}],index:0,last:0});return undo.get(p.id);}
function remember(p,group=false) {
  const h=history(p), entry={code:editor.value,start:editor.selectionStart,end:editor.selectionEnd},now=performance.now();
  if(h.entries[h.index]?.code===entry.code){h.entries[h.index]=entry;return;}
  h.entries.splice(h.index+1);
  if(group&&h.index>0&&now-h.last<400)h.entries[h.index]=entry;
  else{h.entries.push(entry);h.index++;}
  if(h.entries.length>150){h.entries.shift();h.index--;}
  h.last=group?now:0;
}
function saveEditor(group=false) {
  const p=active();if(!p)return;
  if(encoder.encode(editor.value).length>LIMITS.code){editor.value=p.code;notice('Код слишком большой: максимум 256 КБ.');return;}
  remember(p,group);p.code=editor.value;state(p).line=null;changed(p);requestEditorPaint();
  if(!isText(p)&&/(?:^|\n)\s*(?:import\s+[^\n#;]*\bpygame\b|from\s+pygame\b)/m.test(p.code))prewarmGame();
}
function replaceCode(code,start=0,end=start) {
  const p=active();remember(p);editor.value=code;editor.setSelectionRange(start,end);saveEditor();editor.focus();
}
function travel(direction) {
  const p=active(),h=history(p);remember(p);const index=Math.max(0,Math.min(h.entries.length-1,h.index+direction));
  if(index===h.index)return;h.index=index;h.last=0;
  const entry=h.entries[index];editor.value=entry.code;editor.setSelectionRange(entry.start,entry.end);p.code=entry.code;state(p).line=null;changed(p);paintEditor();
}
function paintEditor() {
  const p=active();if(!p)return;
  if(!isText(p))$('editorHighlight').innerHTML=highlightPython(editor.value);
  const count=editor.value.split('\n').length,key=count+':'+state(p).line;
  if($('gutter').dataset.key!==key){
    $('gutter').dataset.key=key;$('gutter').replaceChildren();
    for(let n=1;n<=count;n++){
      const span=document.createElement('span');span.textContent=String(n)+'\n';if(state(p).line===n)span.className='gutter-error';$('gutter').append(span);
    }
  }
  syncScroll();
}
function requestEditorPaint(){if(editorPaintQueued)return;editorPaintQueued=true;requestAnimationFrame(()=>{editorPaintQueued=false;paintEditor();});}
function syncScroll(){ $('editorHighlight').scrollTop=editor.scrollTop;$('editorHighlight').scrollLeft=editor.scrollLeft;$('gutter').scrollTop=editor.scrollTop;}
function paintTabs() {
  $('tabs').replaceChildren();
  for(const p of projects.filter(p=>!p.archived&&!p.deleted)){
    const tab=document.createElement('div');tab.className='tab';tab.setAttribute('role','presentation');tab.setAttribute('aria-selected',String(p.id===activeId));
    const label=button((runs.has(p.id)?'● ':'')+p.name,()=>select(p.id));label.className='tab-main';label.id='tab-'+p.id;label.setAttribute('role','tab');label.setAttribute('aria-controls','workspace');label.setAttribute('aria-selected',String(p.id===activeId));label.tabIndex=p.id===activeId?0:-1;label.title=p.name;
    label.ondblclick=()=>renameTab(p,label);label.oncontextmenu=event=>{event.preventDefault();renameTab(p,label);};
    label.onkeydown=event=>{if(event.key==='F2'){event.preventDefault();renameTab(p,label);return;}if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const list=projects.filter(p=>!p.archived&&!p.deleted),i=list.indexOf(p);select(list[event.key==='Home'?0:event.key==='End'?list.length-1:(i+(event.key==='ArrowRight'?1:-1)+list.length)%list.length].id);$('tab-'+activeId).focus();};
    const close=button('×',()=>closeTab(p.id),'Закрыть вкладку '+p.name);close.className='tab-close';tab.append(label,close);$('tabs').append(tab);
  }
  $('workspace').setAttribute('aria-labelledby','tab-'+activeId);
}
function renameTab(p,label){
  if(label.parentElement?.querySelector('.tab-name-input'))return;
  const field=document.createElement('input');field.className='tab-name-input';field.value=p.name;field.maxLength=180;field.setAttribute('aria-label','Имя файла');label.replaceWith(field);let finished=false;
  const commit=()=>{if(finished)return;const value=field.value.trim(),error=validName(value);if(error){field.setCustomValidity(error);field.reportValidity();return;}finished=true;p.name=value;changed(p);render();};
  field.oninput=()=>field.setCustomValidity('');field.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();commit();}if(event.key==='Escape'){finished=true;paintTabs();}};field.onblur=commit;field.focus();const dot=field.value.lastIndexOf('.');if(dot>0)field.setSelectionRange(0,dot);else field.select();
}
function select(projectId){if(activeId===projectId){runs.get(projectId)?.game?.show();return;}const p=active();if(p)state(p).scroll=editor.scrollTop;activeId=projectId;saveLocal();render();runs.get(projectId)?.game?.show();}
function closeTab(projectId){const p=projects.find(x=>x.id===projectId);stop(p);cachedEngines.get(projectId)?.terminate();cachedEngines.delete(projectId);const openTabs=projects.filter(x=>!x.archived&&!x.deleted);if(openTabs.length<=1){p.name='main.py';p.code='';p.output=[];p.error=null;changed(p);render();return;}p.archived=true;if(isGuest()||isEmbedded)p.deleted=true;changed(p);if(activeId===projectId){const next=projects.find(x=>!x.archived&&!x.deleted);if(next)activeId=next.id;else{newProject();return;}}render();}
function paintFiles(){if(!$('vfsBar'))return;const p=active();$('vfsBar').replaceChildren();for(const name of Object.keys(p.files).sort())$('vfsBar').append(button(name,()=>viewFile(p,name)));}
function render(){
  publishLessonState();
  const p=active();if(!p)return;history(p);
  const same=editor.dataset.project===p.id,selection=[editor.selectionStart,editor.selectionEnd],scroll=editor.scrollTop;
  if(editor.value!==p.code)editor.value=p.code;
  if(same){editor.setSelectionRange(Math.min(selection[0],p.code.length),Math.min(selection[1],p.code.length));editor.scrollTop=scroll;}else editor.scrollTop=state(p).scroll||0;
  editor.dataset.project=p.id;
  $('workspace').classList.toggle('is-text',isText(p));editor.setAttribute('aria-label',isText(p)?'Текстовый файл':'Код программы на Python');
  document.documentElement.style.setProperty('--editor-font-size',p.fontSize+'px');document.documentElement.style.setProperty('--editor-line-height',Math.round(p.fontSize*1.68)+'px');
  $('fontSize').value=p.fontSize;$('timeLimit').value=p.timeLimit;$('fontSize')._neoSync?.();$('timeLimit')._neoSync?.();$('panes').style.setProperty('--split',p.split+'%');$('paneDivider').setAttribute('aria-valuenow',p.split);
  paintTabs();paintEditor();paintFiles();paintOutput();paintSave();if($('libraryDetails')?.open)renderLibraryInline();if(!isText(p))prewarm();
}
function paintOutput(){
  const p=active();if(!p)return;const s=state(p),run=runs.get(p.id),out=$('output');const bottom=out.scrollHeight-out.scrollTop-out.clientHeight<45;
  if($('consoleText').textContent!==s.output)$('consoleText').textContent=s.output;
  if(out._error!==s.error){
    out._error=s.error;out.querySelector('.output-error')?.remove();
    if(s.error){
      const box=document.createElement('div');box.className='output-error';const title=document.createElement('strong');
      title.textContent=(s.error.line?'Строка '+s.error.line:'Ошибка')+(s.error.file&&s.error.file!==p.name?' · '+s.error.file.replace('/workspace/',''):'');box.append(title);
      if(s.error.source){const code=document.createElement('code');code.className='error-source';code.textContent=errorExcerpt(s.error);box.append(code);}
      const explanation=document.createElement('div');explanation.textContent=errorExplanation(s.error);box.append(explanation);
      const suggestion=errorSuggestion(s.error);
      if(suggestion&&!explanation.textContent.includes('«'+suggestion+'»')){const hint=document.createElement('p');hint.className='error-suggestion';hint.textContent='Возможно, ты имел в виду «'+suggestion+'».';box.append(hint);}
      const details=document.createElement('details'),summary=document.createElement('summary'),technical=document.createElement('pre');summary.textContent='Точное сообщение Python';technical.textContent=s.error.details||`${s.error.type}: ${s.error.message}`;details.append(summary,technical);box.append(details);out.append(box);
    }
  }
  $('outputStatus').textContent=s.status;
  if($('runStopBtn').dataset.running!==String(!!run))$('runStopBtn').innerHTML=run?'<span class="run-stop-icon" aria-hidden="true"></span>':'<i data-flaticon="play" aria-hidden="true"></i>';
  $('runStopBtn').dataset.running=String(!!run);$('runStopBtn').setAttribute('aria-pressed',String(!!run));$('runStopBtn').setAttribute('aria-label',run?'Остановить':'Запустить');$('runStopBtn').title=run?'Остановить':'Запустить · Ctrl+Enter';$('runStopBtn').hidden=isText(p);
  const input=$('inputArea');input.hidden=!run?.waiting;
  if(run?.waiting && input.dataset.key!==run.token+run.waiting){
    input.dataset.key=run.token+run.waiting;input.replaceChildren();const field=document.createElement('input');field.id='liveInput';field.autocomplete='off';field.spellcheck=false;field.setAttribute('aria-label','Ввод ответа');field.value=run.inputText||'';
    const resize=()=>{field.style.width=Math.max(2,Math.min(80,Array.from(field.value).length+1))+'ch';};resize();field.oninput=()=>{run.inputText=field.value;resize();};
    field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();answer(p,field.value);}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='d'){e.preventDefault();answer(p,'',true);}if(e.ctrlKey&&e.key.toLowerCase()==='c'&&field.selectionStart===field.selectionEnd){e.preventDefault();stop(p);}};
    input.append(field);field.focus();
  }
  if(!run?.waiting){input.dataset.key='';input.replaceChildren();}
  if(bottom||run?.waiting)out.scrollTop=out.scrollHeight;
}
function requestPaint(){if(paintScheduled)return;paintScheduled=true;requestAnimationFrame(()=>{paintScheduled=false;paintOutput();});}
let serviceReady;
function inputService(){
  return serviceReady||=(async()=>{
    if(!('serviceWorker'in navigator))throw Error('Для ввода нужен современный браузер и адрес http://localhost или HTTPS.');
    await navigator.serviceWorker.register('./input-service.js',{scope:'./'});await navigator.serviceWorker.ready;
    if(!navigator.serviceWorker.controller)await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Не удалось включить ввод. Обнови страницу.')),8000);navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(timer);resolve();},{once:true});});
    return navigator.serviceWorker.controller;
  })().catch(error=>{serviceReady=null;throw error;});
}
async function registerRun(token){const service=await inputService();await new Promise((resolve,reject)=>{const channel=new MessageChannel(),timer=setTimeout(()=>reject(Error('Не удалось подготовить ввод.')),5000);channel.port1.onmessage=()=>{clearTimeout(timer);channel.port1.close();resolve();};service.postMessage({type:'register',token},[channel.port2]);});}
function arm(p,run){clearTimeout(run.timer);run.started=performance.now();run.timer=setTimeout(()=>stop(p,{type:'TimeoutError',message:'Time limit exceeded'}),run.remaining);}
function pause(run){clearTimeout(run.timer);if(run.started)run.remaining-=performance.now()-run.started;run.started=0;}
function answer(p,value,eof=false){const run=runs.get(p.id);if(!run?.waiting)return;const seq=run.waiting;run.waiting=null;run.inputText='';state(p).output+=(eof?'[конец ввода]':value)+'\n';state(p).status='Выполняется…';navigator.serviceWorker.controller.postMessage({type:'answer',token:run.token,sequence:seq,value,eof});arm(p,run);paintOutput();}
function prewarm(){
  const p=active();
  if(!isText(p)&&/(?:^|\n)\s*(?:import\s+[^\n#;]*\bpygame\b|from\s+pygame\b)/m.test(p.code||''))prewarmGame();
  if(!isText(p))inputService().catch(()=>{});
  if(warmWorker||cachedEngines.has(activeId)||runs.size||isText(p))return;
  warmWorker=new Worker('./runner.js?v=20261203-fast2');const worker=warmWorker;
  worker.onmessage=e=>{if(e.data.type==='fatal'){worker.terminate();if(warmWorker===worker)warmWorker=null;}};
  worker.onerror=()=>{worker.terminate();if(warmWorker===worker)warmWorker=null;};worker.postMessage({type:'init'});
}
function clearEngines(keepWarm=false){for(const worker of cachedEngines.values())worker.terminate();cachedEngines.clear();if(!keepWarm){warmWorker?.terminate();warmWorker=null;}}
function finish(p,run,reuse=false){
  clearTimeout(run.timer);clearTimeout(run.loadTimer);
  if(run.worker){
    if(reuse){run.worker.onmessage=null;run.worker.onerror=null;cachedEngines.delete(p.id);cachedEngines.set(p.id,run.worker);while(cachedEngines.size>2){const first=cachedEngines.keys().next().value;cachedEngines.get(first).terminate();cachedEngines.delete(first);}}
    else run.worker.terminate();
  }
  run.game?.destroy();navigator.serviceWorker?.controller?.postMessage({type:'cancel',token:run.token});runs.delete(p.id);if(activeId===p.id){paintOutput();paintEditor();}paintTabs();
}
function stop(p,error=null){const run=p&&runs.get(p.id);if(!run)return;finish(p,run);const s=state(p);s.status=error?'Остановлено по лимиту':'Остановлено';s.error=error;s.line=null;if(!error)s.output+='\nВыполнение остановлено.\n';if(p.id===activeId)paintOutput();}
function acceptFiles(p,files){try{const safe=normalize({code:p.code,files}).files;if(JSON.stringify(safe)!==JSON.stringify(p.files)){p.files=safe;changed(p);for(const [fname,b64] of Object.entries(safe)){if(!/\.(txt|py|csv|json|md|log)$/i.test(fname))continue;let txt='';try{txt=new TextDecoder('utf-8',{fatal:true}).decode(fromBase64(b64));}catch(_){continue;}const ex=projects.find(x=>!x.archived&&!x.deleted&&x.name===fname);if(ex){if(ex.code!==txt){ex.code=txt;changed(ex);}}else{const tab=normalize({code:txt,name:fname},true);projects.push(tab);changed(tab);}}if(p.id===activeId){paintFiles();paintTabs();}}}catch(error){notice(error.message);}}
function handle(p,run,data){
  if(runs.get(p.id)!==run || run.generation!==generation)return;const s=state(p);
  if(data.type==='ready'){clearTimeout(run.loadTimer);s.status='Выполняется…';$('pyStatus').textContent='Python '+data.version+(run.game?' · Pygame-ce':'');if(!run.game)arm(p,run);}
  if(data.type==='output'){
    if(s.output.length+data.text.length>LIMITS.output){s.output+='\nВывод слишком большой. Выполнение остановлено.\n';stop(p,{type:'OutputLimitError',message:'Output limit'});return;}
    s.output+=data.text;
  }
  if(data.type==='files')acceptFiles(p,data.files);
  if(data.type==='input'){pause(run);run.waiting=data.sequence;s.status='Ждёт ответа';}
  if(data.type==='done'){s.status=data.result.ok?'Выполнено':'Ошибка';s.error=data.result.ok?null:data.result;s.line=s.error?.file===p.name?s.error.line:null;finish(p,run,data.reusable!==false);}
  if(data.type==='fatal'){s.status='Не удалось запустить';s.error={type:'RuntimeError',message:data.message,details:data.message};finish(p,run);notice('Не удалось запустить Python. Код сохранён. Проверь доступ к файлам движка или обнови страницу.');}
  if(p.id===activeId)requestPaint();
}
async function runActive(){
  const p=active();if(isText(p))return;if(runs.has(p.id)){stop(p);return;}
  if(runs.size>=3){notice('Уже запущены три программы. Останови одну перед новым запуском.');return;}
  const run={token:id(),generation,remaining:p.timeLimit*1000,waiting:null,started:0};runs.set(p.id,run);
  const s=state(p);s.output='';s.error=null;s.line=null;s.status='Загружаем Python…';paintOutput();paintTabs();
  run.loadTimer=setTimeout(()=>{if(runs.get(p.id)===run){stop(p);notice('Python не успел загрузиться. Код сохранён; попробуй запустить ещё раз.');}},60000);
  const runFiles=structuredClone(p.files);for(const pr of userProjects){if(pr.filesData)for(const [k,v] of Object.entries(pr.filesData))if(validPath(k))runFiles[k]=v;}for(const tab of projects){if(!tab.archived&&!tab.deleted&&tab.id!==p.id&&validPath(tab.name))runFiles[tab.name]=toBase64(encoder.encode(tab.code));}
  const payload={token:run.token,code:p.code,filename:p.name,files:runFiles,stdin:p.stdin,batchMode:p.batchMode};
  try{
    if(/(?:^|\n)\s*(?:import\s+[^\n#;]*\bpygame\b|from\s+pygame\b)/m.test(p.code)){
      run.game=launchGame(payload,data=>handle(p,run,data),()=>stop(p));
    }else{
      if(/\binput\s*\(/.test(p.code)){
        await registerRun(run.token);
        if(runs.get(p.id)!==run){navigator.serviceWorker.controller.postMessage({type:'cancel',token:run.token});return;}
      }
      let worker=cachedEngines.get(p.id);
      if(worker)cachedEngines.delete(p.id);
      else if(warmWorker){worker=warmWorker;warmWorker=null;}
      else if(cachedEngines.size){const idleKey=cachedEngines.keys().next().value;worker=cachedEngines.get(idleKey);cachedEngines.delete(idleKey);}
      else worker=new Worker('./runner.js?v=20261203-fast2');
      run.worker=worker;
      run.worker.onmessage=e=>handle(p,run,e.data);run.worker.onerror=e=>handle(p,run,{type:'fatal',message:e.message});run.worker.postMessage({type:'run',...payload});
    }
  }catch(error){handle(p,run,{type:'fatal',message:error.message});}
}
function download(name,bytes,type='application/octet-stream'){const url=URL.createObjectURL(new Blob([bytes],{type}));const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function ask(title,label,value,validate){return new Promise(resolve=>{const d=$('textDialog');$('textTitle').textContent=title;$('textLabel').textContent=label;$('textValue').value=value;$('textError').textContent='';d.returnValue='';$('textForm').onsubmit=e=>{if(e.submitter?.value==='ok'){const error=validate($('textValue').value);if(error){e.preventDefault();$('textError').textContent=error;}}};d.onclose=()=>resolve(d.returnValue==='ok'?$('textValue').value:null);d.showModal();$('textValue').select();});}
async function viewFile(p,name){
  if(runs.has(p.id)){notice('Останови программу перед просмотром и изменением файлов.');return;}
  fileEditing={project:p.id,name};const bytes=fromBase64(p.files[name]);let text=null;
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);if(text.includes('\0'))text=null;}catch(_){}
  $('fileTitle').textContent=name;$('fileInfo').textContent=bytes.length+' байт'+(text===null?' · двоичный файл, его можно скачать':' · текст UTF-8');$('fileContent').hidden=text===null;$('saveFile').hidden=text===null;$('fileContent').value=text||'';$('fileDialog').showModal();
}
function validName(name){return !name.trim()||name.length>180||/[\/\\\x00-\x1f]/.test(name)?'Укажи имя без слешей и служебных символов.':null;}
async function showLibrary(){
  if(isGuest())return;
  const list=$('libraryList');list.replaceChildren();$('importGuest').hidden=owner==='guest';
  for(const p of projects.filter(p=>!p.deleted).sort((a,b)=>b.updated_at.localeCompare(a.updated_at))){
    const item=document.createElement('div');item.className='library-item';item.dataset.projectId=p.id;const text=document.createElement('div');text.textContent=p.name;const small=document.createElement('small');small.textContent='Изменено '+dateText(p.updated_at)+(p.dirty?' · локальная копия':'');text.append(small);const actions=document.createElement('div');actions.className='item-actions';
    actions.append(button('Открыть',()=>{p.archived=false;activeId=p.id;changed(p);$('libraryDialog').close();render();}));
    if(owner!=='guest')actions.append(button('По датам',()=>showHistory(p)));
    actions.append(button('Удалить',()=>{p.deleted=true;p.archived=true;changed(p);item.remove();if(activeId===p.id){const next=projects.find(x=>!x.archived&&!x.deleted);if(next)activeId=next.id;else newProject();}render();}));
    item.append(text,actions);list.append(item);
  }
  if(!$('libraryDialog').open)$('libraryDialog').showModal();
}
async function showHistory(p){
  const list=$('historyList');list.textContent='Загружаем…';$('historyDialog').showModal();
  try{const g=generation,response=await request(`/api/python-studio/${p.id}/history`);if(g!==generation)return;if(!response.ok)throw Error();const data=await response.json();list.replaceChildren();if(!data.history.length)list.textContent='Сохранений на сервере пока нет.';
    for(const entry of data.history){list.append(button(dateText(entry.saved_at),async()=>{const r=await request(`/api/python-studio/${p.id}/history/${entry.day}`);if(!r.ok||g!==generation){notice('Не удалось загрузить сохранение.');return;}const row=await r.json();const copy=normalize(row.project,true);copy.archived=false;copy.deleted=false;copy.name=('Копия '+copy.name).slice(0,180);projects.push(copy);activeId=copy.id;changed(copy);$('historyDialog').close();$('libraryDialog').close();render();}));}
  }catch(_){list.textContent='Не удалось загрузить историю. Локальные работы на месте.';}
}
const projectPayload=p=>Object.fromEntries(['name','code','files','stdin','batchMode','fontSize','timeLimit','split','archived','deleted'].map(k=>[k,p[k]]));
async function request(path,options={}){return fetch(base+path,{credentials:'include',cache:'no-store',signal:AbortSignal.timeout(15000),...options});}
function scheduleSync(delay=800){clearTimeout(syncTimer);if(!lessonPaused&&!isEmbedded&&owner!=='guest')syncTimer=setTimeout(syncCloud,delay);}
function conflict(p,remote){
  const copy=normalize(p,true);copy.name=('Локальная копия '+p.name).slice(0,180);copy.archived=false;projects.push(copy);if(activeId===p.id)activeId=copy.id;
  const index=projects.indexOf(p);if(remote)projects[index]=normalize({...remote,dirty:false});else projects.splice(index,1);
  notice('Работа изменена на другом устройстве. Твой вариант сохранён отдельной вкладкой — ничего не затёрто.');
}
async function syncCloud(){
  if(lessonPaused||isEmbedded||syncing||owner==='guest'||!base)return;syncing=true;paintSave();const g=generation,currentOwner=owner;
  try{
    for(const p of [...projects]){
      if(!p.dirty||p.blocked)continue;const revision=p.revision,body=JSON.stringify({user_id:Number(currentOwner),version:p.version,project:projectPayload(p)});
      const response=await request(`/api/python-studio/${p.id}`,{method:'PUT',headers:{'Content-Type':'application/json'},body});
      if(g!==generation)return;
      if(response.status===401||response.status===403){await refreshAccount();return;}
      const data=await response.json();
      if(response.status===409){conflict(p,data.current);saveLocal();render();continue;}
      if(!response.ok){p.blocked=data.detail||'Не удалось сохранить';notice(p.blocked);continue;}
      if(String(data.user_id)!==currentOwner)throw Error('account');
      p.version=data.project.version;p.created_at=data.project.created_at;p.updated_at=data.project.updated_at;if(p.revision===revision)p.dirty=false;saveLocal();
    }
  }catch(_){if(g===generation)notice('Нет связи с сохранениями аккаунта. Локальная копия остаётся в браузере; повторим при восстановлении связи.');}
  finally{syncing=false;paintSave();if(g===generation&&projects.some(p=>p.dirty&&!p.blocked))scheduleSync(15000);}
}
async function refreshAccount(){
  if(lessonPaused||refreshBusy||!base)return;refreshBusy=true;const g=generation;
  try{
    const response=await request('/api/me');if(g!==generation)return;
    if(!response.ok&&response.status!==401)throw Error('offline');
    const next=response.ok?await response.json():null,nextOwner=next?String(next.id):'guest';user=next;
    if(owner!==nextOwner){for(const p of projects)stop(p);clearEngines(true);saveLocal();for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close('cancel');fileEditing=null;$('fileContent').value='';notice('');generation++;await loadOwner(nextOwner);}
    if(next && !isEmbedded){const expected=generation,r=await request('/api/python-studio');if(expected!==generation)return;if(r.status===404){notice('Сохранения аккаунта ещё не установлены на этом сервере. Пока сохраняем в браузере.');return;}if(!r.ok)throw Error('offline');const data=await r.json();if(String(data.user_id)!==owner)throw Error('account');
      for(const remote of data.projects){
        if(legacyLessonIds.has(remote.id)){
          const existing=projects.find(p=>p.id===remote.id);
          if(!remote.deleted){
            const del=normalize({...remote,deleted:true,archived:true,dirty:true});
            if(existing)projects[projects.indexOf(existing)]=del;else projects.push(del);
          }
          continue;
        }
        const local=projects.find(p=>p.id===remote.id);if(!local)projects.push(normalize({...remote,dirty:false}));else if(local.dirty&&local.version!==remote.version)conflict(local,remote);else if(!local.dirty&&!runs.has(local.id)&&!document.querySelector('dialog[open]')){const i=projects.indexOf(local);projects[i]=normalize({...remote,dirty:false});}
      }
      if(!projects.some(p=>p.id===activeId&&!p.archived&&!p.deleted)){const next=projects.find(p=>!p.archived&&!p.deleted);if(next)activeId=next.id;else newProject();}saveLocal();render();scheduleSync();
    }else paintSave();
  }catch(_){paintSave();}
  finally{refreshBusy=false;}
}
async function connectAccount(){
  if(['localhost','127.0.0.1'].includes(location.hostname))base='http://127.0.0.1:8010';
  else try{const r=await fetch('../../скрипты/backend-config.json',{cache:'no-store'});const config=await r.json();const url=new URL(config.url);if(url.protocol==='https:')base=url.origin;}catch(_){}
  await refreshAccount();
}

editor.addEventListener('beforeinput',()=>remember(active()));
editor.addEventListener('input',event=>saveEditor(event.inputType==='insertText'));
editor.addEventListener('scroll',syncScroll);
editor.addEventListener('keydown',event=>{
  const control=event.ctrlKey||event.metaKey;
  if(control&&event.key==='Enter'){event.preventDefault();runActive();return;}
  if(control&&event.key.toLowerCase()==='z'){event.preventDefault();travel(event.shiftKey?1:-1);return;}
  if(control&&event.key.toLowerCase()==='y'){event.preventDefault();travel(1);return;}
  if(event.isComposing)return;
  const value=editor.value,start=editor.selectionStart,end=editor.selectionEnd;
  if(isText(active())){if(event.key==='Tab'){event.preventDefault();replaceCode(value.slice(0,start)+'\t'+value.slice(end),start+1);}return;}
  if(event.key==='Tab'){
    event.preventDefault();const lineStart=value.lastIndexOf('\n',start-1)+1;
    if(start===end&&!event.shiftKey){replaceCode(value.slice(0,start)+'    '+value.slice(end),start+4);return;}
    const lineEnd=value.indexOf('\n',end>start&&value[end-1]==='\n'?end-1:end);const stop=lineEnd<0?value.length:lineEnd;
    const lines=value.slice(lineStart,stop).split('\n');let delta=0,first=0;
    const modified=lines.map((line,i)=>{const remove=event.shiftKey?(line.match(/^ {1,4}|^\t/)?.[0].length||0):0;const d=event.shiftKey?-remove:4;if(i===0)first=d;delta+=d;return event.shiftKey?line.slice(remove):'    '+line;}).join('\n');
    replaceCode(value.slice(0,lineStart)+modified+value.slice(stop),Math.max(lineStart,start+first),Math.max(lineStart,end+delta));return;
  }
  if(event.key==='Enter'&&!control){event.preventDefault();const before=value.slice(0,start),line=before.slice(before.lastIndexOf('\n')+1),indent=(line.match(/^\s*/)||[''])[0]+(line.trimEnd().endsWith(':')?'    ':'');const insert='\n'+indent;replaceCode(before+insert+value.slice(end),start+insert.length);}
});
function toggleSidebar(open){
  document.body.classList.toggle('drawer-open',open);$('sidebar').inert=!open;$('sidebarToggle').setAttribute('aria-expanded',String(open));$('sidebarBackdrop').hidden=!open||innerWidth>650;
  if(open)$('sidebarClose').focus();else if($('sidebar').contains(document.activeElement))$('sidebarToggle').focus();
}
function closeNewMenu(){$('newTabMenu').hidden=true;$('addTab').setAttribute('aria-expanded','false');}
function addDocument(text=false){closeNewMenu();toggleSidebar(false);newProject('',text?'notes.txt':'main.py');editor.focus();}
$('sidebarToggle').onclick=()=>toggleSidebar(!document.body.classList.contains('drawer-open'));$('sidebarClose').onclick=() =>toggleSidebar(false);$('sidebarBackdrop').onclick=()=>toggleSidebar(false);
$('newPython').onclick=()=>addDocument();$('addPythonTab').onclick=()=>addDocument();$('addTextTab').onclick=()=>addDocument(true);
$('runStopBtn').onclick=runActive;$('addTab').onclick=()=>{const open=$('newTabMenu').hidden;$('newTabMenu').hidden=!open;$('addTab').setAttribute('aria-expanded',String(open));};if($('openLibrary'))$('openLibrary').onclick=showLibrary;
document.addEventListener('pointerdown',event=>{if(!event.target.closest('.new-tab-control'))closeNewMenu();});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!document.querySelector('dialog[open]')){closeNewMenu();toggleSidebar(false);}});
$('output').addEventListener('click',event=>{if(runs.get(activeId)?.waiting&&window.getSelection()?.isCollapsed&&!event.target.closest('details'))$('liveInput')?.focus();});
$('clearOutput').onclick=()=>{const s=state(active());s.output='';s.error=null;s.line=null;paintOutput();paintEditor();};

for(const field of ['fontSize','timeLimit'])$(field).onchange=()=>{const p=active();p[field]=+$(field).value;changed(p);render();};


$('exportCode').onclick=()=>download(active().name,active().code,isText(active())?'text/plain;charset=utf-8':'text/x-python;charset=utf-8');
$('importCode').onclick=()=>$('codeUpload').click();if($('addFiles'))$('addFiles').onclick=()=>$('assetUpload').click();
$('codeUpload').onchange=async event=>{try{const f=event.target.files[0];if(!f)return;if(f.size>LIMITS.code)throw Error('Файл должен занимать не больше 256 КБ.');const bytes=new Uint8Array(await f.arrayBuffer());const code=new TextDecoder('utf-8',{fatal:true}).decode(bytes);toggleSidebar(false);newProject(code,f.name);}catch(error){notice('Не удалось открыть файл: '+error.message);}event.target.value='';};
$('projectUpload').onchange=async event=>{try{const f=event.target.files[0];if(!f)return;if(f.size>12*1024*1024)throw Error('Проект слишком большой.');const data=JSON.parse(await f.text());if(data.format!=='python-studio-v2')throw Error('Это не копия проекта мастерской.');const p=normalize(data.project,true);p.archived=false;p.deleted=false;projects.push(p);activeId=p.id;changed(p);render();}catch(error){notice('Не удалось открыть проект: '+error.message);}event.target.value='';};
$('assetUpload').onchange=async event=>{if(window._uploadTargetProject){const pr=window._uploadTargetProject;window._uploadTargetProject=null;if(!pr.filesData)pr.filesData={};for(const f of event.target.files){if(!pr.files.includes(f.name))pr.files.push(f.name);pr.filesData[f.name]=toBase64(new Uint8Array(await f.arrayBuffer()));}saveUserProjects();renderUserProjects();event.target.value='';return;}const p=active();if(runs.has(p.id)){notice('Останови программу перед изменением файлов.');event.target.value='';return;}try{const files={...p.files};for(const f of event.target.files){if(f.size>LIMITS.file)throw Error('Файл '+f.name+' больше 2 МБ.');if(!validPath(f.name))throw Error('Некорректное имя файла.');if(Object.hasOwn(files,f.name))throw Error('Файл '+f.name+' уже есть. Переименуй загружаемый файл, чтобы не потерять старый.');Object.defineProperty(files,f.name,{value:toBase64(new Uint8Array(await f.arrayBuffer())),enumerable:true,writable:true,configurable:true});}p.files=normalize({code:p.code,files}).files;changed(p);paintFiles();}catch(error){notice(error.message);}event.target.value='';};

$('downloadFile').onclick=()=>{const p=projects.find(p=>p.id===fileEditing?.project);if(p)download(fileEditing.name,fromBase64(p.files[fileEditing.name]));};
$('saveFile').onclick=()=>{const p=projects.find(p=>p.id===fileEditing?.project);if(!p||runs.has(p.id))return;const bytes=encoder.encode($('fileContent').value);if(bytes.length>LIMITS.file){notice('Файл больше 2 МБ.');return;}const files={...p.files,[fileEditing.name]:toBase64(bytes)};try{p.files=normalize({code:p.code,files}).files;changed(p);$('fileDialog').close();paintFiles();}catch(error){notice(error.message);}};
$('deleteFile').onclick=()=>{const p=projects.find(p=>p.id===fileEditing?.project);if(!p||runs.has(p.id))return;delete p.files[fileEditing.name];changed(p);$('fileDialog').close();paintFiles();notice('Файл удалён из проекта.');};
$('importGuest').onclick=()=>{try{const cached=JSON.parse(readStorage('python-studio-v2:guest','null',sessionStorage));for(const row of cached?.projects||[]){if(row.deleted)continue;const p=normalize(row,true);p.archived=true;projects.push(p);changed(p);}showLibrary();notice('Гостевые работы скопированы в аккаунт. Оригиналы гостя сохранены.');}catch(_){notice('Не удалось прочитать гостевые работы.');}};
function closeAccountMenu(){if($('accountMenu')){$('accountMenu').hidden=true;$('accountButton').setAttribute('aria-expanded','false');}}
$('accountButton').onclick=e=>{
  if(!base){notice('Адрес личного кабинета пока не настроен.');return;}
  if(!user){location.assign(base+'/login?return_to='+encodeURIComponent(location.href));return;}
  e.stopPropagation();
  const menu=$('accountMenu');
  if(!menu){location.assign(base+'/?return_to='+encodeURIComponent(location.href));return;}
  const open=menu.hidden;
  menu.hidden=!open;
  $('accountButton').setAttribute('aria-expanded',String(open));
};
if($('accountLogoutBtn'))$('accountLogoutBtn').onclick=async()=>{
  closeAccountMenu();
  try{localStorage.removeItem('alasster_auth_user');localStorage.removeItem('alasster_logged_in');}catch(_){}
  if(base){
    try{
      const isCross=new URL(base,location.href).origin!==location.origin;
      if(isCross){location.assign(base+'/logout?return_to='+encodeURIComponent(location.href));return;}
      await fetch(base+'/api/logout',{method:'POST',credentials:'include'});
    }catch(_){}
  }
  await refreshAccount();
};
if (new URLSearchParams(location.search).get('pip') === '1') {
  document.body.classList.add('is-pip');
}
if (new URLSearchParams(location.search).get('embedded') === '1') {
  document.body.classList.add('is-embedded');
}
let studioPipWin = null;
if ($('pipStudioBtn')) {
  $('pipStudioBtn').onclick = async () => {
    if (window.parent !== window && window.parent.PythonLessonStudio) {
      try { await window.parent.PythonLessonStudio.openPip(); }
      catch (_) { notice('Не удалось открыть PiP. Разреши всплывающие окна и попробуй ещё раз.'); }
      return;
    }
    try { saveLocal(); } catch (_) {}
    const pipUrl = new URL('./index.html?pip=1', location.href).href;
    if ('documentPictureInPicture' in window) {
      if (studioPipWin && !studioPipWin.closed) { studioPipWin.focus(); return; }
      try {
        const pip = await window.documentPictureInPicture.requestWindow({ width: 560, height: 680 });
        studioPipWin = pip;
        const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#e9ecf4';
        pip.document.title = 'Python мастерская';
        const st = pip.document.createElement('style');
        st.textContent = `html,body{margin:0;width:100%;height:100%;overflow:hidden;background:${bg}}iframe{width:100%;height:100%;border:0;display:block}`;
        pip.document.head.append(st);
        try {
          for (let i = 0; i < sessionStorage.length; i++) {
            const k = sessionStorage.key(i);
            if (k) pip.sessionStorage.setItem(k, sessionStorage.getItem(k));
          }
        } catch (_) {}
        const frame = pip.document.createElement('iframe');
        frame.src = pipUrl;
        frame.allow = 'autoplay; fullscreen; clipboard-read; clipboard-write';
        frame.allowFullscreen = true;
        pip.document.body.append(frame);
        pip.addEventListener('pagehide', () => {
          studioPipWin = null;
          try {
            const gKey = 'python-studio-v2:guest';
            const updated = pip.sessionStorage.getItem(gKey);
            if (updated) sessionStorage.setItem(gKey, updated);
          } catch (_) {}
          if (isGuest()) loadOwner('guest');
          else refreshAccount();
        }, { once: true });
        return;
      } catch (_) {
        studioPipWin = null;
      }
    }
    const popup = window.open(pipUrl, 'python-studio-pip', 'popup,width=560,height=680');
    if (!popup) notice('Разрешите всплывающие окна в браузере, чтобы открыть отдельное окно.');
  };
}
function syncGuestSettingsUI() {
  const menu = $('guestSettingsMenu');
  if (!menu) return;
  const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  const style = document.documentElement.dataset.style || 'default';
  const p = active();
  menu.querySelectorAll('[data-gs-theme]').forEach(b => b.classList.toggle('is-active', b.dataset.gsTheme === theme));
  menu.querySelectorAll('[data-gs-style]').forEach(b => b.classList.toggle('is-active', b.dataset.gsStyle === style));
  if (p) {
    if ($('gsFontVal')) $('gsFontVal').textContent = p.fontSize + ' px';
    if ($('gsFontDec')) $('gsFontDec').disabled = p.fontSize <= FONT_SIZES[0];
    if ($('gsFontInc')) $('gsFontInc').disabled = p.fontSize >= FONT_SIZES[FONT_SIZES.length - 1];
    menu.querySelectorAll('[data-gs-time]').forEach(b => b.classList.toggle('is-active', Number(b.dataset.gsTime) === p.timeLimit));
  }
}
function closeGuestSettings() {
  if ($('guestSettingsMenu')) {
    $('guestSettingsMenu').hidden = true;
    $('guestSettingsBtn')?.setAttribute('aria-expanded', 'false');
  }
}
if ($('guestSettingsBtn') && $('guestSettingsMenu')) {
  $('guestSettingsBtn').onclick = e => {
    e.stopPropagation();
    closeAccountMenu();
    const open = $('guestSettingsMenu').hidden;
    $('guestSettingsMenu').hidden = !open;
    $('guestSettingsBtn').setAttribute('aria-expanded', String(open));
    if (open) syncGuestSettingsUI();
  };
  $('guestSettingsMenu').querySelectorAll('[data-gs-theme]').forEach(btn => {
    btn.onclick = () => {
      const mode = btn.dataset.gsTheme === 'dark' ? 'dark' : 'light';
      applyTheme(mode);
      try { localStorage.setItem('python-studio-theme', mode); } catch (_) {}
      syncGuestSettingsUI();
    };
  });
  $('guestSettingsMenu').querySelectorAll('[data-gs-style]').forEach(btn => {
    btn.onclick = () => {
      const preset = btn.dataset.gsStyle;
      applyStyle(preset);
      try { localStorage.setItem('python-studio-style', preset); } catch (_) {}
      syncGuestSettingsUI();
    };
  });
  $('guestSettingsMenu').querySelectorAll('[data-gs-time]').forEach(btn => {
    btn.onclick = () => {
      const p = active(); if (!p) return;
      p.timeLimit = Number(btn.dataset.gsTime);
      changed(p); render(); syncGuestSettingsUI();
    };
  });
  const stepFont = delta => {
    const p = active(); if (!p) return;
    const i = FONT_SIZES.indexOf(p.fontSize);
    const nextIdx = Math.max(0, Math.min(FONT_SIZES.length - 1, (i < 0 ? 1 : i) + delta));
    p.fontSize = FONT_SIZES[nextIdx];
    try { localStorage.setItem('python-studio-font-size', String(p.fontSize)); } catch (_) {}
    changed(p); render(); syncGuestSettingsUI();
  };
  if ($('gsFontDec')) $('gsFontDec').onclick = () => stepFont(-1);
  if ($('gsFontInc')) $('gsFontInc').onclick = () => stepFont(1);
}
document.addEventListener('click',e=>{if(!e.target.closest('.account-control'))closeAccountMenu();if(!e.target.closest('.guest-settings-control'))closeGuestSettings();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('guestSettingsMenu')&&!$('guestSettingsMenu').hidden){closeGuestSettings();$('guestSettingsBtn')?.focus();}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('accountMenu')&&!$('accountMenu').hidden){closeAccountMenu();$('accountButton').focus();}});
const divider=$('paneDivider');let splitRaf=0,splitY=0;function splitAt(clientY){splitY=clientY;if(splitRaf)return;splitRaf=requestAnimationFrame(()=>{splitRaf=0;const p=active(),rect=$('panes').getBoundingClientRect();p.split=Math.max(25,Math.min(80,(splitY-rect.top)/rect.height*100));$('panes').style.setProperty('--split',p.split+'%');divider.setAttribute('aria-valuenow',Math.round(p.split));});}
divider.onpointerdown=event=>{divider.setPointerCapture(event.pointerId);divider.onpointermove=e=>splitAt(e.clientY);divider.onpointerup=()=>{divider.onpointermove=null;changed(active());};};
divider.onkeydown=event=>{if(!['ArrowUp','ArrowDown'].includes(event.key))return;event.preventDefault();const p=active();p.split=Math.max(25,Math.min(80,p.split+(event.key==='ArrowUp'?-5:5)));changed(p);render();};
window.addEventListener('focus',refreshAccount);window.addEventListener('online',()=>{refreshAccount();scheduleSync(0);});window.addEventListener('storage',event=>{if(event.key==='alasster_auth_user'||event.key==='alasster_logged_in')refreshAccount();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(localPending)saveLocal();scheduleSync(0);}else refreshAccount();});
window.addEventListener('beforeunload',event=>{if(lessonPaused)return;if(localPending)saveLocal();if(!localOK||(!isEmbedded&&projects.some(p=>p.dirty&&owner!=='guest'))){event.preventDefault();event.returnValue='';}});
$('workspace').inert=true;$('addTab').disabled=true;if($('openLibrary'))$('openLibrary').disabled=true;
let initialOwner='guest';
try{const cachedUser=JSON.parse(localStorage.getItem('alasster_auth_user')||'null');if(cachedUser?.id){user=cachedUser;initialOwner=String(cachedUser.id);}}catch(_){}
// Start Pyodide & input service worker immediately without waiting for IndexedDB/account fetch.
inputService().catch(()=>{});
if(!warmWorker){warmWorker=new Worker('./runner.js?v=20261203-fast2');const w=warmWorker;w.onmessage=e=>{if(e.data.type==='fatal'){w.terminate();if(warmWorker===w)warmWorker=null;}};w.onerror=()=>{w.terminate();if(warmWorker===w)warmWorker=null;};w.postMessage({type:'init'});}
loadOwner(initialOwner).then(()=>{$('workspace').inert=false;$('addTab').disabled=false;if($('openLibrary'))$('openLibrary').disabled=false;window.PythonStudio.ready=true;if(window.parent!==window)window.parent.PythonLessonStudio?.connect(window);connectAccount();}).catch(error=>notice('Не удалось открыть сохранения. '+error.message));

$('clearLibrary').onclick=()=>{for(const p of projects){if(!p.deleted){stop(p);cachedEngines.get(p.id)?.terminate();cachedEngines.delete(p.id);p.deleted=true;p.archived=true;changed(p);}}$('libraryList').replaceChildren();newProject();};

function enhanceSelect(sel){if(!sel||sel.dataset.neo)return;sel.dataset.neo='1';sel.hidden=true;const wrap=document.createElement('div');wrap.className='neo-select';const btn=document.createElement('button');btn.type='button';btn.className='neo-select-btn';const menu=document.createElement('div');menu.className='neo-select-menu';menu.hidden=true;const sync=()=>{const opt=sel.options[sel.selectedIndex];btn.innerHTML=`<span>${opt?opt.text:''}</span><span aria-hidden="true">▾</span>`;menu.querySelectorAll('button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.val===sel.value)));};sel._neoSync=sync;for(const opt of sel.options){const item=document.createElement('button');item.type='button';item.textContent=opt.text;item.dataset.val=opt.value;item.onclick=()=>{sel.value=opt.value;sel.dispatchEvent(new Event('change'));sync();menu.hidden=true;};menu.append(item);}btn.onclick=e=>{e.stopPropagation();document.querySelectorAll('.neo-select-menu').forEach(m=>{if(m!==menu)m.hidden=true;});menu.hidden=!menu.hidden;};document.addEventListener('click',()=>{menu.hidden=true;});sel.addEventListener('change',sync);wrap.append(btn,menu);sel.after(wrap);sync();}
enhanceSelect($('themeMode'));enhanceSelect($('stylePreset'));enhanceSelect($('fontSize'));enhanceSelect($('timeLimit'));
const STYLE_PRESETS = ['default', 'nord', 'dracula', 'monokai', 'tokyo', 'gruvbox'];
function applyTheme(mode) {
  const dark = mode === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || (dark ? '#1b1f2a' : '#e9ecf4'));
  if ($('themeMode')) { $('themeMode').value = dark ? 'dark' : 'light'; $('themeMode')._neoSync?.(); }
}
function applyStyle(preset) {
  const safe = STYLE_PRESETS.includes(preset) ? preset : 'default';
  document.documentElement.dataset.style = safe;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#e9ecf4');
  if ($('stylePreset')) { $('stylePreset').value = safe; $('stylePreset')._neoSync?.(); }
}
try {
  applyStyle(localStorage.getItem('python-studio-style') || 'default');
  applyTheme(localStorage.getItem('python-studio-theme') === 'dark' ? 'dark' : 'light');
} catch (_) { applyStyle('default'); applyTheme('light'); }
if ($('themeMode')) $('themeMode').onchange = () => {
  const mode = $('themeMode').value === 'dark' ? 'dark' : 'light';
  applyTheme(mode);
  try { localStorage.setItem('python-studio-theme', mode); } catch (_) {}
};
if ($('stylePreset')) $('stylePreset').onchange = () => {
  const preset = $('stylePreset').value;
  applyStyle(preset);
  try { localStorage.setItem('python-studio-style', preset); } catch (_) {}
};

function renderLibraryInline(){const box=$('libraryInline');if(!box)return;box.replaceChildren();const items=projects.filter(p=>!p.deleted).sort((a,b)=>(b.updated_at||'').localeCompare(a.updated_at||''));if(!items.length){const empty=document.createElement('small');empty.textContent='Пока нет сохранённых работ';box.append(empty);return;}for(const p of items){const row=document.createElement('div');row.className='lib-inline-row';const openBtn=button(p.name,()=>{p.archived=false;activeId=p.id;changed(p);toggleSidebar(false);render();});openBtn.className='lib-inline-name';const delBtn=button('×',()=>{stop(p);cachedEngines.get(p.id)?.terminate();cachedEngines.delete(p.id);p.deleted=true;p.archived=true;changed(p);row.remove();if(activeId===p.id){const next=projects.find(x=>!x.archived&&!x.deleted);if(next)activeId=next.id;else newProject();}render();},'Удалить '+p.name);delBtn.className='lib-inline-del';row.append(openBtn,delBtn);box.append(row);}}
if($('libraryDetails'))$('libraryDetails').ontoggle=()=>{if($('libraryDetails').open)renderLibraryInline();};
if($('clearLibraryInline'))$('clearLibraryInline').onclick=()=>{for(const p of projects){if(!p.deleted){stop(p);cachedEngines.get(p.id)?.terminate();cachedEngines.delete(p.id);p.deleted=true;p.archived=true;changed(p);}}renderLibraryInline();newProject();};
document.addEventListener('pointerdown',e=>{if(document.body.classList.contains('drawer-open')&&!$('sidebar').contains(e.target)&&!$('sidebarToggle').contains(e.target)&&!e.target.closest('dialog'))toggleSidebar(false);});

if($('createProjectBtn'))$('createProjectBtn').onclick=async()=>{const name=await ask('Новый проект','Название проекта','Мой проект',v=>!v.trim()?'Укажите название проекта.':null);if(name===null)return;const fname=name.trim().endsWith('.py')?name.trim():name.trim()+'.py';toggleSidebar(false);newProject('',fname,{});};

function loadUserProjects(){if(isEmbedded){userProjects=[];return;}try{userProjects=JSON.parse(backingStore().getItem('py_user_projects_'+owner)||'[]');}catch(_){userProjects=[];}}
function saveUserProjects(){if(isEmbedded)return;try{backingStore().setItem('py_user_projects_'+owner,JSON.stringify(userProjects));}catch(_){}}
function buildTree(paths){const root={dirs:{},files:[]};for(const p of paths){const isDir=p.endsWith('/');const parts=(isDir?p.slice(0,-1):p).split('/').filter(Boolean);let cur=root;for(let i=0;i<parts.length;i++){const part=parts[i];if(isDir||i<parts.length-1){if(!cur.dirs[part])cur.dirs[part]={dirs:{},files:[]};cur=cur.dirs[part];}else{cur.files.push({name:part,path:p});}}}return root;}
function renderUserProjects(){const box=$('projectsList');if(!box)return;box.replaceChildren();for(const pr of userProjects){const det=document.createElement('details');det.className='project-folder';det.open=true;const sum=document.createElement('summary');sum.className='project-summary';const title=document.createElement('span');title.className='project-title';title.textContent=pr.name;let pClickT=0;sum.onclick=e=>{if(e.target.closest('.project-actions')||e.target.tagName==='INPUT')return;e.preventDefault();clearTimeout(pClickT);pClickT=setTimeout(()=>{det.open=!det.open;},220);};title.ondblclick=e=>{clearTimeout(pClickT);e.preventDefault();e.stopPropagation();inlineRename(title,pr.name,v=>{pr.name=v;saveUserProjects();renderUserProjects();});};const acts=document.createElement('span');acts.className='project-actions';const menuBtn=button('⋯',e=>{e.preventDefault();e.stopPropagation();document.querySelectorAll('.project-menu').forEach(m=>{if(m!==menu)m.hidden=true;});menu.hidden=!menu.hidden;},'Действия с проектом');menuBtn.className='project-act-btn';const menu=document.createElement('div');menu.className='project-menu';menu.hidden=true;const mkItem=(icon,label,fn)=>{const b=button('',e=>{e.preventDefault();e.stopPropagation();menu.hidden=true;fn();});b.innerHTML=`${ICONS[icon]}<span>${label}</span>`;return b;};menu.append(mkItem('plus','Новый .py',async()=>{const fn=await ask('Новый файл в '+pr.name,'Имя файла','main.py',v=>validName(v.trim()));if(!fn)return;const f=fn.trim();if(!pr.files.includes(f))pr.files.push(f);saveUserProjects();renderUserProjects();newProject('',f,{});}),mkItem('folder','Новая папка',async()=>{const dn=await ask('Новая папка в '+pr.name,'Имя папки','Новая папка',v=>!v.trim()||v.includes('..')?'Некорректное имя.':null);if(!dn)return;const d=dn.trim().replace(/\/+$/,'')+'/';if(!pr.files.includes(d))pr.files.push(d);saveUserProjects();renderUserProjects();}),mkItem('clip','Добавить файлы…',()=>{window._uploadTargetProject=pr;$('assetUpload').click();}),mkItem('download','Скачать проект',()=>{const entries=pr.files.filter(f=>!f.endsWith('/')).map(f=>{if(pr.filesData&&pr.filesData[f])return{name:f,bytes:fromBase64(pr.filesData[f])};const ex=projects.find(x=>!x.deleted&&x.name===f.split('/').pop());return{name:f,bytes:encoder.encode(ex?ex.code:'')};});download(pr.name+'.zip',makeZip(entries),'application/zip');}),mkItem('cross','Удалить проект',async()=>{if(!await askConfirm('Удалить проект «'+pr.name+'»?'))return;userProjects=userProjects.filter(x=>x.id!==pr.id);saveUserProjects();renderUserProjects();}));acts.append(menuBtn,menu);sum.append(title,acts);const movePath=(oldPath,targetDir)=>{const base=oldPath.split('/').pop();const newPath=targetDir?targetDir+base:base;if(newPath===oldPath)return;pr.files=pr.files.filter(x=>x!==oldPath);if(!pr.files.includes(newPath))pr.files.push(newPath);if(pr.filesData&&pr.filesData[oldPath]!==undefined){pr.filesData[newPath]=pr.filesData[oldPath];delete pr.filesData[oldPath];}saveUserProjects();renderUserProjects();};const bindDrop=(el,targetDir)=>{el.ondragover=e=>{e.preventDefault();e.stopPropagation();el.classList.add('is-drop-target');};el.ondragleave=e=>{e.stopPropagation();el.classList.remove('is-drop-target');};el.ondrop=e=>{e.preventDefault();e.stopPropagation();el.classList.remove('is-drop-target');const src=e.dataTransfer.getData('text/plain');if(src)movePath(src,targetDir);};};bindDrop(sum,'');const grp=document.createElement('div');grp.className='drawer-group';const filesWrap=document.createElement('div');filesWrap.className='project-files';bindDrop(filesWrap,'');const renderNode=(node,prefix,container)=>{const dirNames=Object.keys(node.dirs).sort((a,b)=>a.localeCompare(b,'ru'));for(const d of dirNames){const dirPath=prefix+d+'/';const dEl=document.createElement('details');dEl.className='tree-dir';dEl.open=true;const dSum=document.createElement('summary');dSum.className='lib-inline-row tree-dir-sum';const dLabel=document.createElement('span');dLabel.className='lib-inline-name';dLabel.textContent='📁 '+d;let dClickT=0;dSum.onclick=e=>{if(e.target.closest('.lib-inline-del')||e.target.tagName==='INPUT')return;e.preventDefault();clearTimeout(dClickT);dClickT=setTimeout(()=>{dEl.open=!dEl.open;},220);};dLabel.ondblclick=e=>{clearTimeout(dClickT);e.preventDefault();e.stopPropagation();inlineRename(dLabel,d,v=>{if(v.includes('..')||v.includes('/')){renderUserProjects();return;}const newDir=prefix+v+'/';pr.files=pr.files.map(x=>x===dirPath?newDir:x.startsWith(dirPath)?newDir+x.slice(dirPath.length):x);saveUserProjects();renderUserProjects();});};const dDel=button('×',async e=>{e.preventDefault();e.stopPropagation();if(!await askConfirm('Удалить папку «'+d+'» и все файлы в ней?'))return;pr.files=pr.files.filter(x=>x!==dirPath&&!x.startsWith(dirPath));saveUserProjects();renderUserProjects();});dDel.className='lib-inline-del';dSum.append(dLabel,dDel);bindDrop(dSum,dirPath);const dBody=document.createElement('div');dBody.className='tree-children';bindDrop(dBody,dirPath);renderNode(node.dirs[d],dirPath,dBody);dEl.append(dSum,dBody);container.append(dEl);}const sortedFiles=[...node.files].sort((a,b)=>a.name.localeCompare(b.name,'ru'));for(const f of sortedFiles){const row=document.createElement('div');row.className='lib-inline-row';row.draggable=true;row.ondragstart=e=>{e.stopPropagation();e.dataTransfer.setData('text/plain',f.path);};let clickT=0;const openF=button(f.name,()=>{clearTimeout(clickT);clickT=setTimeout(()=>{const ex=projects.find(x=>!x.deleted&&x.name===f.name);if(ex){ex.archived=false;activeId=ex.id;render();}else newProject('',f.name,{});toggleSidebar(false);},220);});openF.className='lib-inline-name';openF.ondblclick=e=>{clearTimeout(clickT);e.preventDefault();e.stopPropagation();inlineRename(openF,f.name,v=>{if(validName(v)){renderUserProjects();return;}const newPath=prefix+v;pr.files=pr.files.map(x=>x===f.path?newPath:x);if(pr.filesData&&pr.filesData[f.path]!==undefined){pr.filesData[newPath]=pr.filesData[f.path];delete pr.filesData[f.path];}const ex=projects.find(x=>!x.deleted&&x.name===f.name);if(ex){ex.name=v;changed(ex);render();}saveUserProjects();renderUserProjects();});};const delF=button('×',async()=>{if(!await askConfirm('Удалить файл «'+f.name+'»?'))return;pr.files=pr.files.filter(x=>x!==f.path);saveUserProjects();renderUserProjects();});delF.className='lib-inline-del';row.append(openF,delF);container.append(row);}};renderNode(buildTree(pr.files),'',filesWrap);grp.append(filesWrap);det.append(sum,grp);box.append(det);}}
document.addEventListener('click',()=>document.querySelectorAll('.project-menu').forEach(m=>{m.hidden=true;}));
loadUserProjects();renderUserProjects();
if($('createProjectBtn'))$('createProjectBtn').onclick=async()=>{const name=await ask('Новый проект','Название проекта','Мой проект',v=>!v.trim()?'Укажите название проекта.':null);if(name===null)return;const pname=name.trim().replace(/\.py$/i,'');userProjects.push({id:crypto.randomUUID(),name:pname,files:['main.py']});saveUserProjects();renderUserProjects();};

function askConfirm(text){return new Promise(res=>{const d=$('confirmDialog');$('confirmText').textContent=text;d.onclose=()=>res(d.returnValue==='ok');d.showModal();});}

function crc32(b){let c=-1;for(let i=0;i<b.length;i++){c^=b[i];for(let k=0;k<8;k++)c=(c>>>1)^(0xedb88320&-(c&1));}return(c^-1)>>>0;}
function makeZip(entries){const enc=new TextEncoder(),parts=[],central=[];let off=0;for(const {name,bytes}of entries){const nb=enc.encode(name),c=crc32(bytes),lh=new Uint8Array(30+nb.length),lv=new DataView(lh.buffer);lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(8,0,true);lv.setUint32(14,c,true);lv.setUint32(18,bytes.length,true);lv.setUint32(22,bytes.length,true);lv.setUint16(26,nb.length,true);lh.set(nb,30);parts.push(lh,bytes);const ch=new Uint8Array(46+nb.length),cv=new DataView(ch.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint32(16,c,true);cv.setUint32(20,bytes.length,true);cv.setUint32(24,bytes.length,true);cv.setUint16(28,nb.length,true);cv.setUint32(42,off,true);ch.set(nb,46);central.push(ch);off+=lh.length+bytes.length;}const csz=central.reduce((s,a)=>s+a.length,0),eocd=new Uint8Array(22),ev=new DataView(eocd.buffer);ev.setUint32(0,0x06054b50,true);ev.setUint16(8,entries.length,true);ev.setUint16(10,entries.length,true);ev.setUint32(12,csz,true);ev.setUint32(16,off,true);return new Blob([...parts,...central,eocd],{type:'application/zip'});}

function inlineRename(el,val,onSave){const inp=document.createElement('input');inp.className='tab-name-input';inp.style.width='100%';inp.value=val;el.replaceWith(inp);let done=false;const commit=()=>{if(done)return;done=true;const v=inp.value.trim();if(v&&v!==val)onSave(v);else renderUserProjects();};inp.onclick=e=>e.stopPropagation();inp.ondblclick=e=>e.stopPropagation();inp.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();commit();}if(e.key==='Escape'){done=true;renderUserProjects();}};inp.onblur=commit;inp.focus();const dot=inp.value.lastIndexOf('.');if(dot>0)inp.setSelectionRange(0,dot);else inp.select();}
