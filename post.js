'use strict';
/* A tiny private mailbox. iPhone keeps Safari and Home Screen apps completely apart, so a balance found in Safari is left, locked,
   in a one-time mailbox that Stash empties when you come back. Three free public message services are used at once, so it
   doesn't matter if one is down. They only ever see a random box name and scrambled bytes. */
const OFFICES = ['wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt', 'wss://broker.connectmq.com:8084/mqtt'];
const Post = (() => {
  const te = new TextEncoder(), td = new TextDecoder(), str = s => { const b = te.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const pack = (type, body) => { const n = []; let l = body.length; do { let d = l % 128; l = Math.floor(l / 128); if (l) d |= 128; n.push(d); } while (l); return Uint8Array.from([type, ...n, ...body]); };
  const room = b => 'stash/box/' + b;
  /* One connection. Calls on.ready once it's in, on.mail for each letter, on.sent when a letter is safely stored. */
  function dial(url, on) {
    let ws, buf = new Uint8Array(0), beat = 0, shut = false; const close = () => { if (shut) return; shut = true; clearInterval(beat); try { ws.readyState === 1 && ws.send(Uint8Array.of(224, 0)); ws.close(); } catch { /* already gone */ } on.gone?.(); };
    try { ws = new WebSocket(url, 'mqtt'); } catch { setTimeout(close); return { close, send() {} }; }
    ws.binaryType = 'arraybuffer'; ws.onerror = ws.onclose = close;
    const send = p => { try { ws.send(p); } catch { close(); } };
    ws.onopen = () => { send(pack(16, [...str('MQTT'), 4, 2, 0, 40, ...str('st' + Math.random().toString(36).slice(2, 14))])); beat = setInterval(() => send(Uint8Array.of(192, 0)), 25000); };
    ws.onmessage = e => {
      const add = new Uint8Array(e.data), j = new Uint8Array(buf.length + add.length); j.set(buf); j.set(add, buf.length); buf = j;
      for (;;) {
        let i = 1, n = 0, m = 1, d; do { if (i >= buf.length || i > 4) return; d = buf[i++]; n += (d & 127) * m; m *= 128; } while (d & 128);
        if (buf.length < i + n) return; const head = buf[0], b = buf.slice(i, i + n); buf = buf.slice(i + n);
        if (head >> 4 === 2) b[1] === 0 ? on.ready?.() : close();
        else if (head >> 4 === 4) on.sent?.((b[0] << 8) | b[1]);
        else if (head >> 4 === 3) { const t = (b[0] << 8) | b[1], q = (head >> 1) & 3; let at = 2 + t; if (q) { send(Uint8Array.of(64, 2, b[at], b[at + 1])); at += 2; } on.mail?.(td.decode(b.slice(2, 2 + t)), td.decode(b.slice(at))); }
      }
    };
    return { close, send };
  }
  /* 49 + 2: "keep this until someone collects it, and tell me you have it" */
  const letter = (b, text, id) => pack(51, [...str(room(b)), id >> 8, id & 255, ...te.encode(text)]);
  const ask = boxes => pack(130, [0, 9, ...boxes.flatMap(b => [...str(room(b)), 1])]);
  /* Leaves a letter, then reads it back. Some services say "got it" and keep nothing, so only a letter that can be read back counts. */
  function drop(b, text, ms = 9000) {
    return new Promise(ok => { let left = OFFICES.length, done = false; const end = v => { if (!done) { done = true; ok(v); } };
      for (const u of OFFICES) { let c; const t = setTimeout(() => c.close(), ms), kept = () => { end(true); setTimeout(() => c.close(), 150); };
        c = dial(u, { ready: () => c.send(letter(b, text, 7)), sent: () => text ? c.send(ask([b])) : kept(), mail: (_, m) => m === text && kept(), gone: () => { clearTimeout(t); if (!--left) end(false); } }); }
    });
  }
  /* Watches boxes until stop() is called. */
  function watch(boxes, onMail) {
    let live = [], over = false, tries = 0;
    const start = u => { if (over) return; const c = dial(u, { ready: () => c.send(ask(boxes)), mail: (t, m) => m && !over && onMail(t.slice(room('').length), m), gone: () => { live = live.filter(x => x !== c); if (!over && tries++ < 12) setTimeout(() => start(u), 1200); } }); live.push(c); };
    OFFICES.forEach(start); return () => { over = true; live.forEach(c => c.close()); };
  }
  /* Empties a box once its letter has been read. */
  const empty = b => drop(b, '', 6000);
  return { drop, watch, empty };
})();
