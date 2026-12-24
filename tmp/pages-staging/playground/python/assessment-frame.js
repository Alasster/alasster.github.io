// Opaque-origin frame. Reuse the studio worker and runtime without giving pupil
// Python access to the assessment page, its cookies, drafts or teacher keys.
'use strict';
const studioBase = new URL('./', location.href);
let worker, workerUrl, sourcePromise, ownerToken, runId, booted = false;
const send = (data, explicitRunId = runId) =>
  parent.postMessage({kind: 'assessment-python', token: ownerToken, runId: explicitRunId, ...data}, '*');

async function engineSource() {
  return sourcePromise ||= fetch(new URL('runner.js?v=20261203-fast2', studioBase), {credentials: 'omit'})
    .then(response => { if (!response.ok) throw Error('Не удалось загрузить Python'); return response.text(); })
    .then(source => {
      const replacements = [
        ["importScripts('./vendor/pyodide/pyodide.js');", `importScripts(${JSON.stringify(new URL('vendor/pyodide/pyodide.js', studioBase).href)});`],
        ["new URL('./vendor/pyodide/', self.location.href).href", JSON.stringify(new URL('vendor/pyodide/', studioBase).href)],
        ["fetch('./runtime.py')", `fetch(${JSON.stringify(new URL('runtime.py', studioBase).href)}, {credentials:'omit'})`]
      ];
      for (const [original, replacement] of replacements) {
        if (!source.includes(original)) throw Error('Не удалось подключить движок Python');
        source = source.replace(original, replacement);
      }
      return source;
    });
}

async function ensureWorker() {
  if (worker) return worker;
  const source = await engineSource();
  if (worker) return worker;
  workerUrl = URL.createObjectURL(new Blob([source], {type: 'text/javascript'}));
  worker = new Worker(workerUrl);
  worker.onmessage = event => {
    const message = event.data;
    if (message.type === 'booted') {
      booted = true;
      send({type: 'booted', version: message.version}, null);
      return;
    }
    if (['ready', 'output', 'done', 'fatal'].includes(message.type)) send(message);
    if (message.type === 'fatal' || (message.type === 'done' && message.reusable === false)) stop();
  };
  worker.onerror = event => {
    send({type: 'fatal', message: event.message || 'Не удалось запустить Python'});
    stop();
  };
  return worker;
}

function stop() {
  runId = null;
  booted = false;
  worker?.terminate();
  worker = null;
  if (workerUrl) URL.revokeObjectURL(workerUrl);
  workerUrl = null;
}

addEventListener('message', async event => {
  if (event.source !== parent || !event.data || event.data.kind !== 'assessment-python') return;
  const data = event.data;
  if (ownerToken && data.token !== ownerToken) return;
  ownerToken ||= data.token;
  if (data.type === 'preload') {
    if (booted) { send({type: 'booted'}, null); return; }
    try {
      const w = await ensureWorker();
      w.postMessage({type: 'init'});
    } catch (_) {}
    return;
  }
  if (data.type === 'stop') { stop(); return; }
  if (data.type !== 'run' || typeof data.code !== 'string') return;
  runId = data.runId;
  const currentId = runId;
  try {
    const w = await ensureWorker();
    if (currentId !== runId) return;
    w.postMessage({
      type: 'run',
      token: currentId,
      code: data.code,
      filename: 'main.py',
      files: {},
      stdin: String(data.stdin || ''),
      batchMode: true
    });
  } catch (error) {
    send({type: 'fatal', message: error.message});
  }
});
