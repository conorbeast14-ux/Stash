/* Keeps a copy of the app on the phone so it opens with no signal.
   App files: newest version when online, saved copy when offline. Big files that never change: saved copy first. */
const CACHE = 'stash-v11', LOGOS = 'logos-1', READER = 'ai-1';
const FILES = ['./', 'index.html', 'app.js', 'brands.js', 'motion.js', 'glass.js', 'snap.js', 'post.js', 'smart.js', 'reader.js', 'ort.mjs', 'zxing.js', 'font.woff2', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png', 'mark.png', 'serif.woff2', 'serif-i.woff2', 'scene-valley.webp', 'scene-meadow.webp', 'scene-dusk.webp'];
const FIXED = /(zxing\.js|font\.woff2|serif(-i)?\.woff2|scene-\w+\.webp|mark\.png|icon-\d+\.png)$/;
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('stash-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  /* Store logos and card pictures: load once, then keep them on the phone. */
  if (e.request.method === 'GET' && ((u.hostname === 'www.google.com' && u.pathname === '/s2/favicons') || u.hostname === 'icons.duckduckgo.com' || u.hostname.endsWith('.mzstatic.com') || u.hostname === 'd30s7yzk2az89n.cloudfront.net' || u.hostname === 'www.giftcards.com')) {
    e.respondWith(caches.open(LOGOS).then(async c => { const hit = await c.match(e.request.url); if (hit) return hit; const r = await fetch(e.request); if (r.ok || r.type === 'opaque') c.put(e.request.url, r.clone()).catch(() => {}); return r; })); return;
  }
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  /* Pages that only matter in Safari always come fresh, never from a saved copy. */
  if (/(check|practice)\.html$|(fill|helper\.user)\.js$/.test(u.pathname)) return;
  /* The card-reading AI: about 27 MB, downloaded once and kept through app updates. */
  if (/(ai-\w+\.onnx|ort\.wasm)$/.test(u.pathname)) { e.respondWith(caches.open(READER).then(async c => { const hit = await c.match(u.origin + u.pathname); if (hit) return hit; const r = await fetch(e.request); if (r.ok) e.waitUntil(c.put(u.origin + u.pathname, r.clone()).catch(() => {})); return r; })); return; }
  e.respondWith((async () => {
    const c = await caches.open(CACHE), hit = await c.match(e.request, { ignoreSearch: true });
    if (hit && FIXED.test(u.pathname)) return hit;
    const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!hit) return net;
    net.catch(() => {});
    return Promise.race([net.catch(() => hit), new Promise(r => setTimeout(() => r(hit), 2500))]);
  })());
});

/* A balance coming home from Safari. It is unlocked here, kept for Stash to pick up, and shown as a banner that opens Stash. */
const mail = () => new Promise((ok, no) => { const r = indexedDB.open('stash-mail', 1); r.onupgradeneeded = () => r.result.createObjectStore('m'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
self.addEventListener('push', e => e.waitUntil((async () => {
  let d = {}; try { d = e.data.json(); } catch { /* unreadable */ }
  const good = Number.isInteger(d.v) && typeof d.id === 'string';
  if (good) try { const db = await mail(); await new Promise((ok, no) => { const t = db.transaction('m', 'readwrite'); t.objectStore('m').put({ id: d.id, v: d.v, b: d.b, t: Date.now() }, 'answer'); t.oncomplete = ok; t.onerror = no; }); db.close(); } catch { /* the banner still opens Stash */ }
  for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage('mail');
  await self.registration.showNotification(good ? `${String(d.name || 'Your card').slice(0, 40)}: $${(d.v / 100).toFixed(2)}` : 'Stash', { body: good ? 'Tap to save it' : 'Tap to open', tag: 'stash-balance', icon: 'icon-180.png' });
})()));
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil((async () => { const c = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(c => new URL(c.url).pathname.startsWith(new URL('./', self.location).pathname)); if (c) { c.postMessage('mail'); return c.focus(); } return self.clients.openWindow('./'); })()); });
