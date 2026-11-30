/* Only the editor's scoped input endpoint is intercepted. No asset/offline cache. */
'use strict';
const runs = new Map();
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('message', event => {
  const data = event.data || {};
  if (data.type === 'register' && /^[a-f0-9-]{36}$/.test(data.token)) {
    runs.set(data.token, { owner: event.source.id, pending: new Map(), answers: new Map() });
    event.ports[0]?.postMessage({ ok: true });
    return;
  }
  const run = runs.get(data.token);
  if (!run || run.owner !== event.source.id) return;
  if (data.type === 'answer') {
    const answer = { value: data.value, eof: !!data.eof };
    const resolve = run.pending.get(data.sequence);
    if (resolve) { run.pending.delete(data.sequence); resolve(answer); }
    else run.answers.set(data.sequence, answer);
  }
  if (data.type === 'cancel') {
    for (const resolve of run.pending.values()) resolve({ cancelled: true });
    runs.delete(data.token);
  }
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  const prefix = new URL('.studio-input/', self.registration.scope).pathname;
  if (url.origin !== self.location.origin || !url.pathname.startsWith(prefix)) return;
  event.respondWith((async () => {
    const [token, sequence] = url.pathname.slice(prefix.length).split('/');
    const run = runs.get(token);
    if (!run) return Response.json({ cancelled: true }, { status: 410 });
    let value = run.answers.get(sequence);
    run.answers.delete(sequence);
    if (!value) value = await new Promise(resolve => {
      const timer=setTimeout(()=>{run.pending.delete(sequence);resolve({waiting:true});},1000);
      run.pending.set(sequence, answer=>{clearTimeout(timer);resolve(answer);});
    });
    return Response.json(value, { headers: { 'Cache-Control': 'no-store' } });
  })());
});
