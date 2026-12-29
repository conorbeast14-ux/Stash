'use strict';
/* Smart scan: turns photos of a card into a finished card.
   1. The barcode reader looks for a barcode.  2. The on-device AI (reader.js) reads the printed text.
   3. The rules below work out which number is which, whose card it is, and the best way to pay with it. */

/* ---------- talking to the reader ---------- */
const AI = {
  w: null, n: 0, wait: new Map(), onprogress: null, idle: 0,
  ask(msg, transfer) {
    clearTimeout(this.idle);
    if (!this.w) {
      this.w = new Worker('reader.js', { type: 'module' });
      this.w.onmessage = e => { const d = e.data; if (d.progress != null) return this.onprogress?.(d.progress); const f = this.wait.get(d.id); this.wait.delete(d.id); f && (d.error ? f.no(new Error(d.error)) : f.ok(d)); if (!this.wait.size) this.idle = setTimeout(() => this.stop(), 90000); };
      this.w.onerror = e => { e.preventDefault?.(); this.stop(new Error('The reader could not start')); };
    }
    return new Promise((ok, no) => { const id = ++this.n; this.wait.set(id, { ok, no }); this.w.postMessage({ id, ...msg }, transfer || []); });
  },
  stop(err) { this.w?.terminate(); this.w = null; for (const f of this.wait.values()) f.no(err || new Error('stopped')); this.wait.clear(); }, /* frees its memory when not in use */
  warm() { return this.ask({}); },
  read(cv) { const im = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height); return this.ask({ image: { data: im.data, width: im.width, height: im.height } }, [im.data.buffer]); }
};

/* ---------- how a card gets used ---------- */
const REDEEM = new Set(['Amazon', 'Steam', 'Netflix', 'Spotify', 'Hulu', 'Xbox', 'PlayStation', 'Nintendo eShop', 'Roblox', 'Google Play', 'Airbnb', 'DoorDash', 'Uber', 'Uber Eats', 'Lyft', 'Instacart', 'Grubhub', 'Etsy', 'eBay', 'StubHub', 'Hotels.com', 'Fandango'].map(n => n.toLowerCase()));
const luhn = s => { let t = 0; [...s].reverse().forEach((c, i) => { let v = +c * (i % 2 ? 2 : 1); t += v > 9 ? v - 9 : v; }); return t % 10 === 0; };
const bankCard = n => /^\d{15,16}$/.test(n || '') && luhn(n) ? (/^4\d{15}$/.test(n) ? 'Visa' : /^(5[1-5]|2[2-7])\d{14}$/.test(n) ? 'Mastercard' : /^3[47]\d{13}$/.test(n) ? 'American Express' : '') : '';
const ROUTES = {
  scan: ['Scan at the register', 'scan', 'Stash has the barcode. Hold up your phone and the cashier scans it.'],
  pay: ['Pay with the card number', 'cards', 'This is a prepaid bank card. Type the number in at online checkout, or add the card to Apple Wallet to tap in stores. Stash keeps the number and tracks the balance.'],
  redeem: ['Redeem the code online', 'link', 'This store loads the money onto your account. Copy the code into their app or website.'],
  number: ['Read the number to the cashier', 'keyb', 'There is no barcode to pay with on this card. Checkout shows the number big and clear so the cashier can type it in.'],
  app: ['Pay in their app', 'phone', "This store wants the plastic card in your hand, or its own app. Add the number and PIN to the app once, then order ahead and pick it up."],
  photo: ['Show the photo', 'photo', 'Stash kept your photos. Add the number so checkout can show it.']
};
/* Stores whose registers only take the real card or their own app, so a barcode made from the number can't work there. */
const INAPP = { subway: 'https://www.subway.com/' };
const routeOf = c => c.code && !RETAIL.has(c.code.format) ? 'scan' : bankCard(c.number) || (c.cats?.includes('anywhere') && c.number) ? 'pay' : c.number && REDEEM.has((c.name || '').toLowerCase()) ? 'redeem' : c.number && INAPP[norm(c.name || '')] ? 'app' : c.number ? 'number' : 'photo';

/* ---------- making sense of the text ---------- */
const PHONE = /(?:\+?1[\s.\-]?)?\(?(?:8(?:00|33|44|55|66|77|88)|[2-9]\d{2})\)?[\s.\-]\d{3}[\s.\-]\d{4}(?!\d)|(?:^|\D)1?8(?:00|33|44|55|66|77|88)\d{7}(?!\d)/;
const NUM_LABEL = /(?:gift\s*card|e-?gift|card|certificate|cert|account|acct|voucher)\.?\s*(?:(?:number|num|nbr|no)(?![a-z])\.?|#)|(?:^|[^a-z])card\s*:|(?:^|[^a-z])(?:number|no\.|#)\s*:/i, NUM_LABELS = new RegExp(NUM_LABEL.source, 'gi');
/* Numbers that are printed on the card but never pay for anything. */
const NOT_NUM = /(?:^|[^a-z])(?:serial|ser|s\/n|sn|upc|sku|item|lot|batch|ref(?:erence)?|control|activation|order|trace|model|proxy|store)\.?\s*(?:number|num|nbr|no|code|id)?\.?\s*#?\s*[:.]?\s*$/i;
const TOLL = /(^|[^\d\s.\-(])([\s.\-]*)((?:1[\s.\-]?)?\(?8(?:00|33|44|55|66|77|88)\)?[\s.\-]{1,2}\d{3}[\s.\-]\d{4})/g;
/* Cards sold on a rack at another store carry a long barcode that the other store scans to sell and switch on the card.
   It holds the product code plus a tracking number. It is not the card number, and the store the card is for can't take it as payment.
   076750 and 799366 are the two big companies that supply those racks. */
const shelfCode = (t, number, words = '') => /^\d{20,}$/.test(t || '') && ((t.length >= 22 && /^(?:0?76750|799366)/.test(t)) || (t.length >= 24 && (number ? !t.includes(number) : /sold by .{0,12}(?:party|retailer)|3\w{0,2}\s*party\s*retailer/i.test(words))));
const isLink = c => c.format === 'QRCode' && /^(?:https?:|www\.)/i.test(c.text);
/* Same number, allowing for a digit the camera misread. */
const nearly = (a, b) => a === b || (a.length === b.length && a.length > 11 && [...a].filter((x, i) => x !== b[i]).length <= 2);
/* Stores print the PIN under a lot of names. "Event" and "scratch" are the weakest hints, so they are tried last. */
const PIN_WORDS = /\b(?:p\.?i\.?n\.?|(?:card\s*)?(?:access|secur[il1]ty|sec|verification|validation|auth(?:orization)?|authentication)\.?\s*(?:c[o0]de|number|num|no|value|pin|#)|c(?:sc|id|vn|vv2?|vc2?)|ean)\b/i, PIN_WEAK = /\b(?:scratch(?:\s*off)?|event\s*(?:code|number|no))\b/i, PIN_LABEL = { test: t => PIN_WORDS.test(t) || PIN_WEAK.test(t) };
const digitish = s => s.replace(/[A-Za-z0-9|]+/g, w => /\d/.test(w) && /^[\dOoIl|]+$/.test(w) ? w.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1') : w);
const lastDay = (y, m) => ymd(new Date(y, m, 0));
function understand(sides, codes) {
  const L = sides.flatMap((s, i) => (s?.lines || []).map(l => ({ ...l, side: i, cx: l.x + l.w / 2, cy: l.y + l.h / 2, right: l.x + l.w })));
  const out = { proof: {}, check: [] }, scans = codes.filter(c => !RETAIL.has(c.format) && !isLink(c)), shelf = codes.filter(c => RETAIL.has(c.format)).map(c => c.text), all = L.map(l => l.text).join('\n');
  const near = (a, test) => { /* a value printed next to a label: same line to the right, or just under it */
    let best = null; for (const b of L) { if (b === a || b.side !== a.side || !test(b)) continue; const dy = b.cy - a.cy, row = Math.abs(dy) < a.h * .7 && b.x > a.cx, below = dy > 0 && dy < a.h * 3.2 && b.x < a.right + a.h && b.right > a.x - a.h; if (!row && !below) continue; const far = row ? b.x - a.right : dy + Math.abs(b.x - a.x); if (!best || far < best.far) best = { far, b }; } return best?.b; };
  const proofOf = l => ({ side: l.side, x: l.x, y: l.y, w: l.w, h: l.h, cx: l.cx, cy: l.cy, t: l.t || 0 });

  /* expiration */
  for (const l of L) {
    const m = l.text.match(/(?:exp\w*\.?|valid\s*(?:thru|through|until)|good\s*(?:thru|through)|thru)\D{0,12}(\d{1,2})[\/\-](\d{1,4})(?:[\/\-](\d{2,4}))?/i) || (/^\D{0,3}(0[1-9]|1[0-2])[\/\-](\d{2})$/.test(l.text.trim()) ? l.text.trim().match(/(0[1-9]|1[0-2])[\/\-](\d{2})$/) : null); if (!m) continue;
    const full = m[3] ? 1 : 0, mo = +m[1], y4 = +(full ? m[3] : m[2]), y = y4 < 100 ? 2000 + y4 : y4; if (mo < 1 || mo > 12 || y < 2015 || y > new Date().getFullYear() + 25) continue;
    out.expiry = full && +m[2] >= 1 && +m[2] <= 31 ? ymd(new Date(y, mo - 1, +m[2])) : lastDay(y, mo); out.proof.expiry = proofOf(l); break;
  }

  /* card number: every long run of digits is a candidate, then the most card-like one wins.
     What the card itself says comes first: a number printed next to "Card #" always beats one that only matches the barcode. */
  const cand = [], put = (raw, l, extra, named) => { const n = raw.replace(/[^0-9A-Za-z]/g, ''); if (n.length < 8 || n.length > 34) return; cand.push({ n, l, named, s: extra + l.conf + (n.length > 22 ? -2 : n.length === 16 || n.length === 19 ? 3 : n.length > 12 ? 2 : n.length > 9 ? .5 : -1.5) }); };
  const RUN = /(?:\d[\s.\-·]*){8,30}/g, noPhones = (t, raw) => t.replace(TOLL, (m, a, b, c, at) => NUM_LABEL.test(raw.slice(Math.max(0, at - 16), at + a.length + b.length)) ? m : a + b + 'x'.repeat(c.length));
  /* the label right before a number, with nothing but a few characters in between */
  const labelBefore = (raw, at) => { const b = raw.slice(0, at); let end = -1; for (const m of b.matchAll(NUM_LABELS)) end = m.index + m[0].length; return end >= 0 && at - end <= 14 && !/\d/.test(b.slice(end)); };
  /* a label in its own box belongs to one number only: the closest */
  const owns = new Set(); for (const a of L) { if (!NUM_LABEL.test(a.text) || a.text.length > 45) continue; const t = noPhones(digitish(a.text), a.text); if ([...t.matchAll(RUN)].some(m => labelBefore(a.text, m.index))) continue; const v = near(a, b => { const q = digitish(b.text), n = q.replace(/\D/g, '').length; return n >= 4 && n / q.replace(/\s/g, '').length > .7 && !PHONE.test(q); }); if (v) owns.add(v); }
  const holds = d => scans.find(c => c.text === d || nearly(c.text, d)) ? 6 : scans.some(c => c.text.includes(d) || d.includes(c.text)) ? 3 : 0, 
    /* the rack barcode's own digits, whole or in pieces. The real number can also be hiding inside it, so a labeled one or a full-length one standing alone still counts. */
    junk = (d, named, l) => shelfCode(d, '', all) || scans.some(c => shelfCode(c.text, '', all) && (nearly(c.text, d) || (!named && c.text.includes(d) && (![16, 19].includes(d.length) || L.some(b => b !== l && b.side === l.side && Math.abs(b.cy - l.cy) < l.h * .6 && /^\d{5,}$/.test(b.text.replace(/\s/g, '')) && c.text.includes(b.text.replace(/\s/g, '')))))));
  for (const l of L) {
    const t = noPhones(digitish(l.text), l.text), phone = PHONE.test(t), pinny = PIN_LABEL.test(l.text);
    for (const m of t.matchAll(RUN)) {
      const d = m[0].replace(/\D/g, ''); if (shelf.some(x => x.endsWith(d) || d.endsWith(x))) continue;
      const named = labelBefore(l.text, m.index) || owns.has(l), isPhone = phone && (d.length === 10 || d.length === 11) && !named; if (isPhone) continue;
      put(d, l, (named ? 12 : 0) - (junk(d, named, l) ? 14 : 0) - (pinny && d.length < 13 && !named ? 5 : 0) - (NOT_NUM.test(l.text.slice(0, m.index)) && !named ? 3 : 0) + holds(d) + Math.min(1, l.h / 60), named);
    }
  }
  /* long numbers printed across two boxes on one row, or on two rows */
  const strips = L.filter(l => /^[\d\s.\-]{4,}$/.test(digitish(l.text)) && !PHONE.test(l.text));
  for (const a of strips) for (const b of strips) { if (a === b || a.side !== b.side || Math.abs(a.h - b.h) > a.h * .4) continue; const A = digitish(a.text).replace(/\D/g, ''), B = digitish(b.text).replace(/\D/g, ''), row = Math.abs(a.cy - b.cy) < a.h * .5 && b.x > a.right - 4 && b.x - a.right < a.h * 1.7, two = b.cy > a.cy && b.cy - a.cy < a.h * 1.7 && Math.abs(a.x - b.x) < a.h && A.length >= 6 && A.length < 13; if ((row || two) && A.length + B.length <= 22 && A.length + B.length >= 12) put(A + B, { ...a, conf: Math.min(a.conf, b.conf), same: false, w: row ? b.right - a.x : a.w, cx: row ? (a.x + b.right) / 2 : a.cx }, (row ? 1 : -.5) + (owns.has(a) ? 12 : 0) + holds(A + B), owns.has(a)); }
  /* and across three to five boxes on one row */
  for (const a of strips) { let end = a, n = digitish(a.text).replace(/\D/g, ''), k = 1, conf = a.conf; for (;;) { const b = strips.filter(b => b.side === a.side && b !== end && Math.abs(b.cy - end.cy) < a.h * .5 && Math.abs(b.h - a.h) < a.h * .4 && b.x > end.right - 4 && b.x - end.right < a.h * 1.7).sort((p, q) => p.x - q.x)[0]; if (!b || k > 4) break; end = b; k++; n += digitish(b.text).replace(/\D/g, ''); conf = Math.min(conf, b.conf); if (k > 2 && n.length >= 12 && n.length <= 22) put(n, { ...a, conf, same: false, w: end.right - a.x, cx: (a.x + end.right) / 2 }, 1 + k * .2 + (owns.has(a) ? 12 : 0) + holds(n), owns.has(a)); } }
  /* claim codes with letters */
  for (const l of L) { const m = l.text.replace(/\s*-\s*/g, '-').match(/\b[A-Z0-9]{4,6}(?:-[A-Z0-9]{4,6}){1,4}\b/) || (/(claim|redeem|redemption|gift)\s*code/i.test(l.text) && l.text.match(/[:\s]([A-Z0-9]{10,18})\b/)); if (m && /[A-Z]/.test(m[1] || m[0]) && /\d/.test(m[1] || m[0])) cand.push({ n: m[1] || m[0], l, s: 4 + l.conf, claim: true }); }
  cand.sort((a, b) => b.s - a.s); const top = cand.find(c => !junk(c.n, c.named, c.l)); /* the rack barcode's number is never the card number, even if it is all there is */
  if (top) {
    const twin = scans.find(c => nearly(c.text, top.n)); if (twin) top.n = twin.text; /* a barcode checks its own digits, so it settles any misread */
    out.number = top.n; out.named = !!top.named; out.proof.number = proofOf(top.l); const agree = scans.some(c => c.text.includes(top.n)), rival = cand.find(c => c.n !== top.n && !top.n.includes(c.n) && !junk(c.n, c.named, c.l) && top.s - c.s < .8);
    if (!agree && (top.l.same === false || top.l.low < .55 || rival || (!top.named && scans.length) || (bankCard(top.n) === '' && /^[345]/.test(top.n) && top.n.length === 16 && /visa|mastercard|american express|debit/i.test(all)))) out.check.push('number');
  } else { const c = scans.find(c => /^\d{10,}$/.test(c.text) && !shelfCode(c.text, '', all)); if (c) out.number = c.text; }
  const good = scans.filter(c => !shelfCode(c.text, out.number, all)), pay = good.find(c => out.number && c.text.includes(out.number)) || good[0], rack = scans.find(c => !good.includes(c));

  /* PIN, also printed as security code, access number, CSC, CVV, EAN and so on */
  const bank = bankCard(out.number), digits = b => digitish(b.text).replace(/\D/g, ''), short = b => { const t = digitish(b.text).trim(), d = t.replace(/\D/g, ''); return /^[^\w]*\d[\d\s\-]*[^\w]*$/.test(t) && d.length >= 3 && d.length <= 10 && !/[\/$%]/.test(t) && !out.number?.includes(d) && !PHONE.test(t); };
  const want = d => !bank || d.length === (bank === 'American Express' ? 4 : 3), labels = L.map(l => ({ ...l, src: l }));
  /* the label is sometimes stacked on two lines: SECURITY over CODE */
  for (const x of L) if (/^\W*(?:card\s*)?(?:secur[il1]ty|access|verification|authorization)\W*$/i.test(x.text)) { const y = L.filter(y => y !== x && y.side === x.side && /^\W*(?:c[o0]de|number|no|pin|#)\b/i.test(y.text) && Math.abs(y.x - x.x) < x.h * 5 && Math.abs(y.cy - x.cy) < x.h * 2.4).sort((p, q) => Math.abs(p.cy - x.cy) - Math.abs(q.cy - x.cy))[0]; if (y) labels.push({ ...x, text: x.text.trim() + ' ' + y.text, w: Math.max(x.right, y.right) - Math.min(x.x, y.x), x: Math.min(x.x, y.x), right: Math.max(x.right, y.right), cy: (x.cy + y.cy) / 2, h: Math.max(x.h, y.h), tall: Math.abs(y.cy - x.cy), src: y }); }
  /* the closest number on any side of the label, though right and below are the usual spots */
  const beside = a => { let best = null; for (const b of L) { if (b.side !== a.side || b === a.src || !short(b) || !want(digits(b))) continue; const H = Math.max(a.h, b.h), dx = Math.max(0, b.x - a.right, a.x - b.right), dy = Math.abs(b.cy - a.cy) - (a.tall || 0) / 2, row = dy < H * .75; if (row ? dx > H * 14 : dy > H * 3.6 || dx > H * 2) continue; const far = (row ? dx : dy + dx) * (row ? (b.x > a.cx ? 1 : 2.4) : b.cy > a.cy ? 1.15 : 1.9); if (!best || far < best.far) best = { far, b }; } return best?.b; };
  for (const re of [PIN_WORDS, PIN_WEAK]) { if (out.pin) break; for (const l of labels) {
    const m = l.text.match(re); if (!m) continue; const rest = digitish(l.text.slice(m.index + m[0].length)), after = rest.match(/^[^\d$]{0,14}((?:\d[\s\-]?){3,10})(?!\d)/); let v = after?.[1].replace(/\D/g, ''), src = l.src; if (v && (!want(v) || out.number?.includes(v))) v = null;
    if (!v && l.text.length < 46) { const b = beside(l); if (b) { v = digits(b); src = b; } }
    if (v && v !== out.number) { out.pin = v; out.proof.pin = proofOf(src); if (src.same === false || src.low < .55) out.check.push('pin'); break; } } }
  if (!out.pin) { const lone = L.filter(b => short(b) && (!bank || digits(b).length === (bank === 'American Express' ? 4 : 3))); if (lone.length === 1 && (bank || [4, 5, 6, 8].includes(digits(lone[0]).length))) { out.pin = digits(lone[0]); out.proof.pin = proofOf(lone[0]); out.check.push('pin'); } }

  /* value: the biggest dollar amount that is not a range, limit or fee */
  let big = 0; for (const l of L) { const bal = /\b(balance|amount|value|worth)\b/i.test(l.text); if (/\$?\d+\s*(?:-|–|to)\s*\$\s?\d+/i.test(l.text) || /\b(fee|up to|max|min|minimum|maximum|load|least)\b/i.test(l.text)) continue; const m = l.text.match(/\$\s?(\d{1,4}(?:,\d{3})?(?:\.\d{2})?)(?!\d)/); if (!m) continue; const v = cents(m[1]), z = l.h * (bal ? 3 : 1); if (v >= 100 && v <= 200000 && z > big && (bal || l.text.length < 14)) { big = z; out.balance = v; out.live = /balance/i.test(l.text) || !!L.find(b => b !== l && /^\W*(?:current |available |remaining )?balance\W*$/i.test(b.text) && near(b, x => x === l) === l); out.proof.balance = proofOf(l); } }

  /* website and phone for checking the balance */
  const urls = [...all.matchAll(/\b((?:[a-z0-9-]+\.)+(?:com|net|org|us|co))((?:\/[a-z0-9\-_.\/]*)?)/gi)].map(m => [m[1].toLowerCase().replace(/^www\./, ''), m[2]]), base = d => d.split('.').slice(-2).join('.');
  const tel = all.match(PHONE); if (tel && /8(00|33|44|55|66|77|88)/.test(tel[0])) { const d = tel[0].replace(/\D/g, '').slice(-10); out.phone = `1-${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`; }

  /* store */
  if (bank) out.brand = BRANDS.find(b => b.name.startsWith(bank));
  else {
    const flat = L.map(l => ({ l, s: ' ' + l.text.toLowerCase().replace(/['’`]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ') + ' ' })); const hits = [], backSide = (out.proof.pin || out.proof.number)?.side; const joined = sides.map((s, i) => norm(flat.filter(f => f.l.side === i).sort((a, b) => a.l.cy - b.l.cy).map(f => f.s).join('')));
    for (const b of BRANDS) {
      if (b.cats.includes('anywhere')) continue; const w = ' ' + b.name.toLowerCase().replace(/['’]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim() + ' ', bare = w.replace(/^ the /, ' '), stem = b.site ? base(b.site).split('.')[0] : ''; let s = 0, spot = null;
      for (const f of flat) { const alone = stem.length > 4 && f.s.replace(/ /g, '') === stem; if (!alone && !f.s.includes(w) && !(bare.length > 5 && f.s.includes(bare))) continue; const v = 3 + Math.min(4, f.l.h / 22) - (alone ? 0 : Math.max(0, f.s.length - w.length) / 14) + (sides.length > 1 && backSide != null && f.l.side !== backSide ? 3 : 0); if (v > s) { s = v; spot = f.l; } }
      if (!s && norm(b.name).length > 6 && joined.some(j => j.includes(norm(b.name)))) s = 3.5; if (b.site && urls.some(u => base(u[0]) === base(b.site))) s += 4;
      if (s > 1.5) hits.push({ s, b, spot });
    }
    hits.sort((x, y) => y.s - x.s || y.b.name.length - x.b.name.length); let hit = hits[0];
    /* a card that works at several restaurants lists all their logos in a row: the first one is the card's own */
    if (hit?.spot) { const row = hits.filter(x => x.spot && x.s > hit.s - 2.5 && x.spot.side === hit.spot.side && x.spot !== hit.spot && Math.abs(x.spot.cy - hit.spot.cy) < Math.max(x.spot.h, hit.spot.h) * 1.4 && x.spot.right < hit.spot.x && !x.b.name.includes(hit.b.name)); if (row.length && hit.s < 6) { hit = row.sort((x, y) => x.spot.x - y.spot.x)[0]; out.proof.name = proofOf(hit.spot); out.check.push('name'); } }
    if (hit) out.brand = hit.b;
    else {
      const dull = /gift|card|certificate|voucher|thank|happy|birthday|congrat|enjoy|merry|christmas|holiday|www|\.com|\$|\d{3}|balance|expires|visit|terms|valid|redeem|for you|with love/i, t = L.filter(l => /[a-z]{2}/i.test(l.text) && l.text.length < 32 && !dull.test(l.text)).sort((a, b) => b.h * b.conf - a.h * a.conf)[0];
      if (t) { out.name = /[a-z]/.test(t.text) ? t.text : t.text.toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase()); out.proof.name = proofOf(t); out.check.push('name'); }
      const u = urls.find(u => !/visa|mastercard|giftbalance|prepaid/.test(u[0])); if (u) out.site = base(u[0]);
    }
  }
  const bu = urls.find(u => out.brand?.site && base(u[0]) === base(out.brand.site) && /balance|gift/i.test(u[0] + u[1])) || (bank && urls.find(u => /balance|gift|prepaid|card/.test(u[0]))); if (bu) out.checkUrl = 'https://' + bu[0] + bu[1].replace(/[.]+$/, '');
  out.back = sides.map((s, i) => (out.proof.number?.side === i && !bank ? 3 : 0) + (out.proof.pin?.side === i ? 3 : 0) + (s?.lines || []).length * .1 + (codes.some(c => c.side === i) ? 3 : 0));
  if (pay) out.code = { format: pay.format, text: pay.text }; if (rack) out.spare = { format: rack.format, text: rack.text };
  return out;
}

/* Finds the gift card balance on a store's balance page or a receipt, without mistaking the total, tax or change for it. */
function findBalance(lines, c) {
  const L = lines.map(l => ({ ...l, cx: l.x + l.w / 2, cy: l.y + l.h / 2, right: l.x + l.w })), MONEY = /(?:\$|USD)?\s?(\d{1,3}(?:,\d{3})+|\d{1,5})\s?[.,]\s?(\d{2})(?!\d)|\$\s?(\d{1,5})(?![\d.,])/g;
  const good = /\b(bal|balance|remaining|remain|available|left)\b|balance|remaining/i, bad = /\b(sub\s*-?total|total|tax|change|tender(ed)?|amount\s*(due|paid|charged|used|tendered)|purchase|payment|paid|charged|redeemed|used|applied|cash|visa|debit|credit|previous|prior|prev|beginning|starting|start|original|opening|saved|savings|tip|fee|reward|points)\b|subtotal/i, best = /\b(remaining|new|current|available|ending|gift\s*card|card|gc)\b.{0,16}bal|bal\w*\s*(remaining|left|available)|remaining|available/i;
  const out = [];
  for (const l of L) for (const m of l.text.matchAll(MONEY)) {
    const amount = m[3] ? +m[3] * 100 : +m[1].replace(/,/g, '') * 100 + +m[2]; if (amount > 200000) continue; let s = l.h / 80 + (m[0].includes('$') ? .6 : 0), named = false; const judge = (t, k) => { if (bad.test(t) && !best.test(t)) s -= 5 * k; else if (bad.test(t) && /previous|prior|prev|beginning|starting|original|opening/i.test(t)) s -= 5 * k; else if (good.test(t)) { s += (best.test(t) ? 7 : 5) * k; named = true; } };
    const before = l.text.slice(0, m.index); if (/[a-z]{3}/i.test(before)) judge(before, 1);
    else { /* the label is next to it, above it, or just below it */
      const row = L.filter(a => a !== l && Math.abs(a.cy - l.cy) < Math.max(a.h, l.h) * .6 && a.right < l.x + l.h && /[a-z]{3}/i.test(a.text)).sort((a, b) => b.right - a.right)[0], over = L.filter(a => a !== l && a.cy < l.cy && l.y - (a.y + a.h) < l.h * 1.6 + a.h && a.x < l.right && a.right > l.x - l.h * 2 && /[a-z]{3}/i.test(a.text)).sort((a, b) => b.cy - a.cy)[0], below = L.filter(a => a !== l && a.cy > l.cy && a.y - (l.y + l.h) < l.h * .9 && a.x < l.right && a.right > l.x && good.test(a.text))[0];
      if (row) judge(row.text, 1); else if (over && (good.test(over.text) || bad.test(over.text))) judge(over.text, .9); else if (below) judge(below.text, .7);
    }
    out.push({ amount, s, named, at: l, unsure: !named || l.same === false });
  }
  out.sort((a, b) => b.s - a.s); const top = out[0]; if (!top || top.s < 0 || (!top.named && out.length > 3)) return null;
  const rival = out.find(o => o.amount !== top.amount && o.named && top.s - o.s < .5); if (rival) top.unsure = true;
  /* if the page shows the last digits of a card, make sure it is this one */
  const tail = L.map(l => l.text.match(/(?:[*xX•#]{2,}[\s\-*xX•#]*|ending\s*(?:in|with)?\s*)(\d{4})\b/)?.[1]).filter(Boolean), mine = (c.number || '').slice(-4); if (tail.length && mine.length === 4 && !tail.includes(mine)) top.other = tail[0];
  return top;
}

/* ---------- reading the photos ---------- */
const cropOf = (cv, p) => { /* a straightened close-up of the line that was read, so you can compare it with your own eyes */
  const pad = p.h * .35, w = p.w + pad * 2, hh = p.h + pad, k = Math.min(2.5, 640 / w), c = h('canvas', { width: Math.round(w * k), height: Math.round(hh * k) }), g = c.getContext('2d'); g.scale(k, k); g.translate(w / 2, hh / 2); g.rotate(-p.t); g.translate(-p.cx, -p.cy); g.drawImage(cv, 0, 0); return { src: c.toDataURL('image/jpeg', .85), w: c.width, h: c.height }; };
/* sized before it loads, so nothing on the screen shifts */
const closeUp = (p, alt, center) => { const k = Math.min(1, 64 / p.h, 330 / p.w); return h('img', { src: p.src, alt, style: { width: Math.round(p.w * k) + 'px', height: Math.round(p.h * k) + 'px', ...(center ? { margin: '0 auto' } : {}) } }); };
const turned = (cv, q) => { if (!q) return cv; const c = h('canvas', { width: q % 2 ? cv.height : cv.width, height: q % 2 ? cv.width : cv.height }), g = c.getContext('2d', { willReadFrequently: true }); g.translate(c.width / 2, c.height / 2); g.rotate(q * Math.PI / 2); g.drawImage(cv, -cv.width / 2, -cv.height / 2); return c; };
const toBlob = cv => new Promise(r => cv.toBlob(r, 'image/jpeg', .88));
/* Evens out the light and boosts faint print, like raised numbers in the same color as the card. */
function bolder(cv) {
  const w = cv.width, hh = cv.height, c = h('canvas', { width: w, height: hh }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(cv, 0, 0); const im = g.getImageData(0, 0, w, hh), d = im.data, n = w * hh, y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
  const R = Math.max(8, Math.round(w / 45)), S = new Float64Array((w + 1) * (hh + 1)); for (let j = 0; j < hh; j++) { let row = 0; for (let i = 0; i < w; i++) { row += y[j * w + i]; S[(j + 1) * (w + 1) + i + 1] = S[j * (w + 1) + i + 1] + row; } }
  for (let j = 0; j < hh; j++) { const a = Math.max(0, j - R), b = Math.min(hh, j + R + 1); for (let i = 0; i < w; i++) { const p = Math.max(0, i - R), q = Math.min(w, i + R + 1), m = (S[b * (w + 1) + q] - S[a * (w + 1) + q] - S[b * (w + 1) + p] + S[a * (w + 1) + p]) / ((b - a) * (q - p)), v = 128 + (y[j * w + i] - m) * 3.2, k = (j * w + i) * 4; d[k] = d[k + 1] = d[k + 2] = v < 0 ? 0 : v > 255 ? 255 : v; } }
  g.putImageData(im, 0, 0); return c;
}
/* Adds what the second look found: new lines, or a longer number in the same spot. */
function mergeLines(a, b) {
  const out = a.map(l => ({ ...l })), num = t => digitish(t).replace(/\D/g, '').length; for (const l of b) { const same = out.filter(o => Math.min(o.x + o.w, l.x + l.w) - Math.max(o.x, l.x) > Math.min(o.w, l.w) * .5 && Math.abs(o.y + o.h / 2 - l.y - l.h / 2) < Math.max(o.h, l.h) * .6); if (!same.length) out.push(l); else if (num(l.text) > Math.max(...same.map(o => num(o.text))) + 1) { for (const o of same) out.splice(out.indexOf(o), 1); out.push(l); } } return out;
}
async function readPhotos(shots, known, say) {
  const codes = known ? [{ ...known, side: 0 }] : [], sides = [], cvs = []; let failed = false;
  say('Looking for a barcode');
  for (const [i, cv] of shots.entries()) { cvs[i] = cv; for (const c of await codesInCanvas(cv).catch(() => [])) if (!codes.some(x => x.text === c.text)) codes.push({ ...c, side: i }); }
  for (const [i, cv] of shots.entries()) { say(i ? 'Reading the other side' : 'Reading the card'); try { const r = await AI.read(cv); sides[i] = r; cvs[i] = turned(cv, r.quarter); } catch (e) { console.warn(e); failed = true; sides[i] = { lines: [] }; } }
  say('Working out the best way to use it');
  let o = understand(sides, codes); const text = sides.flatMap(s => s.lines || []).map(l => l.text).join(' ');
  if (!failed && (!o.number || (o.spare && !o.named) || (/\b(visa|mastercard|american express|debit)\b/i.test(text) && !bankCard(o.number)))) { say('Taking a closer look'); for (const [i, cv] of shots.entries()) try { const b = await AI.read(bolder(cv)); if ((b.quarter || 0) === (sides[i].quarter || 0)) sides[i] = { ...sides[i], lines: mergeLines(sides[i].lines || [], b.lines || []) }; } catch (e) { console.warn(e); } o = understand(sides, codes); }
  o.failed = failed; o.crops = {};
  for (const [k, p] of Object.entries(o.proof)) o.crops[k] = cropOf(cvs[p.side], p);
  const b = shots.length > 1 ? (o.back[1] >= o.back[0] ? 1 : 0) : o.back[0] >= 3 ? 0 : -1; o.pics = {}; /* works out which photo is the back */
  for (const i of shots.keys()) o.pics[i === b ? 'back' : 'front'] = await toBlob(cvs[i]);
  return o;
}

/* ---------- Apple Wallet passes (.pkpass files are zip files) ---------- */
async function unzip(buf) {
  const v = new DataView(buf), u = new Uint8Array(buf), files = {}; let e = buf.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('That is not a Wallet pass.');
  let p = v.getUint32(e + 16, true); const n = Math.min(v.getUint16(e + 10, true), 200);
  for (let i = 0; i < n && v.getUint32(p, true) === 0x02014b50; i++) {
    const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), at = v.getUint32(p + 42, true), name = td.decode(u.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
    if (!/^(pass\.json|(icon|logo|strip)(@\dx)?\.png)$/.test(name) || size > 8e6) continue; const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = u.slice(s, s + size);
    files[name] = how === 0 ? raw : new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  }
  return files;
}
async function readPass(file) {
  const z = await unzip(await file.arrayBuffer()); if (!z['pass.json']) throw new Error('That is not a Wallet pass.');
  const j = JSON.parse(td.decode(z['pass.json']).replace(/^\uFEFF/, '')), kind = j.storeCard || j.coupon || j.generic || j.eventTicket || {}, F = ['headerFields', 'primaryFields', 'secondaryFields', 'auxiliaryFields', 'backFields'].flatMap(k => kind[k] || []), val = f => f?.value == null ? '' : String(f.value), find = re => F.find(f => re.test(`${f.key || ''} ${f.label || ''}`));
  const FM = { PKBarcodeFormatQR: 'QRCode', PKBarcodeFormatPDF417: 'PDF417', PKBarcodeFormatAztec: 'Aztec', PKBarcodeFormatCode128: 'Code128' }, bc = (j.barcodes || [j.barcode]).find(b => b && FM[b.format] && b.message), o = { proof: {}, check: [], crops: {}, pics: {}, wallet: true };
  if (bc) o.code = { format: FM[bc.format], text: String(bc.message) };
  const names = [j.logoText, j.organizationName, j.description].filter(Boolean).map(String); o.brand = BRANDS.find(b => names.some(n => norm(n) === norm(b.name))) || BRANDS.filter(b => norm(b.name).length > 4 && names.some(n => norm(n).includes(norm(b.name)))).sort((a, b) => b.name.length - a.name.length)[0]; if (!o.brand) o.name = names.sort((a, b) => a.length - b.length)[0]?.slice(0, 40) || '';
  const bal = find(/balance|amount|value|remaining/i) || F.find(f => f.currencyCode); if (bal) { const c = cents(val(bal)); if (c != null && c < 1e7) { o.balance = c; o.live = true; } }
  const num = find(/card.?(number|num|no)|account|gift.?card/i), nv = val(num).replace(/[\s-]/g, ''), alt = String(bc?.altText || '').replace(/[\s-]/g, ''); o.number = [nv, alt, o.code?.text].find(x => /^[A-Za-z0-9]{8,30}$/.test(x || '') && /\d{6}/.test(x)) || ''; const pin = find(/\bpin\b|secur|access|csc|cvv|cid|verification/i); if (pin) o.pin = val(pin).replace(/\s/g, '').slice(0, 12);
  if (j.expirationDate && !isNaN(new Date(j.expirationDate))) o.expiry = /^\d{4}-\d\d-\d\d(?!.*Z$)/.test(j.expirationDate) ? j.expirationDate.slice(0, 10) : ymd(new Date(j.expirationDate));
  const rgb = String(j.backgroundColor || '').match(/(\d+)\D+(\d+)\D+(\d+)/); if (rgb) o.color = '#' + rgb.slice(1, 4).map(n => Math.min(255, +n).toString(16).padStart(2, '0')).join('');
  o.places = (j.locations || []).filter(l => Number.isFinite(l.latitude) && Number.isFinite(l.longitude)).slice(0, 10).map(l => ({ lat: l.latitude, lon: l.longitude, t: Date.now() }));
  const ico = ['icon@3x.png', 'icon@2x.png', 'icon.png'].map(n => z[n]).find(Boolean); if (ico) o.logoPic = new Blob([ico], { type: 'image/png' });
  if (j.voided) o.voided = true; return o;
}
