/* The working part of autofill. It runs in Safari through the Stash Autofill helper, only while a check you started is going. */
(async () => {
  'use strict';
  const LIFE = 10 * 60e3, top_ = window === window.top;
  const unb = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const read = async k => { try { const v = await GM.getValue(k, null); return typeof v === 'string' ? JSON.parse(v) : v; } catch { return null; } };
  const write = (k, v) => GM.setValue(k, JSON.stringify(v));

  const enc = t => new TextEncoder().encode(t), b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), join = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
  /* Locks a letter so only your Stash can read it. Always the same length, so its size says nothing either. */
  const shut = async o => { const iv = crypto.getRandomValues(new Uint8Array(12)), key = await crypto.subtle.importKey('raw', unb(await read('pair')), 'AES-GCM', false, ['encrypt']); return b64(join(iv, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc(JSON.stringify({ ...o, t: Date.now() }).padEnd(420)))))); };

  /* ---- the hand-off page: takes one locked card from Stash and goes to the store ---- */
  if (top_ && location.origin + location.pathname === HOME) {
    const root = document.documentElement, q = new URLSearchParams(location.hash.slice(1)), clean = () => history.replaceState(null, '', location.pathname);
    if (q.get('k')) { await write('pair', q.get('k')); const good = (await read('pair')) === q.get('k'), b = q.get('b'); clean(); root.dataset.stash = good ? 'paired' : 'error'; if (good && b) Post.drop(b, await shut({ ok: 3, b })); return; }
    if (q.get('c')) {
      const pair = await read('pair'); if (!pair) { root.dataset.stash = 'unpaired'; return; }
      try {
        const raw = unb(q.get('c')), key = await crypto.subtle.importKey('raw', unb(pair), 'AES-GCM', false, ['decrypt']);
        const job = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, key, raw.slice(12)))), u = new URL(job.url);
        if (u.protocol !== 'https:' || Math.abs(Date.now() - job.t) > LIFE) throw new Error('old');
        job.until = Date.now() + LIFE; await write('job', job); clean(); root.dataset.to = u.href; root.dataset.stash = 'go'; /* the page itself makes the jump, see hop() in check.html */
      } catch (e) { clean(); root.dataset.stash = e.message === 'old' ? 'old' : 'unpaired'; }
    }
    /* a phone call to a balance line, made from here only when the call service won't talk to the app directly */
    if (q.get('v')) {
      const pair = await read('pair'); if (!pair) { root.dataset.stash = 'unpaired'; return; }
      try {
        const raw = unb(q.get('v')), key = await crypto.subtle.importKey('raw', unb(pair), 'AES-GCM', false, ['decrypt']), j = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, key, raw.slice(12))));
        if (Math.abs(Date.now() - j.t) > LIFE) throw new Error('old'); clean(); const show = o => root.dataset.call = JSON.stringify(o); show({ st: 'dial', name: j.name }); root.dataset.stash = 'call';
        const http = (method, url, headers, data) => new Promise((ok, no) => { const o = { method, url, headers, data, timeout: 20000, user: '', password: '', overrideMimeType: '', responseType: 'text', onload: x => ok({ s: x.status, t: x.responseText ?? x.response }), onerror: () => no(new Error('net')), ontimeout: () => no(new Error('net')) }; const g = GM.xmlHttpRequest(o); g?.then?.(x => ok({ s: x.status, t: x.responseText ?? x.response }), no); });
        const stop = { on: false }; root.addEventListener('stash-stop', () => stop.on = true); const out = await Caller.run(j, http, st => show({ st, name: j.name }), stop);
        if (out.v == null) return show({ st: 'no', why: out.why, name: j.name }); show({ st: 'got', v: out.v, name: j.name }); show({ st: await Post.drop(j.box, await shut({ id: j.id, v: out.v, b: j.box, c: 1 })) ? 'sent' : 'unsent', v: out.v, name: j.name });
      } catch (e) { clean(); root.dataset.stash = e.message === 'old' ? 'old' : 'unpaired'; }
    }
    return;
  }

  /* ---- on any other page: do nothing unless Stash just started a check for this store ---- */
  const job = await read('job'); if (!job) return;
  if (job.until < Date.now()) { await GM.deleteValue('job'); return; }
  const base = x => x.split('.').slice(-2).join('.'), MAKERS = ['storedvalue.com', 'wgiftcard.com', 'sgiftcard.com', 'cashstar.com', 'gift.solutions', 'mycardwallet.com', 'giftcardmall.com', 'giftcards.com', 'givex.com', 'paytronix.com', 'valutec.net', 'vanillagift.com', 'mastercardgiftcard.com', 'amexgiftcard.com', 'myprepaidcenter.com', 'prepaidgiftbalance.com', 'buyatab.com', 'giftcardorder.net', 'jigsawbusinesssolutions.com'];
  const okHost = host => (job.hosts || [base(new URL(job.url).hostname)]).includes(base(host)) || MAKERS.includes(base(host)); if (!okHost(location.hostname)) return;

  /* ---- working out which box is which ---- */
  const near = e => { /* the words closest in front of a box, for pages that don't label theirs */
    for (let q = e.parentElement, i = 0; q && i < 4 && q.querySelectorAll('input:not([type=hidden]),select').length === 1; q = q.parentElement, i++) { const t = (q.textContent || '').trim(); if (t && t.length < 60 && !q.querySelector('select')) return t; } /* words that share a wrapper with only this box, before or after it */
    let n = e; for (let up = 0; up < 4 && n; up++, n = n.parentElement) for (let p = n.previousSibling, c = 0; p && c < 3; p = p.previousSibling, c++) { const t = (p.textContent || '').trim(); if (t && t.length < 80) return t; if (t) return ''; } return ''; };
  const words = e => { const by = (e.getAttribute('aria-labelledby') || '').split(/\s+/).map(i => i && document.getElementById(i)?.textContent || '').join(' '), own = [e.name, e.id, e.placeholder, e.getAttribute('aria-label'), by, [...(e.labels || [])].map(l => l.textContent).join(' ')].filter(Boolean).join(' '); return (own.length > 3 && !/^[\w-]*(input|field|cdr|text)[\w-]*$/i.test(own.trim()) ? own : own + ' ' + near(e)).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-:.*]+/g, ' ').toLowerCase(); };
  const role = e => {
    const t = words(e); if (/search|e ?mail|zip|postal|phone|mobile|coupon|kohls? cash|promo|captcha|quantity|first name|last name|user ?name|password(?! )|address|text shown|city/.test(t) && !/gift|card (no|num)|pin\b/.test(t.replace(/search/g, ''))) return ''; if (/coupon|kohls? cash|promo|captcha|text shown/.test(t)) return '';
    if (/exp\w*.{0,12}(month|\bmm\b)|\bmonth\b|^\W*mm\W*$|\bmm\b(?!\s*\/)/.test(t) && !/mm\s*\/\s*yy/.test(t)) return 'month'; if (/exp\w*.{0,12}year|\byear\b|\byy(yy)?\b/.test(t) && !/mm\s*\/\s*yy/.test(t)) return 'year';
    if (/mm\s*\/\s*yy|expir|\bexp\b|valid thru/.test(t)) return 'exp';
    if (/\bpin\b|\bpin ?(number|code|no)|access ?(number|code|pin|no)|security ?(code|number)|\bcsc\b|\bcvv ?2?\b|\bcvc ?2?\b|\bcid\b|\bean\b|card ?pin|verification (code|number|value)|scratch/.test(t)) return 'pin';
    if (/\b(gift ?card|card|gc|account|acct|certificate|arch card|e ?gift)\b.{0,24}\b(number|num|no|nbr|#)|\bcard ?no\b|cardnumber|card number|giftcardnumber|\bpan\b|gift ?card\b|account number|^\W*(card )?number\W*$|\bnumber number\b/.test(t)) return 'number'; return '';
  };
  const boxes = r => { const out = [...r.querySelectorAll('input,select')]; for (const e of r.querySelectorAll('*')) if (e.shadowRoot) out.push(...boxes(e.shadowRoot)); return out; };
  const seen = e => e.type !== 'hidden' && !e.disabled && !e.readOnly && !/^(checkbox|radio|submit|button|image|file|search|email|range|color)$/.test(e.type) && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  function findForm() {
    const all = boxes(document).filter(seen).map(e => ({ e, r: role(e) })).filter(x => x.r), nums = all.filter(x => x.r === 'number'); if (!nums.length) return null;
    /* with several forms on a page, take the card number box that has the most of the other boxes close by */
    const count = a => { let p = a.e, best = 0; for (let i = 0; i < 9 && p; i++, p = p.parentElement) best = Math.max(best, new Set(all.filter(x => p.contains(x.e)).map(x => x.r)).size - i * .1); return best; }; nums.sort((a, b) => count(b) - count(a)); const num = nums[0].e, F = { number: num };
    for (const r of ['pin', 'month', 'year', 'exp']) { const c = all.filter(x => x.r === r); if (c.length) F[r] = c.sort((a, b) => Math.abs(place(a.e) - place(num)) - Math.abs(place(b.e) - place(num)))[0].e; } return F;
  }
  const place = e => { const b = e.getBoundingClientRect(); return b.top + b.left / 50; };

  /* ---- finding the way ----
     Stores move their balance page around, and some links only reach a general gift card page. When there is no form here, look for the link that leads
     to it and follow it, up to three steps, always inside this store or its card company. The moment you touch the page yourself, it only suggests. */
  /* only plain addresses are worth keeping; ones with extra codes in them are often good for a single visit */
  const formAt = () => { if (!top_ || [...new URLSearchParams(location.search).keys()].some(k => !/^(utm_|icid|cid$|lang|locale|gclid|srsltid|ref$|source$)/i.test(k))) return ''; const u = new URL(job.url), here = location.origin + location.pathname + (/^#\/?[\w/-]{3,60}$/.test(location.hash) && /balance|gift/i.test(location.hash) ? location.hash : ''); return here === u.origin + u.pathname + u.hash || here === u.origin + u.pathname || location.pathname.length < 2 && !MAKERS.includes(base(location.hostname)) || here.length > 200 ? '' : here; };
  const BAL = /(check|view|see|look ?up|find|get|know).{0,24}balance|balance.{0,14}(check|inquiry|look ?up)|(gift ?)?card balance/i, BUY = /\b(buy|shop|send|purchase|add to|redeem|reload|bulk|corporate|business|terms|faqs?|help|support|careers?|credit card|rewards|sign ?(in|out|up)|log ?in|track|points|bank|cash back)\b/i;
  function wayThere() {
    const been = job.been || [], onGift = /gift/i.test(location.pathname), out = [];
    for (const e of document.querySelectorAll('a[href],button,[role=button],summary,[role=tab]')) {
      const t = (e.innerText || e.textContent || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim(); if (t.length > 70) continue; let href = '', path = '';
      if (e.tagName === 'A') { try { const u = new URL(e.href); if (/^https?:$/.test(u.protocol)) { if (!okHost(u.hostname)) continue; href = u.href.replace(/^http:/, 'https:'); path = decodeURIComponent(u.pathname + u.hash); } } catch { continue; } }
      const seenIt = e.getClientRects().length > 0; if (!href && !seenIt) continue; const go = href && href.split('#')[0] !== location.href.split('#')[0]; if (go && been.includes(href.split('#')[0])) continue; if (!go && (been.includes('#' + t) || e.tagName === 'A' && !e.hash && href && !e.getAttribute('role'))) continue;
      let s = 0; if (BAL.test(t)) s += 10; if (/balance/i.test(path) && !/balance.?(bike|board)|new.?balance|\/products?\//i.test(path)) s += 8; if (/newbalance|new balance/i.test(t + location.hostname) && s < 10) s = 0;
      if (s < 8 && go && !onGift) { if (/^(e-?)?gift ?cards?( (&|and) .{3,20})?$/i.test(t)) s += 5; else if (/gift[-_]?cards?\/?$/i.test(path)) s += 3; } if (s < 10 && BUY.test(t)) s -= 6; if (seenIt) s += .5; if (s >= 3) out.push({ e, href: go ? href : '', s, t });
    }
    return out.sort((a, b) => b.s - a.s)[0];
  }
  let handsOn = false; for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, e => { if (e.isTrusted && !e.composedPath().includes(host)) handsOn = true; }, true);
  /* every page and frame shares one job, so change only the parts that are yours */
  const keepOnly = async part => { Object.assign(job, part); const now = await GM.getValue('job', null); if (now) await write('job', { ...(typeof now === 'string' ? JSON.parse(now) : now), ...part }); };
  async function follow(w) { job.been = [...(job.been || []), location.href.split('#')[0], w.href ? w.href.split('#')[0] : '#' + w.t].slice(-12); await keepOnly({ been: job.been, hops: (job.hops || 0) + 1 }); if (!w.href) return w.e.click(); new URL(w.href).hostname === location.hostname ? location.assign(w.href) : location.assign(`${HOME}#g=1&u=${encodeURIComponent(w.href)}`); /* to another address through the Stash page, so no app grabs it */ }
  /* the store's own site, searched for its balance page, opening the best match right away */
  const seek = () => { location.href = `${HOME}#g=1&u=${encodeURIComponent('https://duckduckgo.com/?q=' + encodeURIComponent(`${(job.sought = (job.sought || 0) + 1) > 1 ? '' : '\\'}site:${(job.hosts || []).at(-1) || base(new URL(job.url).hostname)} check gift card balance`))}`; };
  function guide(n) {
    if (!top_ || handsOn || framed || job.filled || (job.hops || 0) >= 3 || form) return; const here = new URL(job.url).pathname === location.pathname && /balance/i.test(location.pathname); if (here && n < 13) return; /* already the right page, just slow */
    if (n < 13 && [...document.querySelectorAll('iframe[src]')].some(x => { try { return okHost(new URL(x.src).hostname) && x.offsetHeight > 120; } catch { return false; } })) return; /* the form may be loading inside a frame */
    const w = wayThere(); if (w && (w.s >= 8 || n >= 8)) follow(w);
  }

  /* ---- typing it in ---- */
  const mm = job.m || '', yy = job.y || '';
  const valueFor = (r, e) => r === 'number' ? job.n : r === 'pin' ? job.p : r === 'month' ? mm : r === 'year' ? (e.maxLength === 4 || /yyyy/i.test(e.placeholder || '') ? '20' + yy : yy) : mm && yy ? (/yyyy/i.test(e.placeholder || '') ? `${mm}/20${yy}` : `${mm}/${yy}`) : '';
  function type(e, r) {
    let v = valueFor(r, e); if (!v) return false;
    if (e.tagName === 'SELECT') { const want = r === 'month' ? [+mm] : [+yy, 2000 + +yy], names = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], o = [...e.options].find(o => want.includes(parseInt(o.value, 10)) || want.includes(parseInt(o.text, 10))) || (r === 'month' && [...e.options].find(o => o.text.trim().toLowerCase().startsWith(names[+mm - 1]))); if (!o) return false; e.value = o.value; }
    else { if (e.maxLength > 0 && v.length > e.maxLength) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v); }
    e.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: v })); e.dispatchEvent(new Event('change', { bubbles: true })); e.dispatchEvent(new FocusEvent('blur')); e.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); return true;
  }
  const same = (a, b) => (a || '').replace(/\W/g, '') === (b || '').replace(/\W/g, ''), touched = new WeakSet(); addEventListener('keydown', e => e.isTrusted && touched.add(e.target), true);
  let framed = false; /* the form is inside a frame, which has told us it filled itself in */
  let form = null, state = { st: 'look', got: [], lack: [] }, tries = 0, said = '';
  function fill(force) {
    const F = findForm(); if (!F) return false; const fresh = !form || form.number !== F.number; form = F; const got = [], lack = [];
    for (const [r, e] of Object.entries(F)) { if (!valueFor(r, e)) { lack.push(r); continue; } if (e.tagName !== 'SELECT' && same(e.value, valueFor(r, e)) && !force) { got.push(r); continue; } if (touched.has(e) && !force) { got.push(r); continue; } (type(e, r) ? got : lack).push(r); }
    if (fresh || force) { try { F.number.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch { /* fine */ } if (!job.filled) { keepOnly({ filled: 1, form: formAt(), base: amounts(), all: every() }); } }
    if (state.st !== 'found' && state.st !== 'pick') tell({ st: 'filled', got, lack }); return true;
  }

  /* ---- spotting the balance once the store shows it ---- */
  function amounts() {
    const t = (document.body?.innerText || '').replace(/[ \t\u00a0]+/g, ' '), out = [], M = '\\$ ?(\\d{1,3}(?:,\\d{3})+|\\d{1,5})(?:\\.(\\d{2}))?(?!\\d)';
    for (const re of [new RegExp(`(?:balance|remaining|available)\\b[^$\\n]{0,60}(?:\\n[^$\\n]{0,50}){0,3}?${M}`, 'gi'), new RegExp(`${M}[^$\\n]{0,12}\\n?[^$\\n]{0,24}(?:remaining|available|balance|left)\\b`, 'gi')]) for (const m of t.matchAll(re)) { if (/minimum|at least|or more|up to|orders? (of|over)|spend|purchase of|save/i.test(m[0])) continue; const v = +m[1].replace(/,/g, '') * 100 + +(m[2] || 0); if (v <= 200000) out.push(v); }
    return [...new Set(out)];
  }
  let maybe = null; /* the same amount has to show up twice in a row, so a number still counting up isn't taken */
  function lookForBalance() { if (!job.filled) return; if (job.mine != null || state.st === 'pick') return; const v = amounts().find(a => !(job.base || []).includes(a)); if (v == null) { maybe = null; return; } if (maybe !== v) { maybe = v; return; } if (!(state.st === 'found' && state.v === v)) { tell({ st: 'found', v }); } }

  /* ---- sending the answer home ---- */
  /* Two ways at once. The mailbox (post.js) is what counts: the balance is waiting when you go back to Stash. The banner is a bonus:
     it goes through Apple, and it's the only thing iPhone lets reopen a Home Screen app. Both are locked so only your Stash can read them. */
  const hkdf = async (salt, ikm, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
  async function lockFor(p, text) {
    const theirs = unb(p.p), auth = unb(p.a), mine = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), pub = new Uint8Array(await crypto.subtle.exportKey('raw', mine.publicKey)), salt = crypto.getRandomValues(new Uint8Array(16));
    const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, mine.privateKey, 256)), ikm = await hkdf(auth, shared, join(enc('WebPush: info\0'), theirs, pub), 32);
    const key = await crypto.subtle.importKey('raw', await hkdf(salt, ikm, enc('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']), iv = await hkdf(salt, ikm, enc('Content-Encoding: nonce\0'), 12);
    return join(salt, new Uint8Array([0, 0, 16, 0, 65]), pub, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(enc(text), new Uint8Array([2])))));
  }
  let rung = '';
  async function ring(v) {
    const p = job.push; if (!p) return false;
    try {
      const part = o => b64(enc(JSON.stringify(o))), head = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(p.e).origin, exp: Math.floor(Date.now() / 1000) + 3600, sub: HOME }), key = await crypto.subtle.importKey('jwk', p.k, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
      const jwt = head + '.' + b64(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc(head)))), data = await lockFor(p, JSON.stringify({ id: job.id, name: job.name, v, b: job.box }));
      const res = await new Promise((ok, no) => { const o = { method: 'POST', url: p.e, data, timeout: 12000, user: '', password: '', overrideMimeType: '', responseType: 'text', /* left out, Userscripts signs in as "undefined" */ headers: { Authorization: `vapid t=${jwt}, k=${p.u}`, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '900', Urgency: 'high', Topic: 'stashbalance' }, onload: ok, onerror: no, ontimeout: no }; const q = GM.xmlHttpRequest(o); q?.then?.(ok, no); });
      rung = res?.status || 'no answer'; return res.status >= 200 && res.status < 300;
    } catch (e) { rung ||= String(e?.message || 'blocked').slice(0, 40); return false; }
  }
  function sendHome(v, seen) { /* reports as soon as either one works, and again when both are done */
    const r = { boxed: false, rang: false, left: 2 }, tell_ = (k, p) => p.catch(() => false).then(ok => { r[k] = ok; r.left--; seen({ ...r }); });
    tell_('boxed', job.box ? shut({ id: job.id, v, b: job.box, u: job.form || undefined }).then(x => Post.drop(job.box, x)) : Promise.resolve(false)); tell_('rang', ring(v));
  }
  /* Copies right inside your tap, which is the only moment iPhone allows it, and only says so if it really worked. */
  function copyNow(t) {
    let byApi = Promise.resolve(false); try { byApi = navigator.clipboard.writeText(t).then(() => true, () => false); } catch { /* not allowed on this page */ }
    let did = false; const grab = e => { e.stopImmediatePropagation(); e.preventDefault(); e.clipboardData.setData('text/plain', t); did = true; }, a = document.createElement('textarea'); a.value = t; a.readOnly = true; a.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px'; addEventListener('copy', grab, true); document.body.append(a); a.focus({ preventScroll: true }); a.select(); a.setSelectionRange(0, t.length); let ok = false; try { ok = document.execCommand('copy'); } catch { /* old way not available */ } removeEventListener('copy', grab, true); a.remove(); return ok && did ? Promise.resolve(true) : byApi;
  }

  /* ---- telling you what's going on, in one small panel on the main page ---- */
  function tell(s) { state = s; const k = JSON.stringify(s); if (k === said) return; said = k; if (top_) draw(s); else window.top.postMessage({ stash: 1, s }, '*'); }
  if (top_) addEventListener('message', e => { if (!e.data?.stash || !e.data.s || e.source === window) return; try { if (!okHost(new URL(e.origin).hostname)) return; } catch { return; } const { st, v, got, lack, list } = e.data.s; if (st === 'filled') { framed = true; job.form = formAt(); } if (st === 'pick') draw({ st, list: [].concat(list || []).filter(Number.isFinite), from: e.source }); if (st === 'filled') draw({ st, got: [].concat(got || []).map(String), lack: [].concat(lack || []).map(String), late: !!e.data.s.late, from: e.source }); if (st === 'found' && Number.isFinite(v)) draw({ st, v, from: e.source }); });
  else addEventListener('message', e => { if (e.source === window.top && e.data?.stashAgain) fill(true); if (e.source === window.top && e.data?.stashPick) pick(); });
  let shadow, card;
  const el = (tag, cls, text, on) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; if (on) n.addEventListener('click', on); return n; };
  const dollars = v => '$' + (v / 100).toFixed(2), NAMES = { number: 'number', pin: 'PIN', month: 'month', year: 'year', exp: 'date' };
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
  const put = (t, b, done) => copyNow(t).then(ok => { b.textContent = ok ? done : "Couldn't copy"; return ok; });
  let sent = null; /* the amount already on its way home, so it isn't sent twice */
  const every = () => [...new Set([...(document.body?.innerText || '').matchAll(/\$ ?(\d{1,3}(?:,\d{3})+|\d{1,5})(?:\.(\d{2}))?(?!\d)/g)].map(m => +m[1].replace(/,/g, '') * 100 + +(m[2] || 0)))].filter(v => v <= 200000);
  function pick(s) { if (s?.from) return s.from.postMessage({ stashPick: 1 }, '*'); said = ''; tell({ st: 'pick', list: every().filter(v => v !== s?.v).slice(0, 8) }); }
  /* The box can be shrunk to a small tab, and both can be dragged out of the way. Where you leave it carries over to the next page. */
  let host = null, wrap, pill, pillT, mini = !!job.mini, mine = false, pos = job.pos || { y: 0, py: .62, side: 1 };
  const keep = () => keepOnly({ mini, pos, shown: job.shown });
  const room = () => (window.visualViewport?.height || innerHeight), lift = () => { const max = Math.max(0, room() - card.offsetHeight - 70); pos.y = Math.max(0, Math.min(max, pos.y)); wrap.style.transform = `translate3d(0,${-pos.y}px,0)`; }, dock = () => { pill.style.top = Math.round(Math.max(60, Math.min(room() - 130, pos.py * room()))) + 'px'; pill.style.left = pos.side ? 'auto' : '10px'; pill.style.right = pos.side ? '10px' : 'auto'; pill.style.transform = ''; };
  function shrink(on, byYou) { if (byYou) mine = on; if (mini === on && !byYou) return; mini = on; wrap.classList.toggle('off', on); pill.classList.toggle('off', !on); on ? dock() : lift(); keep(); }
  function slide(el_, start, move, end) {
    let on = 0, x0, y0; el_.addEventListener('pointerdown', e => { if (e.target.closest('button') && el_ !== pill) return; on = 1; x0 = e.clientX; y0 = e.clientY; start(); try { el_.setPointerCapture(e.pointerId); } catch { /* old browser */ } });
    el_.addEventListener('pointermove', e => { if (!on) return; const dx = e.clientX - x0, dy = e.clientY - y0; if (on === 1 && Math.hypot(dx, dy) < 6) return; on = 2; e.preventDefault(); move(dx, dy); });
    const up = e => { const was = on; on = 0; if (was) end(was === 2, e.clientX - x0, e.clientY - y0, e); }; el_.addEventListener('pointerup', up); el_.addEventListener('pointercancel', () => on = 0);
  }
  function build() {
    host = el('div'); host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;inset:0;pointer-events:none'; shadow = host.attachShadow({ mode: 'closed' });
    const css = el('style', '', `.w{position:absolute;left:0;right:0;bottom:0;transition:opacity .22s,visibility .22s}.w.off,.pill.off{opacity:0;visibility:hidden;pointer-events:none}.w.off .c,.w.off button{pointer-events:none}
.c{pointer-events:auto;box-sizing:border-box;margin:0 auto calc(12px + env(safe-area-inset-bottom));width:calc(100% - 24px);max-width:440px;color:#f5f7fc;font:16px/1.4 -apple-system,system-ui,sans-serif;background:linear-gradient(#ffffff0d,#ffffff03),#0f1829f7;-webkit-backdrop-filter:blur(20px) saturate(1.4);backdrop-filter:blur(20px) saturate(1.4);border-radius:22px;padding:0 16px 16px;box-shadow:inset 0 0 0 1px #ffffff1f,inset 0 1px 0 #ffffff2e,0 18px 40px -8px #000000b3;animation:up .42s cubic-bezier(.2,.9,.3,1)}@keyframes up{from{transform:translate3d(0,120%,0)}}
.h{touch-action:none;cursor:grab;margin:0 -16px;padding:9px 16px 0}.h i{display:block;width:36px;height:4px;border-radius:2px;background:#ffffff47;margin:0 auto 5px}.t{display:flex;align-items:center;gap:2px;min-height:44px}.t b{flex:1;font-weight:600;letter-spacing:-.01em}p{margin:2px 0 0;color:#a9b5c9;font-size:15px}.v{font-size:36px;font-weight:600;letter-spacing:-.035em;line-height:1.15;margin-top:2px}.r{display:flex;gap:8px;margin-top:13px;flex-wrap:wrap}.r:empty{display:none}
button{font:500 15px/1 -apple-system,system-ui;color:#f5f7fc;border:0;border-radius:12px;min-height:44px;padding:0 14px;background:#ffffff17;box-shadow:inset 0 0 0 1px #ffffff14;touch-action:manipulation}button:active{background:#ffffff2b}.t button{flex:none;width:44px;height:44px;min-height:0;padding:0;border-radius:50%;background:none;box-shadow:none;display:grid;place-items:center}.t button:last-child{margin-right:-10px}.t svg{width:22px;height:22px;fill:none;stroke:#c3cee0;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.tiny{font-size:13px;opacity:.75;margin-top:10px}.ok .v::after{content:'';display:inline-block;width:26px;height:26px;margin-left:10px;border-radius:50%;vertical-align:4px;background:#4fa86c url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 26 26'%3E%3Cpath d='M7.500 13.500l4 4 7.500-8.500' fill='none' stroke='white' stroke-width='2.800' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");animation:pop .4s cubic-bezier(.3,1.4,.5,1)}@keyframes pop{from{transform:scale(0)}}.p{flex:1 0 100%;min-height:50px;border-radius:14px;font-size:16px;font-weight:600;background:linear-gradient(#fbfcff,#e6ebf5);color:#0a1020}
.pill{position:absolute;pointer-events:auto;touch-action:none;display:flex;align-items:center;gap:8px;min-height:44px;padding:0 14px 0 11px;border-radius:15px;font-weight:600;font-size:15px;background:linear-gradient(#ffffff0f,#ffffff05),#0f1829f7;-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);box-shadow:inset 0 0 0 1px #ffffff24,inset 0 1px 0 #ffffff33,0 10px 26px -6px #000000b3;transition:opacity .22s,visibility .22s}.pill svg{width:20px;height:20px;fill:none;stroke:#bcd4f6;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.pill.ok svg{stroke:#a4e3c6}
@media (prefers-reduced-motion:reduce){.c{animation:none}.ok .v::after{animation:none}}`);
    wrap = el('div', 'w'); card = el('div', 'c'); wrap.append(card); pill = el('button', 'pill'); pill.ariaLabel = 'Open the Stash box'; pillT = el('span', '', 'Stash'); pill.append(svg('M3 10.500a2.500 2.500 0 0 1 2.500-2.500h13a2.500 2.500 0 0 1 2.500 2.500v7a2.500 2.500 0 0 1-2.500 2.500h-13A2.500 2.500 0 0 1 3 17.500zM5 5.200h14M7 2.600h10'), pillT);
    wrap.classList.toggle('off', mini); pill.classList.toggle('off', !mini); shadow.append(css, wrap, pill); document.documentElement.append(host); dock();
    let sx, sy; slide(pill, () => { const b = pill.getBoundingClientRect(); sx = b.left; sy = b.top; }, (dx, dy) => { pill.style.transform = `translate3d(${dx}px,${dy}px,0)`; }, (moved, dx, dy) => { if (!moved) return shrink(false, true); const b = pill.getBoundingClientRect(); pos.side = b.left + b.width / 2 > innerWidth / 2 ? 1 : 0; pos.py = b.top / room(); dock(); keep(); });
    addEventListener('resize', () => mini ? dock() : lift());
    /* it steps aside by itself when you start typing on the page or a "not a robot" puzzle opens */
    addEventListener('focusin', e => { if (e.isTrusted && handsOn && e.target !== host && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && !mini) shrink(true); }, true);
    setInterval(() => { if (!mini && !mine && cur?.st !== 'found' && [...document.querySelectorAll('iframe')].some(x => /bframe|hcaptcha|challenge|arkose|funcaptcha|captcha-delivery/i.test(x.src) && x.getClientRects().length && x.offsetHeight > 220 && getComputedStyle(x).visibility !== 'hidden' && x.getBoundingClientRect().top > -50 && x.getBoundingClientRect().top < innerHeight)) shrink(true); }, 700);
  }
  const svg = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', d); s.append(p); return s; };
  let away = 0; const label = s => { pillT.textContent = s.st === 'found' ? dollars(s.v) : s.st === 'filled' ? 'Filled in' : s.st === 'pick' ? 'Pick one' : 'Stash'; pill.classList.toggle('ok', s.st === 'found'); };
  const end_ = async () => { await GM.deleteValue('job'); clearInterval(tick); host.remove(); };
  let cur = null;
  function draw(s) {
    if (!shadow) build(); cur = s; label(s);
    if (s.st === 'found' && mini && !mine) shrink(false); /* the balance is worth opening for, unless you put the box away yourself */
    clearTimeout(away); if (s.st === 'filled' && !s.late && !mini && !job.shown) away = setTimeout(() => { if (cur?.st === 'filled' && !mini) { job.shown = 1; shrink(true); } }, 5000); /* job done for now, so get out of the way */
    requestAnimationFrame(() => mini || lift());
    const head = t => { const g = el('div', 'h'), d = el('div', 't'), small = el('button', '', null, () => shrink(true, true)), x = el('button', '', null, () => { card.replaceChildren(bare('Stop this check?'), el('p', '', 'Autofill turns off for this page. You can start again from Stash.'), ask); });
      const ask = el('div', 'r'); ask.append(el('button', '', 'Keep going', () => draw(s)), el('button', '', 'Make it small', () => { draw(s); shrink(true, true); }), el('button', '', 'Stop', end_)); small.ariaLabel = 'Make it small'; x.ariaLabel = 'Stop'; small.append(svg('M6 10l6 6 6-6')); x.append(svg('M7 7l10 10M17 7L7 17')); d.append(el('b', '', t), small, x); g.append(el('i'), d); let y0; slide(g, () => y0 = pos.y, (dx, dy) => { pos.y = y0 - dy; lift(); }, (moved, dx, dy) => { if (moved && dy > 90 && y0 < 12) { pos.y = 0; shrink(true, true); } keep(); }); return g; }, bare = t => { const g = head(t); g.querySelectorAll('button').forEach(b => b.remove()); return g; }, row = el('div', 'r');
    const chips = () => { for (const [r, v] of [['Number', job.n], ['PIN', job.p], ['Month', mm], ['Year', yy]]) if (v) { const b = el('button', '', r, () => { put(v, b, r + ' copied'); setTimeout(() => b.textContent = r, 1600); }); row.append(b); } };
    if (s.st === 'found') {
      const note = el('p', '', 'Sending it to Stash…'), wrong = el('button', '', 'Not the right number?', () => pick(s));
      const copy = el('button', '', 'Copy it instead', async () => { note.textContent = await copyNow(`stash-balance:${job.id}:${s.v}`) ? 'Copied. In Stash, tap Paste it.' : `Go back to Stash and type ${dollars(s.v)}.`; });
      const show = r => { if (!r || sent?.v !== s.v || state.st !== 'found') return; const ok = r.boxed || r.rang; if (!ok && r.left) return; card.classList.toggle('ok', ok); note.textContent = r.rang ? 'Sent. Tap the Stash banner, or go back to the app.' : ok ? 'Sent. Go back to Stash and it saves by itself.' : 'This page is blocking the way back. One more tap sends it.';
        row.replaceChildren(...(ok ? [wrong] : [el('button', 'p', 'Send it to Stash', async () => { location.href = `${HOME}#r=${await shut({ id: job.id, v: s.v, b: job.box, u: job.form || undefined })}&b=${job.box}&a=${encodeURIComponent(dollars(s.v))}`; }), copy, wrong])); card.querySelector('.tiny')?.remove(); if (job.id === 'practice' && !r.left) card.append(el('p', 'tiny', `Mailbox ${r.boxed ? 'worked' : 'failed'}. Banner ${job.push ? r.rang ? 'sent' : `failed (${rung})` : 'is off'}.`)); };
      row.append(wrong); const fresh = sent?.v !== s.v; if (fresh) sent = { v: s.v };
      card.classList.remove('ok'); card.replaceChildren(head(`${job.name} balance`), el('div', 'v', dollars(s.v)), note, row); const me = sent; me.show = show; if (fresh) sendHome(s.v, r => { me.r = r; me.show(r); }); else show(me.r);
    }
    else if (s.st === 'pick') card.replaceChildren(head('Which one is your balance?'), el('p', '', s.list.length ? 'Tap it and it goes to Stash.' : "I don't see any other amounts on this page yet."), (row.append(...s.list.map(v => el('button', '', dollars(v), () => { job.mine = v; tell({ st: 'found', v }); }))), row));
    else if (s.st === 'filled') { const again = el('button', '', 'Fill again', () => s.from ? s.from.postMessage({ stashAgain: 1 }, '*') : fill(true)); const no = s.lack.filter(r => !valueFor(r, {})); chips(); row.append(again); if (s.late) row.append(el('button', '', 'I can see my balance', () => pick(s))); card.replaceChildren(head(s.got.length ? `Filled in the ${list(s.got.map(r => NAMES[r]))}` : 'Found the form'), el('p', '', no.length ? `Stash doesn't have a ${list(no.map(r => NAMES[r]))} for this card. Type it in, then check the balance.` : 'Do the "not a robot" step if there is one, then check the balance. I\'ll pick up the amount.'), row); }
    else { const go = s.late && wayThere(); if (go) row.append(el('button', 'p', 'Take me to the balance form', () => follow(go))); if (s.late) row.append(el('button', go ? '' : 'p', 'Search this store for it', seek)); if (s.late) chips(); card.replaceChildren(head(s.late ? 'No balance form here' : `Finding your ${job.name} balance page`), el('p', '', s.late ? 'I can look for the right page, or you can open it yourself and I will fill it in.' : (job.hops || 0) ? 'Almost there. Following the link to the balance form.' : 'Looking for the boxes to fill in.'), row); }
  }

  if (top_) draw(state);
  let calm = 0; /* balance page has changed since filling, and I still haven't spotted it */
  const tick = setInterval(() => { if (job.until < Date.now()) { clearInterval(tick); GM.deleteValue('job'); return; } tries++; lookForBalance(); if (state.st === 'filled' && !state.late && job.all && every().some(v => !job.all.includes(v)) && ++calm > 5) tell({ ...state, late: 1 }); if (state.st !== 'found' && state.st !== 'pick') { const more = tries < 40 && form && tries % 2 === 0 && Object.keys(findForm() || {}).length > Object.keys(form).length; /* some pages turn the next box on after the first one */ const missing = more || !form || !form.number.isConnected || (tries < 14 && Object.entries(form).some(([r, e]) => e.tagName !== 'SELECT' && !e.value && valueFor(r, e) && !touched.has(e))); if (missing && !fill() && top_ && state.st === 'look') { if (tries === 4 || tries === 8 || tries === 13) guide(tries); if (tries === 18 && !framed) tell({ st: 'look', late: 1 }); } } }, 600);
  if (!(job.filled && amounts().some(a => !(job.base || []).includes(a)))) fill(); lookForBalance();
})();
