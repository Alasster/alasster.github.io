const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const bridge = fs.readFileSync(path.join(root, 'скрипты/python-lesson-studio.js'), 'utf8');
const basics = fs.readFileSync(path.join(root, 'скрипты/python-basics.js'), 'utf8');
const studioSource = fs.readFileSync(path.join(root, 'playground/python/editor.js'), 'utf8');

function storage() {
  const values = new Map();
  return {get length(){return values.size;}, key:i=>[...values.keys()][i],
    getItem:k=>values.get(k)??null, setItem:(k,v)=>values.set(k,String(v)), removeItem:k=>values.delete(k)};
}
function node() {
  return {children:[], value:'', listeners:{}, classList:{toggle(){},add(){}},
    append(...items){this.children.push(...items);}, replaceChildren(...items){this.children=items;},
    addEventListener(event,callback){this.listeners[event]=callback;}, remove(){}, focus(){}, setSelectionRange(){}, scrollIntoView(){}};
}
function child(owner='guest') {
  const listeners=new Set();
  const state={owner,code:'',project:'lesson-project',runs:0,paused:false,resumed:false};
  const win={document:{body:node()},state};
  win.PythonStudio={ready:true,get owner(){return state.owner;},
    subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},
    setLessonCode(number,code){state.code=code;return state.project;},
    run(){state.runs++;},focus(){state.focused=true;},
    pause(){state.paused=true;},flush(){state.flushed=true;},
    async resume(){state.resumed=true;}};
  win.change=(code,project=state.project)=>{state.code=code;for(const fn of listeners)fn({owner:state.owner,code,project});};
  return win;
}

module.exports = (async () => {
  // Execute the actual studio API with isolated projects and storage.
  const cache=storage(), projects=[{id:'existing',name:'main.py',code:'DO NOT OVERWRITE',files:{asset:'keep'}}];
  const env={window:{},queueMicrotask,Number,Error,Object,Set,Map,encoder:new TextEncoder(),LIMITS:{code:262144},
    projects,activeId:'existing',owner:'guest',generation:0,localTimer:0,syncTimer:0,
    runs:new Map(),editor:node(),readStorage:k=>cache.getItem(k),backingStore:()=>cache,
    validPath:name=>!name.includes('..'),packText:text=>Buffer.from(text).toString('base64'),
    active(){return projects.find(p=>p.id===env.activeId);},
    newProject(code,name,files){const p={id:'p'+projects.length,name,code,files};projects.push(p);env.activeId=p.id;return p;},
    stop(){},clearEngines(){},clearTimeout(){},saveLocal(){},changed(){},render(){},runActive(){},
    async loadOwner(){},refreshAccount(){}};
  vm.createContext(env);
  vm.runInContext(studioSource.slice(studioSource.indexOf('const lessonSubscribers'),studioSource.indexOf('const state = p')),env);
  const api=env.window.PythonStudio;
  const id=api.setLessonCode(1,'print(1)',{'notes.txt':'hello'});
  assert.equal(projects[0].code,'DO NOT OVERWRITE');
  assert.equal(projects[0].files.asset,'keep');
  assert.equal(projects.find(p=>p.id===id).files['notes.txt'],Buffer.from('hello').toString('base64'));
  assert.equal(api.setLessonCode(1,'',{}),id);
  assert.equal(projects.find(p=>p.id===id).code,'');
  assert.notEqual(api.setLessonCode(2,'print(2)'),id);
  env.owner='2';assert.notEqual(api.setLessonCode(1,'private'),id);
  assert.throws(()=>api.setLessonCode(18,'bad'));
  assert.throws(()=>api.setLessonCode(1,'x'.repeat(262145)));

  // Run the real parent bridge and real lesson task/example handlers.
  let expectedOwner='guest', currentTask=null;
  const drafts={}, edits=[], elements={rightPanel:node()}, frames=[];
  const main=child();
  const pip={closed:false,document:{body:node(),head:node(),createElement:node},sessionStorage:storage(),listeners:{},
    addEventListener(event,fn){this.listeners[event]=fn;},focus(){}};
  const context={console,URL,innerWidth:1440,matchMedia:()=>({matches:false}),vfsFiles:{},sessionStorage:storage(),
    location:{href:'https://example.test/Python/1.html'},
    document:{getElementById:id=>elements[id],querySelector:()=>elements.rightPanel.children[0],createElement(tag){const el=node();if(tag==='iframe'){el.contentWindow=frames.length?child():main;frames.push(el);}return el;}},
    PythonProgress:{owner:()=>expectedOwner,lessonDraft:()=>null,
      open(id,starter){currentTask=id;return drafts[id]??starter;},detach(){currentTask=null;},
      edit(code){if(currentTask)drafts[currentTask]=code;edits.push(code);}},
    clearErrorHighlight(){},currentLesson:{num:1,starter:'print("starter")',examples:{default:'print("example")'}},
    onEditorInput(){context.PythonLessonStudio.sync();context.PythonProgress.edit(elements.codeEditor.value);},
    runCode(){context.PythonLessonStudio.run();},addEventListener(){},
    documentPictureInPicture:{async requestWindow(){return pip;}}};
  context.window=context;vm.createContext(context);vm.runInContext(bridge,context);
  const adapter=context.PythonLessonStudio;
  adapter.init(context.currentLesson);
  elements.codeEditor=elements.rightPanel.children.find(el=>el.id==='codeEditor');
  adapter.connect(main);
  assert.equal(main.state.code,'print("starter")');
  vm.runInContext(basics.slice(basics.indexOf('function startTaskInEditor'),basics.indexOf('function copyCode')),context);
  vm.runInContext(basics.slice(basics.indexOf('function runCodeFromBlock'),basics.indexOf('// Legacy global aliases')),context);
  context.startTaskInEditor(1,'Find the sum','task-001');
  assert.match(main.state.code,/Find the sum/);
  main.change('print("solution one")');
  context.startTaskInEditor(2,'Find the maximum','task-002');
  main.change('print("solution two")');
  context.startTaskInEditor(1,'Find the sum','task-001');
  assert.equal(main.state.code,'print("solution one")');
  elements.sample={textContent:'print("block")'};
  context.runCodeFromBlock('sample');assert.equal(main.state.runs,1);
  assert.equal(main.state.code,'print("block")\n');assert.equal(currentTask,null);
  context.loadLessonExample();assert.equal(main.state.runs,2);
  assert.equal(main.state.code,'print("example")');
  main.change('private', 'another-project');assert.equal(currentTask,null);
  expectedOwner='2';elements.codeEditor.value='account two';adapter.sync();
  assert.notEqual(main.state.code,'account two');
  main.state.owner='2';main.change('other account cached');
  assert.equal(main.state.code,'account two');

  // PiP changes and project files return to the embedded frame; background editor is paused.
  expectedOwner='guest';main.state.owner='guest';main.lessonOwner='guest';
  elements.codeEditor.value='before pip';adapter.sync();
  await adapter.openPip();assert.equal(main.state.paused,true);
  const pipChild=frames[1].contentWindow;
  adapter.connect(pipChild);assert.equal(pipChild.state.code,'before pip');
  pipChild.change('after pip');
  pip.sessionStorage.setItem('python-studio-v2:guest','files-from-pip');
  pip.listeners.pagehide();await Promise.resolve();await Promise.resolve();
  assert.equal(main.state.resumed,true);
  assert.equal(main.state.code,'after pip');
  assert.equal(context.sessionStorage.getItem('python-studio-v2:guest'),'files-from-pip');
  console.log('Lesson studio: project isolation, drafts, examples, account switch and PiP passed');
})();
