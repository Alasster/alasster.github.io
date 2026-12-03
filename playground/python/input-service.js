/* Scoped input endpoint + cache-first for immutable vendor/pyodide runtime assets. */
'use strict';
const VENDOR_CACHE = 'pyodide-vendor-v1';
const runs = new Map();
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(k => k.startsWith('pyodide-vendor-') && k !== VENDOR_CACHE).map(k => caches.delete(k)));
  await self.clients.claim();
})()));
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
  if (url.origin !== self.location.origin) return;
  const vendorPrefix = new URL('vendor/pyodide/', self.registration.scope).pathname;
  if (event.request.method === 'GET' && url.pathname.startsWith(vendorPrefix)) {
    event.respondWith((async () => {
      const cache = await caches.open(VENDOR_CACHE);
      const cached = await cache.match(event.request);
      if (cached) return cached;
      const response = await fetch(event.request);
      if (response.ok) cache.put(event.request, response.clone()).catch(() => {});
      return response;
    })());
    return;
  }
  const prefix = new URL('.studio-input/', self.registration.scope).pathname;
  if (!url.pathname.startsWith(prefix)) return;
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
