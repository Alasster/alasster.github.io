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

importScripts('./vendor/pyodide/pyodide.js');
let py, bootPromise, running = false, loading = true, token, sequence = 0, queued = [], batchMode = false, output = '', outputStream = 'stdout';
const decoder = new TextDecoder();
const send = data => postMessage(data);
function flush() {
  if (output) { send({ type: 'output', stream: outputStream, text: output }); output = ''; }
}
function write(bytes, stream) {
  if (stream !== outputStream) flush();
  outputStream = stream; output += decoder.decode(bytes, { stream: true });
  if (output.length >= 4096 || output.includes('\n')) flush();
  return bytes.length;
}
function encode(bytes) {
  let text = '';
  for (let i = 0; i < bytes.length; i += 16384) text += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(text);
}
function decode(data) { return Uint8Array.from(atob(data), c => c.charCodeAt(0)); }
function allowed(name) {
  return typeof name === 'string' && name.length <= 180 && !name.startsWith('/') &&
    !name.includes('\\') && !name.split('/').some(x => !x || x === '.' || x === '..') && !name.includes('\0');
}
function snapshot() {
  const files = Object.create(null);
  let total = 0;
  function walk(path, relative = '') {
    for (const name of py.FS.readdir(path)) {
      if (name === '.' || name === '..' || name === '__pycache__') continue;
      const full = path + '/' + name, key = relative + name;
      const stat = py.FS.lstat(full);
      if (py.FS.isDir(stat.mode)) walk(full, key + '/');
      else if (py.FS.isFile(stat.mode) && stat.size <= 2 * 1024 * 1024 && total + stat.size <= 8 * 1024 * 1024) {
        total += stat.size; files[key] = encode(py.FS.readFile(full));
      }
    }
  }
  walk('/workspace'); return files;
}
function checkpoint() {
  if (loading) return;
  try { send({ type: 'files', files: snapshot() }); } catch (_) { /* an invalid user path cannot kill the host */ }
}
function stdin() {
  flush(); checkpoint();
  if (queued.length) return queued.shift();
  if (batchMode) return null;
  const number = String(++sequence);
  send({ type: 'input', sequence: number });
  let answer;
  do {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', new URL(`.studio-input/${token}/${number}`, self.location.href), false);
    xhr.send();
    answer = JSON.parse(xhr.responseText);
  } while(answer.waiting);
  if (answer.cancelled) throw new Error('Выполнение остановлено');
  send({ type: 'input-end', sequence: number });
  return answer.eof ? null : String(answer.value ?? '');
}
function boot() {
  return bootPromise ||= (async () => {
    const [loadedPy, runtime] = await Promise.all([
      loadPyodide({ indexURL: new URL('./vendor/pyodide/', self.location.href).href }),
      fetch('./runtime.py').then(r => r.text())
    ]);
    py = loadedPy;
    py.setStdout({ write: bytes => write(bytes, 'stdout') });
    py.setStderr({ write: bytes => write(bytes, 'stderr') });
    py.FS.mkdir('/workspace'); py.FS.chdir('/workspace');
    // Capture file changes before hard termination, including writes followed by an exception.
    const operations = py.FS.filesystems.MEMFS.ops_table.file.stream;
    const original = operations.write;
    operations.write = function(stream, buffer, offset, length, position, ...rest) {
      const path = py.FS.getPath(stream.node);
      checkFileSize(stream,Math.max(position+length,stream.node.usedBytes||0));
      if (path.startsWith('/workspace/') && Math.max(position + length, stream.node.usedBytes || 0) > 2 * 1024 * 1024)
        throw new py.FS.ErrnoError(py.ERRNO_CODES.EFBIG);
      const result = original.call(this, stream, buffer, offset, length, position, ...rest);
      if (path.startsWith('/workspace/')) checkpoint();
      return result;
    };
    installMetadataGuards(checkpoint);
    await py.runPythonAsync(runtime);
    send({ type: 'booted', version: py.runPython('sys.version.split()[0]') });
  })();
}
function emptyWorkspace(path = '/workspace') {
  for (const name of py.FS.readdir(path)) {
    if (name === '.' || name === '..') continue;
    const full = path + '/' + name;
    if (py.FS.isDir(py.FS.lstat(full).mode)) { emptyWorkspace(full); py.FS.rmdir(full); }
    else py.FS.unlink(full);
  }
}
self.onmessage = async event => {
  const data = event.data;
  if (data.type === 'init') { boot().catch(error => send({type:'fatal',message:String(error)})); return; }
  if (running) return;
  running = true;
  try {
    await boot();
    token = data.token; sequence = 0; batchMode = !!data.batchMode;
    queued = data.stdin === '' ? [] : data.stdin.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
    loading = true; output = ''; outputStream = 'stdout';
    py.runPython('studio_reset()');
    py.FS.chdir('/workspace'); emptyWorkspace();
    for (const [name, content] of Object.entries(data.files || {})) {
      if (!allowed(name)) continue;
      const parent = name.split('/').slice(0, -1).join('/');
      if (parent) py.FS.mkdirTree('/workspace/' + parent);
      py.FS.writeFile('/workspace/' + name, decode(content));
    }
    py.setStdin({ stdin, isatty: !batchMode, autoEOF: true });
    py.globals.set('__studio_source', data.code);
    py.globals.set('__studio_filename', data.filename);
    loading = false;
    send({ type: 'ready', version: py.runPython('sys.version.split()[0]') });
    const value = await py.runPythonAsync('await studio_execute(__studio_source, __studio_filename, None)');
    const result = value.toJs({ dict_converter: Object.fromEntries }); value.destroy();
    flush();
    // Collect cyclic user namespaces now, flushing native Python file objects before saving.
    py.runPython('studio_reset()');
    const reusable = py.runPython('not any(getattr(stream, "closed", False) for stream in _studio_streams)');
    checkpoint(); send({ type: 'done', result, reusable });
  } catch (error) {
    flush(); if (py) checkpoint();
    send({ type: 'fatal', message: String(error) });
  } finally {
    running = false;
  }
};
