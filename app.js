'use strict';
/* Stash: a private gift card wallet. No server, no accounts, no tracking.
   Everything is encrypted on this device before it is saved. */

const VERSION = '3.2.0';
const DEMO_ONLY = document.documentElement.hasAttribute('data-demo');

/* ---------- small helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const uid = () => [...crypto.getRandomValues(new Uint8Array(9))].map(b => b.toString(36).padStart(2, '0')).join('');
const clone = o => JSON.parse(JSON.stringify(o));
const DAY = 864e5;
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const daysTo = s => Math.round((fromYmd(s) - today0()) / DAY);
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money = c => usd.format(c / 100);
const cents = s => { const n = parseFloat(String(s).replace(/[^0-9.]/g, '')); return Number.isFinite(n) ? Math.round(n * 100) : null; };
const shortDate = d => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(new Date(d).getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const amtOf = c => c.unsure ? (c.balance ? money(c.balance) + '?' : '$ ?') : money(c.balance);
const spaced = s => /^\d{12,}$/.test(s) ? s.replace(/(\d{4})(?=\d)/g, '$1 ') : s;

const ICONS = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', back: 'M15 5l-7 7 7 7', chev: 'M9 5l7 7-7 7', check: 'M5 12.5l4.5 4.5L19 7.5',
  eye: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', eyeoff: 'M4 4l16 16M9.9 5.8A10 10 0 0 1 12 5.5C18.400 5.500 22 12 22 12a17 17 0 0 1-3 3.700M6.500 7.700A16 16 0 0 0 2 12s3.600 6.500 10 6.500a10 10 0 0 0 4.200-.9M10 10a3 3 0 0 0 4 4',
  sort: 'M7 5v14M7 19l-3-3M7 19l3-3M17 19V5M17 5l-3 3M17 5l3 3', cards: 'M3 10.500a2.500 2.500 0 0 1 2.500-2.500h13a2.500 2.500 0 0 1 2.500 2.500v7a2.500 2.500 0 0 1-2.500 2.500h-13A2.500 2.500 0 0 1 3 17.500zM5 5.200h14M7 2.600h10M6.500 16h4', pulse: 'M4 13.500a1 1 0 0 1 1-1h1.500a1 1 0 0 1 1 1V20H4zM10.200 5a1 1 0 0 1 1-1h1.600a1 1 0 0 1 1 1v15h-3.600zM16.500 10a1 1 0 0 1 1-1H19a1 1 0 0 1 1 1v10h-3.500z', bell: 'M6 10a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6zM10 20h4',
  gear: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM8 14.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z', scan: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 8v8M12 8v8M16 8v8',
  copy: 'M9 9h10v11H9zM5 15V4h10', star: 'M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900-4.300-4.100 5.900-.8z', pin: 'M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21zM12 7a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z', edit: 'M4 20l1-4L16.500 4.500l3 3L8 19z',
  trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', photo: 'M4 6h16v13H4zM4 16l5-5 4 4 3-3 4 4M15.500 9.500h.01', keyb: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M8 14h8', clip: 'M8 5H6v15h12V5h-2M9 3h6v4H9zM9 12h6M9 16h4', torch: 'M8 3h8v4l-2 4v10h-4V11L8 7zM12 14v2', rotate: 'M4 12a8 8 0 1 0 2.500-5.800M4 4v4.500h4.500',
  lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', bolt: 'M13 3L5 13.500h6L10 21l8.500-11H12.500z', phone: 'M6 4h3l1.500 4.500L8.500 10a12 12 0 0 0 5.500 5.500l1.500-2L20 15v3a2 2 0 0 1-2 2C10.500 20 4 13.500 4 6a2 2 0 0 1 2-2z', key: 'M15 4.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9zM11.800 12.200L4 20M7 17l2.500 2.500', shield: 'M12 3l7.500 3v5.500c0 4.500-3.200 8-7.500 9.500-4.300-1.500-7.500-5-7.500-9.500V6zM8.800 12l2.300 2.300 4.200-4.600', face: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M9 9.500v1M15 9.500v1M12 9.500v3h-1M9 15.500c1.800 1.300 4.200 1.300 6 0', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', down: 'M12 4v11M7.500 11L12 15.500 16.500 11M5 20h14', up: 'M12 15V4M7.500 8.500L12 4l4.500 4.500M5 20h14',
  minus: 'M5 12h14', adjust: 'M5 9h14M5 15h14', warn: 'M12 4l9 16H3zM12 10v4M12 17h.01', link: 'M14 4h6v6M20 4l-9 9M17 14v6H4V7h6', clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.500l3 1.500', del: 'M9 6h11v12H9l-5-6zM12.500 9.500l5 5M17.500 9.500l-5 5', share: 'M12 14V3M8 6.500L12 3l4 3.500M7 10H5v11h14V10h-2', dots: 'M6 12h.01M12 12h.01M18 12h.01', bag: 'M6 8h12l1 12H5zM9 8a3 3 0 0 1 6 0'
};
function ic(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICONS[name]); s.append(p);
  return s;
}
/* Builds an element. Text always goes in as text, never as markup. */
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [a, b] of Object.entries(v)) a.startsWith('--') ? e.style.setProperty(a, b) : (e.style[a] = b);
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(3)) if (c != null && c !== false) e.append(c);
  return e;
}

/* ---------- encryption ---------- */
const te = new TextEncoder(), td = new TextDecoder();
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
const ITER = 600000;
async function passKey(pass, salt, iter) {
  const k = await crypto.subtle.importKey('raw', te.encode(pass.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function prfKey(secret) {
  const k = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: te.encode('stash-face') }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/* The recovery key is 20 random characters (100 bits), so it needs no slow stretching. Look-alike letters are treated as the same. */
const RC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const newRecovery = () => [...rnd(20)].map(b => RC[b & 31]).join('').replace(/(.{4})(?=.)/g, '$1-');
const cleanRecovery = t => t.replace(/^.*key\s*:/is, '').toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');
async function recoveryKey(code) { const k = await crypto.subtle.importKey('raw', te.encode(cleanRecovery(code)), 'HKDF', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: te.encode('stash-recovery') }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
const vaultKey = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
async function seal(key, bytes) { const iv = rnd(12); return { iv, ct: new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)) }; }
async function open_(key, box) { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.iv }, key, box.ct)); }
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/* ---------- storage ---------- */
const DB = {
  _p: null,
  open() {
    return this._p ||= new Promise((ok, no) => {
      const r = indexedDB.open('stash-vault', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('photos'); };
      r.onsuccess = () => ok(r.result); r.onerror = () => { this._p = null; no(r.error); };
    });
  },
  async tx(store, mode, fn) {
    const db = await this.open();
    return new Promise((ok, no) => { const t = db.transaction(store, mode); const r = fn(t.objectStore(store)); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); });
  },
  get(s, k) { return this.tx(s, 'readonly', o => o.get(k)); },
  put(s, k, v) { return this.tx(s, 'readwrite', o => o.put(v, k)); },
  del(s, k) { return this.tx(s, 'readwrite', o => o.delete(k)); },
  keys(s) { return this.tx(s, 'readonly', o => o.getAllKeys()); },
  clear(s) { return this.tx(s, 'readwrite', o => o.clear()); }
};

/* ---------- state ---------- */
const SETTINGS = { lock: 60, hide: false, near: false, low: 500, idle: 45, badge: false, sort: 'smart', logos: true, auto: true };
const freshVault = () => ({ cards: [], settings: { ...SETTINGS }, pending: null, near: null, backupAt: 0, changes: 0, logos: {} });
let meta = null, key = null, V = null, demo = false, tab = 'wallet', query = '', cat = '', pos = null, nearBusy = false, nearErr = '';
let demoPhotos = new Map(), saveQ = Promise.resolve(), pickerOpen = 0, draft = null;

function save() {
  if (demo || !key) return Promise.resolve();
  const k = key, bytes = te.encode(JSON.stringify(V));
  saveQ = saveQ.then(async () => DB.put('kv', 'vault', await seal(k, bytes))).catch(e => { console.error(e); toast("Couldn't save. Your phone may be out of space."); });
  updateBadge();
  return saveQ;
}
const changed = () => { V.changes++; return save(); };
const live = () => V.cards.filter(c => !c.used);
const cardBy = id => V.cards.find(c => c.id === id);
const lastTouch = c => Math.max(c.created, c.lastUsed || 0);
const idleDays = c => Math.floor((Date.now() - lastTouch(c)) / DAY);

/* ---------- overlays ---------- */
/* Each layer has a kind that decides how it arrives and leaves:
   push  = slides in from the right, the screen behind drifts left
   modal = rises from the bottom, the screen behind steps back
   sheet = a panel from the bottom
   hero  = a card lifts out of the stack and floats to you (see "one card") */
const over = $('#over'), layers = [];
let flying = 0, stale = false;
const landed = () => { flying--; if (!flying && stale) { stale = false; redraw(); } };
function layer(el, kind, onclose) {
  const back = document.activeElement;
  const l = { el, kind, close(r, how) {
    const i = layers.indexOf(l); if (i < 0) return;
    const u = under(l); layers.splice(i, 1); inertness(); el.inert = true; el.style.pointerEvents = 'none'; onclose && onclose(r);
    if (l.live && !l.draw) l.live = false;
    leave(l, u, how); back && back.isConnected && !back.closest('[inert]') && back.focus({ preventScroll: true });
  } };
  $('.toast')?.remove(); layers.push(l); over.append(el); inertness();
  return l;
}
/* Put a new screen directly beneath the one on top, already settled, so it is simply there when the top one slides away. */
function slipUnder(l, top) {
  layers.splice(layers.indexOf(l), 1); layers.splice(layers.indexOf(top), 0, l); l.shade = h('div', { class: 'shade0' }); l.shade.style.opacity = .55; l.el.style.transform = BEHIND.modal.transform;
  (top.shade || top.el).before(l.shade, l.el); cover(); inertness();
}
function under(l) { for (let j = layers.indexOf(l) - 1; j >= 0; j--) if (layers[j].kind !== 'sheet') return layers[j].el; return $('#app'); }
const OFF = { push: 'translate3d(100%,0,0)', modal: 'translate3d(0,100%,0)' }, BEHIND = { push: { transform: 'translate3d(-24%,0,0)' }, modal: { transform: 'scale(.93)' } }, HOME = { transform: 'none' };
/* Only the top screen and the one right behind it are drawn. Anything deeper is hidden so it can't show through a gap. */
function cover() {
  const full = [$('#app'), ...layers.filter(l => l.kind !== 'sheet').map(l => l.el)];
  full.forEach((e, i) => e.style.visibility = i < full.length - 2 ? 'hidden' : '');
}
function arrive(l) {
  const { el, kind } = l;
  if (kind === 'sheet') { glide(el.firstChild, { opacity: 1 }, { from: { opacity: 0 }, sp: SPRING.quick }); glide(el.lastChild, { transform: 'none' }, { from: { transform: 'translate3d(0,100%,0)' }, sp: SPRING.sheet }); return; }
  l.shade = h('div', { class: 'shade0' }); el.before(l.shade); cover();
  glide(l.shade, { opacity: .55 }, { from: { opacity: 0 } }); glide(el, { transform: 'none' }, { from: { transform: OFF[kind] } }); glide(under(l), BEHIND[kind]);
}
const held = new Set();
function leave(l, u, how) {
  const { el, kind } = l, gone = () => { el.remove(); l.shade?.remove(); cover(); }; u.style.visibility = '';
  if (how === 'now') { if (l.cardId) { l.settle?.(); heroId = null; for (const b of main.querySelectorAll(`.stack button[data-id="${l.cardId}"]`)) b.style.visibility = ''; } hold(u); u.style.transform = u.style.opacity = ''; return gone(); }
  if (how === 'hold') { const t = setTimeout(() => { held.delete(drop); gone(); }, 750), drop = () => { clearTimeout(t); held.delete(drop); gone(); }; held.add(drop); return; } /* stay put while the next screen covers this one */
  if (kind !== 'sheet') for (const drop of [...held]) drop(); /* and be gone before that one leaves */
  if (kind === 'sheet') { glide(el.firstChild, { opacity: 0 }, { sp: SPRING.sheet }); glide(el.lastChild, { transform: `translate3d(0,${el.lastChild.offsetHeight + 80}px,0)` }, { sp: SPRING.sheet }).then(() => el.remove()); return; }
  if (kind === 'hero') return cardOut(l, u, gone);
  if (l.shade) glide(l.shade, { opacity: 0 }); glide(u, HOME); glide(el, { transform: OFF[kind], ...(calm.matches ? { opacity: 0 } : {}) }).then(gone);
}
function inertness() { $('#app').inert = layers.length > 0; layers.forEach((l, i) => l.el.inert = i < layers.length - 1); }
const closeAll = () => { while (layers.length) layers[layers.length - 1].close(undefined, 'now'); };
function sheet(build, onclose) {
  const box = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', tabindex: '-1' });
  const dim = h('div', { class: 'dimmer', onclick: () => l.close() }), scrim = h('div', { class: 'scrim' }, dim, box);
  const l = layer(scrim, 'sheet', onclose);
  box.append(h('i', { class: 'grab', 'aria-hidden': 'true' }), ...[build(l, box)].flat(3).filter(Boolean)); box.focus({ preventScroll: true }); arrive(l);
  drag(box, { side: 'down', ready: e => box.scrollTop <= 0 && !e.target.closest('input,textarea,select,.keys'),
    move: (dx, dy) => { hold(box); box.style.transform = `translate3d(0,${dy}px,0)`; dim.style.opacity = Math.max(.2, 1 - dy / box.offsetHeight); },
    end: ({ dy, vy }) => { if (dy > box.offsetHeight * .35 || vy > 650) l.close(); else { glide(box, { transform: 'none' }, { sp: SPRING.sheet }); glide(dim, { opacity: 1 }, { sp: SPRING.quick }); } } });
  return l;
}
function page(cls, build, onclose, kind = 'push', from) {
  const el = h('section', { class: 'page ' + cls, role: 'dialog', 'aria-modal': 'true', tabindex: '-1' }), hero = kind === 'hero';
  const l = layer(hero ? h('div', { class: 'wrap3d' }, h('div', { class: 'veil' }), el) : el, kind, onclose); l.scroller = el;
  l.draw = () => { const y = el.scrollTop; el.replaceChildren(...[build(l, el)].flat(3).filter(Boolean)); el.scrollTop = y; };
  l.draw(); el.focus({ preventScroll: true }); hero ? cardIn(l, from) : from && layers.includes(from) ? slipUnder(l, from) : arrive(l);
  if (kind === 'push') { let u; drag(el, { side: 'right', edge: 28, ready: () => { u = under(l); return true; }, move: dx => { const p = dx / innerWidth; hold(el); hold(u); el.style.transform = `translate3d(${dx}px,0,0)`; u.style.transform = `translate3d(${-24 * (1 - p)}%,0,0)`; hold(l.shade); l.shade.style.opacity = .55 * (1 - p); }, end: ({ dx, vx }) => { if (dx > innerWidth * .4 || vx > 500) l.close(); else { glide(el, { transform: 'none' }); glide(u, BEHIND.push); glide(l.shade, { opacity: .55 }); } } }); }
  return l;
}
const bar = (title, close, ...right) => h('div', { class: 'bar' }, h('button', { class: 'icb', 'aria-label': 'Back', onclick: () => close() }, ic('back')), h('h2', null, title), right.length ? h('div', { class: 'icons', style: { marginRight: 0 } }, right) : h('span', { style: { width: '44px' } }));
const btn = (label, onclick, cls = '', icon) => h('button', { class: 'btn ' + cls, onclick }, icon && ic(icon), label);
const li = (label, { sub, val, icon, tile, on, href, chev } = {}) => h(href ? 'a' : on ? 'button' : 'div', { class: 'li', onclick: on, href, target: href && /^http/.test(href) ? '_blank' : null, rel: href ? 'noopener noreferrer' : null }, tile, icon && ic(icon), h('span', null, label, sub && h('small', null, sub)), val != null && h('span', { class: 'v' }, val), (chev || (on && val == null) || href) && ic(href ? 'link' : 'chev'));
let toastT;
function toast(msg, action, fn) {
  $('.toast')?.remove(); clearTimeout(toastT);
  const out = () => { glide(t, { opacity: 0, transform: 'translate3d(-50%,14px,0)' }, { sp: SPRING.quick }).then(() => t.remove()); };
  const t = h('div', { class: 'toast', role: 'status' }, h('span', null, msg), action && h('button', { onclick: () => { out(); fn(); } }, action));
  document.body.append(t); glide(t, { opacity: 1, transform: 'translate3d(-50%,0,0)' }, { from: { opacity: 0, transform: 'translate3d(-50%,26px,0) scale(.94)' }, sp: SPRING.pop });
  toastT = setTimeout(out, action ? 6500 : 3200);
}
function confirmSheet(title, text, yes, fn, bad = true) {
  sheet(l => [h('h2', null, title), h('p', { class: 'dim' }, text), h('div', { class: 'btns' }, btn(yes, () => { l.close(); fn(); }, bad ? 'bad' : 'pri'), btn('Cancel', () => l.close(), 'txt'))]);
}
async function copy(text, what) { try { await navigator.clipboard.writeText(text); toast(what + ' copied'); } catch { toast("Couldn't copy. Press and hold the text instead."); } }

/* ---------- card faces ---------- */
const hexRgb = x => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16));
const mix = (a, b, t) => { const A = hexRgb(a), B = hexRgb(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const lum = x => { const [r, g, b] = hexRgb(x).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
const COLORS = ['#c8102e', '#d8561f', '#dba70a', '#0f6b45', '#0e4d5c', '#0a56b8', '#1b2a63', '#5b2a86', '#c4119b', '#6e4c2a', '#3b3d42', '#1b1b1f', '#c9c4ba'];
const foils = new Map();
/* Engraved line pattern, like the fine lines on banknotes. Each card gets its own. */
function foil(seed, ink) {
  const k = seed + ink; if (foils.has(k)) return foils.get(k);
  let s = 7; for (const c of String(seed)) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  let d = ''; const P = (x, y, m) => (m ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1), kind = Math.floor(r() * 5);
  if (kind === 0) { const n = 5 + Math.floor(r() * 5), cx = 250 + r() * 40, cy = 90 + r() * 70; for (let j = 0; j < 17; j++) { for (let a = 0; a <= 120; a++) { const t = a / 120 * 6.2832, R = 26 + j * 9 + Math.sin(t * n + j * .32) * (7 + j * 1.6); d += P(cx + Math.cos(t) * R, cy + Math.sin(t) * R, !a); } } }
  else if (kind === 1) { const f = .012 + r() * .012, p = r() * 6; for (let j = 0; j < 26; j++) for (let x = 0; x <= 320; x += 8) d += P(x, 14 + j * 8 + Math.sin(x * f + p + j * .16) * (12 + j * .9), !x); }
  else if (kind === 2) { const cx = -20 + r() * 60, cy = 230; for (let j = 0; j < 46; j++) { const a = -.02 - j * .034; d += P(cx, cy, 1) + P(cx + Math.cos(a) * 460, cy + Math.sin(a) * 460); } }
  else if (kind === 3) { const n = 3 + Math.floor(r() * 4), cx = 235 + r() * 50, cy = 100; for (let j = 0; j < 9; j++) for (let a = 0; a <= 200; a++) { const t = a / 200 * 6.2832, R = 50 + j * 7 + 34 * Math.cos(n * t + j * .12), u = t + .5 * Math.sin(n * t); d += P(cx + Math.cos(u) * R, cy + Math.sin(u) * R, !a); } }
  else { const w = 9 + r() * 5; for (let x = -210; x < 330; x += w) { d += P(x, 205, 1); for (let y = 200; y >= -5; y -= 12) d += P(x + (205 - y) * .8 + Math.sin(y * .05 + x * .02) * 7, y); } }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 202" preserveAspectRatio="xMidYMid slice"><path d="${d}" fill="none" stroke="${ink}" stroke-width=".7" stroke-opacity=".3"/></svg>`;
  const url = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`; foils.set(k, url); return url;
}
const tail = c => { const n = c.number || c.code?.text || ''; return n.length > 4 ? '•••• ' + n.slice(-4) : ''; };
/* The picture on a card: the store's real gift card, your own photo of it, or the plain design. */
const badArt = new Set();
function artOf(c) {
  if (c.look === 'plain' || !V) return null; if (c.look === 'mine' && c.front) return { id: c.front, tone: c.tone || '#1b1b1f', zoom: 1 };
  const row = V.settings.logos !== false && !DEMO_ONLY && ART[brandOf(c)?.name]; if (!row) return null; const [k, t, z] = row.split(' '); return badArt.has(k) ? null : { k, url: artUrl(k), tone: '#' + t, zoom: +z || 1.012 };
}
function dressed(e, c, a) {
  const show = (src, ready) => { const i = h('img', { class: 'art', src, alt: '', draggable: 'false', decoding: ready ? 'sync' : 'async', referrerpolicy: 'no-referrer', style: { scale: String(a.zoom) } }); e.prepend(i); if (!ready) glide(i, { opacity: 1 }, { from: { opacity: 0 }, sp: SPRING.soft }); };
  if (a.id) { const u = ownPics.get(a.id); if (u) show(u, true); else Photos.url(a.id).then(u => { if (u) { ownPics.set(a.id, u); show(u); } }); return; }
  const p = loadPic(a.url); if (p.done && p.w) return show(a.url, true);
  p.wait.then(p => { if (p.w) return p.img.decode().catch(() => {}).then(() => show(a.url)); badArt.add(a.k); const plain = face(c, e._opts); if (e.isConnected) e.replaceWith(plain); }); /* no signal yet: the plain design stands in */
}
function face(c, { back, near, bare } = {}) {
  const art = !back && artOf(c); if (art) {
    const light = lum(art.tone) > .3, e = h('div', { class: 'card pic' + (light ? ' pale' : ''), style: { '--a': art.tone, '--a0': art.tone + '00', '--ci': light ? '#0d1220' : '#ffffff' } }), n = near && V.settings.sort === 'smart' && nearest(c), tag = n ? (n.m < 160 ? "You're here" : miles(n.m) + ' away') : c.expiry && daysTo(c.expiry) <= 60 ? 'Exp ' + shortDate(fromYmd(c.expiry)) : '';
    e._opts = { back, near, bare }; e.append(h('div', { class: 'cap', style: bare ? { opacity: 0 } : null }), h('div', { class: 'gloss' }), h('div', { class: 'cap r t', style: bare ? { opacity: 0 } : null }, logoTile(c), h('b', null, c.name || 'Store name'), h('span', { class: 'num' }, c.fav && ic('star'), V.settings.hide ? '••••' : amtOf(c))), tag && h('span', { class: 'tag' }, tag)); dressed(e, c, art); return e;
  }
  const light = lum(c.color) > .42, ink = light ? '#111111' : '#ffffff';
  const e = h('div', { class: 'card' + (back ? ' rear' : '') + (light ? ' pale' : ''), style: { '--c0': c.color, '--c1': mix(c.color, '#ffffff', light ? .3 : .2), '--c2': mix(c.color, '#000000', light ? .22 : .5), '--ci': ink } },
    h('div', { class: 'foil', style: { backgroundImage: foil(c.foil || c.name, ink) } }), h('div', { class: 'gloss' }));
  const amount = V && V.settings.hide ? '••••' : amtOf(c), n = near && V && V.settings.sort === 'smart' && nearest(c), away = n && (n.m < 160 ? "You're here" : miles(n.m) + ' away');
  if (back) e.append(h('div', { class: 'mag' }), h('div', { class: 'strip2' }, h('small', null, 'Card number'), h('b', { class: 'num' }, c.number ? spaced(c.number) : c.code?.text || 'Not saved')), h('div', { class: 'r b' }, h('span', null, c.pin ? 'PIN ' : '', c.pin && h('b', { class: 'num' }, c.pin)), h('span', null, c.name)));
  else e.append(h('div', { class: 'r t' }, logoTile(c), h('b', null, c.name || 'Store name'), h('span', { class: 'num' }, c.fav && ic('star'), amount)),
    h('div', { class: 'r b' }, h('span', { class: 'num' }, tail(c)), h('span', null, away || (c.expiry ? 'Exp ' + shortDate(fromYmd(c.expiry)) : ''))));
  return e;
}

/* The same card, pocket size, for lists. Shows its picture, or its color and logo. */
function pocket(c) {
  const a = artOf(c), e = h('i', { class: 'mc', 'aria-hidden': 'true', style: { background: a ? a.tone : c.color } }), plain = () => { e.style.background = c.color; e.replaceChildren(logoTile(c)); };
  if (!a) { plain(); return e; } const put = src => src ? e.replaceChildren(h('img', { class: 'art', src, alt: '', referrerpolicy: 'no-referrer', style: { scale: String(a.zoom) } })) : plain();
  if (a.id) { const u = ownPics.get(a.id); u ? put(u) : Photos.url(a.id).then(u => { if (u) ownPics.set(a.id, u); put(u); }); return e; }
  const p = loadPic(a.url); if (p.done && p.w) put(a.url); else p.wait.then(p => put(p.w ? a.url : '')); return e;
}

/* ---------- store logos ---------- */
/* Loaded live from the web, then kept on the phone. First the store's website icon, which is instant, then the
   sharper icon of the store's own iPhone app if it has one. Your own picture always wins, and initials are the fallback. */
const LOGO_CACHE = 'logos-1';
const brandOf = c => BRANDS.find(b => norm(b.name) === norm(c.name || ''));
const hostOf = s => { const m = String(s || '').trim().toLowerCase().replace(/^https?:\/\//, '').split(/[/?#]/)[0].replace(/^www\./, ''); return /^([a-z0-9-]+\.)+[a-z]{2,}$/.test(m) ? m : ''; };
const CARD_SITES = { 'Visa Gift Card': 'visa.com', 'Mastercard Gift Card': 'mastercard.com', 'American Express Gift Card': 'americanexpress.com' };
const siteOf = c => hostOf(c.site) || brandOf(c)?.site || CARD_SITES[c.name] || '';
const pics = new Map(), ownPics = new Map();
function loadPic(url) {
  if (pics.has(url)) return pics.get(url);
  const rec = { url, w: 0, done: false }, i = new Image(); i.referrerPolicy = 'no-referrer'; i.decoding = 'async'; rec.img = i;
  rec.wait = new Promise(ok => { i.onload = () => { rec.w = i.naturalWidth; rec.done = true; ok(rec); }; i.onerror = () => { rec.done = true; pics.delete(url); ok(rec); }; });
  i.src = url; pics.set(url, rec); return rec;
}
const iconUrls = site => [`https://www.google.com/s2/favicons?domain=${site}&sz=128`, `https://icons.duckduckgo.com/ip3/${site}.ico`];
const initials = n => { const w = (n || '').replace(/^the /i, '').replace(/['’.]/g, '').split(/[^A-Za-z0-9]+/).filter(Boolean); return ((w[0]?.[0] || '') + (w[1]?.[0] || '')).toUpperCase() || '$'; };
function logoTile(c, big) {
  const t = h('i', { class: 'logo' + (big ? ' big' : ''), 'aria-hidden': 'true' }); t._card = c; fillLogo(t); return t;
}
function fillLogo(t) {
  const c = t._card, site = siteOf(c); t.dataset.site = site;
  const letters = () => { if (!t.firstChild) { t.style.color = mix(c.color, '#000000', lum(c.color) > .3 ? .45 : .1); t.append(initials(c.name)); } };
  const put = (url, w, fade) => { const i = h('img', { src: url, alt: '', decoding: 'sync', referrerpolicy: 'no-referrer', class: w >= 56 ? 'full' : 'small' }); t.replaceChildren(i); if (fade) glide(i, { opacity: 1, transform: 'none' }, { from: { opacity: 0, transform: 'scale(.7)' }, sp: SPRING.pop }); };
  if (c.logo) { const u = ownPics.get(c.logo); if (u) return put(u, 99); letters(); Photos.url(c.logo).then(u => { if (u) { ownPics.set(c.logo, u); put(u, 99, true); } }); return; }
  if (!site || !V || V.settings.logos === false || DEMO_ONLY) return letters();
  const hd = V.logos?.[site]?.u, best = [hd, ...iconUrls(site)].filter(Boolean).map(u => pics.get(u)).filter(p => p?.done && (p.url === hd || p.w > 16)).sort((a, b) => (b.url === hd) - (a.url === hd) || b.w - a.w)[0];
  if (best) put(best.url, best.w); else letters();
  if (best && (best.url === hd || (!hd && best.w >= 48))) return;
  (async () => {
    let top = best || null;
    for (const u of [hd, ...iconUrls(site)].filter(Boolean)) {
      const p = await loadPic(u).wait; if (t.dataset.site !== site || t._card.logo) return;
      if (!p.w) continue; if (u !== hd && p.w <= 16) { window.caches?.open(LOGO_CACHE).then(k => k.delete(u)).catch(() => {}); continue; } /* a tiny one is just a placeholder globe */
      if (!top || u === hd || p.w > top.w) { top = p; put(u, p.w, !best); }
      if (u === hd || p.w >= 48) break;
    }
  })();
}
const refillLogos = site => { for (const t of document.querySelectorAll('.logo')) if (t.dataset.site === site) fillLogo(t); };
/* Looks up the store's iPhone app in Apple's public search and uses its icon, but only when the app clearly belongs to that store. */
function pickApp(results, name, site) {
  const stem = site.split('.').at(-2), n = s => norm(String(s || '').replace(/^the /i, '')), want = n(name);
  const own = a => hostOf(a.sellerUrl) === site || String(a.bundleId || '').toLowerCase().split('.').includes(stem), title = a => n(String(a.trackName || '').split(/\s[-–—|]\s|[:|]/)[0]);
  const ok = results.filter(a => /^https:\/\/[a-z0-9-]+\.mzstatic\.com\//.test(a.artworkUrl512 || a.artworkUrl100 || ''));
  return ok.find(a => own(a) && title(a) === want) || ok.find(a => own(a) && title(a).startsWith(want)) || ok.find(a => title(a) === want && n(a.sellerName).includes(want)) || ok.find(a => own(a) && n(a.sellerName).includes(stem)) || null;
}
let hdBusy = false;
async function sharpenLogos() {
  if (hdBusy || !V || DEMO_ONLY || V.settings.logos === false || !navigator.onLine) return; hdBusy = true;
  try {
    for (;;) {
      while (flying) await new Promise(r => setTimeout(r, 300));
      const c = V?.cards.find(c => { const s = siteOf(c), k = s && V.logos[s]; return s && !c.logo && !c.used && !c.cats.includes('anywhere') && (!k || (!k.u && Date.now() - k.t > 60 * DAY)); }); if (!c) break;
      const site = siteOf(c), r = await fetch('https://itunes.apple.com/search?' + new URLSearchParams({ term: c.name, entity: 'software', country: 'us', limit: '10', at: 'stash' + uid().slice(0, 5) }), { signal: AbortSignal.timeout(9000), credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) break;
      const a = pickApp((await r.json()).results || [], c.name, site); while (flying) await new Promise(r => setTimeout(r, 300)); if (!V) break;
      V.logos[site] = { u: a ? (a.artworkUrl512 || a.artworkUrl100).replace(/\/\d+x\d+(bb)?(\.\w+)$/, '/256x256bb$2') : null, t: Date.now() }; save(); if (a) refillLogos(site);
      await new Promise(r => setTimeout(r, 3300)); /* Apple allows about 20 lookups a minute */
    }
  } catch { /* offline or busy: the website icon stays, and it tries again next time */ }
  hdBusy = false;
}

/* ---------- barcodes ---------- */
const FORMATS = { Code128: 'Code 128', Code39: 'Code 39', Code93: 'Code 93', Codabar: 'Codabar', ITF: 'ITF', EAN13: 'EAN-13', EAN8: 'EAN-8', UPCA: 'UPC-A', QRCode: 'QR code', PDF417: 'PDF417', Aztec: 'Aztec', DataMatrix: 'Data Matrix' };
const SQUARE = new Set(['QRCode', 'Aztec', 'DataMatrix']);
const RETAIL = new Set(['EAN13', 'EAN8', 'UPCA']);
let zx;
const zxing = () => zx ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'zxing.js'; s.onload = () => ok(window.ZXingWASM); s.onerror = () => { zx = null; no(new Error('Barcode engine did not load')); }; document.head.append(s); });
const READ = { tryHarder: true, tryRotate: true, tryInvert: true, tryDownscale: true, maxNumberOfSymbols: 6, textMode: 'Plain' };
function tidy(r) {
  let { format, text } = r;
  if (format === 'UPCE' || (format === 'EAN13' && text.length === 13 && text[0] === '0')) { format = 'UPCA'; text = text.slice(-12); }
  for (const f of ['Code128', 'Code39', 'QRCode', 'PDF417', 'Aztec', 'DataMatrix']) if (format.startsWith(f)) format = f;
  return FORMATS[format] && text ? { format, text } : null;
}
async function readCodes(img) {
  const Z = await zxing(), out = [];
  for (const r of await Z.readBarcodes(img, READ)) { if (r.isValid === false) continue; const c = tidy(r); if (c && !out.some(o => o.text === c.text && o.format === c.format)) out.push(c); }
  return out;
}
async function drawCode(code) {
  const Z = await zxing(), w = await Z.writeBarcode(code.text, { format: code.format, scale: 1, withHRT: false, withQuietZones: true });
  if (!w.svg) throw new Error(w.error || 'That number does not fit this barcode type');
  const [, W, H] = w.svg.match(/<svg width="(\d+)" height="(\d+)"/).map(Number);
  return { w: W, h: H, svg: w.svg.slice(w.svg.indexOf('<svg')).replace(/<svg width="\d+" height="\d+"/, `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" shape-rendering="crispEdges"`), code };
}
/* Each bar is a whole number of screen pixels wide, so scanners see clean edges. */
function codeImg(d, avail, maxH) {
  const dpr = window.devicePixelRatio || 1, linear = !SQUARE.has(d.code.format) && d.code.format !== 'PDF417';
  let m = Math.max(1, Math.floor(avail * dpr / d.w));
  if (!linear) m = Math.max(1, Math.min(m, Math.floor(maxH * dpr / d.h)));
  const w = m * d.w / dpr, hh = linear ? Math.min(maxH, Math.max(110, w * .42)) : m * d.h / dpr;
  return h('img', { alt: 'Barcode ' + d.code.text, src: 'data:image/svg+xml,' + encodeURIComponent(d.svg), style: { width: w + 'px', height: hh + 'px', maxWidth: 'none' } });
}
/* Read back the barcode we drew, to prove it matches the one that was scanned. */
async function selfCheck(code) {
  try {
    const d = await drawCode(code), k = SQUARE.has(code.format) ? 6 : 3, cv = h('canvas', { width: d.w * k, height: d.h * k }), g = cv.getContext('2d', { willReadFrequently: true });
    const im = new Image(); im.width = cv.width; im.height = cv.height; im.src = 'data:image/svg+xml,' + encodeURIComponent(d.svg.replace('<svg ', `<svg width="${cv.width}" height="${cv.height}" `)); await im.decode();
    g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height);
    return (await readCodes(g.getImageData(0, 0, cv.width, cv.height))).some(c => c.text === code.text);
  } catch { return false; }
}
/* The color along the top of your own photo, so the name can sit on it cleanly. */
async function topTone(url) {
  try { const i = new Image(); i.src = url; await i.decode(); const c = document.createElement('canvas'); c.width = 12; c.height = 4; const x = c.getContext('2d'); x.drawImage(i, 0, 0, i.naturalWidth, i.naturalHeight * .28, 0, 0, 12, 4); const p = x.getImageData(0, 0, 12, 4).data, m = [0, 1, 2].map(k => { let s = 0; for (let j = k; j < p.length; j += 4) s += p[j]; return Math.round(s / (p.length / 4)); }); return '#' + m.map(v => v.toString(16).padStart(2, '0')).join(''); } catch { return '#1b1b1f'; }
}
async function toCanvas(file, max) {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url; await im.decode();
    const s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = h('canvas', { width: Math.round(im.naturalWidth * s), height: Math.round(im.naturalHeight * s) });
    const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); return c;
  } finally { URL.revokeObjectURL(url); }
}
async function codesInCanvas(full) {
  const all = [], big = Math.max(full.width, full.height), add = l => l.forEach(x => all.some(a => a.text === x.text) || all.push(x)), paid = () => all.some(x => !RETAIL.has(x.format) && !isLink(x) && !shelfCode(x.text)); /* a rack barcode or web link doesn't end the search */
  for (const max of [2200, 1300, 750]) {
    if (max !== 2200 && max >= big) continue; const k = Math.min(1, max / big), c = k === 1 ? full : h('canvas', { width: Math.round(full.width * k), height: Math.round(full.height * k) }), g = c.getContext('2d', { willReadFrequently: true }); if (c !== full) g.drawImage(full, 0, 0, c.width, c.height);
    add(await readCodes(g.getImageData(0, 0, c.width, c.height)));
    if (!paid() && max === 2200) for (let y = 0; y < 3; y++) for (let x = 0; x < 2; x++) { const w = Math.floor(c.width * .6), hh = Math.floor(c.height * .45); add(await readCodes(g.getImageData(Math.floor(x * c.width * .4), Math.floor(y * c.height * .275), w, hh))); }
    if (paid()) break;
  }
  return all;
}
const codesInPhoto = async file => codesInCanvas(await toCanvas(file, 2200));
function pickFile(accept, fn, cancel, multiple) {
  const i = h('input', { type: 'file', accept, multiple, class: 'hide' });
  const done = () => { pickerOpen = 0; i.remove(); };
  i.addEventListener('change', () => { const f = [...i.files]; done(); f.length && fn(multiple ? f : f[0]); }); i.addEventListener('cancel', () => { done(); cancel && cancel(); });
  pickerOpen = Date.now(); document.body.append(i); i.click();
}

/* ---------- photos of the card ---------- */
const Photos = {
  async add(file, max = 1500) {
    const c = await toCanvas(file, max), blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .82)), bytes = new Uint8Array(await blob.arrayBuffer()), id = uid();
    demo ? demoPhotos.set(id, bytes) : await DB.put('photos', id, await seal(key, bytes)); return id;
  },
  async bytes(id) { if (demo) return demoPhotos.get(id); const b = await DB.get('photos', id); return b && open_(key, b); },
  async url(id) { const b = await this.bytes(id); return b ? URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })) : null; },
  async drop(id) { if (id && !demo) await DB.del('photos', id).catch(() => {}); },
  /* Remove photos no card points at any more. */
  async sweep() { if (demo) return; const keep = new Set(V.cards.flatMap(c => [c.front, c.back, c.logo].filter(Boolean))); for (const k of await DB.keys('photos')) if (!keep.has(k)) await DB.del('photos', k); }
};

/* ---------- balances ---------- */
function applyTx(c, type, amt, note = '', quiet) {
  const before = clone(c), bal = type === 'spend' ? c.balance - amt : type === 'add' ? c.balance + amt : amt;
  c.tx.unshift({ id: uid(), t: Date.now(), type, amt: type === 'set' ? amt - c.balance : amt, bal, note }); c.balance = bal;
  if (type === 'spend') c.lastUsed = Date.now();
  if (type !== 'spend') c.checked = Date.now(); delete c.unsure;
  c.used = bal <= 0;
  if (V.pending?.id === c.id) V.pending = null; if (V.checking?.id === c.id) V.checking = null;
  changed(); redraw();
  const msg = type === 'spend' ? (bal ? `${money(bal)} left on ${c.name}` : `${c.name} is used up. Nice.`) : `${c.name} is now ${money(bal)}`;
  const undo = () => { const i = V?.cards.findIndex(x => x.id === c.id) ?? -1; if (i >= 0) { V.cards[i] = before; changed(); redraw(); } }; if (!quiet) toast(msg, 'Undo', undo); return undo;
}
/* ---------- checking a balance ---------- */
/* Only the store knows the live number, and nearly every store's page has a "not a robot" step, so no app can ask in the background.
   Stash does the rest: it opens the right page in Safari, types the card in (with the helper from fillSetup), and takes the answer back. */
const baseOf = u => { try { return new URL(u).hostname.split('.').slice(-2).join('.'); } catch { return ''; } };
/* The page that worked last time wins, then the built-in one. */
const pageKey = c => norm(brandOf(c)?.name || c.name || '');
function balanceUrl(c) { const known = V?.pages?.[pageKey(c)] || BALANCE[brandOf(c)?.name], own = /^https:/.test(c.checkUrl || '') ? c.checkUrl : ''; return own && (c.urlMine || !known || baseOf(own) !== baseOf(known)) ? own : known || own || null; }
/* For a store without a page above. Never Google: iPhone hands google.com to the Google app, and autofill only lives in Safari. */
/* jump: opens the best match on the store's own site straight away, instead of a list of results. */
const outSearch = (c, jump = true) => { const s = hostOf(c.site) || brandOf(c)?.site; return s ? 'https://duckduckgo.com/?q=' + encodeURIComponent(`${jump ? '\\' : ''}site:${s} check gift card balance`) : null; };
/* Opens a page in Safari itself, not in a pop-over, so it is still there when you swipe back to it. */
function openSafari(url) {
  if (!(isIOS && installed)) { window.open(url, '_blank', 'noopener'); return; }
  let left = false; const gone = () => { if (document.visibilityState === 'hidden') left = true; }; document.addEventListener('visibilitychange', gone);
  const a = h('a', { href: url.replace(/^https:/, 'x-safari-https:') }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => { document.removeEventListener('visibilitychange', gone); if (!left && document.visibilityState === 'visible') toast("Safari didn't open", 'Open it here', () => window.open(url, '_blank', 'noopener')); }, 1800);
}
const b64u = u => b64(u).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), unb64u = t => unb64(t.replace(/-/g, '+').replace(/_/g, '/'));
const helperPage = () => new URL('check.html', location.href).href.replace(/[?#].*$/, '') + '?' + Date.now().toString(36); /* a new address each time, so Safari never just shows the last one */
const stayUrl = u => `${helperPage()}#g=1&u=${encodeURIComponent(u)}`; /* goes by way of check.html, which keeps the store's own app from grabbing the page */
const HELPER = 3; /* the version of helper.user.js that keeps itself up to date */
/* The way home. Every check gets its own one-time mailbox (see post.js). The helper leaves the balance there, locked, and Stash collects it
   the moment you're back. The banner below is a bonus on top: it's the only thing iPhone lets reopen a Home Screen app. */
const newBox = id => { const b = [...rnd(16)].map(x => x.toString(16).padStart(2, '0')).join(''); V.boxes = [...(V.boxes || []).filter(x => x.id !== id && Date.now() - x.t < DAY / 2), { b, id, t: Date.now() }].slice(-4); return b; };
let stopWatch = null, watched = '';
function collect() {
  const up = V && !demo && V.fill && document.visibilityState === 'visible' && !locking, list = up ? (V.boxes || []).filter(x => Date.now() - x.t < DAY / 2) : [], sig = list.map(x => x.b).join();
  if (sig === watched) return; stopWatch?.(); stopWatch = null; watched = sig; if (sig) stopWatch = Post.watch(list.map(x => x.b), openLetter);
}
async function openLetter(b, text) {
  if (!V?.fill || !V.boxes?.some(x => x.b === b)) return; let o;
  try { const raw = unb64u(text), k = await crypto.subtle.importKey('raw', unb64u(V.fill.key), 'AES-GCM', false, ['decrypt']); o = JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, k, raw.slice(12)))); } catch { return; } /* not from your helper */
  if (o.b === b) arrived(o);
}
/* A balance is home. Each mailbox counts once, so the banner and the mailbox can both arrive without it being saved twice. */
const opened = new Set(), clearBox = b => { if (!V) return; V.boxes = (V.boxes || []).filter(x => x.b !== b); save().then(() => { collect(); Post.empty(b); }); };
async function arrived(o) {
  const at = V?.boxes?.find(x => x.b === o.b); if (!at || opened.has(o.b)) return; opened.add(o.b); while (flying) await new Promise(r => setTimeout(r, 120));
  if (!V) return opened.delete(o.b); /* it locked in the meantime: the letter is still there for next time */
  const setup = msg => { clearBox(o.b); const l = layers.find(l => l.setup); l ? l.draw() : toast(msg); };
  if (o.ok) { V.fill.on = true; V.fill.hv = o.ok; V.fill.step = 4; return setup('Autofill is connected'); }
  V.fill.hv = HELPER; if (at.id === 'practice') { V.fill.tested = Date.now(); return setup('The practice run worked'); }
  const k = cardBy(o.id); if (!k || at.id !== o.id || !Number.isInteger(o.v)) return clearBox(o.b);
  if (o.u && /^https:\/\/[\w.-]+\/[^\s]*$/.test(o.u) && brandOf(k)) V.pages = { ...V.pages, [pageKey(k)]: o.u }; /* next time, straight there */
  if (answerTo) answerTo(k, o.v, !o.c, o.b); else balanceSheet(k, true, o.v, o.b, !o.c);
}
/* The banner's address: one only this phone knows. The balance goes to it through Apple, locked so only Stash can read it. */
async function banner(ask) {
  if (!('PushManager' in window) || !('Notification' in window) || !navigator.serviceWorker) return null;
  if (Notification.permission !== 'granted' && (!ask || await Notification.requestPermission() !== 'granted')) return null;
  if (!V.fill.vapid) { const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']); V.fill.vapid = { u: b64u(new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey))), k: await crypto.subtle.exportKey('jwk', k.privateKey) }; await save(); }
  const reg = await navigator.serviceWorker.ready, key = unb64u(V.fill.vapid.u); let sub = await reg.pushManager.getSubscription(); const now = sub?.options?.applicationServerKey; if (sub && now && b64u(new Uint8Array(now)) !== V.fill.vapid.u) { await sub.unsubscribe(); sub = null; }
  sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); const x = sub.toJSON(); return { e: x.endpoint, p: x.keys.p256dh, a: x.keys.auth, u: V.fill.vapid.u, k: V.fill.vapid.k };
}
/* looked up when the balance sheet opens, so tapping the button never has to wait for it */
let addressP = null; const homeAddress = () => addressP ||= banner().catch(e => { console.warn(e); return null; }).then(a => { if (!a) addressP = null; return a; });
/* The card travels to Safari locked with a key only this phone's helper has, and it stops working after 10 minutes. */
async function handOff(c, url, box = newBox(c.id)) {
  const push = V.fill.push ? await Promise.race([homeAddress(), new Promise(r => setTimeout(r, 500, null))]) : null;
  const site = hostOf(c.site) || brandOf(c)?.site || '', hosts = [...new Set([baseOf(url), site && baseOf('https://' + site)])].filter(x => x && x !== 'duckduckgo.com');
  const k = await crypto.subtle.importKey('raw', unb64u(V.fill.key), 'AES-GCM', false, ['encrypt']), x = await seal(k, te.encode(JSON.stringify({ id: c.id, name: c.name, n: c.number || '', p: c.pin || '', m: c.expiry ? c.expiry.slice(5, 7) : '', y: c.expiry ? c.expiry.slice(2, 4) : '', url, hosts, push, box, t: Date.now() }))), all = new Uint8Array(12 + x.ct.length); all.set(x.iv); all.set(x.ct, 12);
  save(); return `${helperPage()}#o=1&u=${encodeURIComponent(url)}&c=${b64u(all)}`;
}
/* Picks up a balance the banner brought back. */
const mailbox = fn => new Promise((ok, no) => { const r = indexedDB.open('stash-mail', 1); r.onupgradeneeded = () => r.result.createObjectStore('m'); r.onerror = () => no(r.error); r.onsuccess = () => { const db = r.result, t = db.transaction('m', 'readwrite'), q = fn(t.objectStore('m')); t.oncomplete = () => { db.close(); ok(q?.result); }; t.onerror = () => no(t.error); }; });
let answerTo = null, mailBusy = false;
async function checkMail() {
  if (!V || demo || mailBusy || document.visibilityState !== 'visible' || !lockEl.classList.contains('hide') && !lockEl.inert) return; mailBusy = true;
  try { const a = await mailbox(s => s.get('answer')); if (!a || !V) return; await mailbox(s => s.delete('answer')); navigator.serviceWorker?.ready.then(r => r.getNotifications?.({ tag: 'stash-balance' })).then(n => n?.forEach(x => x.close())).catch(() => {}); arrived(a); } catch (e) { console.warn(e); } finally { mailBusy = false; }
}
navigator.serviceWorker?.addEventListener('message', e => e.data === 'mail' && checkMail());
document.addEventListener('visibilitychange', () => { collect(); if (document.visibilityState === 'visible') { resumeCall(); for (const t of [60, 700, 2000]) setTimeout(checkMail, t); back_at = Date.now(); waitTick(); } });
/* While you wait: a quiet line that says what's happening, and what to do if nothing comes. */
let back_at = 0; const waitTick = () => { for (const e of document.querySelectorAll('.waiting')) { const late = Date.now() - Math.max(back_at, +e.dataset.t) > 9000; if (e.classList.contains('late') !== late) { e.classList.toggle('late', late); e.lastChild.textContent = late ? 'Nothing yet. If the store shows a balance, tap Type it.' : 'Looking for your balance'; } } };
setInterval(() => { if (V && document.visibilityState === 'visible') { collect(); if (V.boxes?.length) waitTick(); } }, 1500);
/* Everything a balance page might ask for, one tap each. */
function copyTiles(c, first_) {
  const list = [['Card number', c.number, spaced(c.number || ''), 1], [bankCard(c.number) ? 'Code' : 'PIN', c.pin, c.pin], ['Month', c.expiry && c.expiry.slice(5, 7), c.expiry && c.expiry.slice(5, 7)], ['Year', c.expiry && c.expiry.slice(2, 4), c.expiry && c.expiry.slice(2, 4)]].filter(x => x[1]); if (!list.length) return null;
  const all = list.map(([t, v, show, wide], i) => { const b = h('button', { class: 'tile' + (wide ? ' wide' : ''), 'aria-label': 'Copy ' + t.toLowerCase(), onclick: async () => { try { await navigator.clipboard.writeText(v); } catch { return toast("Couldn't copy that"); } all.forEach(x => x.classList.remove('next')); b.classList.add('did'); $('small', b).textContent = t + ', copied'; (all.slice(i + 1).find(x => !x.classList.contains('did')))?.classList.add('next'); } }, h('span', null, h('small', null, t), h('b', { class: 'num' }, show)), ic('copy'), ic('check')); return b; });
  if (first_ && all.length > 1 && c.number) { all[0].classList.add('did'); $('small', all[0]).textContent = 'Card number, copied'; all[1].classList.add('next'); } else all[0].classList.add('next'); return h('div', { class: 'tiles' }, all);
}
const VISA_PAGES = [['balance.vanillagift.com', 'https://balance.vanillagift.com/'], ['giftcardmall.com/mygift', 'https://www.giftcardmall.com/mygift'], ['mycardwallet.com', 'https://www.mycardwallet.com/']];
function balanceSheet(c, away, got, gotBox, sure = true) {
  if (!away && got == null && wrongNum(c)) return recheck([c], balanceSheet); /* never send a store the wrong number */
  if (V.fill?.push) homeAddress();
  const mine = () => cardBy(c.id) || c, back_ = away; let filling = false, wrong = 0;
  sheet((l, box) => {
    const on = V.fill?.on && c.number, back = on && V.fill.push, oops = h('p', { class: 'oops', role: 'alert' }), url = balanceUrl(c), look = url || outSearch(c), visa = !url && !!c.cats?.includes('anywhere') && !c.site;
    const flip = () => { away = true; swapSheet(box, body()); }, enter_ = () => { l.close(); amountSheet(mine(), 'set'); };
    const go_ = async to => { V.checking = { id: c.id, t: Date.now() }; save(); pickerOpen = Date.now(); filling = !!on; const u = to || look; oops.textContent = ''; if (filling) openSafari(await handOff(c, u)); else { if (c.number) navigator.clipboard.writeText(c.number).catch(() => {}); openSafari(stayUrl(u)); } setTimeout(() => layers.includes(l) && (away ? $('.waiting', box)?.setAttribute('data-t', Date.now()) : flip()), 700); };
    const paste = async () => { let t = ''; oops.textContent = ''; try { t = await navigator.clipboard.readText(); } catch { oops.textContent = 'Tap the little Paste bubble when it pops up.'; return; } const m = t.match(/stash-balance:([\w-]+):(\d{1,7})/), v = m ? +m[2] : /^\s*\$?\s*\d{1,5}([.,]\d{2})?\s*$/.test(t) ? cents(t.replace(/[$\s]/g, '')) : null; if (v == null) { oops.textContent = "The balance isn't copied yet. Tap Type it and put in what the page says."; return; } const who = m ? cardBy(m[1]) || mine() : mine(); if (m) navigator.clipboard.writeText('').catch(() => {}); settle(who, v, !!m); };
    /* A balance that came straight from the store saves itself, with Undo. One that looks too high for this card asks first. */
    const settle = (k, v, sure, from) => {
      const same = !k.unsure && v === k.balance, was = k.balance, unsure = k.unsure, odd = !unsure && v > Math.max(k.start || 0, was); V.checking = null; oops.textContent = '';
      if (same) { k.checked = Date.now(); save(); redraw(); } const undo = !same && sure && !odd ? applyTx(k, 'set', v, '', true) : null; if (from) clearBox(from); /* saved first, then the mailbox is emptied */
      swapSheet(box, [undo || same ? h('i', { class: 'okay', 'aria-hidden': 'true' }, ic('check')) : null, h('h2', { class: undo || same ? 'mid' : '' }, `${k.name} has`), h('div', { class: 'amt num' }, money(v)), h('p', { class: 'after', role: 'status' }, same ? 'Same as Stash had. All good.' : undo ? unsure ? 'Saved.' : `Saved. It was ${money(was)}.` : odd ? `That's more than the ${money(was)} Stash had. Is it right?` : unsure ? "That's what the store shows" : `Stash had ${money(was)}`),
        h('div', { class: 'btns' }, undo || same ? btn('Done', () => l.close(), 'pri') : btn('Update it', () => { l.close(); applyTx(k, 'set', v); }, 'pri'), undo ? btn('Undo', () => { undo(); l.close(); toast('Put back'); }, 'txt') : !same && btn('Type it instead', () => { l.close(); amountSheet(k, 'set'); }, 'txt'))]);
    };
    answerTo = settle; if (got != null) setTimeout(() => layers.includes(l) && settle(cardBy(c.id) || c, got, sure, gotBox), 30);
    const dud = () => { const k = pageKey(c); if (V.pages?.[k]) { delete V.pages[k]; save(); } const again = wrong++; go_(outSearch(c, !again)); };
    const body = () => away ? [h('h2', null, `What's on your ${/card$/i.test(c.name) ? c.name : c.name + ' card'}?`), h('p', { class: 'dim' }, filling || on ? 'Check it in Safari, then come back here. The balance saves itself.' : 'The page stays open in Safari. Tap a detail to copy it, then swipe back and paste it in.'), copyTiles(c, !on && !back_),
      on && h('p', { class: 'waiting', role: 'status', 'data-t': Date.now() }, h('i', { 'aria-hidden': 'true' }), h('span', null, 'Looking for your balance')),
      h('div', { class: 'btns' }, on ? h('div', { class: 'row2' }, btn('Type it', enter_, '', 'keyb'), btn('Screenshot', () => readBalanceFrom(mine(), l, box, 'set'), '', 'photo')) : btn('Type the balance', enter_, 'pri', 'keyb'), !on && h('div', { class: 'row2' }, btn('Screenshot', () => readBalanceFrom(mine(), l, box, 'set'), '', 'photo'), btn('Paste it', paste, '', 'clip')), h('div', { class: outSearch(c) && on ? 'row3 tight' : 'row2' }, btn('Open again', () => go_(), 'txt'), on && btn('Paste it', paste, 'txt'), outSearch(c) && btn('Wrong page?', dud, 'txt')), c.number && btn('Check by phone instead', () => { l.close(); callSheet(mine()); }, 'txt', 'phone')), oops]
      : [h('h2', null, `Check your ${c.name} balance`), h('p', { class: 'dim' }, on ? 'Stash types everything in. You do the "not a robot" step, then come back. The balance saves itself.' : 'The store page opens in Safari, and everything it asks for is right here to copy.'), copyTiles(c),
        visa && [h('p', { class: 'sec' }, 'Which website is on the back of the card?'), h('div', { class: 'list', style: { marginTop: 0 } }, VISA_PAGES.map(([t, u]) => li(t, { on: () => { c.checkUrl = u; c.urlMine = true; const k = cardBy(c.id); if (k) { k.checkUrl = u; k.urlMine = true; } save(); go_(u); } })))],
        !url && look && h('p', { class: 'dim sm', style: { margin: '14px 0 0' } }, `This one looks up the balance page on ${hostOf(c.site) || brandOf(c)?.site} and takes you right to it.${on ? ' Stash remembers it for next time.' : ''}`),
        V.fill?.on && !c.number && h('p', { class: 'warn sm', style: { margin: '14px 2px 0' } }, 'Add the card number with Edit and Stash can fill this in for you.'),
        c.name === 'The Home Depot' && h('p', { class: 'dim sm', style: { margin: '14px 0 0' } }, 'Home Depot asks you to sign in to an account first.'),
        h('div', { class: 'btns' }, look && btn(on ? 'Check it for me' : 'Open the balance page', () => go_(), 'pri', on ? 'bolt' : 'link'), c.number && !back && h('button', { class: 'strip', style: { margin: 0 }, onclick: () => { l.close(); fillSetup(c); } }, h('i', { class: 'dot warm' }, ic('bolt')), h('span', null, h('b', null, !on ? 'Have Stash type it all in' : 'Come back with one tap'), h('span', { class: 'dim sm' }, !on ? 'Set it up once, free, about 3 minutes' : 'A banner reopens Stash for you')), ic('chev')),
          h('div', { class: 'row2' }, btn('Screenshot', () => readBalanceFrom(mine(), l, box, 'set'), '', 'photo'), btn('Type it in', enter_, '', 'keyb')), c.number && btn('Check by phone', () => { l.close(); callSheet(mine()); }, '', 'phone'), btn('Not now', () => l.close(), 'txt'))];
    return body();
  }, () => { answerTo = null; pickerOpen = 0; if (V?.checking && !locking) redraw(); });
}
/* ---------- checking by phone ---------- */
/* Some cards only have a phone line. Two ways: an AI makes the call (call.js, off until you set it up), or your phone dials and types the digits. */
const phoneOf = c => c.phone || PHONES[brandOf(c)?.name] || (/vanillagift/.test(c.checkUrl || '') ? '1-833-322-6760' : '');
const dialLink = c => 'tel:' + Caller.line(phoneOf(c)) + (/^\d+$/.test(c.number || '') ? ';' + c.number + (/^\d+$/.test(c.pin || '') ? ';' + c.pin : '') : '');
let ringing = null; /* the call in progress, so closing the sheet or the app doesn't lose it */
function callSheet(c, going) {
  const mine = () => cardBy(c.id) || c;
  sheet((l, box) => {
    const oops = h('p', { class: 'oops', role: 'alert' }), swap = (...n) => layers.includes(l) && swapSheet(box, n), type_ = () => { l.close(); amountSheet(mine(), 'set'); };
    const home = why => {
      const k = mine(), p = phoneOf(k), ready = V.call?.key, tel = h('input', { id: 'f-line', type: 'tel', inputmode: 'tel', autocomplete: 'off', placeholder: '1-800-555-0123', value: p }), keepNo = () => { const n = tel.value.trim(); if (!Caller.line(n)) { oops.textContent = 'Type the 10 digit number from the back of the card.'; tel.focus(); return false; } if (n !== phoneOf(k)) { k.phone = n; save(); } return true; };
      return [h('h2', null, why ? 'No balance from that call' : `Check your ${k.name} card by phone`), h('p', { class: why ? 'warn' : 'dim' }, why || 'Use the balance number on the back of the card.' + (ready && V.call.left != null ? ` You have about ${money(Math.round(V.call.left * 100))} of AI calling left.` : '')), h('label', { class: 'field' }, h('span', null, 'Balance phone number'), tel, h('small', null, 'Only use the number printed on your card. Fake balance lines steal cards.')), oops,
        h('div', { class: 'btns' }, ready ? btn(why ? 'Try the call again' : 'Have the AI call', () => keepNo() && ring(why ? 'keys' : null), 'pri', 'phone') : null,
          btn('Call it myself', () => { if (!keepNo()) return; V.checking = { id: c.id, t: Date.now() }; save(); pickerOpen = Date.now(); const a = h('a', { href: dialLink(k) }); document.body.append(a); a.click(); a.remove(); setTimeout(() => swap(...self()), 600); }, ready ? '' : 'pri', ready ? 'keyb' : 'phone'),
          !ready && h('button', { class: 'strip', style: { margin: 0 }, onclick: () => { keepNo(); oops.textContent = ''; l.close(); callSetup(mine()); } }, h('i', { class: 'dot warm' }, ic('bolt')), h('span', null, h('b', null, 'Have an AI make the call'), h('span', { class: 'dim sm' }, 'It works the menu and brings back the balance')), ic('chev')), btn(why ? 'Type the balance' : 'Not now', () => why ? type_() : l.close(), 'txt'))];
    };
    const self = () => { const k = mine(); return [h('h2', null, 'What did they say?'), h('p', { class: 'dim' }, k.number ? `When it asks for the card number, tap Dial on the call screen and your phone types it.${k.pin ? ' Tap Dial again for the PIN.' : ''}` : 'Type in what the phone line tells you.'), copyTiles(k), h('div', { class: 'btns' }, btn('Type the balance', type_, 'pri', 'keyb'), btn('Call again', () => { location.href = dialLink(k); }, 'txt'))]; };
    const live_ = st => [h('div', { class: 'ringing', role: 'status' }, h('i', { class: 'orb' }, ic('phone')), h('b', null, { dial: 'Calling', talk: 'On the line', read: 'Almost done' }[st]), h('p', { class: 'dim' }, { dial: `Ringing ${phoneOf(mine())}`, talk: 'Working through the menu. Usually a minute or two.', read: 'Going over what the line said.' }[st])), h('div', { class: 'btns' }, btn('Stop the call', () => { ringing && (ringing.stop.on = true); }, 'bad'), btn('Keep going in the background', () => l.close(), 'txt'))];
    const done = r => { const k = mine(); if (r.v == null) return r.stopped ? l.close() : swap(...home(r.why || 'The call ended early.')); const same = !k.unsure && r.v === k.balance;
      swap(h('h2', null, `Sounds like ${k.name} has`), h('div', { class: 'amt num' }, money(r.v)), h('p', { class: 'after' }, same ? 'Same as Stash had.' : k.unsure ? 'Does that sound right?' : `Stash had ${money(k.balance)}`), r.heard && h('p', { class: 'heard' }, `The line said: "${r.heard}"`), h('div', { class: 'btns' }, btn(same ? 'Done' : `Update to ${money(r.v)}`, () => { l.close(); if (same) { k.checked = Date.now(); save(); redraw(); toast('Balance confirmed'); } else applyTx(k, 'set', r.v); }, 'pri'), !same && h('div', { class: 'row2' }, btn('Call again', () => ring('keys'), 'txt'), btn('Type it instead', type_, 'txt')))); };
    const watch_ = () => { const r = ringing; r.show = st => swap(...live_(st)); r.end = out => done(out); };
    const ring = async how => {
      const k = mine(), j = { key: V.call.key, phone: phoneOf(k), n: k.number, p: k.pin, m: k.expiry ? k.expiry.slice(5, 7) : '', y: k.expiry ? k.expiry.slice(2, 4) : '', how };
      if (V.call.via === 'safari') { V.checking = { id: k.id, t: Date.now() }; pickerOpen = Date.now(); openSafari(await callOff(k, j)); return setTimeout(() => { l.close(); balanceSheet(mine(), true); }, 700); }
      ringing = { id: k.id, stop: { on: false }, st: 'dial' }; watch_(); swap(...live_('dial')); placeCall(j, ringing);
    };
    if (going && ringing) { watch_(); if (ringing.out) { const o = ringing.out; ringing = null; setTimeout(() => done(o), 30); } return live_(ringing?.st || 'read'); }
    return home();
  }, () => { if (ringing) ringing.show = ringing.end = null; pickerOpen = 0; });
}
async function placeCall(j, r, id) {
  const on = st => { r.st = st; r.show?.(st); }; let out;
  try { if (!id) { const a = await Caller.start(j); if (a.id) { id = a.id; if (V) { V.calling = { id: r.id, call: id, t: Date.now() }; save(); } } else out = { v: null, why: a.why }; } out ||= await Caller.follow(j, id, undefined, on, r.stop); } catch { out = { v: null, why: Caller.WHY.net }; }
  if (ringing !== r) return; while (!V || locking || flying) { if (!meta && !demo) return; await new Promise(k => setTimeout(k, 400)); if (V && out.v == null && out.why === Caller.WHY.net) break; } if (!V) return;
  if (V.calling) { delete V.calling; save(); } Caller.me(j.key).then(m => { if (V?.call && m.left != null) { V.call.left = m.left; save(); } }, () => {}); if (r.end) { const f = r.end; ringing = null; return f(out); } if (out.stopped) return void (ringing = null);
  r.out = out; const k = cardBy(r.id); if (!k) return void (ringing = null); toast(out.v == null ? `The ${k.name} call didn't get a balance` : `${k.name}: the line said ${money(out.v)}`, 'Look', () => ringing && callSheet(k, true));
}
/* Pick up a call that was still going when the app was closed. */
function resumeCall() { const w = V?.calling; if (!w || ringing || !V.call?.key) return; if (Date.now() - w.t > 20 * 60e3 || !cardBy(w.id)) { delete V.calling; return void save(); } ringing = { id: w.id, stop: { on: false }, st: 'talk' }; placeCall({ key: V.call.key }, ringing, w.call); }
async function callOff(c, j) { const k = await crypto.subtle.importKey('raw', unb64u(V.fill.key), 'AES-GCM', false, ['encrypt']), x = await seal(k, te.encode(JSON.stringify({ ...j, id: c.id, name: c.name, box: newBox(c.id), t: Date.now() }))), all = new Uint8Array(12 + x.ct.length); all.set(x.iv); all.set(x.ct, 12); save(); return `${helperPage()}#o=1&v=${b64u(all)}`; }
function callSetup(c) {
  if (demo) return toast('Not in the sample wallet');
  page('setup', l => {
    const on = V.call?.key, step = (n, t, p, ...kids) => h('div', { class: 'stepc now' }, h('i', null, String(n)), h('div', null, h('b', null, t), p && h('p', { class: 'dim sm' }, p), ...kids)), err = h('p', { class: 'err', role: 'alert' }), key_ = h('input', { id: 'f-key', type: 'password', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'none', spellcheck: 'false', placeholder: 'Paste the key here' });
    const finish = (via, left) => { V.call = { key: key_.value.trim(), via, left, t: Date.now() }; save(); redraw(); toast('The AI caller is ready'); if (c) { l.close(); setTimeout(() => V && callSheet(cardBy(c.id) || c), 500); } else l.draw(); };
    const test = async b => { const k = key_.value.trim(); err.textContent = ''; if (k.length < 12 || /\s/.test(k)) { err.textContent = "That doesn't look like a key. It's one long line of letters and numbers."; return; } b.disabled = true;
      try { const m = await Caller.me(k); if (m.bad) { err.textContent = Caller.WHY.key; b.disabled = false; } else finish('app', m.left); }
      catch { b.disabled = false; if (navigator.onLine === false) { err.textContent = Caller.WHY.net; return; } if (V.fill?.on) return finish('safari'); err.textContent = "Bland won't talk to Stash directly, so calls have to go through the Safari helper. Set up Autofill in Settings first, then come back."; } };
    if (on) return [bar('AI phone calls', l.close), h('h2', { class: 'bigt' }, 'The AI caller is on'), h('p', { class: 'dim' }, 'Open a card, tap Check the balance, then Check by phone. It only ever calls when you tap the button.'), h('div', { class: 'btns' }, btn('Turn it off', () => confirmSheet('Turn off AI calls?', 'Stash forgets the key. To close it for good, delete the key on bland.ai too.', 'Turn off', () => { delete V.call; save(); redraw(); l.draw(); }), 'bad'))];
    const go = btn('Test it and turn it on', () => test(go), 'pri', 'check');
    return [bar('AI phone calls', l.close), h('h2', { class: 'bigt' }, 'Let an AI make the call'), h('p', { class: 'dim' }, 'It rings the balance line, works through the menu, types in your card and brings back the balance.'),
      h('div', { class: 'quote', style: { marginBottom: '18px' } }, h('b', null, 'Before you turn it on. '), 'The calls are made by a company called Bland. For each call, it gets that card\'s number and PIN, and it keeps a written record of the call. New accounts come with $2 of free calling, about 12 minutes. After that it stops working unless you add money, so don\'t give it a payment card.'),
      step(1, 'Make a free Bland account', 'It texts you a code. Pick the free credits, and skip anything that asks for a payment card.', h('div', { style: { marginTop: '10px' } }, btn('Open bland.ai', () => openSafari('https://app.bland.ai'), '', 'link'))),
      step(2, 'Copy your key', 'On their site, open Settings, then API Keys, and copy the key.', h('div', { style: { marginTop: '10px' } }, btn('Open their settings', () => openSafari('https://app.bland.ai/dashboard/settings'), '', 'link'))),
      step(3, 'Paste it here', "It's locked away with your cards on this phone.", h('label', { class: 'field', style: { marginTop: '10px' } }, h('span', null, 'Bland key'), key_), err, h('div', { class: 'btns', style: { marginTop: '12px' } }, go))];
  });
}
/* ---------- one-time setup for typing cards into store pages ---------- */
function fillSetup(c) {
  if (demo) return toast('Not in the sample wallet'); if (!V.fill) { V.fill = { key: b64u(rnd(32)), on: false, step: 0 }; save(); }
  page('setup', l => {
    l.setup = true; const F = V.fill, canBanner = 'PushManager' in window && 'Notification' in window, fresh = (F.hv || 0) >= HELPER, ok = [F.on || F.step > 0, F.on || F.step > 1, fresh, fresh && F.on, !!F.tested, !!F.push || !canBanner], at = ok.indexOf(false), all = at < 0;
    const next = f => { f?.(); save(); setTimeout(() => layers.includes(l) && l.draw(), 350); }, step = (n, title, text, ...b) => h('div', { class: 'stepc' + (ok[n] ? ' did' : n === at ? ' now' : '') }, h('i', null, ok[n] ? ic('check') : String(n + 1)), h('div', null, h('b', null, title), !ok[n] && h('p', { class: 'dim sm' }, text), n === at && h('div', { class: 'btns', style: { marginTop: '12px' } }, b)));
    const connect = () => { pickerOpen = Date.now(); const b = newBox('pair'); save(); openSafari(`${helperPage()}#k=${F.key}&b=${b}`); }, install = () => { pickerOpen = Date.now(); openSafari(new URL(`helper.user.js?v=${HELPER}`, location.href).href); };
    const practice = async () => { pickerOpen = Date.now(); const url = new URL('practice.html', location.href).href; openSafari(await handOff({ id: 'practice', name: 'Practice', number: '6006491234567890', pin: '4821' }, url)); };
    const says = btn('Safari says it\'s ready', () => next(() => { F.on = true; F.hv = HELPER; F.step = 4; }), 'txt'); /* in case the tick can't get through */
    const finish = () => { if (c && layers.includes(l)) { l.close(); redraw(); setTimeout(() => V && balanceSheet(cardBy(c.id) || c), 420); } else { l.draw(); redraw(); } };
    return [bar('Autofill', l.close), h('h1', { class: 'bigt' }, all ? 'Autofill is on' : F.on && !fresh ? 'One last update' : at === 4 ? 'Now try it' : F.on && at === 5 ? 'It works' : 'Never type a card number again'), h('p', { class: 'dim' }, all ? 'Stash opens the store page, types everything in, and saves the balance when you come back.' : F.on && !fresh ? 'The balance now comes back by itself, with nothing to copy. After this, the helper keeps itself up to date.' : at === 4 ? 'A quick practice run, so you know it works before you need it.' : F.on && at === 5 ? 'The balance came back on its own. One more thing makes it even quicker.' : 'A small free helper in Safari types your number, PIN, month and year into the store page, then sends the balance back. You set it up once.'),
      step(0, 'Get the free Userscripts app', 'It lets Safari run small helpers. Install it, open it once, then come back.', btn('Open the App Store', () => { pickerOpen = Date.now(); window.open('https://apps.apple.com/us/app/userscripts/id1463298887', '_blank', 'noopener'); next(() => F.step = Math.max(F.step || 0, 1)); }, 'pri', 'down'), btn('I already have it', () => next(() => F.step = Math.max(F.step || 0, 1)), 'txt')),
      step(1, 'Turn it on in Settings', 'Open iPhone Settings, then Apps, Safari, Extensions, Userscripts. Turn it on, and set All Websites to Allow.', btn("I've turned it on", () => next(() => F.step = Math.max(F.step || 0, 2)), 'pri')),
      step(2, F.on ? 'Update the helper' : 'Add the helper', `A page of text opens in Safari. Tap the button beside the web address, tap Userscripts, then tap the line that says "Tap to ${F.on ? 're-install' : 'install'}". Come back and tap Check it.`, btn(F.on ? 'Update it' : 'Get it', install, 'pri', 'link'), btn('Check it', connect, '', 'bolt'), says),
      step(3, 'Connect it', 'Safari connects the two and says "Autofill is ready". Come back and this ticks itself.', btn('Connect', connect, 'pri', 'bolt'), says),
      step(4, 'Do a practice run', 'It opens a pretend store. Watch it fill in, tap Check balance, then come back here. This ticks itself.', btn('Start the practice run', practice, 'pri', 'bolt'), btn('Skip', () => next(() => F.tested = 1), 'txt')),
      canBanner && step(5, 'Let it bring you back', 'iPhone only lets a notification reopen Stash. With this on, a banner drops down when your balance is found. Tap it and you\'re back here. Without it, you go back to Stash yourself.', btn('Allow notifications', async e => { const b = e.currentTarget; b.disabled = true; let p = null; try { p = await banner(true); } catch (x) { console.warn(x); } b.disabled = false; if (!p) return toast(Notification.permission === 'denied' ? 'Turn on notifications for Stash in iPhone Settings' : "That didn't work. The balance still comes back without it."); F.push = true; save(); toast('All set'); finish(); }, 'pri', 'bell'), btn('Skip', finish, 'txt')),
      h('p', { class: 'dim sm', style: { margin: '20px 2px 0' } }, "Userscripts is a free, open source app made by someone else. It can run on the websites you visit, so only add helpers you trust. Stash's does nothing until you start a check, works for 10 minutes, and only on that store's page. Your card goes straight from your phone to the store. The balance comes back through three free public message services, scrambled so only your Stash can read it. They never get your card number or the store's name."),
      F.on && fresh && h('div', { class: 'btns' }, all && c && btn('Back to the check', finish, 'pri'), btn('Practice run', practice, '', 'bolt'), h('div', { class: 'row2' }, btn('Connect again', connect, 'txt'), btn('Reinstall helper', install, 'txt'))),
      F.on && btn('Turn off autofill', () => { navigator.serviceWorker?.ready.then(r => r.pushManager?.getSubscription()).then(s => s?.unsubscribe()).catch(() => {}); V.fill = null; V.boxes = []; save(); collect(); l.close(); redraw(); toast('Autofill is off. You can delete the helper in Userscripts.'); }, 'txt bad')];
  }, () => { pickerOpen = 0; });
}
/* ---------- fixing numbers saved by an older scanner ---------- */
const wrongNum = c => !c.used && shelfCode(c.number);
/* cards whose number was taken from the barcode, so the printed one may be different */
const doubtful = () => V.cards.filter(c => !c.used && (wrongNum(c) || (!c.vetted && c.number && c.code && !c.code.made && c.code.text === c.number && (c.front || c.back))));
function recheck(list, then) {
  let stop = false;
  sheet((l, box) => {
    const at_ = h('p', { class: 'dim', role: 'status' }, 'Getting the reader ready'), bar_ = h('i'), fixes = [], lost = []; let down = false;
    (async () => {
      for (const [i, c] of list.entries()) {
        at_.textContent = list.length > 1 ? `${c.name}, ${i + 1} of ${list.length}` : `Reading your ${c.name} photo again`; bar_.style.transform = `scaleX(${(i + .4) / list.length})`; let o = null;
        try { const shots = []; for (const id of [c.front, c.back]) { const b = id && await Photos.bytes(id); if (b) shots.push(await toCanvas(new Blob([b], { type: 'image/jpeg' }), 1800)); } if (shots.length) o = await readPhotos(shots, null, () => {}); } catch (e) { console.warn(e); }
        if (stop || !V) return; if (o?.failed) down = true;
        else if (o?.number && o.number !== c.number && (o.named || wrongNum(c))) fixes.push({ c, o }); else if (wrongNum(c)) lost.push(c); else { const k = cardBy(c.id); if (k) k.vetted = 1; }
      }
      if (stop || !V) return; save(); const put = () => {
        const was = fixes.map(f => clone(cardBy(f.c.id) || f.c)); for (const { c, o } of fixes) { const k = cardBy(c.id); if (!k) continue; k.number = o.number; k.pin ||= o.pin || ''; k.vetted = 1; if (k.code && shelfCode(k.code.text, o.number)) { k.spare = k.code; k.code = null; } if (!k.code && o.code) k.code = o.code; }
        l.close(); changed(); redraw(); toast(fixes.length === 1 ? `${fixes[0].c.name} number fixed` : `${fixes.length} numbers fixed`, 'Undo', () => { for (const w of was) { const i = V.cards.findIndex(c => c.id === w.id); if (i >= 0) V.cards[i] = w; } changed(); redraw(); }); if (then && fixes.length === 1) setTimeout(() => V && then(cardBy(fixes[0].c.id)), 480); };
      swapSheet(box, [h('h2', null, fixes.length ? 'Found the right number' + (fixes.length > 1 ? 's' : '') : lost.length ? "Couldn't read the number" : down ? "The reader didn't load" : 'Your numbers are right'),
        h('p', { class: 'dim' }, fixes.length ? 'Make sure it matches the picture.' : lost.length ? 'Open the card and type the number printed next to "Card number" or "Card #".' : down ? 'It needs a connection the first time. Try again in a minute.' : 'Every one matches what is printed on the card.'),
        ...fixes.map(({ c, o }) => h('div', { class: 'fixd' }, h('b', null, c.name), o.crops.number && closeUp(o.crops.number, 'Close-up from your photo'), h('span', { class: 'num' }, spaced(o.number)), h('small', { class: 'dim' }, `Replaces the one ending in ${c.number.slice(-4)}`))),
        lost.length ? h('div', { class: 'list' }, lost.map(c => li(c.name, { sub: 'Tap to type it in', icon: 'edit', on: () => { l.close(); editCard(cardBy(c.id)); } }))) : null,
        h('div', { class: 'btns' }, fixes.length ? btn(fixes.length > 1 ? `Fix ${fixes.length} cards` : 'Use this number', put, 'pri', 'check') : null, btn(fixes.length ? 'Not now' : 'Done', () => { l.close(); redraw(); }, fixes.length ? 'txt' : 'pri'))]);
    })();
    return [h('h2', null, 'Checking the number'), at_, h('div', { class: 'meter wide' }, bar_), h('div', { class: 'btns' }, btn('Cancel', () => l.close(), 'txt'))];
  }, () => { stop = true; });
}
/* ---------- can this barcode be trusted? ---------- */
/* A barcode read off the card is an exact copy. One made from the card number is a good guess until a register has accepted it,
   so Stash checks what it can, compares it with your other cards from that store, and remembers what happened at the register. */
const madeCode = c => c.code?.made ? c.code : !c.code && c.number && routeOf(c) === 'number' ? { format: 'Code128', text: c.number, made: true } : null;
function trust(c, code = madeCode(c)) {
  if (!code) return { k: 'sure', t: 'Copied from your card', s: "It's an exact copy of the barcode on your card." };
  const past = V.recipes?.[norm(c.name)], real = V.cards.find(x => x.id !== c.id && norm(x.name) === norm(c.name) && x.code && !x.code.made && x.number);
  if (past && past.format === code.format) return past.ok ? { k: 'proven', t: 'Proven at the register', s: `A made barcode scanned at ${c.name} on ${shortDate(past.t)}.` } : { k: 'failed', t: "Didn't scan last time", s: `It was refused at ${c.name} on ${shortDate(past.t)}. Give them the number instead.` };
  if (real) return real.code.format === code.format && real.code.text === real.number ? { k: 'likely', t: 'Very likely to work', s: `The real barcode on your other ${c.name} card is built exactly this way.` } : { k: 'unlikely', t: 'Probably won\'t scan', s: `The real barcode on your other ${c.name} card isn't just the card number, so this one is likely missing something.` };
  return { k: 'maybe', t: 'Not proven yet', s: `Many stores' barcodes are just the card number, but only a ${c.name} register can say for sure.` };
}
const TONE = { sure: 'good', proven: 'good', likely: 'good', maybe: '', unlikely: 'warn', failed: 'warn' };
function scanned(c, ok, code) { const k = cardBy(c.id); if (!k) return; V.recipes = { ...V.recipes, [norm(k.name)]: { ok, t: Date.now(), format: code.format } }; if (ok && !k.code) k.code = { format: code.format, text: code.text, made: true }; if (!ok && k.code?.made) k.code = null; changed(); redraw(); toast(ok ? 'Saved. Stash will use this barcode from now on.' : "Got it. Stash will show the number instead."); }
function barcodeSheet(c) {
  const code = madeCode(c); if (!code) return;
  sheet(l => { const t = trust(c, code), pic = h('div', { class: 'code', style: { marginTop: '16px', minHeight: '120px', alignContent: 'center' } }), line = (ok, a) => h('div', { class: 'chk ' + (ok === true ? 'good' : ok === false ? 'warn' : 'dim') }, ic(ok === true ? 'check' : ok === false ? 'x' : 'clock'), h('span', null, a)), first = h('div'); drawCode(code).then(d => { pic.append(codeImg(d, 290, 96)); return selfCheck(code); }).then(ok => first.replaceChildren(line(ok, ok ? 'Reads back as your exact card number' : "Doesn't read back correctly"))).catch(() => first.replaceChildren(line(false, "That number can't be made into a barcode")));
    return [h('h2', null, 'Will this barcode scan?'), h('p', { class: TONE[t.k] || 'dim' }, t.t + '. ' + t.s), pic, h('div', { class: 'chks' }, first, t.k === 'likely' ? line(true, `Matches your other ${c.name} card`) : t.k === 'unlikely' ? line(false, `Different from your other ${c.name} card`) : null, line(t.k === 'proven' ? true : t.k === 'failed' ? false : null, t.k === 'proven' ? 'Accepted by a register' : t.k === 'failed' ? 'Refused by a register' : 'Not tried at a register yet')),
      h('div', { class: 'quote' }, h('b', null, 'Test it for free. '), `Next time you're at ${c.name}, ask a cashier to scan it and check the balance. If the balance comes up, it works, and nothing gets charged.`),
      h('div', { class: 'btns' }, h('div', { class: 'row2' }, btn('It scanned', () => { l.close(); scanned(c, true, code); }, '', 'check'), btn("It didn't", () => { l.close(); scanned(c, false, code); }, '', 'x')), btn('Show it full screen', () => { l.close(); setTimeout(() => V && checkout(cardBy(c.id) || c, { show: true }), 60); }, 'pri', 'scan'), btn('Done', () => l.close(), 'txt'))]; });
}
/* A row of choices with a glass thumb that slides to the one you pick. */
function segment(label, opts, cur, pick) {
  const thumb = h('i', { class: 'thumbs', 'aria-hidden': 'true', style: { width: `calc((100% - 6px) / ${opts.length})` } }), T = i => `translate3d(${i * 100}%,0,0)`; let at = opts.findIndex(o => o[0] === cur);
  const el = h('div', { class: 'seg', role: 'group', 'aria-label': label }, thumb, opts.map(([k, t]) => h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => { el.set(k); pick(k); } }, t)));
  el.set = k => { const i = opts.findIndex(o => o[0] === k), was = at; at = i; [...el.querySelectorAll('button')].forEach((b, j) => b.setAttribute('aria-pressed', String(i === j))); if (i < 0) { thumb.style.opacity = 0; return; } if (was < 0 || !el.isConnected) { thumb.style.transform = T(i); if (el.isConnected) glide(thumb, { opacity: 1 }, { from: { opacity: 0 }, sp: SPRING.quick }); else thumb.style.opacity = 1; } else if (was !== i) glide(thumb, { transform: T(i) }, { sp: SPRING.tab }); };
  el.set(cur); return el;
}
/* Change what a sheet shows and let it glide to its new height. */
function swapSheet(box, nodes) {
  const grab = $('.grab', box), old = box.offsetHeight, y = box.scrollTop, was = h('div', { class: 'wasbox', 'aria-hidden': 'true', inert: true }, [...box.children].filter(e => e !== grab && !e.classList.contains('wasbox'))); was.style.marginTop = -y + 'px';
  box.replaceChildren(grab, was, ...nodes.flat(2).filter(Boolean)); box.scrollTop = 0; glide(was, { opacity: 0 }, { from: { opacity: 1 }, sp: SPRING.quick }).then(() => was.remove()); /* the old step dissolves into the new one */
  glide(box, { transform: 'none' }, { from: { transform: `translate3d(0,${box.offsetHeight - old}px,0)` }, sp: SPRING.sheet }); [...box.children].forEach(e => e === grab || e === was || glide(e, { opacity: 1 }, { from: { opacity: 0 }, sp: SPRING.quick }));
}
function readBalanceFrom(c, l, box, mode, step) {
  pickFile('image/*', async f => {
    const say = h('p', { class: 'say', role: 'status' }, 'Reading the balance'), meter = h('div', { class: 'meter hide' }, h('i')), wait = h('div', { class: 'busy' }, h('div', { class: 'pic' }), say, meter);
    swapSheet(box, [wait]);
    AI.onprogress = p => { meter.classList.toggle('hide', p >= 1); meter.firstChild.style.transform = `scaleX(${p})`; say.textContent = p < 1 ? 'Getting the reader ready, just this once' : 'Reading the balance'; };
    let o = null, fail = false; try { const cv = await toCanvas(f, 1800); const im = h('canvas', { width: Math.round(420 * Math.min(1, cv.width / cv.height)), height: Math.round(420 * Math.min(1, cv.height / cv.width)) }); im.getContext('2d').drawImage(cv, 0, 0, im.width, im.height); wait.firstChild.append(im, h('i', { class: 'sweep' })); glide(wait.firstChild, { opacity: 1 }, { from: { opacity: 0 }, sp: SPRING.quick }); const a = await AI.read(cv); o = findBalance(a.lines, c); if (o) o.crop = cropOf(turned(cv, a.quarter), o.at); } catch (e) { console.warn(e); fail = true; } AI.onprogress = null;
    if (!layers.includes(l) || !V) return; const show = (...k) => swapSheet(box, k);
    const typed = btn('Type it instead', () => { l.close(); amountSheet(c, mode, step); }, 'txt'), again = btn('Try another picture', () => readBalanceFrom(c, l, box, mode, step), o ? 'txt' : 'pri', 'photo');
    if (!o) return show(h('h2', null, fail ? "The reader couldn't open that" : "I couldn't find a balance"), h('p', { class: 'dim' }, fail ? 'It needs a connection the first time. You can still type the balance.' : 'Make sure the word "balance" and the dollar amount are both in the picture.'), h('div', { class: 'btns' }, again, typed));
    const same = !c.unsure && o.amount === c.balance, up = o.amount > c.balance, spent = mode === 'spend' && !up && !same && !c.unsure;
    show(h('h2', null, same ? 'Your balance is right' : 'Is this right?'), h('div', { class: 'amt num' }, money(o.amount)), h('p', { class: 'after' }, same ? 'It matches what Stash has.' : spent ? `So you spent ${money(c.balance - o.amount)}` : c.unsure ? "That's what the store shows" : `Stash had ${money(c.balance)}`), h('div', { class: 'proof mid' }, closeUp(o.crop, 'Close-up from your picture', true)),
      o.other && h('p', { class: 'warn sm mid', style: { marginTop: '12px' } }, `The picture shows a card ending in ${o.other}. This one ends in ${c.number.slice(-4)}.`), !o.other && o.unsure && h('p', { class: 'warn sm mid', style: { marginTop: '12px' } }, "It wasn't clearly labeled as the balance, so double-check it."),
      h('div', { class: 'btns' }, btn(same ? 'Got it' : `Update to ${money(o.amount)}`, () => { l.close(); if (same) { c.checked = Date.now(); if (V.pending?.id === c.id) V.pending = null; save(); redraw(); toast('Balance confirmed'); } else if (spent) { const paid = c.balance - o.amount; applyTx(c, 'spend', paid); if (step?.next) setTimeout(() => step.next(paid), 460); } else applyTx(c, 'set', o.amount); }, 'pri'), !same && again, !same && typed));
  });
}
const keypadKeys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'];
function amountSheet(c, type, step) {
  if (c.unsure && type === 'spend') type = 'set'; /* can't subtract from an unknown balance, so ask what is left */
  let s = type === 'spend' && step?.charge ? (Math.min(step.charge, c.balance) / 100).toFixed(2) : '', untouched = !!s;
  const T = { spend: ['How much did you spend?', 'Save'], add: ['How much are you adding?', 'Add'], set: [c.unsure ? "What's left on the card?" : 'What does the card have now?', 'Update balance'] }[type];
  sheet((l, box) => {
    const amt = h('div', { class: 'amt num', 'aria-live': 'polite' }), after = h('p', { class: 'after' }), go = btn(T[1], () => {
      const v = cents(s) || 0;
      if (type === 'set' && v === c.balance && !c.unsure) { c.checked = Date.now(); save(); l.close(); redraw(); return toast('Balance confirmed'); }
      const paid = Math.min(v, c.balance); l.close(); applyTx(c, type, type === 'spend' ? paid : v); if (step?.next) setTimeout(() => step.next(paid), 460);
    }, 'pri');
    const draw = () => {
      const v = cents(s) || 0; const t = '$' + (s || '0'), grew = amt.dataset.t && t.length > amt.dataset.t.length && t.startsWith(amt.dataset.t); amt.dataset.t = t; if (grew && !calm.matches) { const k = h('span', null, t.slice(-1)); amt.replaceChildren(t.slice(0, -1), k); glide(k, { transform: 'none', opacity: 1 }, { from: { transform: 'translate3d(0,34%,0)', opacity: 0 }, sp: SPRING.quick }); } else amt.textContent = t; go.disabled = !s || (type !== 'set' && !v);
      after.textContent = type === 'spend' ? (v > c.balance ? `Card covers ${money(c.balance)}. Pay ${money(v - c.balance)} another way.` : `${money(c.balance - v)} left after`) : type === 'add' ? `New balance ${money(c.balance + v)}` : c.unsure ? 'Check the store page or your last receipt' : `Was ${money(c.balance)}`;
      after.className = 'after' + (type === 'spend' && v > c.balance ? ' warn' : '');
    };
    const press = k => { if (untouched && k !== 'del') s = ''; untouched = false; if (k === 'del') s = s.slice(0, -1); else if (k === '.') { if (!s.includes('.')) s = (s || '0') + '.'; } else if (!/\.\d\d$/.test(s) && s.replace('.', '').length < 7) s = s === '0' ? k : s + k; draw(); };
    l.el.addEventListener('keydown', e => { if (/^[0-9.]$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); else if (e.key === 'Enter' && !go.disabled && e.target.tagName !== 'BUTTON') go.click(); });
    draw();
    return [h('h2', null, T[0]), h('p', { class: 'dim' }, c.unsure ? c.name : `${c.name}, ${money(c.balance)} balance`), amt, after,
      h('div', { class: 'keys' }, keypadKeys.map(k => h('button', { 'aria-label': k === 'del' ? 'Delete' : k === '.' ? 'Decimal point' : k, onclick: () => press(k) }, k === 'del' ? ic('del') : k))),
      h('div', { class: 'btns' }, go, type !== 'add' && h('div', { class: 'row2' }, btn(type === 'spend' ? 'Read receipt' : 'Screenshot', () => readBalanceFrom(c, l, box, type, step), '', 'photo'), type === 'spend' ? btn('Used it all', () => { const paid = c.balance; l.close(); applyTx(c, 'spend', paid); if (step?.next) setTimeout(() => step.next(paid), 460); }) : btn('Cancel', () => l.close())))];
  });
}

/* ---------- search: "What are you buying?" ---------- */
const WORDCATS = new Map();
for (const [c, w] of Object.entries(WORDS)) for (const x of [c, ...w.split(' ')]) WORDCATS.set(x, (WORDCATS.get(x) || new Set()).add(c));
function meaning(q) {
  const out = new Set();
  for (const w of q.toLowerCase().split(/[^a-z0-9&'-]+/).filter(w => w.length > 2)) for (const v of [w, w.replace(/s$/, '')]) {
    if (WORDCATS.has(v)) WORDCATS.get(v).forEach(c => out.add(c));
    else if (v.length > 3) for (const [k, s] of WORDCATS) if (k.startsWith(v)) s.forEach(c => out.add(c));
  }
  return out;
}
function find(q, chip) {
  const s = q.trim().toLowerCase(), want = chip ? new Set([chip]) : meaning(s), hit = [], any = [];
  for (const c of live()) {
    const text = [c.name, c.also, c.notes].join(' ').toLowerCase(), named = s && text.includes(s), fits = c.cats.some(x => want.has(x));
    if ((!s && !chip) || (named && !chip) || (fits && (!chip || !s || named || c.cats.some(x => meaning(s).has(x))))) hit.push([named ? 0 : want.size && c.cats.includes('department') && !want.has('department') ? 2 : 1, c]);
    else if (c.cats.includes('anywhere')) any.push(c);
  }
  const order = sorter();
  return { hit: hit.sort((a, b) => a[0] - b[0] || order(a[1], b[1])).map(x => x[1]), any: any.sort(order) };
}
/* "$60 dinner" or "60 at old navy": an amount plus what it's for. */
const FILLER = /\b(i'?m|i|am|spending|spend|spent|on|for|at|to|a|an|the|some|about|around|worth|of|buy|buying|need|dollars?|bucks)\b/gi;
function askAmount(q) {
  const s = q.trim(), low = s.toLowerCase(); if (!s || live().some(c => /\d/.test(c.name) && c.name.toLowerCase().includes(low))) return null;
  const m = s.match(/(?:^|\s)(\$?)\s?(\d{1,4}(?:\.\d{1,2})?)(?=\s|$)/); if (!m || +m[2] < 1) return null;
  return { amount: Math.round(+m[2] * 100), rest: (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).replace(FILLER, ' ').replace(/\s+/g, ' ').trim() };
}
/* Which cards to use, in order: ones about to expire, then the smallest, so little leftovers get finished off. Four at most, since registers lose patience. */
function splitPay(amount, cards, extra) {
  const soon = c => c.expiry && daysTo(c.expiry) <= 60 ? daysTo(c.expiry) : 999, order = l => l.filter(c => c.balance > 0 && !(c.expiry && daysTo(c.expiry) < 0)).sort((a, b) => soon(a) - soon(b) || a.balance - b.balance), steps = []; let rem = amount;
  for (const group of [order(cards), order(extra)]) { const pool = [...group]; while (rem > 0 && pool.length && steps.length < 4) { let i = 0; if (steps.length === 3) { const fits = pool.filter(c => c.balance >= rem).sort((a, b) => a.balance - b.balance)[0] || [...pool].sort((a, b) => b.balance - a.balance)[0]; i = pool.indexOf(fits); } const c = pool.splice(i, 1)[0], pay = Math.min(rem, c.balance); steps.push({ c, pay, left: c.balance - pay }); rem -= pay; } }
  return { steps, rem };
}
function plansFor({ amount, rest }, chip) {
  const { hit, any } = rest || chip ? find(rest, chip) : { hit: live().filter(c => !c.cats.includes('anywhere')), any: live().filter(c => c.cats.includes('anywhere')) }, sure = c => !c.unsure, wide = [...new Set([...hit, ...any])].filter(c => c.cats.includes('anywhere') && sure(c)), names = new Map();
  for (const c of hit) if (!c.cats.includes('anywhere')) { const all = cardStores(c), said = rest && all.find(n => norm(n).includes(norm(rest))); const n = said || c.name; names.set(norm(n), n); }
  const out = [...names.values()].map(store => { const cs = live().filter(c => sure(c) && !c.cats.includes('anywhere') && cardStores(c).some(n => norm(n) === norm(store))); return { store, m: Math.min(1e9, ...cs.map(c => nearest(c)?.m ?? 1e9)), ...splitPay(amount, cs, wide), amount }; }).filter(p => p.steps.length);
  if (!out.length && wide.length) out.push({ store: '', m: 1e9, ...splitPay(amount, [], wide), amount });
  const soon = p => p.steps.some(s => s.c.expiry && daysTo(s.c.expiry) <= 60) ? 0 : 1;
  return out.sort((a, b) => (a.rem > 0) - (b.rem > 0) || a.rem - b.rem || (a.m < 200 ? 0 : 1) - (b.m < 200 ? 0 : 1) || soon(a) - soon(b) || a.steps.length - b.steps.length);
}
let planAt = '';
function planCard(plans) {
  const p = plans.find(x => x.store === planAt) || plans[0], bank = p.steps.find(s => s.c.cats.includes('anywhere') && s.left > 0);
  return h('div', { class: 'plan' }, h('div', { class: 'planhead' }, h('b', { class: 'num' }, money(p.amount)), h('span', null, p.store ? `at ${p.store}` : 'almost anywhere')), h('p', { class: p.rem ? 'warn sm' : 'good sm', role: 'status' }, p.rem ? `Your cards cover ${money(p.amount - p.rem)}. Pay ${money(p.rem)} another way.` : p.steps.length === 1 ? 'One card covers it.' : `Covered with ${p.steps.length} cards.`),
    h('ol', { class: 'plansteps' }, p.steps.map((s, i) => h('li', null, pocket(s.c), h('span', null, s.c.name, h('small', null, s.left ? `Leaves ${money(s.left)}` : 'Finishes this card')), h('b', { class: 'num' }, money(s.pay))))),
    bank && h('p', { class: 'dim sm' }, `Tell the cashier exactly ${money(bank.pay)} for the ${bank.c.name}. Prepaid cards get declined if you go over.`),
    btn(p.steps.length > 1 ? 'Pay card by card' : 'Use this card', () => runPlan(p), 'pri', 'bag'),
    plans.length > 1 && h('div', { class: 'planalt' }, plans.filter(x => x !== p).slice(0, 4).map(x => h('button', { onclick: () => { planAt = x.store; drawResults(); } }, h('span', null, x.store), h('small', { class: x.rem ? 'dim' : 'good' }, x.rem ? `${money(x.rem)} short` : 'Covered')))));
}
/* Walks you through the register one card at a time. */
function runPlan(p) {
  let i = 0, owed = p.amount; const n = p.steps.length;
  const next = paid => {
    if (!V) return; owed -= paid || 0; const s = p.steps[i];
    if (owed <= 0 || !s) { if (owed > 0 && !layers.length) sheet(l => [h('h2', null, `${money(owed)} left to pay`), h('p', { class: 'dim' }, 'Your gift cards did their part. Pay the rest with another card or cash.'), h('div', { class: 'btns' }, btn('Got it', () => l.close(), 'pri'))]); return; }
    const c = cardBy(s.c.id), first_ = !i++; if (!c || c.used) return next();
    checkout(c, { charge: Math.min(owed, c.balance), label: n > 1 ? `Card ${i} of ${n}` : '', more: i < n, next, stop: () => !first_ && toast(`${money(owed)} still to pay`) });
    if (first_) setTimeout(() => { if (V) { query = ''; cat = ''; planAt = ''; redraw(); } }, 620); /* tidy the wallet while it is covered */
  };
  next();
}
function sorter() {
  const by = V.settings.sort, d = c => c.expiry ? daysTo(c.expiry) : 1e6, n = c => nearest(c)?.m ?? 1e9;
  const F = { balance: (a, b) => b.balance - a.balance, name: (a, b) => a.name.localeCompare(b.name), recent: (a, b) => b.created - a.created,
    smart: (a, b) => (n(a) < 1e9 || n(b) < 1e9 ? n(a) - n(b) : 0) || (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || (Math.min(d(a), 61) - Math.min(d(b), 61)) || b.balance - a.balance };
  return F[by] || F.smart;
}

/* ---------- near me ---------- */
const metres = (a, b) => { const R = Math.PI / 180, x = (b.lon - a.lon) * R * Math.cos((a.lat + b.lat) / 2 * R), y = (b.lat - a.lat) * R; return Math.sqrt(x * x + y * y) * 6371000; };
const miles = m => m < 160 ? 'here' : m < 1600 ? (m / 1609.34).toFixed(1) + ' mi' : (m / 1609.34).toFixed(1) + ' mi';
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const osmName = n => BRANDS.find(b => norm(b.name) === norm(n))?.osm || n;
const cardStores = c => [c.name, ...String(c.also || '').split(',')].map(s => s.trim()).filter(Boolean);
function nearest(c) {
  if (!pos) return null;
  let best = null; const see = (lat, lon, label) => { const m = metres(pos, { lat, lon }); if (!best || m < best.m) best = { m, label }; };
  for (const p of c.places || []) see(p.lat, p.lon, c.name);
  if (V.near && !c.cats.includes('anywhere')) { const names = new Set(cardStores(c).map(n => norm(osmName(n)))); for (const s of V.near.stores) if (names.has(norm(s.b))) see(s.lat, s.lon, s.b); }
  return best && best.m < 16000 ? best : null;
}
const locate = () => new Promise((ok, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }), no, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }) : no(new Error('No location here')));
async function refreshNear(asked) {
  if (nearBusy || (!V.settings.near && !asked)) return;
  nearBusy = true; nearErr = ''; redraw();
  try {
    if (demo) { pos = { lat: 40.7, lon: -73.5 }; V.near = demoStores(); }
    else {
      pos = await locate(); if (!V) return; V.settings.near = true; redraw();
      const names = [...new Set(live().filter(c => !c.cats.includes('anywhere')).flatMap(cardStores).map(osmName))].filter(n => n.length < 60).slice(0, 60).sort();
      const n = V.near, stale = !n || Date.now() - n.at > 14 * DAY || metres(pos, n) > 3000 || names.some(x => !n.names.includes(x));
      if (names.length && stale) await fetchStores(names);
    }
  } catch (e) { nearErr = e.code === 1 ? 'Location is off for Stash. Turn it on in Settings > Privacy > Location Services.' : e.stores ? "Couldn't load the store map. Pinned stores still work." : "Couldn't find your location."; }
  nearBusy = false; if (V) { save(); redraw(); }
}
/* Asks OpenStreetMap for these stores. Your location is rounded to about half a mile first, and no card details are sent. */
async function fetchStores(names) {
  const lat = +pos.lat.toFixed(2), lon = +pos.lon.toFixed(2), esc = s => s.replace(/["\\]/g, '');
  const q = `[out:json][timeout:25];(${names.map(n => `nwr(around:9000,${lat},${lon})["brand"="${esc(n)}"];`).join('')});out center tags 400;`;
  for (const u of ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']) {
    try {
      const r = await fetch(u, { method: 'POST', body: new URLSearchParams({ data: q }), signal: AbortSignal.timeout(28000) }); if (!r.ok) continue;
      const j = await r.json(); if (j.remark && !j.elements.length) continue;
      if (!V) return;
      V.near = { at: Date.now(), lat, lon, names, stores: j.elements.map(e => ({ b: String(e.tags?.brand || ''), lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon })).filter(s => s.b && Number.isFinite(s.lat) && Number.isFinite(s.lon)) }; return;
    } catch { /* try the next server */ }
  }
  throw Object.assign(new Error('stores'), { stores: true });
}

/* ---------- wallet ---------- */
const main = $('#main');
let first = true;
let barsAt = '';
function redraw() {
  if (!V) return; if (tab !== 'activity') barsAt = ''; if (flying) { stale = true; return; }
  drawNav(); ({ wallet: drawWallet, activity: drawActivity, alerts: drawAlerts, settings: drawSettings })[tab]();
  for (const l of layers) l.draw && l.live && l.draw();
}
function go(t) {
  $('.toast')?.remove(); $('.ghost')?.remove();
  const ghost = h('div', { class: 'ghost', 'aria-hidden': 'true', inert: true }), y = main.scrollTop; ghost.append(...main.childNodes); main.after(ghost); ghost.scrollTop = y;
  const I = x => TABS.findIndex(q => q[0] === x), way = I(t) > I(tab) ? 1 : -1; tab = t; main.scrollTop = 0; redraw();
  glide(ghost, { opacity: 0, transform: `translate3d(${-14 * way}px,0,0)` }, { from: { opacity: 1, transform: 'none' }, sp: { ms: 170, css: 'cubic-bezier(.3,.2,.5,1)' } }).then(() => ghost.remove()); glide(main, { opacity: 1, transform: 'none' }, { from: { opacity: 0, transform: `translate3d(${18 * way}px,0,0)` }, sp: SPRING.screen, delay: 50 });
}
const TABS = [['wallet', 'Cards', 'cards'], ['activity', 'Spending', 'pulse'], ['alerts', 'Alerts', 'bell'], ['settings', 'Settings', 'gear']];
let lensAt = -1;
function drawNav() {
  const nav = $('#nav'), n = attention().length, at = TABS.findIndex(t => t[0] === tab);
  if (!nav.firstChild) { lensAt = -1; nav.append(h('div', { class: 'tabs' }, h('i', { class: 'lensbar', 'aria-hidden': 'true' }), TABS.map(([t, label, icon], i) => [i === 2 && h('button', { class: 'add', 'aria-label': 'Add a card', onclick: () => addCard() }, ic('plus')), h('button', { onclick: () => tab === t ? main.scrollTo({ top: 0, behavior: 'smooth' }) : go(t) }, ic(icon), label)]))); }
  const lens = $('.lensbar', nav), bs = [...nav.querySelectorAll('.tabs button:not(.add)')]; bs.forEach((b, i) => i === at ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  const bell = bs[2]; bell.querySelector('i')?.remove(); if (n) bell.append(h('i', { 'aria-label': plural(n, 'alert') }, String(n)));
  if (at === lensAt) return; const was = lensAt, X = i => `translate3d(calc(${i * 100}% + ${i > 1 ? 64 : 0}px),0,0)`; lensAt = at;
  if (was < 0) lens.style.transform = X(at); else glide(lens, { transform: X(at) }, { sp: SPRING.tab });
}
/* Once the big title or total scrolls away, a small one settles at the top. The phone tells us when, so nothing runs while you scroll. */
const crown = $('#crown'); let eyeCrown = null;
function crownFor(el, text) {
  crown.firstChild.textContent = text; eyeCrown?.disconnect(); if (!el || !('IntersectionObserver' in window)) return void crown.classList.remove('on');
  const inset = Math.round(parseFloat(getComputedStyle(main).paddingTop)) + 8;
  eyeCrown = new IntersectionObserver(es => { const e = es.at(-1); crown.classList.toggle('on', !e.isIntersecting && e.boundingClientRect.top < inset); }, { root: main, rootMargin: `-${inset}px 0px 0px 0px` }); eyeCrown.observe(el);
}
/* Every tab but the first opens with its name. */
const heading = (t, ...right) => { const e = h('div', { class: 'head' }, h('h1', null, t), ...right); queueMicrotask(() => crownFor(e, t)); return e; };
const demoBanner = () => demo && h('div', { class: 'banner' }, h('span', null, 'Sample cards. Nothing here is saved.'), !DEMO_ONLY && h('button', { onclick: () => location.reload() }, 'Set up mine'));
let results, shown = null, arriving = null, prior = null, wasPlain = true;
const places = () => new Map([...main.querySelectorAll('.stack:not(.leaving) button')].map(b => [b.dataset.id, { b, r: b.getBoundingClientRect() }]).filter(x => x[1].r.width));
function drawWallet() {
  const cards = live(), doubt = cards.filter(c => c.unsure).length, sum = cards.reduce((a, c) => a + (c.unsure ? 0 : c.balance), 0), [d, ct] = money(sum).split('.');
  const input = h('input', { id: 'q', type: 'search', placeholder: 'Try "dinner" or "$60 dinner"', 'aria-label': 'Search cards by store or by what you are buying', autocomplete: 'off', autocorrect: 'off', enterkeyhint: 'search', value: query, oninput: e => { query = e.target.value; planAt = ''; drawResults(); } });
  const had = document.activeElement?.id === 'q';
  const owned = Object.keys(CATS).filter(k => k !== 'department' && cards.some(c => c.cats.includes(k)));
  if (cat && !owned.includes(cat)) cat = '';
  prior = places(); results = h('div', { class: 'results' });
  const hid = V.settings.hide, big = h('span', null, d), small = h('small', null, '.' + ct), totalEl = h('div', { class: 'total num' }, hid ? '$••••' : [big, small]), moved = !hid && shown != null && shown !== sum && !layers.length;
  if (moved) { const [a, b] = money(shown).split('.'); big.textContent = a; small.textContent = '.' + b; } const up = sum > shown; shown = sum;
  const clr = h('button', { class: 'clr' + (query ? '' : ' off'), type: 'button', 'aria-label': 'Clear search', tabindex: query ? '0' : '-1', onclick: e => { e.preventDefault(); input.value = query = ''; planAt = ''; clr.classList.add('off'); drawResults(); input.focus(); } }, ic('x'));
  input.addEventListener('input', () => { clr.classList.toggle('off', !query); clr.tabIndex = query ? 0 : -1; });
  main.replaceChildren(...[demoBanner(), h('div', { class: 'head' }, h('h1', { class: 'label' }, cards.length ? 'Total balance' : 'Stash'), cards.length > 0 && h('div', { class: 'icons' },
    h('button', { class: 'icb', 'aria-label': hid ? 'Show balances' : 'Hide balances', onclick: () => { V.settings.hide = !V.settings.hide; save(); redraw(); } }, ic(hid ? 'eyeoff' : 'eye')))),
    cards.length ? [h('div', { class: 'lead' }, totalEl, h('p', null, `${doubt ? 'On' : 'Across'} ${plural(cards.length - doubt, 'card')}` + (doubt ? `, ${doubt} more to check` : ''))),
      h('label', { class: 'search' }, ic('search'), input, clr), owned.length > 1 && catRow(owned), results] : emptyWallet(),
  ].flat(2).filter(Boolean));
  if (moved) { tick(big, d, up); tick(small, '.' + ct, up); } crownFor(cards.length ? totalEl : null, hid ? '$••••' : money(sum)); placeCat();
  if (cards.length) drawResults(); else if (V.cards.length) main.append(usedRow());
  if (had) { input.focus(); input.setSelectionRange(query.length, query.length); }
}
/* Categories read as words, not buttons. A thin line slides to the one you pick; tap it again to go back to everything. */
function catRow(owned) {
  const mark = h('i', { 'aria-hidden': 'true' });
  return h('div', { class: 'cats', role: 'group', 'aria-label': 'Filter by category' }, mark, h('button', { 'data-c': '', 'aria-pressed': String(!cat), onclick: () => pickCat('') }, 'All'), owned.map(k => h('button', { 'data-c': k, 'aria-pressed': String(cat === k), onclick: () => pickCat(cat === k ? '' : k) }, CATS[k])));
}
function pickCat(k) { if (k === cat) return; cat = k; for (const b of main.querySelectorAll('.cats button')) b.setAttribute('aria-pressed', String(b.dataset.c === k)); placeCat(true); drawResults(); }
function placeCat(move) {
  const row = $('.cats', main), b = row && $('[aria-pressed=true]', row), mark = row && $('i', row); if (!b) return; const T = { transform: `translate3d(${b.offsetLeft}px,0,0) scaleX(${b.offsetWidth / 100})` };
  if (!move) return void (mark.style.transform = T.transform); glide(mark, T, { sp: SPRING.tab }); row.scrollTo({ left: b.offsetLeft - row.clientWidth / 2 + b.offsetWidth / 2, behavior: calm.matches ? 'auto' : 'smooth' });
}
const SORTS = { smart: 'Smart order', balance: 'Highest balance', name: 'Store name', recent: 'Newest first' };
const usedRow = () => { const u = V.cards.filter(c => c.used); return u.length ? h('div', { class: 'list', style: { marginTop: '22px' } }, li('Used-up cards', { val: String(u.length), on: usedPage, chev: true })) : ''; };
const emptyWallet = () => h('div', { class: 'empty' }, face({ name: 'Your first card', balance: 5000, color: '#0e4d5c', foil: 'c', number: '' }), h('h2', null, 'Put your gift cards in here'), h('p', null, 'Scan the barcode, type in the balance, and leave the plastic at home.'), btn('Add a card', () => addCard(), 'pri', 'plus'));
function drawResults() {
  const ask = askAmount(query), plain = !query.trim() && !cat, { hit, any } = ask && !ask.rest && !cat ? { hit: [], any: [] } : find(ask ? ask.rest : query, cat), plans = ask ? plansFor(ask, cat) : [], out = [], quiet = first || layers.length > 0;
  const had = quiet ? null : prior || places(); prior = null;
  if (plain) {
    const p = V.pending && cardBy(V.pending.id);
    if (p && !p.used) out.push(h('button', { class: 'strip', onclick: () => amountSheet(p, 'spend') }, pocket(p), h('span', null, h('b', null, `Did you use your ${p.name} card?`), h('span', { class: 'dim sm' }, 'Tap to update the balance')), h('span', { role: 'button', tabindex: '0', class: 'icb', style: { flex: 'none' }, 'aria-label': 'Dismiss', onclick: e => { e.stopPropagation(); V.pending = null; save(); redraw(); } }, ic('x'))));
    const chk = V.checking && Date.now() - V.checking.t < DAY && cardBy(V.checking.id);
    if (chk) out.push(h('button', { class: 'strip', onclick: () => balanceSheet(chk, true) }, pocket(chk), h('span', null, h('b', null, `Finish checking ${chk.name}`), h('span', { class: 'dim sm' }, 'Add the balance you found')), h('span', { role: 'button', tabindex: '0', class: 'icb', style: { flex: 'none' }, 'aria-label': 'Dismiss', onclick: e => { e.stopPropagation(); V.checking = null; save(); redraw(); } }, ic('x'))));
    const off = doubtful(), bad = off.filter(wrongNum).length;
    if (off.length && !demo) out.push(h('button', { class: 'strip', onclick: () => recheck(off) }, h('i', { class: 'dot warm' }, ic('search')), h('span', null, h('b', null, bad ? (off.length === 1 ? `Your ${off[0].name} number is wrong` : `Fix ${plural(off.length, 'card number')}`) : `Double-check ${plural(off.length, 'card number')}`), h('span', { class: 'dim sm' }, 'An older scan could grab the wrong one. Tap to fix it.')), bad ? ic('chev') : h('span', { role: 'button', tabindex: '0', class: 'icb', style: { flex: 'none' }, 'aria-label': 'Dismiss', onclick: e => { e.stopPropagation(); for (const c of off) c.vetted = 1; save(); redraw(); } }, ic('x'))));
    const loose = V.cards.filter(c => !c.used && c.created > V.backupAt).length, quietly = (V.snooze || 0) > Date.now(), later = e => { e.stopPropagation(); V.snooze = Date.now() + 4 * DAY; save(); redraw(); }, no = h('span', { role: 'button', tabindex: '0', class: 'icb', style: { flex: 'none' }, 'aria-label': 'Remind me later', onclick: later }, ic('x'));
    if (!demo && !quietly && loose) out.push(h('button', { class: 'strip slim', onclick: backupSheet }, h('i', { class: 'dot warm' }, ic('shield')), h('span', null, loose === 1 ? "1 card isn't backed up" : `${loose} cards aren't backed up`), no));
    else if (!demo && !quietly && meta && !meta.rec) out.push(h('button', { class: 'strip slim', onclick: setRecovery }, h('i', { class: 'dot warm' }, ic('key')), h('span', null, 'Save a key in case you forget your passcode'), no));
    const here = live().map(c => [c, nearest(c)]).filter(x => x[1]).sort((a, b) => a[1].m - b[1].m);
    if (here[0] && here[0][1].m < 200) { const [c, n] = here[0]; out.push(h('button', { class: 'strip here', onclick: () => checkout(c) }, pocket(c), h('span', null, h('b', null, `You're at ${n.label}`), h('span', { class: 'dim sm' }, V.settings.hide ? `Your ${c.name} card is ready` : `${money(c.balance)} ready to use`)), h('span', { class: 'go', style: { flex: 'none' } }, 'Use it'))); }
    else if (here[0]) out.push(h('div', { class: 'strip' }, pocket(here[0][0]), h('span', null, h('b', null, `${here[0][1].label} is ${miles(here[0][1].m)} away`), h('span', { class: 'dim sm' }, here.length > 1 ? `${plural(here.length, 'card')} you can use nearby` : 'Closest place to use a card')), h('button', { class: 'icb', 'aria-label': 'Refresh location', onclick: () => refreshNear(true) }, ic('rotate'))));
    else if (nearBusy) out.push(h('div', { class: 'strip slim' }, h('i', { class: 'dot' }, ic('pin')), h('span', { class: 'seek' }, 'Looking for your stores nearby…')));
    else if (nearErr) out.push(h('button', { class: 'strip slim', onclick: () => refreshNear(true) }, h('i', { class: 'dot' }, ic('pin')), h('span', { class: 'dim sm' }, nearErr), ic('rotate')));
    else if (!V.settings.near) out.push(h('button', { class: 'strip slim', onclick: () => refreshNear(true) }, h('i', { class: 'dot' }, ic('pin')), h('span', null, 'What can I use near me?'), ic('chev')));
  } else if (plans.length) out.push(planCard(plans));
  else if (hit.length) { const s = hit.reduce((a, c) => a + (c.unsure ? 0 : c.balance), 0); out.push(h('p', { class: 'sec', style: { margin: '14px 0 10px' }, role: 'status' }, plural(hit.length, 'card') + (hit.length === 1 ? ' works' : ' work'), h('span', { class: 'num' }, V.settings.hide ? '' : money(s)))); }
  if (plain && hit.length > 1) out.push(h('div', { class: 'sec over' }, h('span', { style: { color: 'var(--ink)', fontWeight: 600, fontSize: '16px' } }, 'Cards'), h('button', { class: 'sorter', 'aria-label': 'Sort cards', onclick: sortSheet }, SORTS[V.settings.sort] || 'Sort', ic('sort'))));
  if (hit.length) out.push(plans.length ? h('p', { class: 'sec' }, 'All matching cards') : '', stack(hit, plain && first));
  if (!plain && any.length) out.push(h('p', { class: 'sec' }, hit.length ? 'Also works almost anywhere' : 'No store card for that, but this works almost anywhere'), stack(any));
  if (!plain && !hit.length && !any.length && !plans.length) out.push(h('div', { class: 'empty' }, h('h2', null, 'No card for that'), h('p', null, 'Try a store name, or something like "dinner", "golf balls" or "$60 dinner".')));
  if (plain) { out.push(usedRow()); first = false; }
  results.replaceChildren(...out.filter(Boolean));
  gloss();
  const fresh = arriving, wait = fresh ? 220 : 0; arriving = null; if (fresh) results.querySelector(`[data-id="${fresh}"]`)?.scrollIntoView({ block: 'nearest' });
  if (had?.size) {
    const now = new Set(), base = results.getBoundingClientRect(), H = innerHeight; let n = 0;
    for (const b of results.querySelectorAll('.stack button')) { /* cards slide to their new places, and new ones rise in from below */
      const id = b.dataset.id, o = had.get(id)?.r, r = b.getBoundingClientRect(); now.add(id); if (r.top > H && (!o || o.top > H)) continue;
      if (!o) { if (id !== fresh || !b.nextElementSibling) glide(b, { transform: 'none' }, { from: { transform: `translate3d(0,${Math.round(H - r.top + n++ * 40)}px,0)` }, sp: SPRING.soft, delay: wait }); }
      else if (Math.abs(o.top - r.top) > 1) glide(b, { transform: 'none' }, { from: { transform: `translate3d(0,${o.top - r.top}px,0)` }, sp: SPRING.soft, delay: wait });
    }
    const out2 = [...had].filter(([id, x]) => !now.has(id) && x.r.top < H); /* cards that no longer match fade away together, behind the rest */
    if (out2.length) { const g = h('div', { class: 'stack leaving', 'aria-hidden': 'true', inert: true }, out2.map(([, x]) => { hold(x.b); x.b.style.cssText = `position:absolute;margin:0;top:${x.r.top - base.top}px;left:0;width:${x.r.width}px`; return x.b; })); results.prepend(g); glide(g, { opacity: 0 }, { from: { opacity: 1 }, sp: { ms: 200, css: 'ease-out' } }).then(() => g.remove()); }
    if (plain !== wasPlain) for (const e of results.children) if (!e.classList.contains('stack')) glide(e, { opacity: 1 }, { from: { opacity: 0 }, sp: SPRING.quick });
  }
  wasPlain = plain;
}
/* The more room there is, the more of each picture shows. */
const peek = n => n <= 3 ? 'calc(63.05% + 14px)' : n <= 6 ? '156px' : n <= 12 ? '118px' : '92px';
const stack = (cards, anim) => h('div', { class: 'stack', style: { '--peek': peek(cards.length) } }, cards.map((c, i) => { const f = face(c, { near: true }), b = h('button', { 'data-id': c.id, 'aria-label': `${c.name}, ${V.settings.hide ? 'balance hidden' : c.unsure ? 'balance not checked' : money(c.balance)}`, style: c.id === heroId ? { visibility: 'hidden' } : {}, onclick: e => detail(c.id, e.currentTarget) }, f);
  if (anim) glide(b, { opacity: 1, transform: 'none' }, { from: { opacity: 0, transform: `translate3d(0,${120 + i * 26}px,0)` }, sp: SPRING.soft, delay: Math.min(i, 9) * 34 }); return b; }));
/* The light on the cards follows the scroll. New iPhones do this on the graphics chip straight from the stylesheet (see .gloss); older ones get the same from here.
   lit() pins a card's light where it is right now, so nothing jumps when a card leaves the list and opens. */
const CHIP = CSS.supports('animation-timeline', 'view()') && !calm.matches;
const lightAt = r => { const H = main.clientHeight || innerHeight; return Math.max(0, Math.min(1, (H - r.top) / (H + r.height))); };
const lit = (btn, r = btn.getBoundingClientRect()) => { const p = lightAt(r).toFixed(4); $('.card', btn)?.style.setProperty('--p', p); return p; };
function gloss() { if (CHIP || calm.matches) return; const H = innerHeight; for (const b of main.querySelectorAll('.stack button')) { const r = b.getBoundingClientRect(); if (r.top > -260 && r.top < H + 60) lit(b, r); } }
let gT; if (!CHIP) main.addEventListener('scroll', () => { if (!gT) gT = requestAnimationFrame(() => { gT = 0; main.classList.add('track'); gloss(); }); }, { passive: true });
function sortSheet() {
  const O = { smart: ['Smart order', 'Nearby, favorites, then expiring soonest'], balance: ['Highest balance'], name: ['Store name'], recent: ['Newest first'] };
  sheet(l => [h('h2', null, 'Sort cards'), h('div', { class: 'list' }, Object.entries(O).map(([k, [a, b]]) => h('button', { class: 'li', 'aria-pressed': String(V.settings.sort === k), onclick: () => { V.settings.sort = k; save(); l.close(); redraw(); } }, h('span', null, a, b && h('small', null, b)), V.settings.sort === k && ic('check'))))]);
}
function usedPage() { page('dead', l => { l.live = true; const u = V.cards.filter(c => c.used).sort((a, b) => lastTouch(b) - lastTouch(a)); return [bar('Used-up cards', l.close), u.length ? h('div', { class: 'stack' }, u.map(c => h('button', { 'data-id': c.id, onclick: () => detail(c.id) }, face(c)))) : h('p', { class: 'dim' }, 'No used-up cards.')]; }); }

/* ---------- one card ---------- */
let heroId = null;
function detail(id, from) {
  if (layers.some(l => l.cardId === id)) return; closing?.();
  if (from) heroId = id;
  const l = page('detail', l => {
    l.live = true; const c = cardBy(id); if (!c) { setTimeout(() => l.close()); return []; }
    const n = nearest(c), B = brandOf(c), flip = h('div', { class: 'flip' }, face(c, { near: !!from, bare: true }), l.flipped && face(c, { back: true })), glow = h('i', { class: 'glow', style: { '--c0': c.color } });
    if (l.flipped) flip.style.transform = 'rotateY(180deg)';
    const hero = h('div', { class: 'hero', role: 'button', tabindex: '0', 'aria-label': 'Flip card', onclick: () => flipCard(l), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flipCard(l); } } }, glow, h('div', { class: 'lift' }, flip));
    const bal = h('div', { class: 'bal num' }, V.settings.hide ? '••••' : amtOf(c)); if (!V.settings.hide && l.bal != null && l.bal !== c.balance && !c.unsure) { const was = l.bal; bal.textContent = money(was); requestAnimationFrame(() => tick(bal, money(c.balance), c.balance > was)); } l.bal = c.balance;
    return [bar('', l.close, h('button', { class: 'icb', 'aria-label': c.fav ? 'Remove from favorites' : 'Add to favorites', 'aria-pressed': String(!!c.fav), onclick: () => { c.fav = !c.fav; save(); redraw(); const s = $('.bar .icb[aria-pressed] .ic', l.el); s && glide(s, { transform: 'none' }, { from: { transform: 'scale(.5)' }, sp: SPRING.pop }); } }, (() => { const s = ic('star'); if (c.fav) s.style.fill = 'currentColor'; return s; })()), h('button', { class: 'icb', 'aria-label': 'Edit card', onclick: () => editCard(c) }, ic('edit'))),
      hero, h('div', { class: 'rest' }, [h('p', { class: 'whose' }, c.name), bal, c.unsure && !c.used && h('button', { class: 'strip', style: { marginTop: '14px' }, onclick: () => balanceSheet(c) }, h('i', { class: 'dot warm' }, ic('search')), h('span', null, h('b', null, 'Check what is left on it'), h('span', { class: 'dim sm' }, 'You saved this one without knowing')), ic('chev')), h('p', { class: 'dim' }, c.unsure ? `Added ${shortDate(c.created)}` : c.checked ? `Checked ${shortDate(c.checked)}` : `Added ${shortDate(c.created)}`, c.start > c.balance && !V.settings.hide ? `, ${money(c.start)} to start` : '', n ? `, ${n.m < 160 ? "you're here now" : miles(n.m) + ' away'}` : ''),
      !c.used && h('div', { class: 'btns' }, btn('Use this card', () => checkout(c), 'pri', ROUTES[routeOf(c)][1]), routeOf(c) !== 'scan' && h('p', { class: 'dim sm mid' }, ROUTES[routeOf(c)][0])),
      h('div', { class: 'acts' }, !c.used && btn('Spent', () => amountSheet(c, 'spend'), '', 'minus'), btn('Add money', () => amountSheet(c, 'add'), '', 'plus'), btn('Correct it', () => amountSheet(c, 'set'), '', 'edit')),
      (c.number || c.pin || c.expiry || c.also || c.notes) && h('p', { class: 'sec' }, 'Details'), h('div', { class: 'list' },
        c.number && li('Card number', { val: h('span', { class: 'num' }, spaced(c.number)), on: () => copy(c.number, 'Card number') }),
        c.pin && secret('PIN', c.pin),
        c.expiry && li('Expires', { val: h('span', { class: daysTo(c.expiry) <= 30 ? 'warn' : '' }, shortDate(fromYmd(c.expiry)) + (daysTo(c.expiry) < 0 ? ', expired' : daysTo(c.expiry) <= 60 ? `, ${plural(daysTo(c.expiry), 'day')}` : '')) }),
        c.also && li('Also works at', { val: c.also }),
        c.notes && li('Notes', { val: c.notes })),
      !c.used && h('p', { class: 'sec' }, 'Checks and reminders'), h('div', { class: 'list' },
        !c.used && li('Check the balance', { sub: V.fill?.on ? 'Stash types everything in for you' : 'Number, PIN and date ready to go', icon: 'search', on: () => balanceSheet(c) }),
        !c.used && madeCode(c) && (t => li('Will the barcode scan?', { sub: h('span', { class: TONE[t.k] }, t.t), icon: 'scan', on: () => barcodeSheet(c) }))(trust(c)),
        !c.used && !c.cats.includes('anywhere') && li(c.alert ? 'Arrival alert is on' : 'Alert me when I get there', { sub: c.alert ? 'Tap to change it' : 'Free, about a minute to set up', icon: 'bell', on: () => arrival(c) }),
        !c.used && !c.cats.includes('anywhere') && li(c.places?.length ? plural(c.places.length, 'pinned store') : 'Pin this store', { sub: c.places?.length ? 'Tap to add or remove' : "Do this while you're at the store", icon: 'pin', on: () => pins(c) }),
        c.expiry && !c.used && li('Remind me before it expires', { sub: 'Adds it to your calendar', icon: 'cal', on: () => expirySheet(c) })),
      (c.front || c.back) && h('div', { class: 'photos' }, [['front', 'Front'], ['back', 'Back']].map(([k, t]) => c[k] && photoTile(c[k], t))),
      c.tx.length ? [h('p', { class: 'sec' }, 'History'), h('div', { class: 'list', style: { marginTop: 0 } }, c.tx.map(t => txRow(t)))] : null].flat(2).filter(Boolean))];
  }, null, 'hero', from);
  l.cardId = id; l.p = '.6800'; const S = l.scroller, others = () => [...S.children].filter(e => !e.classList.contains('hero'));
  /* Pull the card down to put it away. It follows your finger, then springs back or drops into the stack. */
  let grabbed = false;
  const pull = (x, y, far) => { const hero = $('.hero', S); if (!grabbed) { grabbed = true; hold(hero); others().forEach(hold); } const p = Math.min(1, far / 420);
    hero.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${(1 - p * .08).toFixed(4)})`; hero.classList.add('track'); $('.flip .card', hero)?.style.setProperty('--p', (l.p - far / 900).toFixed(3)); /* the light slips as you tilt it away */ others().forEach(e => e.style.opacity = Math.max(0, 1 - far / 170)); };
  const release = (go, v) => { grabbed = false; const hero = $('.hero', S); hero.classList.remove('track'); if (!go) $('.flip .card', hero)?.style.setProperty('--p', l.p); if (go) { l.v = v; l.close(); } else { glide($('.hero', S), { transform: 'none' }, { sp: SPRING.soft }); others().forEach(e => glide(e, { opacity: 1 }, { sp: SPRING.quick })); } };
  drag(S, { side: 'down', ready: () => S.scrollTop <= 0 && !l.busy, move: (dx, dy) => pull(dx * .75, dy, dy), end: ({ dy, vx, vy }) => release(dy > 120 || vy > 600, { vx: vx * .75, vy }) });
  drag(S, { side: 'right', edge: 28, ready: () => !l.busy, move: (dx, dy) => pull(dx, dy * .5, dx), end: ({ dx, vx }) => release(dx > 110 || vx > 500, { vx, vy: 0 }) });
}
function flipCard(l) {
  if (l.busy) return; const f = $('.flip', l.el), c = cardBy(l.cardId); if (!$('.rear', f)) f.append(face(c, { back: true })); const a = l.flipped ? 180 : 0; l.flipped = !l.flipped; const b = l.flipped ? 180 : 0; f.style.transform = b ? 'rotateY(180deg)' : ''; if (calm.matches) return;
  const s = { x: a, v: 0 }, fr = []; for (let i = 0; i < 80; i++) { fr.push({ transform: `perspective(1200px) translateZ(${(-Math.sin(Math.max(0, Math.min(1, Math.abs(s.x - a) / 180)) * Math.PI) * 90).toFixed(1)}px) rotateY(${s.x.toFixed(2)}deg)` }); step(s, b, .52, .78); if (i > 20 && Math.abs(s.x - b) < .1 && Math.abs(s.v) < 1) break; }
  fr.push({ transform: `perspective(1200px) translateZ(0px) rotateY(${b}deg)` }); f._glide?.cancel(); const an = f._glide = f.animate(fr, { duration: fr.length * FRAME, fill: 'both' }); an.finished.then(() => an.cancel(), () => {});
}
const middle = r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
/* Opening a card is one movement of one card, start to finish.
   The card you tapped is lifted, as is, into the new screen. The cards that were in front of it, and the tab bar, ride on
   a single sheet above it and slide down out of the way at the same time, on the same curve. Nothing is swapped mid-flight. */
const GLASS = spring(.48);
let closing = null;
const snap = n => { const d = window.devicePixelRatio || 1; return Math.round(n * d) / d; }, shift = (a, b) => Math.abs(a.width - b.width) < 1 ? [snap(a.left) - snap(b.left), snap(a.top) - snap(b.top), 1] : [middle(a).x - middle(b).x, middle(a).y - middle(b).y, a.width / b.width];
const at = (x, y, s) => `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scale(${s.toFixed(4)})`;
function frontSheet(l, btn, copies) {
  const nav = $('#nav'), later = []; for (let n = btn.nextElementSibling; n && n.getBoundingClientRect().top < innerHeight; n = n.nextElementSibling) later.push(n);
  const first = later[0]?.getBoundingClientRect(), gapY = btn.parentElement.style.getPropertyValue('--peek') || '68px', nr = nav.getBoundingClientRect(), bar2 = nav.cloneNode(true), sheet = h('div', { class: 'front', 'aria-hidden': 'true' }), gap = h('div');
  later.forEach(n => lit(n));
  if (first && copies) sheet.append(h('div', { class: 'stack', style: { left: first.left + 'px', top: first.top + 'px', width: first.width + 'px', '--peek': gapY } }, later.map(n => { const k = n.cloneNode(true); n.style.visibility = 'hidden'; return k; })));
  else if (first) {
    const net = later.at(-1).getBoundingClientRect().bottom - btn.getBoundingClientRect().bottom; gap.style.height = net + 'px'; btn.after(gap); /* keeps the page the same height */
    sheet.append(h('div', { class: 'stack', style: { left: first.left + 'px', top: first.top + 'px', width: first.width + 'px', '--peek': gapY } }, later));
  }
  bar2.removeAttribute('id'); Object.assign(bar2.style, { left: nr.left + 'px', right: 'auto', width: nr.width + 'px' }); sheet.append(bar2); nav.style.visibility = 'hidden'; l.el.append(sheet);
  return { sheet, travel: Math.round(innerHeight - Math.min(first ? first.top : 1e9, nr.top) + 40), restore() { if (copies) later.forEach(n => n.style.visibility = ''); else if (gap.isConnected) { gap.before(...later); gap.remove(); } sheet.remove(); nav.style.visibility = ''; } };
}
function cardIn(l, btn) {
  const S = l.scroller, hero = $('.hero', S), glow = $('.glow', hero), veil = $('.veil', l.el), rest = [...S.children].filter(e => e !== hero);
  if (calm.matches) { glide(l.el, { opacity: 1 }, { from: { opacity: 0 } }); return; }
  const come = delay => { rest.forEach(e => glide(e, { opacity: 1, transform: 'none' }, { from: { opacity: 0, transform: e.classList.contains('rest') ? 'translate3d(0,28px,0)' : 'none' }, sp: SPRING.soft, delay })); glide(glow, { opacity: .6 }, { from: { opacity: 0 }, sp: SPRING.soft, delay: delay + 160 }); };
  if (!btn) { l.shade = h('div', { class: 'shade0' }); l.el.before(l.shade); cover(); glide(l.shade, { opacity: .55 }, { from: { opacity: 0 } }); glide(l.el, { transform: 'none' }, { from: { transform: OFF.push } }); glide(under(l), BEHIND.push); return; }
  const real = btn.firstChild, from = real.getBoundingClientRect(), end = hero.getBoundingClientRect();
  hold(btn); real.style.transition = 'none'; lit(btn, from); const front = frontSheet(l, btn);
  const spare = $('.flip .card', hero); spare.replaceWith(document.createComment('')); real.replaceWith(spare); $('.flip', hero).replaceChildren(real); real.style.transform = ''; btn.style.visibility = 'hidden';
  for (const k of spare.querySelectorAll('.cap')) k.style.opacity = ''; for (const k of real.querySelectorAll('.cap')) glide(k, { opacity: 0 }, { from: { opacity: 1 }, sp: SPRING.soft, delay: 60 }); /* the name melts away and leaves the picture */
  requestAnimationFrame(() => real.style.setProperty('--p', l.p)); /* and the light slides across as it comes forward */
  flying++; l.busy = true; let done = false;
  l.settle = () => { if (done) return; done = true; l.settle = null; l.busy = false; real.style.transition = ''; front.restore(); landed(); };
  l.frontNow = () => new DOMMatrix(getComputedStyle(front.sheet).transform).m42;
  glide(veil, { opacity: 1 }, { from: { opacity: 0 }, sp: { ms: 360, css: 'cubic-bezier(.3,.3,.4,1)' } });
  glide(front.sheet, { transform: `translate3d(0,${front.travel}px,0)` }, { from: { transform: 'translate3d(0,0,0)' }, sp: GLASS });
  glide($('.lift', hero), { transform: 'none' }, { from: [{ transform: 'scale(1)', easing: 'cubic-bezier(.37,0,.63,1)' }, { transform: 'scale(1.03)', offset: .42, easing: 'cubic-bezier(.37,0,.3,1)' }], sp: { ms: GLASS.ms, css: 'linear' } });
  come(170);
  glide(hero, { transform: at(0, 0, 1) }, { from: { transform: at(...shift(from, end)) }, sp: GLASS }).then(() => l.settle?.());
}
/* The same movement in reverse, picking up from wherever the card is and how fast your finger let go. */
function cardOut(l, u, gone) {
  const S = l.scroller, hero = $('.hero', S), veil = $('.veil', l.el), rest = [...S.children].filter(e => e !== hero), id = l.cardId, midway = l.settle ? l.frontNow() : null; l.settle?.(); heroId = null;
  const btn = tab === 'wallet' && hero && main.querySelector(`.stack button[data-id="${id}"]`);
  if (calm.matches) { if (btn) btn.style.visibility = ''; glide(l.el, { opacity: 0 }).then(gone); return; }
  if (!btn || l.shade) { if (btn) btn.style.visibility = ''; if (l.shade) glide(l.shade, { opacity: 0 }); glide(u, HOME); glide(l.el, { transform: l.v?.vy ? OFF.modal : OFF.push }).then(gone); return; }
  rest.forEach(e => glide(e, { opacity: 0 }, { sp: { ms: 150, css: 'ease-out' } })); const glow = $('.glow', hero); if (glow) glide(glow, { opacity: 0 }, { sp: SPRING.quick });
  let slot = btn.getBoundingClientRect(); if (slot.top > innerHeight - 130 || slot.top < 0) { btn.scrollIntoView({ block: 'center' }); slot = btn.getBoundingClientRect(); }
  const was = hero.getBoundingClientRect(), C = middle(was), now = hold(hero); hero.style.transform = 'none'; const home = hero.getBoundingClientRect(), T = middle(slot);
  if (l.flipped) { const f = $('.flip', S); l.flipped = false; f._glide?.cancel(); f.style.transform = ''; f.animate([{ transform: 'perspective(1200px) rotateY(180deg)' }, { transform: 'perspective(1200px) rotateY(0deg)' }], { duration: 300, easing: 'cubic-bezier(.3,.4,.2,1)' }); }
  /* start the curve at the finger's speed */
  const far = T.y - C.y, sp = spring(.48, 1, l.v && far > 1 ? Math.max(0, Math.min(11, l.v.vy / far)) : 0);
  for (const k of hero.querySelectorAll('.flip .card:not(.rear) .cap')) glide(k, { opacity: 1 }, { sp: SPRING.soft });
  gloss(); const front = frontSheet(l, btn, true), shell = $('.flip .card:not(.rear)', hero); shell?.style.setProperty('--p', lit(btn, slot));
  flying++; let done = false;
  /* Everything is already where it belongs, so the real cards simply take over in the same frame. */
  const end = () => { if (done) return; done = true; if (closing === end) closing = null; btn.style.visibility = ''; front.restore(); gone(); landed(); };
  closing = end;
  glide(front.sheet, { transform: 'translate3d(0,0,0)' }, { from: { transform: `translate3d(0,${midway ?? front.travel}px,0)` }, sp });
  glide(veil, { opacity: 0 }, { sp: { ms: 340, css: 'cubic-bezier(.4,.1,.5,1)' } });
  glide(hero, { transform: at(...shift(slot, home)) }, { from: { transform: now.transform }, sp }).then(end);
}
const TX = { spend: 'Spent', add: 'Added', set: 'Corrected' };
const txRow = (t, name, c) => li(name || TX[t.type], { tile: c && pocket(c), sub: (name ? TX[t.type] + ', ' : '') + shortDate(t.t) + (V.settings.hide ? '' : `, ${money(t.bal)} left`), val: h('span', { class: 'num ' + (t.type === 'add' ? 'good' : ''), style: { color: t.type === 'spend' ? 'var(--ink)' : null } }, V.settings.hide ? '••••' : (t.type === 'spend' ? '−' : t.amt < 0 ? '−' : '+') + money(Math.abs(t.amt))) });
function secret(label, value) { let on = false; const v = h('span', { class: 'v num' }, '••••'), b = h('button', { class: 'li', 'aria-label': 'Show ' + label, onclick: () => { on = !on; v.textContent = on ? value : '••••'; } }, h('span', null, label), v, ic('eye')); return b; }
function photoTile(id, label) {
  const e = h('button', { class: 'ph', 'aria-label': `${label} photo`, onclick: () => Photos.url(id).then(u => u && page('', l => [bar(label, l.close), h('img', { src: u, alt: label + ' of card', style: { width: '100%', borderRadius: '14px' } })], () => setTimeout(() => URL.revokeObjectURL(u), 900))) }, label);
  setTimeout(() => V && Photos.url(id).then(u => { if (u) { e.style.backgroundImage = `url(${u})`; e.textContent = ''; } }), flying ? 700 : 0); return e;
}
/* Search limited to the store's own website: fake "check your balance" pages are a common gift card scam. */
function pins(c) {
  sheet((l, box) => {
    const list = h('div', { class: 'list' }), err = h('p', { class: 'err' });
    const draw = () => { list.replaceChildren(...(c.places || []).map((p, i) => li('Pinned ' + shortDate(p.t), { sub: pos ? miles(metres(pos, p)) + (metres(pos, p) < 160 ? '' : ' away') : null, val: h('button', { class: 'warn', onclick: () => { c.places.splice(i, 1); save(); draw(); redraw(); } }, 'Remove') }))); list.classList.toggle('hide', !c.places?.length); };
    const b = btn("I'm here now, pin it", async () => { b.disabled = true; b.textContent = 'Finding you…'; err.textContent = ''; try { const p = demo ? { lat: 40.7, lon: -73.5 } : await locate(); pos = p; (c.places ||= []).push({ lat: p.lat, lon: p.lon, t: Date.now() }); V.settings.near = true; save(); draw(); redraw(); toast('Store pinned'); } catch { err.textContent = "Couldn't get your location. Check that Location Services is on."; } b.disabled = false; b.replaceChildren(ic('pin'), "I'm here now, pin it"); }, 'pri', 'pin');
    draw(); return [h('h2', null, `Pin a ${c.name}`), h('p', { class: 'dim' }, "Big chains show up on their own. Pin a store if yours doesn't, and the card jumps to the top whenever you're there."), list, err, h('div', { class: 'btns' }, b, btn('Done', () => l.close(), 'txt'))];
  });
}

/* ---------- checkout ---------- */
function checkout(c, step) {
  let wl, rot = false, drawn;
  const wake = () => navigator.wakeLock?.request('screen').then(w => wl = w).catch(() => {});
  const vis = () => document.visibilityState === 'visible' && wake();
  if (!step?.show) { V.pending = { id: c.id, t: Date.now() }; save(); } wake(); document.addEventListener('visibilitychange', vis);
  const zone = h('div', { class: 'zone' }), way = routeOf(c), bare = !c.code && !c.number && !c.front && !c.back, tip = h('p', { class: 'tip' }, bare ? 'Pay with the plastic card, then tap below.' : { scan: "Turn your brightness all the way up. If it won't scan, read them the number.", pay: 'Tap the number to copy it for online checkout. To tap in a store, add this card to Apple Wallet.', redeem: 'Tap the code to copy it, then redeem it in their app or website.', number: 'Read the cashier this number. Tap it to copy.', app: `In the store, ${c.name} only takes the plastic card. Without it, add this number and PIN to the ${c.name} app, then order ahead and pick it up.`, photo: 'Show the cashier this photo.' }[way]);
  if (!c.code && c.number) zone.append(h('button', { class: 'digits num big', 'aria-label': 'Copy card number', onclick: () => copy(c.number, 'Number') }, /^\d{12,}$/.test(c.number) ? c.number.match(/.{1,4}/g).map(g => h('span', null, g)) : c.number));
  const slot = h('div', { class: 'slot' }); if (!c.code && c.number) zone.append(slot);
  /* photos can show the PIN, so they only come up when you ask */
  const showPic = () => Photos.url(c.back || c.front).then(u => { if (!u) return; const i = h('img', { src: u, alt: 'Photo of card', style: { maxWidth: '100%', maxHeight: '34vh', borderRadius: '14px' } }); (slot.isConnected ? slot : zone).replaceChildren(i); glide(i, { opacity: 1 }, { from: { opacity: 0 }, sp: SPRING.quick }); });
  const picB = h('button', { class: 'btn ghostb', onclick: () => { showPic(); picB.remove(); } }, ic('photo'), 'Card photo');
  /* no barcode on the card: many stores' barcodes are just the card number, so it is worth one try */
  const tryB = h('button', { class: 'btn ghostb', onclick: async () => { try { drawn = await drawCode({ format: 'Code128', text: c.number }); shown_({ format: 'Code128', text: c.number, made: true }); slot.replaceChildren(codeImg(drawn, zone.clientWidth, 130)); glide(slot, { opacity: 1 }, { from: { opacity: 0 }, sp: SPRING.quick }); tip.textContent = "Made from your card number. Some registers take it. If not, read them the number."; tryB.remove(); drawn = null; } catch { toast("That number can't be made into a barcode"); } } }, ic('scan'), 'Try a barcode');
  /* a made barcode gets one question: did it work? The answer helps every card from this store. */
  const asked = h('div', { class: 'asks' }), shown_ = code => { const t = trust(c, code); if (t.k === 'proven') return; const say = ok => { asked.replaceChildren(); scanned(c, ok, code); }; asked.replaceChildren(h('button', { class: 'btn ghostb', onclick: () => say(true) }, ic('check'), 'It scanned'), h('button', { class: 'btn ghostb', onclick: () => say(false) }, ic('x'), "It didn't")); glide(asked, { opacity: 1 }, { from: { opacity: 0 }, sp: SPRING.quick }); };
  const paint = () => {
    if (!drawn) return; const linear = !SQUARE.has(c.code.format); zone.classList.toggle('rot', rot);
    const W = zone.clientWidth, H = zone.clientHeight; zone.replaceChildren(rot ? codeImg(drawn, H, W * .82) : codeImg(drawn, Math.min(W, linear ? W : 330), Math.max(120, H - 10)));
  };
  const l = page('pay', l => [
    h('div', { class: 'bar' }, h('button', { class: 'icb', 'aria-label': 'Close', onclick: () => done(false) }, ic('x')), h('h2', null, c.name), c.code && !SQUARE.has(c.code.format) ? h('button', { class: 'icb', 'aria-label': 'Turn the barcode sideways', onclick: () => { rot = !rot; paint(); } }, ic('rotate')) : h('span', { style: { width: '44px' } })),
    step?.charge && h('p', { class: 'charge' }, step.label && h('span', null, step.label), 'Charge ', h('b', { class: 'num' }, money(step.charge))),
    zone, c.code && c.number && h('button', { class: 'digits num', 'aria-label': 'Copy card number', onclick: () => copy(c.number, 'Number') }, spaced(c.number)),
    h('div', { class: 'meta' }, h('div', null, h('small', null, 'Balance'), h('b', { class: 'num' }, amtOf(c))), c.pin && (() => { let on = false; const b = h('b', { class: 'num' }, '••••'); return h('button', { onclick: () => { on = !on; b.textContent = on ? c.pin : '••••'; } }, h('small', null, (way === 'pay' ? 'Code' : 'PIN') + ', tap to show'), b); })(), way === 'pay' && c.expiry && h('div', null, h('small', null, 'Valid thru'), h('b', { class: 'num' }, c.expiry.slice(5, 7) + '/' + c.expiry.slice(2, 4)))),
    tip, h('div', { class: 'asks' }, way === 'number' && trust(c).k !== 'failed' && tryB, way === 'app' && h('button', { class: 'btn ghostb', onclick: () => { navigator.clipboard?.writeText(c.number).catch(() => {}); pickerOpen = Date.now(); openSafari(INAPP[norm(c.name)]); } }, ic('link'), `Copy and open ${c.name}`), !c.code && c.number && (c.back || c.front) && picB), asked,
    btn(step?.show ? 'Done' : step?.more ? 'Paid, next card' : 'Done paying', () => done(!step?.show))
  ], () => { wl?.release?.().catch(() => {}); document.removeEventListener('visibilitychange', vis); removeEventListener('resize', paint); }, 'modal');
  const done = ask => { l.close(); redraw(); if (!ask) step?.stop?.(); if (ask) setTimeout(() => V && !layers.some(x => x.kind === 'sheet') && amountSheet(cardBy(c.id) || c, 'spend', step), 240); };
  addEventListener('resize', paint);
  if (c.code?.made) shown_(c.code); else if (step?.show && madeCode(c)) setTimeout(() => tryB.isConnected && tryB.click(), 350);
  if (c.code) drawCode(c.code).then(d => { drawn = d; paint(); glide(zone, { opacity: 1 }, { from: { opacity: 0 }, sp: SPRING.quick }); }).catch(() => { zone.replaceChildren(h('p', { class: 'tip' }, "This barcode couldn't be drawn. Use the number or your photo of the card.")); });
  else if (bare) zone.append(h('p', { class: 'tip' }, 'No number or photo saved for this card yet. You can add them from Edit.'));
  else if (way === 'photo') showPic();
}

/* ---------- scanner ---------- */
function scanner(onCode, { add } = {}) {
  let stream, stop = false, busy = false, torch = false, started = 0; const seen = new Map();
  const video = h('video', { playsinline: true, muted: true, autoplay: true }), msg = h('p', { class: 'msg', role: 'status' }, 'Starting camera…'), torchB = h('button', { class: 'icb hide', 'aria-label': 'Flashlight', onclick: () => { torch = !torch; stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch }] }).catch(() => {}); } }, ic('torch'));
  video.muted = true;
  const cv = h('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
  const end = () => { stop = true; stream?.getTracks().forEach(t => t.stop()); };
  const finish = code => { if (stop) return; end(); l.el.classList.add('hit'); msg.textContent = 'Got it'; setTimeout(() => { if (!layers.includes(l)) return; l.close(undefined, add ? 'hold' : ''); onCode(code); }, 380); };
  const choose = codes => { if (codes.length === 1 && !RETAIL.has(codes[0].format)) return finish(codes[0]); busy = true; pickCode(codes, c => { busy = false; c ? finish(c) : (seen.clear(), started = Date.now()); }); };
  const l = page('scan', () => [video, h('div', { class: 'shade' }), h('div', { class: 'bar' }, h('button', { class: 'icb', 'aria-label': 'Close', onclick: () => l.close() }, ic('x')), torchB), msg,
    h('div', { class: 'opts' }, h('button', { onclick: () => { busy = true; pickFile('image/*', async f => { msg.textContent = 'Reading photo…'; try { const c = await codesInPhoto(f); if (c.length) return choose(c); msg.textContent = 'No barcode in that photo. Try a closer, sharper one.'; } catch { msg.textContent = "Couldn't open that photo."; } busy = false; }, () => { busy = false; }); } }, ic('photo'), 'Photo'),
      add && h('button', { onclick: () => { l.close(undefined, 'hold'); onCode(null); } }, ic('keyb'), 'Type it'), add && h('button', { onclick: () => { l.close(); pasteSheet(); } }, ic('clip'), 'Paste email'))], end, 'modal');
  zxing().catch(() => { msg.textContent = "The barcode reader didn't load. Check your connection once, then it works offline."; });
  (async () => {
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } }); }
    catch (e) { msg.textContent = DEMO_ONLY ? "The camera works once it's on your Home Screen. Try Photo or Type it here." : e.name === 'NotAllowedError' ? 'Camera is blocked. Allow it for Stash in Settings, or use a photo.' : 'No camera here. Use a photo or type it in.'; return; }
    if (stop) return stream.getTracks().forEach(t => t.stop());
    video.srcObject = stream; await video.play().catch(() => {}); glide(video, { opacity: 1 }, { from: { opacity: 0 } }); msg.textContent = 'Line up the barcode';
    const track = stream.getVideoTracks()[0], caps = track.getCapabilities?.() || {}; if (caps.torch) torchB.classList.remove('hide');
    if (caps.focusMode?.includes?.('continuous')) track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
    started = Date.now(); let n = 0;
    while (!stop) {
      if (!busy && video.videoWidth) {
        const vw = video.videoWidth, vh = video.videoHeight, whole = ++n % 3 === 0, sc = Math.max(innerWidth / vw, innerHeight / vh);
        const sw = whole ? vw : Math.min(vw, innerWidth * .98 / sc), sh = whole ? vh : Math.min(vh, innerHeight * .4 / sc), sx = (vw - sw) / 2, sy = whole ? 0 : Math.max(0, vh * .44 - sh / 2), k = Math.min(1, 1500 / Math.max(sw, sh));
        cv.width = sw * k; cv.height = sh * k; g.drawImage(video, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
        try {
          const codes = await readCodes(g.getImageData(0, 0, cv.width, cv.height)); if (stop) break; if (busy) continue;
          for (const c of codes) { const id = c.format + c.text; seen.set(id, { c, n: (seen.get(id)?.n || 0) + 1 }); }
          const sure = [...seen.values()].filter(x => x.n >= (SQUARE.has(x.c.format) || x.c.format === 'PDF417' ? 1 : 2)).map(x => x.c), good = sure.filter(c => !RETAIL.has(c.format));
          if (good.length) choose(good); else if (sure.length && Date.now() - started > 1800) choose(sure);
          else if (Date.now() - started > 9000 && !sure.length) msg.textContent = 'Hold it a few inches back, flat, with good light';
        } catch (e) { console.error(e); }
      }
      await new Promise(r => setTimeout(r, 90));
    }
  })();
}
function pickCode(codes, cb) {
  let r = null; const only = codes.length === 1, retail = codes.every(c => RETAIL.has(c.format));
  sheet(l => [h('h2', null, retail ? 'This looks like a product barcode' : 'Which barcode is the card?'), h('p', { class: 'dim' }, retail ? 'Packaging has its own barcode that registers use to sell the card. The one that pays is usually on the back of the card itself, near the number.' : 'I found more than one. Pick the one that matches the card number.'),
    h('div', { class: 'list' }, codes.map(c => li(c.text, { sub: FORMATS[c.format], on: () => { r = c; l.close(); } }))), h('div', { class: 'btns' }, btn(only || retail ? 'Keep looking' : 'Scan again', () => l.close(), retail ? 'pri' : 'txt'))], () => cb(r));
}
function parsePaste(t) {
  const o = {}, one = r => t.match(r)?.[1]?.trim();
  o.pin = one(/\b(?:pin|access code|security code|event (?:number|code)|scratch(?:-off)? code|cvv2?|cvc)\b(?: (?:number|code|is))?[^0-9a-z]{0,14}([0-9]{3,8})\b/i);
  o.number = one(/\b(?:gift ?card|e-?gift|card|certificate|account|claim|redemption|voucher)\s*(?:card\s*)?(?:number|code|no\.?|num|#)?\s*(?:is)?\s*[:#\n]\s*([A-Z0-9][A-Z0-9 \-]{6,32}[A-Z0-9])(?=\s*(?:$|\n|[.,;]|\s{2}))/im) || one(/\b((?:\d[ -]?){13,22}\d)\b/);
  if (o.number) o.number = o.number.replace(/[ -]/g, '');
  const a = t.match(/\$\s?(\d[\d,]*(?:\.\d{2})?)/); if (a) o.balance = cents(a[1]);
  const T = t.toLowerCase(), B = BRANDS.filter(b => new RegExp('(^|[^a-z0-9])' + b.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['’]/g, "['’]?") + '([^a-z0-9]|$)').test(T)).sort((x, y) => y.name.length - x.name.length)[0]; if (B) o.brand = B;
  return o;
}
function pasteSheet() {
  let used = false; sheet(l => { const ta = h('textarea', { id: 'paste', rows: 7, placeholder: 'Copy the whole gift card email, then paste it here' }), err = h('p', { class: 'err' });
    return [h('h2', null, 'Paste a gift card email'), h('p', { class: 'dim' }, 'Stash pulls out the store, number, PIN and amount. It stays on your phone.'), h('label', { class: 'field' }, h('span', null, 'Email text'), ta), err,
      h('div', { class: 'btns' }, btn('Pull out the details', () => { const o = parsePaste(ta.value); if (!o.number && !o.balance && !o.brand) return err.textContent = "Couldn't find card details in that. Try including the lines with the number and amount."; used = true; l.close(); editCard(null, o); }, 'pri'), btn('Cancel', () => l.close(), 'txt'))]; }, () => { if (!used && !locking) finishBatch(); });
}

/* ---------- add and edit ---------- */
const addCard = () => { batch = { ids: [] }; smartScan(); };
/* Cards added in one sitting. After each save the camera is already waiting underneath for the next one. */
let batch = null;
function finishBatch() {
  const b = batch; batch = null; if (!b?.ids.length || !V) return;
  setTimeout(() => {
    if (!V || layers.length) return; const cs = b.ids.map(cardBy).filter(Boolean), doubt = cs.filter(c => c.unsure); if (!cs.length) return;
    if (cs.length === 1) return doubt.length ? balanceSheet(cs[0]) : afterAdd(cs[0]);
    sheet(l => [h('h2', null, `${plural(cs.length, 'card')} added`), h('p', { class: 'dim' }, `${money(cs.reduce((a, c) => a + (c.unsure ? 0 : c.balance), 0))} more, always on you.` + (doubt.length ? ` ${doubt.length === 1 ? 'One still needs' : doubt.length + ' still need'} a balance check.` : '')),
      doubt.length ? h('div', { class: 'list' }, doubt.map(c => mini(c, h('small', null, 'Check the balance'), () => { l.close(); balanceSheet(c); }))) : null,
      h('div', { class: 'btns' }, !demo && btn('Back them up now', () => { l.close(); backupSheet(); }, 'pri', 'shield'), btn('Set up arrival alerts', () => { l.close(); go('alerts'); }, '', 'bell'), btn('Done', () => l.close(), 'txt'))]);
  }, 520);
}
/* Snap the front, flip it, snap the back. The app works out the rest. */
function smartScan(top) {
  let stream, stop = false, busy = false, torch = false, known = null; const shots = [], seen = new Map();
  const video = h('video', { playsinline: true, muted: true, autoplay: true }); video.muted = true;
  const msg = h('p', { class: 'msg', role: 'status' }, 'Starting camera…'), frame = h('div', { class: 'shade cardy' }), last = batch?.ids.length && cardBy(batch.ids.at(-1)), chip = h('p', { class: 'found' + (last ? '' : ' hide') }, ic('check'), h('span', null, last ? `${last.name} saved` : 'Barcode found')), skip = h('button', { class: 'pill hide', onclick: () => read() }, 'Nothing on the back'), flash = h('div', { class: 'flash' }), thumb = h('div', { class: 'thumb hide' });
  const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), arc = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); ring.setAttribute('class', 'ring'); ring.setAttribute('aria-hidden', 'true'); arc.setAttribute('pathLength', '1'); ring.append(arc); frame.append(ring);
  let auto = V.settings.auto !== false, eye = Snap.watcher(batch?.marks), lastMark = null, marks = [], lookAt = 0;
  const autoB = h('button', { class: 'autob', 'aria-pressed': String(auto), 'aria-label': 'Take the picture automatically', onclick: () => { auto = V.settings.auto = !auto; save(); autoB.setAttribute('aria-pressed', String(auto)); fill(0); eye = Snap.watcher(marks.length ? marks : null); tell(shots.length ? 'back' : 'front'); } }, 'Auto');
  const fill = v => { arc.style.strokeDashoffset = 1 - v; frame.classList.toggle('locking', v > .04); };
  const WORDS = { front: () => last && !shots.length ? 'Ready for the next card' : 'Fit the front in the frame', back: () => 'Now flip it over', hold: () => 'Hold still', dark: () => "It's a little dark. Try the flashlight", tip: () => 'Try a plain, darker surface, or tap the button' };
  let told = '', toldAt = 0; const tell = k => { if (k === told) return; told = k; toldAt = performance.now(); msg.textContent = WORDS[k](); glide(msg, { opacity: 1 }, { from: { opacity: 0 }, sp: SPRING.quick }); };
  const torchB = h('button', { class: 'icb hide', 'aria-label': 'Flashlight', onclick: () => { torch = !torch; stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch }] }).catch(() => {}); } }, ic('torch'));
  const shutter = h('button', { class: 'shutter', 'aria-label': 'Take photo', disabled: true, onclick: () => snap_() });
  const end = () => { stop = true; stream?.getTracks().forEach(t => t.stop()); AI.onprogress = null; };
  const cut = pad => { /* the part of the camera picture inside the card frame */
    const R = frame.getBoundingClientRect(), vw = video.videoWidth, vh = video.videoHeight, k = Math.max(innerWidth / vw, innerHeight / vh), ox = (innerWidth - vw * k) / 2, oy = (innerHeight - vh * k) / 2, p = R.width * pad, x = Math.max(0, (R.left - p - ox) / k), y = Math.max(0, (R.top - p - oy) / k), w = Math.min(vw - x, (R.width + 2 * p) / k), hh = Math.min(vh - y, (R.height + 2 * p) / k); return [x, y, w, hh]; };
  const grab = (pad, max) => { const [x, y, w, hh] = cut(pad), k = Math.min(1, max / w), c = h('canvas', { width: Math.round(w * k), height: Math.round(hh * k) }); c.getContext('2d', { willReadFrequently: true }).drawImage(video, x, y, w, hh, 0, 0, c.width, c.height); return c; };
  /* cut the photo to the edges it found, plus a little air */
  const grabBox = (B, max) => { const [x, y, w, hh] = cut(0), a = .045, x0 = Math.max(0, x + w * (B[0] - a)), y0 = Math.max(0, y + hh * (B[1] - a)), x1 = Math.min(video.videoWidth, x + w * (B[2] + a)), y1 = Math.min(video.videoHeight, y + hh * (B[3] + a)), k = Math.min(1, max / (x1 - x0)), c = h('canvas', { width: Math.round((x1 - x0) * k), height: Math.round((y1 - y0) * k) }); c.getContext('2d', { willReadFrequently: true }).drawImage(video, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height); return c; };
  const small = h('canvas', { width: Snap.W, height: Snap.H }), sg = small.getContext('2d', { willReadFrequently: true }), fine = h('canvas'), fg = fine.getContext('2d', { willReadFrequently: true });
  function look() {
    const [x, y, w, hh] = cut(0); if (!(w > 20 && hh > 20)) return; /* the screen is still settling */ const kx = w / Snap.gw, ky = hh / Snap.gh; sg.drawImage(video, x - Snap.L * kx, y - Snap.T * ky, Snap.W * kx, Snap.H * ky, 0, 0, Snap.W, Snap.H);
    const fw = Math.min(420, Math.round(w * .5)), fh = Math.min(170, Math.round(hh * .4)); if (fine.width !== fw) { fine.width = fw; fine.height = fh; } fg.drawImage(video, x + (w - fw) / 2, y + (hh - fh) / 2, fw, fh, 0, 0, fw, fh);
    const o = eye.look(Snap.gray(sg.getImageData(0, 0, Snap.W, Snap.H).data, Snap.W * Snap.H), Snap.focus(Snap.gray(fg.getImageData(0, 0, fw, fh).data, fw * fh), fw, fh), performance.now(), [Snap.L - x / kx, Snap.T - y / ky, Snap.L + (video.videoWidth - x) / kx, Snap.T + (video.videoHeight - y) / ky]); lastMark = o.mark;
    if (!auto) return; fill(o.good); if (o.good >= 1) { fill(0); return snap_(o.box); }
    const k = o.say === 'hold' || o.say === 'snap' ? 'hold' : o.say === 'dark' ? 'dark' : shots.length ? 'back' : 'front', now = performance.now(); if (k !== 'front' && k !== 'back') lookAt = now; else if (!lookAt) lookAt = now;
    if (now - toldAt > 420) tell((k === 'front' || k === 'back') && o.armed && now - lookAt > 7000 ? 'tip' : k);
  }
  function snap_(box) {
    if (busy || !video.videoWidth) return; const cv = box ? grabBox(box, 1800) : grab(.05, 1800); shots.push(cv); if (lastMark) marks.push(lastMark); eye = Snap.watcher(marks); lookAt = 0; navigator.vibrate?.(12); glide(flash, { opacity: 0 }, { from: { opacity: .75 }, sp: { ms: 320, css: 'ease-out' } });
    if (shots.length > 1) return read();
    /* the front shrinks into the corner, and the frame waits for the back */
    const small = h('canvas', { width: 420, height: Math.round(420 * cv.height / cv.width) }); small.getContext('2d').drawImage(cv, 0, 0, small.width, small.height); thumb.replaceChildren(small); thumb.classList.remove('hide');
    const a = frame.getBoundingClientRect(), b = thumb.getBoundingClientRect(); glide(thumb, { transform: 'none' }, { from: { transform: `translate3d(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px,0) scale(${a.width / b.width})` }, sp: SPRING.soft });
    told = ''; tell('back'); skip.classList.remove('hide'); glide(skip, { opacity: 1 }, { from: { opacity: 0 }, sp: SPRING.quick });
  }
  async function read(extra = []) {
    if (busy) return; busy = true; shots.push(...extra); if (batch && marks.length) batch.marks = marks; stream?.getTracks().forEach(t => t.stop());
    const say = h('p', { class: 'say', role: 'status' }), bar2 = h('div', { class: 'meter hide' }, h('i')), pics = h('div', { class: 'pics' + (shots.length > 1 ? ' two' : '') }, shots.slice(0, 2).map(cv => { const c = h('canvas', { width: 700, height: Math.round(700 * cv.height / cv.width) }); c.getContext('2d').drawImage(cv, 0, 0, c.width, c.height); return h('div', { class: 'pic' }, c, h('i', { class: 'sweep' })); }));
    const over2 = h('div', { class: 'reading' }, h('div', { class: 'bar' }, h('button', { class: 'icb', 'aria-label': 'Cancel', onclick: () => l.close() }, ic('x'))), pics, say, bar2); l.el.append(over2); glide(over2, { opacity: 1 }, { from: { opacity: 0 }, sp: SPRING.quick }); glide(pics, { transform: 'none' }, { from: { transform: 'translate3d(0,26px,0) scale(.96)' }, sp: SPRING.soft });
    let line = ''; const tellMe = t => { line = t; say.textContent = t; };
    AI.onprogress = p => { bar2.classList.toggle('hide', p >= 1); bar2.firstChild.style.transform = `scaleX(${p})`; say.textContent = p < 1 ? 'Getting the reader ready, just this once' : line; };
    let o; try { o = await readPhotos(shots.slice(0, 2), known, tellMe); } catch (e) { console.error(e); if (!stop) { l.close('keep', 'hold'); editCard(null, {}); toast("Couldn't read those photos. Type it in below."); } return; }
    if (stop || !layers.includes(l)) return; l.close('keep', 'hold'); editCard(null, { smart: o });
  }
  const fromFiles = async files => { busy = true; try { const cv = []; for (const f of files.slice(0, 2 - shots.length || 1)) cv.push(await toCanvas(f, 1800)); busy = false; read(cv); } catch { busy = false; msg.textContent = "Couldn't open that photo."; } };
  const l = page('scan', () => [video, frame, h('div', { class: 'bar' }, last ? h('button', { class: 'done', onclick: () => l.close() }, 'Done', h('i', null, String(batch.ids.length))) : h('button', { class: 'icb', 'aria-label': 'Close', onclick: () => l.close() }, ic('x')), h('div', { class: 'scantools' }, torchB, autoB)), thumb, chip, msg, skip, flash,
    h('div', { class: 'deck' }, h('div', { class: 'trio' }, h('button', { class: 'side', onclick: () => { busy = true; pickFile('image/*', fromFiles, () => { busy = false; }, true); } }, ic('photo'), 'Photos'), shutter, h('button', { class: 'side', onclick: () => walletSheet(l, cv => read([cv])) }, ic('cards'), 'Wallet')),
      h('div', { class: 'duo' }, h('button', { onclick: () => { l.close('keep', 'hold'); editCard(null, {}); } }, 'Type it'), h('button', { onclick: () => { l.close('keep'); pasteSheet(); } }, 'Paste email')))], r => { end(); if (r !== 'keep' && !locking) finishBatch(); }, 'modal', top);
  AI.warm().catch(() => {}); zxing().catch(() => {});
  (async () => {
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } } }); }
    catch (e) { msg.textContent = DEMO_ONLY ? "The camera works once it's on your Home Screen. Try Photos here." : e.name === 'NotAllowedError' ? 'Camera is blocked. Allow it for Stash in Settings, or use Photos.' : 'No camera here. Use Photos or type it in.'; return; }
    if (stop || busy) return stream.getTracks().forEach(t => t.stop());
    video.srcObject = stream; await video.play().catch(() => {}); glide(video, { opacity: 1 }, { from: { opacity: 0 } }); if (!shots.length) tell('front'); shutter.disabled = false;
    const track = stream.getVideoTracks()[0], caps = track.getCapabilities?.() || {}; if (caps.torch) torchB.classList.remove('hide'); if (caps.focusMode?.includes?.('continuous')) track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
    (async () => { while (!stop) { if (!busy && video.videoWidth) try { look(); } catch (e) { console.error(e); } await new Promise(r => setTimeout(r, 85)); } })();
    while (!stop && !known) { /* keep an eye out for a barcode the whole time */
      if (!busy && video.videoWidth && !frame.classList.contains('locking')) try { const c = grab(.02, 1200); for (const x of await readCodes(c.getContext('2d').getImageData(0, 0, c.width, c.height))) { if (RETAIL.has(x.format) || isLink(x)) continue; const id = x.format + x.text, n = (seen.get(id) || 0) + 1; seen.set(id, n); if (n >= (SQUARE.has(x.format) || x.format === 'PDF417' ? 1 : 2) && !known) { known = x; chip.lastChild.textContent = 'Barcode found'; chip.classList.remove('hide'); glide(chip, { opacity: 1, transform: 'none' }, { from: { opacity: 0, transform: 'translate3d(0,10px,0)' }, sp: SPRING.pop }); } } } catch (e) { console.error(e); }
      await new Promise(r => setTimeout(r, 160));
    }
  })();
}
function walletSheet(from, onShot) {
  sheet(l => { const err = h('p', { class: 'err', role: 'alert' });
    return [h('h2', null, 'Bring in an Apple Wallet card'), h('ol', { class: 'steps' }, h('li', null, 'Open the card in Wallet so its ', h('b', null, 'barcode or number'), ' is showing.'), h('li', null, 'Take a ', h('b', null, 'screenshot'), '.'), h('li', null, 'Choose it here. Stash reads the rest.')),
      h('p', { class: 'dim sm', style: { marginTop: '16px' } }, 'If a card only shows "Hold Near Reader", keep it in Wallet too. Tapping to pay works only from there.'), err,
      h('div', { class: 'btns' }, btn('Choose a screenshot', () => pickFile('image/*', async f => { try { const cv = await toCanvas(f, 1800); l.close(); onShot(cv); } catch { err.textContent = "Couldn't open that picture."; } }), 'pri', 'photo'),
        btn('I have a pass file', () => pickFile('', async f => { try { const o = await readPass(f); l.close(); from.close('keep', 'hold'); editCard(null, { smart: o }); } catch (e) { console.warn(e); err.textContent = "That isn't a Wallet pass file. They end in .pkpass."; } })), btn('Cancel', () => l.close(), 'txt'))]; });
}
function dupe(d) { return V.cards.find(c => c.id !== d.id && ((d.number && c.number === d.number) || (d.code && c.code?.text === d.code.text))); }
function editCard(card, seed = {}, resume) {
  const isNew = !card, d = resume || (card ? clone(card) : { id: uid(), name: '', cats: [], also: '', balance: 0, start: 0, number: '', pin: '', code: null, expiry: '', notes: '', color: '#3b3d42', foil: '', created: Date.now(), lastUsed: 0, tx: [], places: [], used: false, fav: false, alert: false, checkUrl: '', site: '', logo: null, front: null, back: null, phone: '' });
  const smart = !resume && seed.smart, pending = [];
  if (smart) { if (smart.brand) useBrand(smart.brand); else { d.name = smart.name || ''; if (smart.color) d.color = smart.color; } for (const k of ['number', 'pin', 'balance', 'expiry', 'checkUrl', 'phone', 'code', 'spare']) if (smart[k]) d[k] = smart[k]; if (smart.site) d.site = smart.site; if (smart.places?.length) d.places = smart.places; }
  if (!resume && isNew) { if (seed.code) { d.code = seed.code; if (/^\d{10,}$/.test(seed.code.text) && !RETAIL.has(seed.code.format) && !shelfCode(seed.code.text)) d.number = seed.code.text; } if (seed.number) d.number = seed.number; if (seed.pin) d.pin = seed.pin; if (seed.balance) d.balance = seed.balance; if (seed.brand) useBrand(seed.brand); }
  function useBrand(b) { d.name = b.name; d.site = ''; d.color = b.color; d.cats = [...b.cats]; d.also = b.also; }
  const F = (label, input, hint) => h('label', { class: 'field' }, h('span', null, label), input, hint && h('small', null, hint));
  const T = (k, props) => h('input', { type: 'text', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', value: d[k], oninput: e => { d[k] = e.target.value; prev(); }, ...props });
  let balText = d._bal ?? (d.balance ? (d.balance / 100).toFixed(2) : '');
  const added = [], pv = h('div'), sug = h('div', { class: 'sug hide' }), err = h('p', { class: 'err', role: 'alert' }), codeBox = h('div'), colors = h('div', { class: 'cols' }), chips = h('div', { class: 'chips wrap' }), ph = h('div', { class: 'photos' });
  const routeBox = h('div'), prev = () => { pv.replaceChildren(face({ ...d, balance: cents(balText) || 0 })); drawLook(); const w = d.code || d.number || smart ? routeOf(d) : null; if (routeBox.dataset.w !== w) { routeBox.dataset.w = w || ''; routeBox.replaceChildren(...(w ? [h('div', { class: 'route' }, h('i', { class: 'dot' }, ic(ROUTES[w][1])), h('span', null, h('b', null, ROUTES[w][0]), h('span', { class: 'dim sm' }, ROUTES[w][2])))] : [])); } };
  /* a close-up of what the AI read, right under the box it filled in */
  const proof = (k, sure, unsure) => smart?.crops?.[k] && h('div', { class: 'proof' }, closeUp(smart.crops[k], 'Close-up from your photo'), h('small', { class: smart.check.includes(k) ? 'warn' : 'dim' }, smart.check.includes(k) ? unsure || 'Not certain about this one. Make sure it matches.' : sure || 'Read from your photo. Give it a quick look.'));
  const name = h('input', { id: 'f-store', type: 'text', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'words', placeholder: 'Target, Starbucks, anything', value: d.name, oninput: e => { d.name = e.target.value; const b = !d.cats.length && BRANDS.find(b => norm(b.name) === norm(d.name)); if (b) { d.color = b.color; d.cats = [...b.cats]; d.also ||= b.also; also.value = d.also; drawColors(); drawChips(); } clearTimeout(siteT); siteT = setTimeout(drawLogo, 400); prev(); suggest(); } });
  const also = T('also', { id: 'f-also', placeholder: 'Old Navy, Athleta' });
  const suggest = () => { const q = norm(d.name), m = q ? BRANDS.filter(b => norm(b.name).startsWith(q) || (q.length > 2 && norm(b.name).includes(q))).filter(b => b.name !== d.name).sort((a, b) => norm(b.name).startsWith(q) - norm(a.name).startsWith(q)).slice(0, 4) : []; sug.classList.toggle('hide', !m.length); sug.replaceChildren(...m.map(b => h('button', { type: 'button', onclick: () => { useBrand(b); name.value = b.name; also.value = b.also; sug.classList.add('hide'); prev(); drawColors(); drawChips(); drawLogo(); siteIn.value = ''; siteIn.placeholder = b.site || ''; } }, h('i', { class: 'sq', style: { background: b.color } }), b.name))); };
  const drawColors = () => colors.replaceChildren(...[...new Set([d.color, ...COLORS])].slice(0, 13).map(c => h('button', { type: 'button', style: { background: c }, 'aria-label': 'Color ' + c, 'aria-pressed': String(d.color === c), onclick: e => { d.color = c; for (const b of colors.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); prev(); } })));
  const drawChips = () => chips.replaceChildren(...Object.entries(CATS).map(([k, t]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(d.cats.includes(k)), onclick: e => { const i = d.cats.indexOf(k); i < 0 ? d.cats.push(k) : d.cats.splice(i, 1); e.currentTarget.setAttribute('aria-pressed', String(i < 0)); } }, t)));
  const drawCodeBox = async () => {
    if (!d.code) return codeBox.replaceChildren(h('div', { class: 'row2' }, btn('Scan barcode', () => scanner(c => { if (shelfCode(c.text, d.number)) { d.spare = c; drawCodeBox(); return toast("That barcode is only for selling the card. It won't pay."); } d.code = c; if (!d.number && /^\d{10,}$/.test(c.text) && !RETAIL.has(c.format)) { d.number = c.text; num.value = c.text; } drawCodeBox(); prev(); }), '', 'scan'), btn('Make one', () => makeCode(d, drawCodeBox), '', 'edit')),
      ...(d.spare ? [h('p', { class: 'dim sm', style: { margin: '10px 2px 0' } }, `The barcode on this card, ending in ${d.spare.text.slice(-4)}, is the one stores scan to sell it. It doesn't pay, so Stash left it out. `, h('button', { type: 'button', class: 'inl', onclick: () => { d.code = d.spare; d.spare = null; drawCodeBox(); prev(); } }, 'Use it anyway'))] : []));
    const img = h('div', { class: 'code' }), note = h('small', { class: 'dim', style: { display: 'block', margin: '8px 2px 0' } }, `${FORMATS[d.code.format]}, ${d.code.text}`); codeBox.replaceChildren(img, note, h('div', { class: 'row2', style: { marginTop: '10px' } }, btn('Scan again', () => scanner(c => { d.code = c; drawCodeBox(); prev(); })), btn('Remove', () => { d.code = null; drawCodeBox(); prev(); }, 'bad')));
    const cd = d.code;
    try { const x = await drawCode(cd); img.append(codeImg(x, Math.min(310, (img.clientWidth || 340) - 32), SQUARE.has(cd.format) ? 170 : 90)); const ok = await selfCheck(cd); note.textContent = ok ? 'Checked. This copy scans the same as the original.' : "This copy doesn't read back exactly. Add a photo of the card as a backup."; note.className = ok ? 'good' : 'warn'; } catch { img.append("Couldn't draw this one. Add a photo of the card instead."); }
  };
  const logoRow = h('div', { class: 'logorow' });
  /* which picture the card wears */
  const patt = h('button', { type: 'button', class: 'dim sm', style: { minHeight: '32px' }, onclick: () => { d.foil = uid(); prev(); } }, 'New pattern'), look = h('div'); let lookNow = '';
  const drawLook = () => { const has = V.settings.logos !== false && !DEMO_ONLY && !!ART[brandOf(d)?.name], cur = d.look === 'mine' && d.front ? 'mine' : d.look === 'plain' || !has ? 'plain' : 'store', plain = cur === 'plain'; for (const e of [colors, patt]) e.style.display = plain ? '' : 'none'; if (lookNow === cur + has) return; lookNow = cur + has;
    look.replaceChildren(segment('Card picture', [has && ['store', 'Real card'], ['mine', 'My photo'], ['plain', 'Plain']].filter(Boolean), cur, k => { if (k !== 'mine') { d.look = k === 'store' ? null : k; drawLook(); return prev(); }
      const wear = async () => { d.look = 'mine'; d.tone = await topTone(await Photos.url(d.front)); drawLook(); prev(); }; if (d.front) return wear();
      lookNow = ''; drawLook(); pickFile('image/*', async f => { try { const id = await Photos.add(f); added.push(id); d.front = id; drawPh(); await wear(); } catch { toast("Couldn't open that photo"); } }); })); };
  const drawLogo = () => logoRow.replaceChildren(...[logoTile(d, true), btn(d.logo ? 'Change picture' : 'Use my own logo', () => pickFile('image/*', async f => { try { const id = await Photos.add(f, 400); added.push(id); d.logo = id; drawLogo(); prev(); } catch { toast("Couldn't open that picture"); } }), '', 'photo'), d.logo && h('button', { type: 'button', class: 'icb', 'aria-label': 'Remove my logo', onclick: () => { d.logo = null; drawLogo(); prev(); } }, ic('x'))].filter(Boolean));
  let siteT; const siteIn = T('site', { id: 'f-site', inputmode: 'url', autocapitalize: 'none', placeholder: brandOf(d)?.site || 'joesdeli.com', oninput: e => { d.site = e.target.value; clearTimeout(siteT); siteT = setTimeout(() => { drawLogo(); prev(); }, 500); } });
  const drawPh = () => ph.replaceChildren(...[['front', 'Front photo'], ['back', 'Back photo']].map(([k, t]) => { const b = h('button', { type: 'button', class: 'ph', 'aria-label': d[k] ? 'Remove ' + t : 'Add ' + t, onclick: () => d[k] ? confirmSheet(`Remove ${t.toLowerCase()}?`, 'You can add another one any time.', 'Remove', () => { d[k] = null; drawPh(); }) : pickFile('image/*', async f => { try { const id = await Photos.add(f); added.push(id); d[k] = id; drawPh(); } catch { toast("Couldn't open that photo"); } }) }, ic('photo'), t); if (d[k]) Photos.url(d[k]).then(u => { if (u) { b.style.backgroundImage = `url(${u})`; b.replaceChildren(); } }); return b; }));
  const num = T('number', { id: 'f-num', inputmode: 'text', autocapitalize: 'characters', placeholder: 'From the back of the card' });
  const bal = h('input', { id: 'f-bal', type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '50.00', value: balText, oninput: e => { balText = e.target.value; d._bal = balText; prev(); } });
  /* the printed amount is only right for a card nobody has used, so ask */
  const printed = smart && smart.balance && !smart.live ? smart.balance : 0; let cond = d.unsure ? 'unsure' : ''; if (printed && !resume) balText = bal.value = '';
  const condHint = h('small', { class: 'dim', style: { display: 'block', margin: '8px 2px 0' } }), condSeg = segment('Has this card been used?', [['new', 'New'], ['used', 'Already used'], ['unsure', 'Not sure']], cond, k => setCond(k));
  const setCond = k => { cond = k; err.textContent = ''; const put = t => { balText = bal.value = t; d._bal = t; }; d.unsure = k === 'unsure' || undefined; if (k === 'new' && printed) put((printed / 100).toFixed(2)); if (k === 'used') { if (cents(balText) === printed) put(''); bal.focus({ preventScroll: true }); } if (k === 'unsure') put(printed ? (printed / 100).toFixed(2) : balText); drawCond(); prev(); };
  const drawCond = () => { condSeg.set(cond); condHint.textContent = { new: 'Full balance.', used: "Type what's left in Balance, like 3.46.", unsure: 'Save it now and Stash will help you check it next.' }[cond] || (printed ? `The card says ${money(printed)}. Has any of it been spent?` : ''); };
  drawCond(); let saved = false;
  let saving = false;
  const commit = async force => {
    if (saving) return; if (pending.length) { saving = true; await Promise.allSettled(pending); saving = false; if (!layers.includes(l)) return; }
    err.textContent = ''; const v = cents(balText); d.name = d.name.trim(); d.number = d.number.replace(/\s/g, '');
    if (!d.name) { err.textContent = 'Add the store name.'; name.focus(); return; }
    if (isNew && printed && !cond && v == null) { err.textContent = 'Is this card new, or has it been used?'; condSeg.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    if (!d.unsure && (v == null || (isNew && !v))) { err.textContent = "Add what's left on the card, or pick Not sure."; bal.focus(); return; }
    if (d.checkUrl) { try { const u = new URL(/^https?:/.test(d.checkUrl) ? d.checkUrl : 'https://' + d.checkUrl); if (!/^https?:$/.test(u.protocol)) throw 0; d.checkUrl = u.href; } catch { err.textContent = "That balance page link doesn't look right."; return; } }
    if (d.site) { const s = hostOf(d.site); if (!s) { err.textContent = "That store website doesn't look right. Try something like target.com."; return; } d.site = s; }
    const twin = dupe(d); if (twin && !force) return confirmSheet('You already have this card', `It matches your ${twin.name} card with ${money(twin.balance)}.`, 'Save it anyway', () => commit(true), false);
    delete d._bal; d.vetted = 1; saved = true;
    if (isNew) { d.balance = v || 0; d.start = cond === 'used' && printed > d.balance ? printed : d.balance; if (!d.unsure) { delete d.unsure; d.checked = Date.now(); } V.cards.push(d); }
    else { if (v !== card.balance) { d.tx.unshift({ id: uid(), t: Date.now(), type: 'set', amt: v - card.balance, bal: v, note: '' }); d.balance = v || 0; d.used = v <= 0; d.checked = Date.now(); delete d.unsure; } V.cards[V.cards.findIndex(c => c.id === d.id)] = d; }
    draft = null; changed().then(() => Photos.sweep());
    if (isNew) { (batch ||= { ids: [] }).ids.push(d.id); smartScan(l); tab = 'wallet'; query = ''; cat = ''; main.scrollTop = 0; navigator.storage?.persist?.().catch(() => {}); }
    l.close(); redraw(); sharpenLogos(); if (!isNew) toast('Saved');
  };
  const note = smart && (smart.failed ? (DEMO_ONLY ? "The AI card reader isn't part of this demo. It runs in the installed app." : "The card reader couldn't load. It needs a connection the first time. Your photos are saved below.") : smart.voided ? 'Apple Wallet marks this pass as no longer valid. Check the balance before you count on it.' : !smart.number && !smart.code ? "I couldn't find a card number. Type it in, or go back and try a closer, sharper photo." : '');
  const l = page('form', l => [bar(isNew ? smart ? 'Check your card' : 'Add a card' : 'Edit card', l.close), pv, routeBox, note && h('p', { class: 'warn sm', style: { margin: '14px 2px 0' } }, note),
    F('Store', name), proof('name'), sug, h('div', { class: 'row2' }, F('Balance', bal), F('Expires', h('input', { id: 'f-exp', type: 'date', value: d.expiry, oninput: e => { d.expiry = e.target.value; prev(); } }), null)), isNew && !smart?.live && [condSeg, condHint], proof('balance', smart?.live ? '' : 'The amount printed on the card.'), proof('expiry'),
    F('Card number', num, !smart && 'Tip: tap the field, then use Scan Text to read it off the card.'), proof('number'), F('PIN, also called security code', T('pin', { id: 'f-pin', placeholder: 'Often under a scratch-off strip' })), proof('pin', '', "This wasn't labeled PIN, so make sure it's right."),
    h('p', { class: 'sec' }, 'Barcode'), codeBox,
    h('p', { class: 'sec' }, 'Photos', h('span', null, 'Your backup if a barcode fails')), ph,
    h('p', { class: 'sec' }, 'Good for'), chips, F('Also works at', also, 'Separate stores with commas. The back of the card lists them.'),
    h('p', { class: 'sec' }, 'Logo'), logoRow, F('Store website', siteIn, 'Stash finds the logo from this. Common stores are filled in for you.'),
    h('p', { class: 'sec' }, 'Card picture', patt), look, colors,
    F('Notes', h('textarea', { id: 'f-notes', value: d.notes, placeholder: 'Birthday gift from Grandma, online only…', oninput: e => d.notes = e.target.value })), F('Balance phone number', T('phone', { id: 'f-phone', type: 'tel', inputmode: 'tel', placeholder: 'From the back of the card' })), F('Balance page link', T('checkUrl', { onchange: () => d.urlMine = true, id: 'f-url', inputmode: 'url', autocapitalize: 'none', placeholder: 'Optional' })),
    !isNew && btn('Delete card', () => confirmSheet(`Delete ${card.name}?`, card.balance ? `It still has ${money(card.balance)}. This removes the number, barcode and history.` : 'This removes the number, barcode and history.', 'Delete card', () => { const at = V.cards.findIndex(c => c.id === card.id), gone = V.cards.splice(at, 1)[0]; saved = true; draft = null; l.close(); changed(); redraw(); toast(`${card.name} deleted`, 'Undo', () => { V.cards.splice(at, 0, gone); changed(); redraw(); }); }), 'txt bad', 'trash'),
    h('div', { class: 'save' }, err, btn(isNew ? 'Save card' : 'Save changes', () => commit(), 'pri'))
  ], () => { if (!saved && !locking) { draft = null; added.forEach(id => Photos.drop(id)); if (isNew) finishBatch(); } }, 'modal');
  if (smart) for (const [k, blob, max] of [['front', smart.pics?.front], ['back', smart.pics?.back], ['logo', smart.logoPic, 400]]) if (blob) pending.push(Photos.add(blob, max || 1500).then(id => { added.push(id); d[k] = id; k === 'logo' ? (drawLogo(), prev()) : drawPh(); }).catch(() => {}));
  draft = { d, isNew }; prev(); drawColors(); drawChips(); drawCodeBox(); drawPh(); drawLogo();
  if (isNew && !d.name) suggest();
}
function makeCode(d, done) {
  sheet(l => { let f = 'Code128', t = d.number || ''; const box = h('div', { class: 'code', style: { marginTop: '16px', minHeight: '110px', alignContent: 'center' } }), use = btn('Use this barcode', () => { d.code = { format: f, text: t, made: true }; l.close(); done(); }, 'pri');
    const draw = async () => { use.disabled = true; if (!t) return box.replaceChildren('Type the number first'); try { const x = await drawCode({ format: f, text: t }); box.replaceChildren(codeImg(x, 280, 80)); use.disabled = false; } catch { box.replaceChildren("That number doesn't fit this type"); } }; draw();
    return [h('h2', null, 'Make a barcode'), h('p', { class: INAPP[norm(d.name)] ? 'warn' : 'dim' }, INAPP[norm(d.name)] ? `${d.name} registers don't take a homemade barcode. Use the plastic card, or add the number to their app.` : "Only do this if the card has no barcode to scan. Stash will help you find out if it works at the register."), h('label', { class: 'field' }, h('span', null, 'Number'), h('input', { id: 'mk-n', type: 'text', autocomplete: 'off', value: t, oninput: e => { t = e.target.value.replace(/\s/g, ''); draw(); } })), h('label', { class: 'field' }, h('span', null, 'Type'), h('select', { id: 'mk-f', onchange: e => { f = e.target.value; draw(); } }, Object.entries(FORMATS).map(([k, v]) => h('option', { value: k }, v)))), box, h('div', { class: 'btns' }, use, btn('Cancel', () => l.close(), 'txt'))]; });
}
function afterAdd(c) {
  if (c.cats.includes('anywhere')) return toast(`${c.name} added`);
  sheet(l => [h('h2', null, `${c.name} is in`), h('p', { class: 'dim' }, "Want your phone to tell you about it when you walk into the store? That's the best way to actually use it."), h('div', { class: 'btns' }, btn('Set up the arrival alert', () => { l.close(); arrival(c); }, 'pri', 'bell'), c.expiry && btn('Remind me before it expires', () => { l.close(); expirySheet(c); }, '', 'cal'), btn('Not now', () => l.close(), 'txt'))]);
}

/* ---------- arrival alerts (Apple Shortcuts) ---------- */
function arrival(c) {
  let v = '27'; const text = `You have a ${c.name} gift card. Open Stash before you pay.`;
  const S = {
    27: [['Tap ', ['Copy the alert'], ' below, then open Shortcuts.'], ['Tap ', ['+'], ' to make a new shortcut.'], ['Search for ', ['Show Notification'], ', add it, and paste your alert over "Hello World".'], ['Tap ', ['Automation'], ', choose ', ['Arrive'], `, and pick your ${c.name}.`], ['Tap the ', ['Info'], ' button, then ', ['Privacy'], ', and turn on ', ['Allow Running When Locked'], '.']],
    26: [['Tap ', ['Copy the alert'], ' below, then open Shortcuts.'], ['Go to the ', ['Automation'], ' tab and tap ', ['+'], '.'], ['Choose ', ['Arrive'], ', tap ', ['Choose'], `, and pick your ${c.name}.`], ['Select ', ['Run Immediately'], ' and tap ', ['Next'], '.'], ['Start a blank automation, add ', ['Show Notification'], ', paste your alert, and tap ', ['Done'], '.']]
  };
  sheet((l, box) => {
    const steps = h('ol', { class: 'steps' }), seg = segment('Your iOS version', [['27', 'iOS 27'], ['26', 'iOS 17 to 26']], v, k => { v = k; draw(); glide(steps, { opacity: 1 }, { from: { opacity: 0 }, sp: SPRING.quick }); });
    const draw = () => { steps.replaceChildren(...S[v].map(s => h('li', null, s.map(p => Array.isArray(p) ? h('b', null, p[0]) : p)))); }; draw();
    return [h('h2', null, `Alert me at ${c.name}`), h('p', { class: 'dim' }, 'Your iPhone watches for the store, so this works even when Stash is closed. Do it once per store you visit.'), h('p', { class: 'quote' }, text), seg, steps,
      h('div', { class: 'btns' }, btn('Copy the alert', () => copy(text, 'Alert'), 'pri', 'copy'), h('a', { class: 'btn', href: 'shortcuts://' }, 'Open Shortcuts'), btn(c.alert ? 'Turn off tracking for this alert' : "It's set up", () => { c.alert = !c.alert; save(); l.close(); redraw(); toast(c.alert ? 'Arrival alert marked as on' : 'Also delete it in Shortcuts to stop the alert'); }, c.alert ? 'txt' : ''), !c.alert && btn('Later', () => l.close(), 'txt'))];
  });
}

/* ---------- calendar reminders ---------- */
const compact = d => ymd(d).replace(/-/g, '');
const plusDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
function calendar(title, date, details, rrule, file) {
  const g = 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: title, dates: compact(date) + '/' + compact(plusDays(date, 1)), details, ...(rrule ? { recur: 'RRULE:' + rrule } : {}) });
  const e = s => s.replace(/([,;\\])/g, '\\$1'), ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Stash//EN', 'BEGIN:VEVENT', 'UID:' + uid() + '@stash', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''), 'DTSTART;VALUE=DATE:' + compact(date), 'DTEND;VALUE=DATE:' + compact(plusDays(date, 1)), 'SUMMARY:' + e(title), 'DESCRIPTION:' + e(details), ...(rrule ? ['RRULE:' + rrule] : []), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + e(title), 'TRIGGER:PT10H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  return [h('a', { class: 'btn pri', href: g, target: '_blank', rel: 'noopener noreferrer' }, ic('cal'), 'Google Calendar'), btn('Apple Calendar file', () => shareFile(new File([ics], file + '.ics', { type: 'text/calendar' })))];
}
function expirySheet(c) {
  const left = daysTo(c.expiry), when = plusDays(fromYmd(c.expiry), left > 21 ? -14 : left > 4 ? -3 : -1), d = when <= today0() ? plusDays(today0(), 1) : when;
  sheet(l => [h('h2', null, 'Remind me before it expires'), h('p', { class: 'dim' }, `Adds a reminder on ${shortDate(d)}. Your ${c.name} card expires ${shortDate(fromYmd(c.expiry))}.`), h('div', { class: 'btns' }, calendar(`Use your ${c.name} gift card`, d, `It expires ${shortDate(fromYmd(c.expiry))}. Open Stash for the barcode.`, '', 'gift-card-reminder'), btn('Done', () => l.close(), 'txt'))]);
}
function monthlySheet() {
  sheet(l => [h('h2', null, 'Monthly gift card check'), h('p', { class: 'dim' }, 'A repeating calendar reminder to open Stash and see what you have.'), h('div', { class: 'btns' }, calendar('Check your gift cards', plusDays(today0(), 1), 'Open Stash and use one this week.', 'FREQ=MONTHLY', 'monthly-gift-card-check'), btn('Done', () => l.close(), 'txt'))]);
}
async function shareFile(file) {
  pickerOpen = Date.now();
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return true; } } catch (e) { if (e.name === 'AbortError') return false; } finally { pickerOpen = 0; }
  const u = URL.createObjectURL(file), a = h('a', { href: u, download: file.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4); return true;
}

/* ---------- alerts tab ---------- */
function attention() {
  const out = [];
  for (const c of live()) {
    const e = c.expiry ? daysTo(c.expiry) : null;
    if (c.unsure) { out.push({ c, rank: .5, why: 'Balance not checked yet' }); continue; }
    if (e != null && e < 0) out.push({ c, rank: 0, why: `Expired ${shortDate(fromYmd(c.expiry))}. Call the store, many still honor it.`, hot: true });
    else if (e != null && e <= 60) out.push({ c, rank: 1 + e / 100, why: e === 0 ? 'Expires today' : `Expires in ${plural(e, 'day')}`, hot: e <= 14 });
    else if (idleDays(c) >= V.settings.idle) out.push({ c, rank: 3 - c.balance / 1e7, why: `Not used in ${plural(idleDays(c), 'day')}` });
    else if (c.balance <= V.settings.low) out.push({ c, rank: 4, why: `Only ${V.settings.hide ? 'a little' : money(c.balance)} left, finish it off` });
  }
  return out.sort((a, b) => a.rank - b.rank);
}
const mini = (c, sub, on, right) => h('button', { class: 'li', onclick: on }, pocket(c), h('span', null, c.name, sub), right || ic('chev'));
function drawAlerts() {
  const a = attention(), cards = live().filter(c => !c.cats.includes('anywhere')), on = cards.filter(c => c.alert).length;
  main.replaceChildren(...[demoBanner(), heading('Alerts'),
    a.length ? h('div', { class: 'list' }, a.map(x => mini(x.c, h('small', { class: x.hot ? 'warn' : '' }, x.why), () => detail(x.c.id), h('span', { class: 'num' }, V.settings.hide ? '••••' : amtOf(x.c))))) : h('div', { class: 'strip', style: { marginTop: '8px', border: 0 } }, h('i', { class: 'dot good' }, ic('check')), h('span', null, h('b', null, 'Nothing needs attention'), h('span', { class: 'dim sm' }, 'Expiring, forgotten and nearly empty cards show up here'))),
    cards.length ? [h('p', { class: 'sec' }, 'When I get to the store', h('span', null, `${on} of ${cards.length} on`)), h('div', { class: 'list', style: { marginTop: 0 } }, cards.sort((x, y) => (x.alert ? 1 : 0) - (y.alert ? 1 : 0) || y.balance - x.balance).map(c => mini(c, h('small', { class: c.alert ? 'good' : '' }, c.alert ? 'Alert on' : 'Tap to set up'), () => arrival(c))))] : null,
    V.cards.some(c => c.used && c.alert) ? h('div', { class: 'list' }, V.cards.filter(c => c.used && c.alert).map(c => mini(c, h('small', { class: 'warn' }, 'Used up. Delete its alert in Shortcuts, then tap here'), () => { c.alert = false; save(); redraw(); }))) : null,
    h('p', { class: 'sec' }, 'On my calendar'), h('div', { class: 'list', style: { marginTop: 0 } }, li('Monthly gift card check', { sub: 'A repeating nudge to use what you have', icon: 'cal', on: monthlySheet }), live().filter(c => c.expiry && daysTo(c.expiry) >= 0).sort((x, y) => x.expiry < y.expiry ? -1 : 1).map(c => li(`${c.name} expires ${shortDate(fromYmd(c.expiry))}`, { icon: 'clock', on: () => expirySheet(c) })))
  ].flat(2).filter(Boolean));
}
function updateBadge() {
  if (demo || !navigator.setAppBadge || !V) return;
  const n = V.settings.badge ? attention().length : 0; (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}

/* ---------- spending tab ---------- */
const byMonth = list => { const m = new Map(); for (const t of list) { const k = new Date(t.t).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }); m.has(k) ? m.get(k).push(t) : m.set(k, [t]); } return [...m]; };
function drawActivity() {
  const all = V.cards.flatMap(c => c.tx.map(t => ({ ...t, name: c.name, c }))).sort((a, b) => b.t - a.t), now = new Date(), M = [];
  for (let i = 5; i >= 0; i--) { const s = new Date(now.getFullYear(), now.getMonth() - i, 1), e = new Date(now.getFullYear(), now.getMonth() - i + 1, 1); M.push({ l: s.toLocaleDateString('en-US', { month: 'short' }), v: all.filter(t => t.type === 'spend' && t.t >= s && t.t < e).reduce((a, t) => a + t.amt, 0) }); }
  const max = Math.max(1, ...M.map(m => m.v)), yr = all.filter(t => t.type === 'spend' && new Date(t.t).getFullYear() === now.getFullYear()).reduce((a, t) => a + t.amt, 0), hid = V.settings.hide, [d, ct] = money(yr).split('.');
  main.replaceChildren(...[demoBanner(), heading('Spending'), h('div', { class: 'lead', style: { marginTop: '10px' } }, h('div', { class: 'total num', style: { fontSize: '40px' } }, hid ? '$••••' : d, !hid && h('small', null, '.' + ct)), h('p', null, `Paid with gift cards in ${now.getFullYear()}`)),
    all.length ? [h('div', { class: 'bars', role: 'img', 'aria-label': M.map(m => `${m.l} ${hid ? '' : money(m.v)}`).join(', ') }, M.map((m, i) => h('div', { class: i === 5 ? 'now' : '' }, h('div', { class: 'bw' }, m.v > 0 && !hid && h('b', { class: 'num' }, '$' + Math.round(m.v / 100)), h('i', { style: { height: Math.round(m.v / max * 112) + 'px' } })), h('span', null, m.l)))),
      byMonth(all.slice(0, 200)).map(([t, list], i) => [h('p', { class: 'sec', style: i ? null : { marginTop: '44px' } }, t), h('div', { class: 'list' }, list.map(t => txRow(t, t.name, t.c)))])] : h('div', { class: 'empty' }, h('h2', null, 'Nothing spent yet'), h('p', null, 'Each time you use a card, it shows up here.'))
  ].flat(4).filter(Boolean));
  if (barsAt !== tab) { barsAt = tab; main.querySelectorAll('.bars i').forEach((b, i) => glide(b, { transform: 'none' }, { from: { transform: 'scaleY(0)' }, sp: SPRING.soft, delay: 60 + i * 28 })); }
}

/* ---------- settings ---------- */
const flips = new Map();
const toggle = (label, sub, on, fn) => {
  const k = h('b'), s = h('i', { class: 'sw' }, k), was = flips.get(label); flips.set(label, !!on);
  if (was != null && was !== !!on) { glide(k, { transform: on ? 'translate3d(20px,0,0)' : 'translate3d(0,0,0)' }, { from: { transform: on ? 'translate3d(0,0,0)' : 'translate3d(20px,0,0)' }, sp: SPRING.pop }); s.animate([{ background: on ? '#2a3548' : '#6d98dd' }, { background: on ? '#6d98dd' : '#2a3548' }], 220); }
  return h('button', { class: 'li', role: 'switch', 'aria-checked': String(!!on), onclick: fn }, h('span', null, label, sub && h('small', null, sub)), s);
};
const choice = (title, opts, cur, fn) => sheet(l => [h('h2', null, title), h('div', { class: 'list' }, opts.map(([v, t]) => h('button', { class: 'li', onclick: () => { fn(v); save(); l.close(); redraw(); } }, h('span', null, t), v === cur && ic('check'))))]);
const LOCKS = [[0, 'Right away'], [60, 'After 1 minute'], [300, 'After 5 minutes'], [900, 'After 15 minutes']];
function drawSettings() {
  const s = V.settings, since = V.backupAt ? `Last backup ${shortDate(V.backupAt)}` + (V.changes ? `, ${plural(V.changes, 'change')} since` : '') : 'No backup yet';
  const noDemo = fn => () => demo ? toast('Not in the sample wallet') : fn();
  main.replaceChildren(...[demoBanner(), heading('Settings'),
    h('p', { class: 'sec' }, 'Backup'), h('div', { class: 'list', style: { marginTop: 0 } }, li('Back up now', { sub: h('span', { class: !V.backupAt || V.changes > 10 ? 'warn' : '' }, since), icon: 'down', on: noDemo(backupSheet) }), li('Restore from a backup', { icon: 'up', on: noDemo(() => restoreFlow()) })), h('p', { class: 'dim sm', style: { margin: '10px 0 0' } }, 'Your cards live only on this phone. If you lose it or delete the app, a backup is the only way to get them back.'),
    h('p', { class: 'sec' }, 'Privacy'), h('div', { class: 'list', style: { marginTop: 0 } }, toggle('Unlock with Face ID', null, meta?.bio, noDemo(() => meta.bio ? confirmSheet('Turn off Face ID?', "You'll unlock with your passcode.", 'Turn off', async () => { meta.bio = null; await DB.put('kv', 'meta', meta); redraw(); }) : enableFace())), li('Lock the app', { val: LOCKS.find(x => x[0] === s.lock)?.[1], on: () => choice('Lock the app', LOCKS, s.lock, v => s.lock = v) }), li('Change passcode', { on: noDemo(changePass) }), li('Autofill for balance checks', { sub: h('span', { class: V.fill?.on && (V.fill.hv || 1) < HELPER ? 'warn' : '' }, !V.fill?.on ? 'Off. Types your card into store pages' : (V.fill.hv || 1) < HELPER ? 'Update ready' : 'On'), icon: 'bolt', on: noDemo(() => fillSetup()) }), li('AI phone calls', { sub: V.call?.key ? 'On. For cards with only a phone line' : 'Off. Calls the balance line for you', icon: 'phone', on: () => callSetup() }), li('Recovery key', { sub: h('span', { class: meta && !meta.rec ? 'warn' : '' }, meta?.rec ? `On since ${shortDate(meta.rec.at)}. Tap for a new one` : 'Off. Gets you back in if you forget'), icon: 'key', on: noDemo(setRecovery) }), toggle('Hide balances', null, s.hide, () => { s.hide = !s.hide; save(); redraw(); }), li('Lock now', { icon: 'lock', on: noDemo(lock) })),
    h('p', { class: 'sec' }, 'Reminders'), h('div', { class: 'list', style: { marginTop: 0 } }, toggle('Stores near me', 'Checks when you open the app', s.near, () => { if (s.near) { s.near = false; pos = null; V.near = null; save(); redraw(); } else { s.near = true; refreshNear(true); } }), 'setAppBadge' in navigator && toggle('Number on the app icon', 'Counts cards that need attention', s.badge, async () => { if (!s.badge && 'Notification' in window && Notification.permission !== 'granted') { if (await Notification.requestPermission() !== 'granted') return toast('Allow notifications to show the number'); } s.badge = !s.badge; save(); redraw(); }), li('Flag a forgotten card after', { val: plural(s.idle, 'day'), on: () => choice('Flag a forgotten card after', [30, 45, 60, 90].map(n => [n, plural(n, 'day')]), s.idle, v => s.idle = v) }), li('Low balance is under', { val: money(s.low), on: () => choice('Low balance is under', [300, 500, 1000, 1500].map(n => [n, money(n)]), s.low, v => s.low = v) })),
    h('div', { class: 'list', style: { marginTop: '28px' } }, toggle('Store logos and card pictures', "Logos come from Google, DuckDuckGo and the App Store. Card pictures come from giftcards.com and Tango. They can tell which store, never your card.", s.logos !== false, () => { s.logos = s.logos === false; if (!s.logos) { V.logos = {}; pics.clear(); window.caches?.delete(LOGO_CACHE); } save(); redraw(); sharpenLogos(); }), li('Used-up cards', { val: String(V.cards.filter(c => c.used).length), on: usedPage }), h('button', { class: 'li', style: { color: 'var(--soft)' }, onclick: noDemo(eraseAll) }, h('span', null, 'Erase everything'))),
    h('p', { class: 'tail' }, `Stash ${VERSION}. No account, no ads, no tracking. Store locations come from OpenStreetMap contributors.`)
  ].filter(Boolean));
}
function eraseAll() { confirmSheet('Erase everything?', 'This deletes every card, photo and setting from this phone. It cannot be undone.', 'Continue', () => sheet(l => { const i = h('input', { id: 'er', type: 'text', autocapitalize: 'characters', autocomplete: 'off', oninput: () => b.disabled = i.value.trim().toUpperCase() !== 'ERASE' }), b = btn('Erase everything', async () => { key = V = null; await DB.clear('photos'); await DB.clear('kv'); await window.caches?.delete(LOGO_CACHE); navigator.clearAppBadge?.().catch(() => {}); location.reload(); }, 'bad'); b.disabled = true; return [h('h2', null, 'Type ERASE to confirm'), h('label', { class: 'field' }, h('span', null, 'Confirmation'), i), h('div', { class: 'btns' }, b, btn('Cancel', () => l.close(), 'txt'))]; })); }

/* ---------- backup ---------- */
const pw = (id, label, fresh) => { const i = h('input', { id, type: 'password', autocomplete: fresh ? 'new-password' : 'current-password' }); return [h('label', { class: 'field' }, h('span', null, label), i), i]; };
function backupSheet() {
  sheet(l => {
    const [f1, a] = pw('bk1', 'Backup password', true), [f2, b] = pw('bk2', 'Type it again', true), err = h('p', { class: 'err', role: 'alert' });
    const go_ = btn('Create backup', async () => {
      if (a.value.length < 8) return err.textContent = 'Use at least 8 characters.'; if (a.value !== b.value) return err.textContent = "Those don't match.";
      go_.disabled = true; go_.textContent = 'Encrypting…';
      try {
        const photos = {}; for (const c of V.cards) for (const id of [c.front, c.back, c.logo]) if (id) { const x = await Photos.bytes(id); if (x) photos[id] = b64(x); }
        const salt = rnd(16), k = await passKey(a.value, salt, ITER), { iv, ct } = await seal(k, te.encode(JSON.stringify({ vault: { ...V, near: null, pending: null }, photos })));
        const file = new File([JSON.stringify({ app: 'stash', v: 1, iter: ITER, salt: b64(salt), iv: b64(iv), ct: b64(ct) })], `stash-backup-${ymd(new Date())}.txt`, { type: 'text/plain' });
        go_.disabled = false; go_.textContent = 'Save the file';
        err.className = 'good'; err.textContent = 'Backup is ready.';
        go_.replaceWith(btn('Save the file', async () => { if (await shareFile(file)) { V.backupAt = Date.now(); V.changes = 0; save(); l.close(); redraw(); toast('Backed up'); } }, 'pri', 'share'));
      } catch (e) { console.error(e); err.textContent = "Couldn't make the backup. Try again."; go_.disabled = false; go_.textContent = 'Create backup'; }
    }, 'pri');
    return [h('h2', null, 'Back up your cards'), h('p', { class: 'dim' }, "Makes one locked file with everything in it. Save it to iCloud Drive. Nobody can open it or reset it without this password, so write it down."), f1, f2, err, h('div', { class: 'btns' }, go_, btn('Cancel', () => l.close(), 'txt'))];
  });
}
async function readBackup(file, password) {
  let j; try { j = JSON.parse(await file.text()); if (j.app !== 'stash' || j.v !== 1) throw 0; } catch { throw new Error("That isn't a Stash backup file."); }
  let data; try { const k = await passKey(password, unb64(j.salt), j.iter); data = JSON.parse(td.decode(await open_(k, { iv: unb64(j.iv), ct: unb64(j.ct) }))); } catch { throw new Error("That password doesn't open this backup."); }
  return data;
}
function restoreFlow(onboard) {
  pickFile('.txt,text/plain,application/json', file => sheet(l => {
    const [f, a] = pw('rs', 'Backup password'), err = h('p', { class: 'err', role: 'alert' });
    const b = btn('Open backup', async () => {
      b.disabled = true; err.textContent = '';
      try {
        const data = await readBackup(file, a.value); l.close();
        const put = async () => { const old = V.settings; V = { ...freshVault(), ...data.vault, boxes: [], settings: { ...SETTINGS, ...data.vault.settings, lock: old.lock, near: false, badge: false }, backupAt: Date.now(), changes: 0, fill: null, checking: null }; for (const [id, x] of Object.entries(data.photos || {})) await DB.put('photos', id, await seal(key, unb64(x))); await save(); await Photos.sweep(); redraw(); toast(`${plural(V.cards.length, 'card')} restored`); };
        if (onboard) return onboard(put);
        confirmSheet('Replace what is here?', `This backup has ${plural(data.vault.cards.length, 'card')}. It replaces the ${plural(V.cards.length, 'card')} in the app now.`, 'Replace', put);
      } catch (e) { err.textContent = e.message; b.disabled = false; }
    }, 'pri');
    return [h('h2', null, 'Restore your cards'), h('p', { class: 'dim' }, file.name), f, err, h('div', { class: 'btns' }, b, btn('Cancel', () => l.close(), 'txt'))];
  }));
}

/* ---------- passcode, Face ID, lock ---------- */
const lockEl = h('div', { class: 'lock hide' }); document.body.append(lockEl);
const lockShow = (...k) => { const step2 = !lockEl.classList.contains('hide') && !lockEl.inert; hold(lockEl); lockEl.style.opacity = lockEl.style.transform = ''; lockEl.inert = false; lockEl.className = 'lock'; lockEl.replaceChildren(Glass.backdrop(), ...k.flat(3).filter(Boolean)); lockEl.scrollTop = 0; Glass.fit(lockEl); $('#app').inert = true; if (!step2) [...lockEl.querySelectorAll('.keys button')].forEach((e, i) => glide(e, { opacity: 1, transform: 'none' }, { from: { opacity: 0, transform: 'scale(.7)' }, sp: SPRING.pop, delay: 40 + (i / 3 | 0) * 34 + i % 3 * 16 })); if (step2) [...lockEl.children].forEach((e, i) => e.classList.contains('logo') || e.classList.contains('wall') || glide(e, { opacity: 1, transform: 'none' }, { from: { opacity: 0, transform: 'translate3d(28px,0,0)' }, sp: SPRING.quick, delay: i * 14 })); };
const lockHide = () => { inertness(); if (lockEl.classList.contains('hide')) return; lockEl.inert = true; glide(lockEl, { opacity: 0, transform: 'scale(1.05)' }, { sp: SPRING.quick }).then(() => { if (!lockEl.inert) return; lockEl.className = 'lock hide'; lockEl.replaceChildren(); }); };
addEventListener('resize', () => { if (lockEl.classList.contains('hide') || lockEl.inert) return; const w = $('.wall', lockEl); if (!w || Math.min(innerWidth, 520) + 'x' + innerHeight === Glass.size || document.activeElement?.tagName === 'INPUT') return; w.replaceWith(Glass.backdrop()); Glass.fit(lockEl); });
const logo = () => h('img', { class: 'logo', src: 'stack.png', alt: '' });
/* Six-digit keypad, or a longer password. Resolves through cb(passcode); cb returns an error message or nothing. */
function askPass({ title, text, kind, extra, face, alt }, cb) {
  let s = '', busy = false; const err = h('p', { class: 'warn', role: 'alert', style: { minHeight: '24px' } });
  if (kind === 'pw') {
    const [f, i] = pw('lk', 'Password', extra === 'new'), b = btn('Continue', async () => { if (busy || !i.value) return; busy = true; b.disabled = true; const e = await cb(i.value); busy = false; b.disabled = false; if (e) { err.textContent = e; i.value = ''; i.focus(); } }, 'pri'); i.addEventListener('keydown', e => e.key === 'Enter' && b.click()); f.style.width = '100%';
    lockShow(logo(), h('h1', null, title), h('p', null, text), f, err, h('div', { class: 'btns' }, face && btn('Use Face ID', face, '', 'face'), b, alt)); i.focus(); return;
  }
  const dots = h('div', { class: 'dots', 'aria-hidden': 'true' }, Array.from({ length: 6 }, () => h('i', { class: 'glassy' }, h('b'))));
  const press = async k => {
    if (busy) return; if (k === 'del') s = s.slice(0, -1); else if (s.length < 6) s += k; [...dots.children].forEach((d, i) => d.classList.toggle('on', i < s.length));
    if (s.length === 6) { busy = true; err.textContent = ''; dots.classList.add('wave'); const e = await cb(s); dots.classList.remove('wave'); busy = false; s = ''; if (e && dots.isConnected) { err.textContent = e; dots.classList.add('shake'); setTimeout(() => dots.classList.remove('shake'), 420); [...dots.children].forEach(d => d.classList.remove('on')); } }
  };
  lockShow(logo(), h('h1', null, title), h('p', null, text), dots, err, h('div', { class: 'keys' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(k => h('button', { class: 'glassy', onclick: () => press(k) }, h('span', null, k))), face ? h('button', { class: 'x', 'aria-label': 'Use Face ID', onclick: face }, ic('face')) : h('span'), h('button', { class: 'glassy', onclick: () => press('0') }, h('span', null, '0')), h('button', { class: 'x', 'aria-label': 'Delete', onclick: () => press('del') }, ic('del'))), alt);
  askPass.key = press;
}
addEventListener('keydown', e => { if (!lockEl.classList.contains('hide') && !lockEl.inert && $('.dots', lockEl)) { if (/^\d$/.test(e.key)) askPass.key(e.key); else if (e.key === 'Backspace') askPass.key('del'); } else if (e.key === 'Escape' && layers.length) layers.at(-1).close(); });

async function setupMeta(pass, kind, raw) { const salt = rnd(16), k = await passKey(pass, salt, ITER); return { v: 1, kind, salt, iter: ITER, wrap: await seal(k, raw), bio: null, fails: 0, until: 0 }; }
function newPass(title, text, done, alt) {
  const ask = kind => askPass({ title, text, kind, extra: 'new', alt: [btn(kind === 'pw' ? 'Use a 6-digit passcode' : 'Use a longer password', () => ask(kind === 'pw' ? 'pin' : 'pw'), 'txt'), alt].filter(Boolean) }, async p => {
    if (kind === 'pw' && p.length < 8) return 'Use at least 8 characters.'; if (kind !== 'pw' && (/^(\d)\1+$/.test(p) || '0123456789 9876543210'.includes(p))) return 'Too easy to guess. Try another.';
    askPass({ title: 'Type it one more time', text: meta ? 'Same one again, to be sure.' : 'Next, you can save a key that gets you back in if you forget it.', kind, extra: 'new', alt: btn('Start over', () => ask(kind), 'txt') }, async q => { if (p !== q) return "Those didn't match."; await done(p, kind); });
  }); ask('pin');
}
/* Unwraps the vault key with the passcode. Wrong tries make you wait longer each time. */
async function rawKey(pass) {
  if (meta.until > Date.now()) { const s = Math.ceil((meta.until - Date.now()) / 1000); throw new Error(`Too many tries. Wait ${s > 90 ? Math.ceil(s / 60) + ' minutes' : s + ' seconds'}.`); }
  try { const raw = await open_(await passKey(pass, meta.salt, meta.iter), meta.wrap); if (meta.fails) { meta.fails = 0; meta.until = 0; await DB.put('kv', 'meta', meta); } return raw; }
  catch { meta.fails++; if (meta.fails >= 5) meta.until = Date.now() + 30000 * 2 ** Math.min(meta.fails - 5, 7); await DB.put('kv', 'meta', meta); throw new Error(meta.kind === 'pw' ? 'Wrong password.' : 'Wrong passcode.'); }
}
async function enter(raw) {
  key = await vaultKey(raw); raw.fill(0); const box = await DB.get('kv', 'vault'), v = box ? JSON.parse(td.decode(await open_(key, box))) : freshVault();
  V = { ...freshVault(), ...v, settings: { ...SETTINGS, ...v.settings } }; for (const c of V.cards) if (c.code?.made && INAPP[norm(c.name)]) c.code = null; /* made barcodes don't work at these stores */ first = true; shown = null; lockHide(); redraw(); updateBadge(); sharpenLogos(); setTimeout(checkMail, 350); collect(); resumeCall(); back_at = Date.now(); setTimeout(cacheReader, 6000); if (V.settings.near) refreshNear();
  if (draft) { const d = draft; draft = null; editCard(d.isNew ? null : cardBy(d.d.id), {}, d.d); }
}
/* Saves the card reader to the phone once, so smart scan works with no signal. */
async function cacheReader() {
  if (demo || !window.caches || !navigator.serviceWorker?.controller || !navigator.onLine) return;
  try { const c = await caches.open('ai-1'); for (const f of ['ai-find.onnx', 'ai-read.onnx', 'ort.wasm']) { while (flying || layers.length) await new Promise(r => setTimeout(r, 1500)); if (!await c.match(new URL(f, location.href).href)) await (await fetch(f)).arrayBuffer(); } } catch { /* next time */ }
}
const canFace = async () => { try { return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; } };
/* Face ID unlocks a secret held by the phone's secure chip, and that secret unlocks the vault key. */
let faceAsk = null; const stopFace = () => { faceAsk?.abort(); faceAsk = null; };
async function faceSecret(id, salt) {
  stopFace(); faceAsk = new AbortController();
  const c = await navigator.credentials.get({ signal: faceAsk.signal, publicKey: { challenge: rnd(32), allowCredentials: [{ type: 'public-key', id, transports: ['internal'] }], userVerification: 'required', timeout: 60000, extensions: { prf: { eval: { first: salt } } } } });
  const r = c.getClientExtensionResults().prf?.results?.first; if (!r) throw new Error('noprf'); return new Uint8Array(r);
}
async function addFace(raw) {
  const salt = rnd(32); pickerOpen = Date.now();
  try {
    const c = await navigator.credentials.create({ publicKey: { challenge: rnd(32), rp: { name: 'Stash' }, user: { id: rnd(16), name: 'Stash', displayName: 'Stash' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' }, timeout: 60000, extensions: { prf: { eval: { first: salt } } } } });
    const x = c.getClientExtensionResults().prf, id = new Uint8Array(c.rawId); if (!x || (x.enabled === false && !x.results)) throw new Error('noprf');
    const s = x.results?.first ? new Uint8Array(x.results.first) : await faceSecret(id, salt);
    meta.bio = { id, salt, wrap: await seal(await prfKey(s), raw) }; await DB.put('kv', 'meta', meta); return true;
  } catch (e) { toast(e.message === 'noprf' ? 'Face ID unlock needs iOS 18 or later. Your passcode still works.' : 'Face ID was not set up'); return false; } finally { pickerOpen = 0; }
}
function enableFace() { askPass({ title: 'Type your ' + (meta.kind === 'pw' ? 'password' : 'passcode'), text: 'Then your phone will ask for Face ID.', kind: meta.kind, alt: btn('Cancel', lockHide, 'txt') }, async p => { let raw; try { raw = await rawKey(p); } catch (e) { return e.message; } lockShow(logo(), h('h1', null, 'Turn on Face ID'), h('p', null, "Your phone will call this a passkey. It's saved with your Apple passwords and unlocks only Stash."), h('div', { class: 'btns' }, btn('Turn on Face ID', async () => { await addFace(raw); raw.fill(0); lockHide(); redraw(); }, 'pri', 'face'), btn('Cancel', () => { raw.fill(0); lockHide(); }, 'txt'))); }); }
/* ---------- getting back in ---------- */
const faceRaw = async () => open_(await prfKey(await faceSecret(meta.bio.id, meta.bio.salt)), meta.bio.wrap);
/* Saves a new passcode around the same vault key. Face ID and the recovery key keep working. */
async function putPass(raw, pass, kind) { const { bio, rec } = meta; meta = { ...await setupMeta(pass, kind, raw), bio, rec }; await DB.put('kv', 'meta', meta); }
/* Locks everything again under a brand new key. Used when Stash is already open and there is no other way to prove it's you.
   Everything is encrypted first and written in one go, so it either all changes or nothing does. */
async function rekey(pass, kind) {
  await saveQ; const raw = rnd(32), k = await vaultKey(raw), shots = [];
  for (const id of await DB.keys('photos')) { const b = await Photos.bytes(id); if (b) shots.push([id, await seal(k, b)]); }
  const m = await setupMeta(pass, kind, raw), v = await seal(k, te.encode(JSON.stringify(V))), db = await DB.open();
  await new Promise((ok, no) => { const t = db.transaction(['kv', 'photos'], 'readwrite'), kv = t.objectStore('kv'), ph = t.objectStore('photos'); kv.put(m, 'meta'); kv.put(v, 'vault'); shots.forEach(([id, x]) => ph.put(x, id)); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); });
  meta = m; key = k; return raw;
}
/* Asks for proof it's you, by Face ID or passcode, then hands over the vault key. */
function prove(title, then, { forgot } = {}) {
  const stop = btn('Cancel', lockHide, 'txt'), face = meta.bio && (async () => { let raw; try { raw = await faceRaw(); } catch { return; } then(raw); });
  askPass({ title, text: face ? 'Or tap the Face ID button.' : '', kind: meta.kind, face, alt: [forgot && btn('I forgot it', forgot, 'txt'), stop].filter(Boolean) }, async p => { let raw; try { raw = await rawKey(p); } catch (e) { return e.message; } then(raw); });
  if (face) face();
}
function changePass() {
  const set = raw => newPass('New passcode', 'You will use this to open Stash.', async (n, kind) => { await putPass(raw, n, kind); raw.fill(0); lockHide(); toast('Passcode changed'); }, btn('Cancel', () => { raw.fill(0); lockHide(); }, 'txt'));
  const forgot = () => meta.bio || meta.rec ? forgotScreen(true) : insideReset();
  prove('Current ' + (meta.kind === 'pw' ? 'password' : 'passcode'), set, { forgot });
}
function insideReset() {
    lockShow(logo(), h('h1', null, "No problem, you're already in"), h('p', null, 'Stash is open, so you can set a new passcode without the old one.'), h('div', { class: 'btns' }, btn('Set a new passcode', () => newPass('New passcode', 'You will use this to open Stash.', async (n, kind) => { const raw = await rekey(n, kind); showRecovery(raw, () => { raw.fill(0); lockHide(); redraw(); toast('Passcode changed'); }); }, btn('Cancel', lockHide, 'txt')), 'pri'), btn('Cancel', lockHide, 'txt')));
}
function forgotScreen(inside) {
  stopFace();
  const after = raw => newPass('Choose a new passcode', "You're verified. Your cards are safe.", async (n, kind) => { await putPass(raw, n, kind); if (inside) { raw.fill(0); lockHide(); } else await enter(raw); toast('Passcode changed'); });
  const back = () => inside ? lockHide() : unlockScreen(false), ways = meta.bio || meta.rec;
  lockShow(logo(), h('h1', null, 'Forgot your passcode?'), h('p', null, ways ? 'Prove it\'s you, then pick a new one. Your cards stay exactly as they are.' : "Without Face ID or a recovery key, these cards can only be opened with the passcode. That's what keeps them safe. You can keep trying, or start again below."),
    h('div', { class: 'btns' }, meta.bio && btn('Reset with Face ID', async () => { let raw; try { raw = await faceRaw(); } catch { return toast("Face ID didn't go through. Try again."); } after(raw); }, 'pri', 'face'), meta.rec && btn('Use my recovery key', () => askRecovery(after, () => forgotScreen(inside)), meta.bio ? '' : 'pri', 'key'),
      inside && btn('Neither of those works', insideReset, 'txt'), !inside && btn('Restore from a backup', () => restoreFlow(put => create(put)), '', 'up'), !inside && btn('Erase and start over', startOver, 'bad'), btn(inside ? 'Cancel' : 'Go back', back, 'txt')));
}
function askRecovery(then, back) {
  const i = h('input', { id: 'rk', type: 'text', autocapitalize: 'characters', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: 'XXXX-XXXX-XXXX-XXXX-XXXX' }), err = h('p', { class: 'warn', role: 'alert', style: { minHeight: '24px' } });
  const b = btn('Continue', async () => { b.disabled = true; try { if (cleanRecovery(i.value).length !== 20) throw new Error('A recovery key has 20 letters and numbers.'); let raw; try { raw = await open_(await recoveryKey(i.value), meta.rec.wrap); } catch { throw new Error("That key doesn't match. Check for a typo."); } then(raw); } catch (e) { err.textContent = e.message; b.disabled = false; } }, 'pri');
  lockShow(logo(), h('h1', null, 'Enter your recovery key'), h('p', null, 'Look in Passwords or Notes, or wherever you saved it.'), h('label', { class: 'field', style: { width: '100%' } }, h('span', null, 'Recovery key'), i), err, h('div', { class: 'btns' }, b, btn('Go back', back, 'txt'))); i.focus();
}
/* Makes a recovery key. It starts working the moment you save or copy it, so a key you kept is never a dud. */
function showRecovery(raw, done) {
  const code = newRecovery(), text = `Stash recovery key: ${code}`; let on = null;
  const turnOn = () => on ||= (async () => { meta.rec = { wrap: await seal(await recoveryKey(code), raw), at: Date.now() }; await DB.put('kv', 'meta', meta); next.classList.add('pri'); })();
  const leave = async () => { pickerOpen = 0; if (on) await on; done(); }, next = btn("I've saved it", async () => { next.disabled = true; await turnOn(); leave(); });
  pickerOpen = Date.now(); /* leaving to paste it somewhere shouldn't lock you out of this screen */
  lockShow(logo(), h('h1', null, 'Your recovery key'), h('p', null, 'If you ever forget your passcode, this gets you back in. Save it in Passwords or Notes.'), h('div', { class: 'reckey num', role: 'img', 'aria-label': code }, code.split('-').map(x => h('span', null, x))),
    h('div', { class: 'btns' }, btn('Save it', async () => { turnOn(); try { if (navigator.share) await navigator.share({ title: 'Stash recovery key', text }); else await copy(text, 'Recovery key'); } catch { /* closed the share sheet */ } }, 'pri', 'share'), h('div', { class: 'row2' }, btn('Copy', () => { turnOn(); copy(text, 'Recovery key'); }, '', 'copy'), next), btn('Skip for now', leave, 'txt')));
}
const setRecovery = () => prove('Make a recovery key', raw => showRecovery(raw, () => { raw.fill(0); lockHide(); redraw(); if (meta.rec) toast('Recovery key is on'); }));
async function wipe() { key = V = null; meta = null; draft = null; tab = 'wallet'; query = ''; cat = ''; $('#nav').replaceChildren(); await DB.clear('photos'); await DB.clear('kv'); navigator.clearAppBadge?.().catch(() => {}); }
function startOver() {
  const i = h('input', { id: 'so', type: 'text', autocapitalize: 'characters', autocomplete: 'off', oninput: () => b.disabled = i.value.trim().toUpperCase() !== 'ERASE' }), b = btn('Erase everything', async () => { b.disabled = true; await wipe(); welcome(); }, 'bad'); b.disabled = true;
  lockShow(logo(), h('h1', null, 'Erase and start over?'), h('p', null, "This deletes every card in Stash on this phone. You'd need the plastic cards to add them again."), h('label', { class: 'field', style: { width: '100%' } }, h('span', null, 'Type ERASE to confirm'), i), h('div', { class: 'btns' }, b, btn('Go back', () => forgotScreen(), 'txt')));
}

let locking = false, newer = false; if (navigator.serviceWorker?.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { newer = true; });
function lock() { if (newer && !draft) { curtain.classList.remove('hide'); return location.reload(); } locking = true; const keep = draft; closeAll(); locking = false; draft = keep; $('.toast')?.remove(); key = V = null; pos = null; heroId = null; shown = null; opened.clear(); collect(); for (const u of ownPics.values()) URL.revokeObjectURL(u); ownPics.clear(); $('#nav').style.visibility = ''; batch = null; closing = null; flying = 0; stale = false; over.replaceChildren(); $('.ghost')?.remove(); query = ''; cat = ''; main.replaceChildren(); $('#nav').replaceChildren(); unlockScreen(true); }
function unlockScreen(auto) {
  const face = meta.bio && (async () => { try { const s = await faceSecret(meta.bio.id, meta.bio.salt); await enter(await open_(await prfKey(s), meta.bio.wrap)); } catch { /* fall back to the passcode */ } });
  askPass({ title: 'Stash is locked', text: meta.kind === 'pw' ? 'Type your password.' : 'Enter your passcode.', kind: meta.kind, face, alt: btn('Forgot passcode?', () => forgotScreen(), 'txt') }, async p => { let raw; try { raw = await rawKey(p); } catch (e) { return e.message; } await enter(raw); });
  if (auto && face && document.visibilityState === 'visible') face();
}
/* Cover the screen in the app switcher, and lock after the time you chose. */
const curtain = h('div', { class: 'curtain hide' }); document.body.append(curtain); let awayAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { awayAt = Date.now(); if (V && !demo) curtain.classList.remove('hide'); return; }
  curtain.classList.add('hide'); if (!V || demo || !awayAt) return;
  const away = (Date.now() - awayAt) / 1000, grace = pickerOpen ? Math.max(300, V.settings.lock) : V.settings.lock; awayAt = 0;
  if (away >= grace) lock(); else if (V.settings.near && away > 120) refreshNear();
});

/* ---------- first run ---------- */
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if (navigator.standalone === true) document.documentElement.classList.add('solo');
const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const sampleBtn = () => btn('Look around with sample cards', startDemo, 'txt');
function installScreen() {
  lockShow(logo(), h('h1', null, 'Put Stash on your Home Screen'), h('p', null, 'Do this before you add any cards. The Home Screen app keeps its own separate storage.'),
    h('ol', { class: 'steps' }, h('li', null, 'Open this page in ', h('b', null, 'Safari'), '.'), h('li', null, 'Tap ', h('b', null, 'Share'), ' ', ic('share'), '. If you don\'t see it, tap ', ic('dots'), ' first.'), h('li', null, 'Tap ', h('b', null, 'Add to Home Screen'), '. Leave ', h('b', null, 'Open as Web App'), ' on.'), h('li', null, 'Open Stash from its new icon.')),
    h('div', { class: 'btns' }, sampleBtn(), btn('Use it in the browser anyway', () => confirmSheet2(), 'txt')));
}
const confirmSheet2 = () => lockShow(logo(), h('h1', null, 'Cards saved here can disappear'), h('p', null, "Safari can clear a website's data if you don't visit for a week. The Home Screen app doesn't have that problem."), h('div', { class: 'btns' }, btn('Go back', installScreen, 'pri'), btn('Continue in the browser', welcome, 'txt')));
function welcome() {
  lockShow(logo(), h('h1', null, 'Every gift card, always on you'), h('p', null, 'Scan them once. Stash keeps the barcodes and balances, and reminds you to use them.'), h('div', { class: 'btns' }, btn('Get started', () => create(), 'pri'), btn('Restore from a backup', () => restoreFlow(put => create(put)), ''), sampleBtn()));
}
function create(then) {
  newPass('Choose a passcode', 'It locks your cards with encryption. Only you can open them.', async (p, kind) => {
    const raw = rnd(32); meta = await setupMeta(p, kind, raw); await DB.put('kv', 'meta', meta); key = await vaultKey(raw); V = freshVault(); await save(); navigator.storage?.persist?.().catch(() => {});
    const go2 = async () => { raw.fill(0); first = true; lockHide(); redraw(); if (then) await then(); }, fin = () => showRecovery(raw, go2);
    if (await canFace()) lockShow(logo(), h('h1', null, 'Unlock with Face ID?'), h('p', null, "Your phone will call this a passkey. It's saved with your Apple passwords and unlocks only Stash."), h('div', { class: 'btns' }, btn('Turn on Face ID', async () => { await addFace(raw); fin(); }, 'pri', 'face'), btn('Not now', fin, 'txt'))); else await fin();
  });
}

/* ---------- sample wallet ---------- */
const demoStores = () => ({ at: Date.now(), lat: 40.7, lon: -73.5, names: [], stores: [{ b: 'Target', lat: 40.7006, lon: -73.5004 }, { b: 'Chipotle', lat: 40.7062, lon: -73.505 }, { b: "Dick's Sporting Goods", lat: 40.712, lon: -73.52 }, { b: 'Starbucks', lat: 40.7035, lon: -73.494 }, { b: 'The Home Depot', lat: 40.735, lon: -73.53 }] });
function startDemo() {
  demo = true; V = freshVault(); const now = Date.now(), ago = d => now - d * DAY, exp = d => ymd(plusDays(today0(), d));
  const mk = (name, bal, start, code, o = {}) => { const b = BRANDS.find(x => x.name === name); return { id: uid(), name, cats: [...b.cats], also: b.also, color: b.color, foil: '', balance: bal, start, number: code[1], pin: '4821', code: { format: code[0], text: code[1] }, expiry: '', notes: '', created: ago(20), lastUsed: 0, tx: [], places: [], used: false, fav: false, alert: false, checkUrl: '', front: null, back: null, checked: ago(4), ...o }; };
  const sp = (d, amt, bal) => ({ id: uid(), t: ago(d), type: 'spend', amt, bal, note: '' });
  V.cards = [
    mk('Target', 4320, 10000, ['Code128', '0410034498012357713'], { fav: true, alert: true, lastUsed: ago(6), tx: [sp(6, 2180, 4320), sp(33, 3500, 6500)], created: ago(80) }),
    mk('Starbucks', 1865, 2500, ['PDF417', '6012880045127731'], { lastUsed: ago(2), tx: [sp(2, 635, 1865)] }),
    mk('Golf Galaxy', 7500, 7500, ['Code128', '6006491099872341255'], { created: ago(71), notes: 'Birthday' }),
    mk('Chipotle', 2500, 2500, ['QRCode', 'CMG-7741-0093-2218'], { expiry: exp(12), number: '7741009322180064' }),
    mk('The Home Depot', 5000, 5000, ['Code128', '9815552200431187650'], { created: ago(9) }),
    mk('Best Buy', 312, 5000, ['Code128', '6110400099125563'], { lastUsed: ago(38), created: ago(140), tx: [sp(38, 1188, 312), sp(95, 3500, 1500)] }),
    mk('AMC Theatres', 3000, 3000, ['Code128', '7050103344900127'], { expiry: exp(210) }),
    mk('Visa Gift Card', 5000, 5000, ['Code128', '4000001234567899'], { code: null, expiry: exp(900), created: ago(15) })
  ];
  lockHide(); first = true; redraw(); sharpenLogos();
}

/* ---------- start ---------- */
(async () => {
  if (DEMO_ONLY) return startDemo();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  try { localStorage.removeItem('stash-scene'); } catch { /* nothing to tidy */ }
  if (!window.isSecureContext || !crypto.subtle) return lockShow(logo(), h('h1', null, 'Open Stash over https'), h('p', null, 'Encryption and the camera only work on a secure address, like your GitHub Pages link.'));
  try { meta = await DB.get('kv', 'meta'); } catch { return lockShow(logo(), h('h1', null, "Stash can't save on this browser"), h('p', null, 'Turn off Private Browsing, or open it from your Home Screen.')); }
  if (meta) unlockScreen(true); else if (isIOS && !installed) installScreen(); else welcome();
  const warm = () => flying || layers.length ? setTimeout(warm, 1500) : zxing().catch(() => {}); setTimeout(warm, 4000);
})();
