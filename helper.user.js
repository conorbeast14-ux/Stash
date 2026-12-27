// ==UserScript==
// @name         Stash Autofill
// @description  Types your gift card details into the store's balance page, then hands the balance back to Stash. Only works when you start a check from Stash.
// @version      1.0.0
// @match        https://*/*
// @grant        GM.setValue
// @grant        GM.getValue
// @grant        GM.deleteValue
// @grant        GM.setClipboard
// @run-at       document-end
// @updateURL    https://conorbeast14-ux.github.io/Stash/helper.user.js
// @downloadURL  https://conorbeast14-ux.github.io/Stash/helper.user.js
// ==/UserScript==
(async () => {
  'use strict';
  const HOME = 'https://conorbeast14-ux.github.io/Stash/check.html', LIFE = 10 * 60e3, top_ = window === window.top;
  const unb = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const read = async k => { try { const v = await GM.getValue(k, null); return typeof v === 'string' ? JSON.parse(v) : v; } catch { return null; } };
  const write = (k, v) => GM.setValue(k, JSON.stringify(v));

  /* ---- the hand-off page: takes one locked card from Stash and goes to the store ---- */
  if (top_ && location.origin + location.pathname === HOME) {
    const root = document.documentElement, q = new URLSearchParams(location.hash.slice(1)), clean = () => history.replaceState(null, '', location.pathname);
    if (q.get('k')) { await write('pair', q.get('k')); clean(); root.dataset.stash = (await read('pair')) ? 'paired' : 'error'; return; }
    if (q.get('d')) {
      const pair = await read('pair'); if (!pair) { root.dataset.stash = 'unpaired'; return; }
      try {
        const raw = unb(q.get('d')), key = await crypto.subtle.importKey('raw', unb(pair), 'AES-GCM', false, ['decrypt']);
        const job = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, key, raw.slice(12)))), u = new URL(job.url);
        if (u.protocol !== 'https:' || Math.abs(Date.now() - job.t) > LIFE) throw new Error('old');
        job.until = Date.now() + LIFE; await write('job', job); clean(); root.dataset.stash = 'go'; location.replace(u.href);
      } catch (e) { clean(); root.dataset.stash = e.message === 'old' ? 'old' : 'unpaired'; }
    }
    return;
  }

  /* ---- on any other page: do nothing unless Stash just started a check for this store ---- */
  const job = await read('job'); if (!job) return;
  if (job.until < Date.now()) { await GM.deleteValue('job'); return; }
  const base = x => x.split('.').slice(-2).join('.'), MAKERS = ['storedvalue.com', 'wgiftcard.com', 'sgiftcard.com', 'cashstar.com', 'gift.solutions', 'mycardwallet.com', 'giftcardmall.com', 'giftcards.com', 'givex.com', 'paytronix.com', 'valutec.net', 'vanillagift.com', 'mastercardgiftcard.com', 'amexgiftcard.com', 'myprepaidcenter.com', 'prepaidgiftbalance.com', 'buyatab.com'];
  const okHost = host => base(host) === base(new URL(job.url).hostname) || MAKERS.includes(base(host)); if (!okHost(location.hostname)) return;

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
  let form = null, state = { st: 'look', got: [], lack: [] }, tries = 0, said = '';
  function fill(force) {
    const F = findForm(); if (!F) return false; const fresh = !form || form.number !== F.number; form = F; const got = [], lack = [];
    for (const [r, e] of Object.entries(F)) { if (!valueFor(r, e)) { lack.push(r); continue; } if (e.tagName !== 'SELECT' && same(e.value, valueFor(r, e)) && !force) { got.push(r); continue; } if (touched.has(e) && !force) { got.push(r); continue; } (type(e, r) ? got : lack).push(r); }
    if (fresh || force) { try { F.number.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch { /* fine */ } if (!job.filled) { job.filled = 1; job.base = amounts(); write('job', job); } }
    if (state.st !== 'found') tell({ st: 'filled', got, lack }); return true;
  }

  /* ---- spotting the balance once the store shows it ---- */
  function amounts() {
    const t = (document.body?.innerText || '').replace(/[ \t\u00a0]+/g, ' '), out = [], M = '\\$ ?(\\d{1,3}(?:,\\d{3})+|\\d{1,5})(?:\\.(\\d{2}))?(?!\\d)';
    for (const re of [new RegExp(`(?:balance|remaining|available)\\b[^$\\n]{0,60}(?:\\n[^$\\n]{0,50}){0,3}?${M}`, 'gi'), new RegExp(`${M}[^$\\n]{0,12}\\n?[^$\\n]{0,24}(?:remaining|available|balance|left)\\b`, 'gi')]) for (const m of t.matchAll(re)) { if (/minimum|at least|or more|up to|orders? (of|over)|spend|purchase of|save/i.test(m[0])) continue; const v = +m[1].replace(/,/g, '') * 100 + +(m[2] || 0); if (v <= 200000) out.push(v); }
    return [...new Set(out)];
  }
  function lookForBalance() { if (!job.filled) return; const v = amounts().find(a => !(job.base || []).includes(a)); if (v != null && !(state.st === 'found' && state.v === v)) tell({ st: 'found', v }); }

  /* ---- telling you what's going on, in one small panel on the main page ---- */
  function tell(s) { state = s; const k = JSON.stringify(s); if (k === said) return; said = k; if (top_) draw(s); else window.top.postMessage({ stash: 1, s }, '*'); }
  if (top_) addEventListener('message', e => { if (!e.data?.stash || !e.data.s || e.source === window) return; try { if (!okHost(new URL(e.origin).hostname)) return; } catch { return; } const { st, v, got, lack } = e.data.s; if (st === 'filled') draw({ st, got: [].concat(got || []).map(String), lack: [].concat(lack || []).map(String), from: e.source }); if (st === 'found' && Number.isFinite(v)) draw({ st, v, from: e.source }); });
  else addEventListener('message', e => { if (e.source === window.top && e.data?.stashAgain) fill(true); });
  let shadow, card;
  const el = (tag, cls, text, on) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; if (on) n.addEventListener('click', on); return n; };
  const dollars = v => '$' + (v / 100).toFixed(2), NAMES = { number: 'number', pin: 'PIN', month: 'month', year: 'year', exp: 'date' };
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
  async function put(t, b, done) { try { await GM.setClipboard(t, 'text/plain'); } catch { try { await navigator.clipboard.writeText(t); } catch { b.textContent = "Couldn't copy"; return; } } b.textContent = done; }
  function draw(s) {
    if (!shadow) { const host = el('div'); host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;left:0;right:0;bottom:0;pointer-events:none'; shadow = host.attachShadow({ mode: 'closed' });
      const css = el('style', '', `.c{pointer-events:auto;box-sizing:border-box;margin:0 auto calc(12px + env(safe-area-inset-bottom));width:calc(100% - 24px);max-width:440px;color:#f5f3ef;font:16px/1.4 -apple-system,system-ui,sans-serif;background:linear-gradient(155deg,#ffffff2b,#ffffff10 42%,#ffffff1a),#141416e6;-webkit-backdrop-filter:blur(18px) saturate(1.7);backdrop-filter:blur(18px) saturate(1.7);border-radius:28px;padding:15px 16px 16px;box-shadow:inset 0 1px .5px #ffffff66,inset 0 -1px .5px #ffffff26,0 12px 40px #0009;animation:up .42s cubic-bezier(.3,1.2,.4,1)}@keyframes up{from{transform:translate3d(0,120%,0)}}.t{display:flex;align-items:center;gap:10px;font-weight:650}.t b{flex:1;font-weight:650}.x{width:36px;height:36px;border-radius:50%;border:0;background:#ffffff1f;color:#fff;font:20px/1 system-ui}p{margin:4px 0 0;color:#cfccc6;font-size:15px}.v{font-size:36px;font-weight:700;letter-spacing:-.02em;line-height:1.15;margin-top:2px}.r{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}button{font:600 15px/1 -apple-system,system-ui;color:#fff;border:0;border-radius:22px;min-height:44px;padding:0 15px;background:#ffffff1f}.p{flex:1 0 100%;min-height:50px;border-radius:25px;font-size:16px;background:linear-gradient(#fff,#e6e3dc);color:#000}@media (prefers-reduced-motion:reduce){.c{animation:none}}`); card = el('div', 'c'); shadow.append(css, card); document.documentElement.append(host); }
    const head = (t) => { const d = el('div', 't'); d.append(el('b', '', t), Object.assign(el('button', 'x', '×', async () => { await GM.deleteValue('job'); clearInterval(tick); card.remove(); }), { ariaLabel: 'Stop' })); return d; }, row = el('div', 'r');
    const chips = () => { for (const [r, v] of [['Number', job.n], ['PIN', job.p], ['Month', mm], ['Year', yy]]) if (v) { const b = el('button', '', r, () => { put(v, b, r + ' copied'); setTimeout(() => b.textContent = r, 1600); }); row.append(b); } };
    if (s.st === 'found') { const b = el('button', 'p', 'Copy it for Stash', async () => { await put(`stash-balance:${job.id}:${s.v}`, b, 'Copied. Go back to Stash'); await GM.deleteValue('job'); }); row.append(b); card.replaceChildren(head(`${job.name} balance`), el('div', 'v', dollars(s.v)), el('p', '', 'Check that this matches the page.'), row); }
    else if (s.st === 'filled') { const again = el('button', '', 'Fill again', () => s.from ? s.from.postMessage({ stashAgain: 1 }, '*') : fill(true)); const no = s.lack.filter(r => !valueFor(r, {})); chips(); row.append(again); card.replaceChildren(head(s.got.length ? `Filled in the ${list(s.got.map(r => NAMES[r]))}` : 'Found the form'), el('p', '', no.length ? `Stash doesn't have a ${list(no.map(r => NAMES[r]))} for this card. Type it in, then check the balance.` : 'Do the "not a robot" step if there is one, then check the balance. I\'ll pick up the amount.'), row); }
    else { chips(); card.replaceChildren(head(`Checking your ${job.name} card`), el('p', '', s.late ? "I can't see the boxes yet. If there's a Check Balance button, tap it and I'll fill them in. You can also tap to copy." : 'Looking for the boxes to fill in…'), row); }
  }

  if (top_) draw(state);
  const tick = setInterval(() => { if (job.until < Date.now()) { clearInterval(tick); GM.deleteValue('job'); return; } tries++; lookForBalance(); if (state.st !== 'found') { const more = tries < 40 && form && tries % 2 === 0 && Object.keys(findForm() || {}).length > Object.keys(form).length; /* some pages turn the next box on after the first one */ const missing = more || !form || !form.number.isConnected || (tries < 14 && Object.entries(form).some(([r, e]) => e.tagName !== 'SELECT' && !e.value && valueFor(r, e) && !touched.has(e))); if (missing && !fill() && top_ && tries === 16 && state.st === 'look') tell({ st: 'look', late: 1 }); } }, 600);
  if (!(job.filled && amounts().some(a => !(job.base || []).includes(a)))) fill(); lookForBalance();
})();
