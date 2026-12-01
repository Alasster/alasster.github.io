'use strict';

function installMetadataGuards(changed){
  const mem=py.FS.filesystems.MEMFS;
  const dir=mem.ops_table.dir.node,make=dir.mknod;
  dir.mknod=function(parent,name,mode,dev){const path=py.FS.getPath(parent)+'/'+name,own=path.startsWith('/workspace/')&&!path.includes('/__pycache__/');if(own&&py.FS.isFile(mode)&&storageUsage().count>=100)throw new py.FS.ErrnoError(py.ERRNO_CODES.ENOSPC);const result=make.call(this,parent,name,mode,dev);if(own)changed();return result;};
  const ops=mem.ops_table.file.node,set=ops.setattr;
  ops.setattr=function(node,attr){const own=py.FS.getPath(node).startsWith('/workspace/');if(own&&typeof attr.size==='number')checkFileSize({node},attr.size);const result=set.call(this,node,attr);if(own&&typeof attr.size==='number')changed();return result;};
}


function storageUsage(){let bytes=0,count=0;function walk(path){for(const name of py.FS.readdir(path)){if(name==='.'||name==='..'||name==='__pycache__')continue;const full=path+'/'+name,st=py.FS.lstat(full);if(py.FS.isDir(st.mode))walk(full);else if(py.FS.isFile(st.mode)){bytes+=st.size;count++;}}}walk('/workspace');return {bytes,count};}
function checkFileSize(stream,size){const path=py.FS.getPath(stream.node);if(!path.startsWith('/workspace/'))return;if(size>2097152)throw new py.FS.ErrnoError(py.ERRNO_CODES.EFBIG);const used=storageUsage();if(used.bytes-(stream.node.usedBytes||0)+size>8388608||used.count>100)throw new py.FS.ErrnoError(py.ERRNO_CODES.ENOSPC);}

let py, port, started=false, canRender=false, revealed=false;
const canvas=document.getElementById('canvas'),status=document.getElementById('status');
const send=data=>port?.postMessage(data);
const runtimeTextsPromise=Promise.all([
  fetch('./runtime.py').then(r=>r.text()),
  fetch('./game_runtime.py').then(r=>r.text())
]);
const bootPromise=(async()=>{
  const indexURL=new URL('./vendor/pyodide/',location.href).href;
  const [instance,[rtSource,gameRtSource]]=await Promise.all([
    loadPyodide({indexURL}),
    runtimeTextsPromise
  ]);
  instance.canvas.setCanvas2D(canvas);instance._api._skip_unwind_fatal_error=true;
  await instance.loadPackage('pygame-ce');
  instance.FS.mkdir('/workspace');instance.FS.chdir('/workspace');
  await instance.runPythonAsync(rtSource);
  await instance.runPythonAsync(gameRtSource);
  return instance;
})();
bootPromise.catch(()=>{});
function encode(bytes){let text='';for(let i=0;i<bytes.length;i+=16384)text+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(text);}
function snapshot(){const files=Object.create(null);let total=0;function walk(path,relative=''){for(const name of py.FS.readdir(path)){if(['.','..','__pycache__'].includes(name))continue;const full=path+'/'+name,key=relative+name,stat=py.FS.lstat(full);if(py.FS.isDir(stat.mode))walk(full,key+'/');else if(py.FS.isFile(stat.mode)&&stat.size<=2097152&&total+stat.size<=8388608){total+=stat.size;files[key]=encode(py.FS.readFile(full));}}}walk('/workspace');return files;}
function activateGame(){
  const context=py?._module?.SDL2?.audioContext;
  if(context?.state==='suspended')context.resume().catch(()=>{});
  canvas.focus({preventScroll:true});
}
document.addEventListener('pointerdown',activateGame);
document.addEventListener('keydown',activateGame);
function notifyCanvasSize(){
  if(canvas.width>1&&canvas.height>1)send({type:'canvas-size',width:canvas.width,height:canvas.height});
}
function revealCanvas(){
  notifyCanvasSize();
  if(!canRender||revealed||canvas.width<=1||canvas.height<=1)return;
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(revealed)return;revealed=true;document.body.classList.add('is-ready');document.getElementById('loading').hidden=true;status.textContent='Игра запущена';canvas.focus({preventScroll:true});send({type:'canvas-ready',width:canvas.width,height:canvas.height});
  }));
}
new MutationObserver(revealCanvas).observe(canvas,{attributes:true,attributeFilter:['width','height']});
window.addEventListener('message',async event=>{
  const data=event.data;
  if(event.source!==parent)return;
  if(data?.type==='set-theme'){document.documentElement.dataset.theme=data.theme==='dark'?'dark':'light';return;}
  const urlToken=new URL(location.href).searchParams.get('token');
  if(started||data?.type!=='start-game'||(urlToken&&data.token!==urlToken)||!event.ports[0])return;
  if(data.theme)document.documentElement.dataset.theme=data.theme==='dark'?'dark':'light';
  started=true;port=event.ports[0];
  try{
    py=await bootPromise;
    const decoder=new TextDecoder();
    py.setStdout({write:bytes=>{send({type:'output',text:decoder.decode(bytes,{stream:true}),stream:'stdout'});return bytes.length;}});
    py.setStderr({write:bytes=>{send({type:'output',text:decoder.decode(bytes,{stream:true}),stream:'stderr'});return bytes.length;}});
    for(const [name,content]of Object.entries(data.files||{})){
      if(name.startsWith('/')||name.includes('\\')||name.split('/').some(x=>!x||x==='.'||x==='..'))continue;
      const parent=name.split('/').slice(0,-1).join('/');if(parent)py.FS.mkdirTree('/workspace/'+parent);
      py.FS.writeFile('/workspace/'+name,Uint8Array.from(atob(content),c=>c.charCodeAt(0)));
    }
    const lines=data.stdin?data.stdin.replace(/\r\n/g,'\n').replace(/\n$/,'').split('\n'):[];
    py.setStdin({stdin:()=>lines.shift()??null});
    const ops=py.FS.filesystems.MEMFS.ops_table.file.stream,original=ops.write;
    ops.write=function(stream,buffer,offset,length,position,...rest){const path=py.FS.getPath(stream.node);checkFileSize(stream,Math.max(position+length,stream.node.usedBytes||0));if(path.startsWith('/workspace/')&&Math.max(position+length,stream.node.usedBytes||0)>2097152)throw new py.FS.ErrnoError(py.ERRNO_CODES.EFBIG);const result=original.call(this,stream,buffer,offset,length,position,...rest);if(path.startsWith('/workspace/'))send({type:'files',files:snapshot()});return result;};
    installMetadataGuards(()=>send({type:'files',files:snapshot()}));
    py.globals.set('__studio_code',data.code);py.globals.set('__studio_filename',data.filename);
    py.globals.set('__studio_set_caption',title=>send({type:'caption',title:String(title||'')}));
    py.globals.set('__studio_set_icon',src=>send({type:'icon',src:String(src||'')}));
    canRender=true;revealCanvas();
    send({type:'ready',version:py.runPython('sys.version.split()[0]')});
    const value=await py.runPythonAsync('await studio_game(__studio_code, __studio_filename)');
    const result=value.toJs({dict_converter:Object.fromEntries});value.destroy();send({type:'files',files:snapshot()});send({type:'done',result});
  }catch(error){document.getElementById('loading').hidden=true;document.getElementById('error').hidden=false;document.getElementById('error').textContent='Не удалось запустить игру. '+String(error);send({type:'fatal',message:String(error)});}
});
