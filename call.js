'use strict';
/* The AI phone caller. For cards whose balance is only on a phone line, it has an AI ring the number, work through the menu and listen for the balance.
   The calling is done by Bland (bland.ai) on your own account there. It is off until you turn it on, and only ever calls when you tap the button. */
const Caller = (() => {
  const API = 'https://api.bland.ai/v1', LIMIT = 4; /* minutes; a stuck call can't run longer */
  const digits = s => String(s || '').replace(/\D/g, ''), line = p => { const d = digits(p); return d.length === 10 ? '+1' + d : d.length === 11 && d[0] === '1' ? '+' + d : ''; };
  const say = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '').split('').join(' ');
  const task = j => `You are an automated assistant calling a gift card balance phone line for the owner of the card. The other side is almost always a recording with a phone menu.

YOUR ONLY GOAL: hear the balance left on this card, then hang up.

THE CARD
Card number: ${say(j.n)}
${j.p ? `PIN, security code or access code: ${say(j.p)}` : 'There is no PIN. If the line insists on one, say goodbye and hang up.'}
${j.m && j.y ? `Expiration: month ${say(j.m)}, year ${say(j.y)}` : ''}

RULES
1. Stay silent until a recording has finished speaking. Never talk over it.
2. When it asks for a key press, press that key on the keypad. If keys are not accepted, say the answer out loud instead.
3. Choose English, then the choice for checking a gift card balance. Never choose to buy, activate, reload, transfer, report, register or change anything.
4. Enter the card number only when asked for it, all digits in one go, then # if the recording asks for it. Do the same for the PIN and the expiration.
5. When you hear the balance, let the sentence finish. If it offers to repeat it, have it repeated once. Then hang up.
6. If a person answers, say: "Sorry, this is an automated assistant looking for the automated balance line. Goodbye." Then hang up. Never give the card number or PIN to a person.
7. If it says the number is not valid, enter it one more time, slowly. If that fails, hang up.
8. If you are put on hold for more than a minute, hang up.`;
  /* second way: type everything on a timer as soon as the line picks up, for menus that don't wait to be talked to */
  const timed = j => 'w'.repeat(16) + digits(j.n) + '#' + 'w'.repeat(8) + (j.p ? digits(j.p) + '#' : '');
  const order = j => ({ phone_number: line(j.phone), task: task(j), ivr_mode: true, wait_for_greeting: true, record: false, max_duration: LIMIT, temperature: .1, voice: 'Karen', ...(j.how === 'keys' ? { precall_dtmf_sequence: timed(j) } : {}),
    summary_prompt: 'Look only at what the phone line said. If it stated the balance left on the card, answer exactly BALANCE=12.34 with that amount. If it never stated one, answer exactly BALANCE=NONE and then, in under 12 plain words, why.' });

  /* ---- hearing the amount ---- */
  const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }, WORD = `(?:${[...ONES, ...Object.keys(TENS), 'hundred', 'thousand', 'and', 'no', 'oh'].join('|')})`;
  function number(t) { let n = 0, part = 0, any = false; for (const w of t.toLowerCase().split(/[\s-]+/)) { if (w === 'and' || !w) continue; any = true; if (/^\d/.test(w)) part += +w.replace(/,/g, ''); else if (w === 'no' || w === 'oh') part += 0; else if (w in TENS) part += TENS[w]; else if (w === 'hundred') part = (part || 1) * 100; else if (w === 'thousand') { n += (part || 1) * 1000; part = 0; } else if (ONES.includes(w)) part += ONES.indexOf(w); else return null; } return any ? n + part : null; }
  const NUM = `(?:\\d[\\d,]*|${WORD}(?:[\\s-]+${WORD})*)`;
  function amounts(text) {
    const out = [], t = String(text).replace(/\s+/g, ' ');
    for (const m of t.matchAll(/\$ ?(\d[\d,]*)(?:\.(\d{2}))?(?! ?dollars)/g)) out.push({ v: +m[1].replace(/,/g, '') * 100 + +(m[2] || 0), i: m.index });
    for (const m of t.matchAll(new RegExp(`\\b(\\d[\\d,]*)\\.(\\d{2}) dollars?\\b`, 'gi'))) out.push({ v: +m[1].replace(/,/g, '') * 100 + +m[2], i: m.index });
    for (const m of t.matchAll(new RegExp(`(?<![\\d.])\\$? ?\\b(${NUM}) dollars?(?:,? (?:and )?(${NUM}) cents?)?`, 'gi'))) { const d = number(m[1].replace(/^(?:and\s+)+/i, '')), c = m[2] ? number(m[2]) : 0; if (d != null && c != null && c < 100) out.push({ v: d * 100 + c, i: m.index }); }
    for (const m of t.matchAll(new RegExp(`(?<!dollars?,? (?:and )?)\\b(${NUM}) cents?\\b`, 'gi'))) { const c = number(m[1].replace(/^(?:and\s+)+/i, '')); if (c != null && c < 100 && !out.some(o => m.index >= o.i && m.index - o.i < 60)) out.push({ v: c, i: m.index }); }
    return out.filter(o => o.v <= 200000).sort((a, b) => a.i - b.i);
  }
  /* Only what the line itself said counts, never the AI's own words. */
  function hear(call) {
    const said = (call.transcripts || []).filter(x => x.user !== 'assistant' && x.user !== 'agent-action').map(x => x.text || ''), votes = new Map(); let heard = '';
    const all = said.join(' . ').replace(/(\$ ?\d[\d,]*)\.[\s.]+(\d{2})(?!\d)/g, '$1.$2'); /* an amount split across two lines */
    for (const s of all.split(/(?<=[a-z\d]{2}[.?!])\s+(?=[A-Z])|\s\.\s/)) { const good = /balance|remaining|available|left on|value of|you have/i.test(s), bad = /\b(fee|charge|minimum|purchase of|at least|up to|last transaction|was used|transaction)\b/i.test(s) && !/balance/i.test(s); if (bad) continue; for (const a of amounts(s)) { votes.set(a.v, (votes.get(a.v) || 0) + (good ? 3 : 1)); if (good || !heard) heard = s.trim(); } }
    const told = String(call.summary || '').match(/BALANCE ?= ?\$?(\d[\d,]*)(?:\.(\d{1,2}))?/i), sum = told ? +told[1].replace(/,/g, '') * 100 + +(told[2] || '0').padEnd(2, '0') : null;
    if (sum != null && votes.has(sum)) votes.set(sum, votes.get(sum) + 3);
    const best = [...votes].sort((a, b) => b[1] - a[1])[0]; if (best) return { v: best[0], heard: heard.slice(0, 160) }; if (sum != null) return { v: sum, heard: '' };
    const why = String(call.summary || '').match(/NONE\W*(.{4,90})/i); return { v: null, why: why ? why[1].trim() : '' };
  }

  /* ---- making the call. http is either the app itself or, if the service refuses apps, the Safari helper ---- */
  const web = (method, url, headers, body) => fetch(url, { method, headers, body, referrerPolicy: 'no-referrer', cache: 'no-store' }).then(async r => ({ s: r.status, t: await r.text() }));
  async function req(j, http, method, path, body) { const r = await http(method, API + path, { authorization: j.key, ...(body ? { 'content-type': 'application/json' } : {}) }, body ? JSON.stringify(body) : undefined); let o = {}; try { o = JSON.parse(r.t); } catch { /* not json */ } return { s: r.s, o: o?.data?.call_id || o?.data?.billing ? { ...o, ...o.data } : o }; }
  const WHY = { key: "Bland didn't accept the key. Copy it again from Bland's settings.", money: 'Your free calling credit at Bland is used up.', line: "That doesn't look like a phone number.", busy: 'The line was busy or nobody picked up.', net: "Couldn't reach the calling service. Check your signal.", long: 'The call took too long, so it was ended.', none: "It got through but didn't hear a balance.", stop: 'Call stopped.' };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function start(j, http = web) {
    if (!line(j.phone)) return { why: WHY.line }; const { s, o } = await req(j, http, 'POST', '/calls', order(j)); if (o.call_id) return { id: o.call_id };
    const msg = `${o.message || ''} ${JSON.stringify(o.errors || '')}`; return { why: s === 401 || s === 403 && !/credit|balance|fund/i.test(msg) ? WHY.key : s === 402 || /credit|balance|fund|billing/i.test(msg) ? WHY.money : `Bland said no: ${(o.message || 'error ' + s).slice(0, 120)}` };
  }
  async function follow(j, id, http = web, on = () => {}, stop = {}) {
    const t0 = Date.now(); let extra = 0, miss = 0;
    for (;;) {
      if (stop.on) { req(j, http, 'POST', `/calls/${id}/stop`).catch(() => {}); return { v: null, why: WHY.stop, stopped: true }; }
      let c; try { c = (await req(j, http, 'GET', '/calls/' + id)).o; miss = 0; } catch (e) { if (++miss > 8) return { v: null, why: WHY.net }; await wait(3000); continue; }
      const st = c.queue_status || '', done = c.completed || /complete|error/.test(st);
      if (!done) on(c.transcripts?.length || c.started_at || /started/.test(st) ? 'talk' : 'dial');
      else { const h = hear(c); if (h.v != null) return h; if (/failed|busy|no-answer|canceled/.test(c.status || '')) return { v: null, why: c.error_message && c.status === 'failed' ? String(c.error_message).slice(0, 120) : WHY.busy }; on('read'); if (extra++ > 5) return { v: null, why: h.why ? `The line said: ${h.why}` : WHY.none }; }
      if (Date.now() - t0 > (LIMIT + 2) * 60e3) return { v: null, why: WHY.long }; await wait(2500);
    }
  }
  async function run(j, http, on, stop) { try { on('dial'); const a = await start(j, http); return a.id ? await follow(j, a.id, http, on, stop) : { v: null, why: a.why }; } catch { return { v: null, why: WHY.net }; } }
  /* Is the key good, and how much credit is left? */
  async function me(key) { const { s, o } = await req({ key }, web, 'GET', '/me'); return s === 401 || s === 403 ? { bad: true } : s < 300 ? { left: o.billing?.current_balance ?? null } : { bad: true, s }; }
  return { run, start, follow, me, hear, amounts, line, order, WHY };
})();
