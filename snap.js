'use strict';
/* Automatic photo capture. A few times a second it looks at a small grey copy of the camera picture and asks three things:
   are the card's edges lined up with the frame, is it holding still, and is it in focus. Pure math on numbers, so it can be tested. */
const Snap = {
  W: 272, H: 198, L: 36, T: 36, gw: 200, gh: 126, /* the frame sits inside a small margin so edges just outside it still count */
  gray(d, n) { const g = new Uint8Array(n); for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8; return g; },
  /* The strongest straight line near where one side of the card should be. Averaging signed steps cancels out texture and print. */
  side(g, k, lim) {
    const { W, L, T, gw, gh } = this, flat = k < 2, at = [T, T + gh, L, L + gw][k], from = flat ? L + 22 : T + 18, len = flat ? gw - 44 : gh - 36, all = [];
    for (let o = -30; o <= 30; o++) { let top = 0; if (lim && (at + o < lim[flat ? 1 : 0] + 9 || at + o > lim[flat ? 3 : 2] - 9)) continue; /* past the edge of the camera picture */
      for (let tilt = -11; tilt <= 11; tilt += 2.2) { let s = 0, n = 0; for (let a = 0; a <= len; a += 4) { const p = Math.round(at + o + tilt * (a / len - .5)), q = from + a; s += flat ? g[(p + 2) * W + q] - g[(p - 2) * W + q] : g[q * W + p + 2] - g[q * W + p - 2]; n++; } const v = Math.abs(s / n); if (v > top) top = v; }
      all.push([top, at + o]); }
    const sorted = all.map(x => x[0]).sort((a, b) => a - b), base = sorted[sorted.length >> 1], max = sorted.at(-1), need = Math.max(6.5, base * 2.2 + 4), out = k % 2 ? 1 : -1;
    /* print and stripes inside the card can be stronger than its real edge, so take the outermost line that is strong enough */
    let pick = all[0], hits = all.filter(x => x[0] > need && x[0] > max * .45); if (hits.length) { const far = hits.reduce((a, b) => (b[1] - a[1]) * out > 0 ? b : a); pick = hits.filter(x => Math.abs(x[1] - far[1]) <= 5).reduce((a, b) => b[0] > a[0] ? b : a); } else pick = all.reduce((a, b) => b[0] > a[0] ? b : a);
    return { p: pick[1], v: pick[0], ok: hits.length > 0, close: pick[0] > need * .7, sure: pick[0] > need * 1.35 };
  },
  /* A tiny fingerprint of what is in the frame, used to tell the front from the back and this card from the last one. */
  mark(g) { const { W, L, T, gw, gh } = this, c = 20, r = 12, m = new Float32Array(c * r); for (let y = 0; y < r; y++) for (let x = 0; x < c; x++) { let s = 0, n = 0; for (let b = Math.floor(T + y * gh / r); b < T + (y + 1) * gh / r; b += 2) for (let a = Math.floor(L + x * gw / c); a < L + (x + 1) * gw / c; a += 2) { s += g[b * W + a]; n++; } m[y * c + x] = s / n; } let u = 0; for (const v of m) u += v; u /= m.length; let e = 0; for (let i = 0; i < m.length; i++) { m[i] -= u; e += m[i] * m[i]; } e = Math.sqrt(e) || 1; for (let i = 0; i < m.length; i++) m[i] /= e; m.mean = u; m.power = e / Math.sqrt(m.length); return m; },
  alike(a, b) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return a.power < 3 && b.power < 3 ? 1 - Math.min(1, Math.abs(a.mean - b.mean) / 40) : s; },
  moved(a, b) { if (!a) return 99; const { W, L, T, gw, gh } = this; let s = 0, n = 0; for (let y = T; y < T + gh; y += 3) for (let x = L; x < L + gw; x += 3) { s += Math.abs(a[y * W + x] - b[y * W + x]); n++; } return s / n; },
  focus(g, w, h) { let s = 0, t = 0, n = 0; for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x++) { const i = y * w + x, v = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]; s += v; t += v * v; n++; } return t / n - (s / n) ** 2; },
  /* Keeps score from frame to frame. look() returns how close it is to taking the picture, from 0 to 1. */
  watcher(avoid) {
    let last = null, sharpest = 0, good = 0, wasAt = 0, sides0 = null, armed = !avoid?.length, gone = 0; const me = this;
    return { look(g, sharp, now, lim) {
      const S = [0, 1, 2, 3].map(k => me.side(g, k, lim)); if (S.filter(x => x.ok).length === 3) for (const x of S) x.ok ||= x.close; /* three clear sides and one faint one is a card */
      const n = S.filter(x => x.ok).length, dt = wasAt ? Math.min(220, now - wasAt) : 0; wasAt = now;
      const wide = S[3].p - S[2].p, tall = S[1].p - S[0].p, shape = !(S[0].ok && S[1].ok && S[2].ok && S[3].ok) || (wide / tall > 1.36 && wide / tall < 1.86), here = shape && (n === 4 || (n === 3 && S.every(x => !x.ok || x.sure))), m = me.mark(g);
      const move = me.moved(last, g), drift = sides0 ? Math.max(...S.map((x, i) => x.ok && sides0[i].ok ? Math.abs(x.p - sides0[i].p) : 0)) : 9; last = g; sides0 = S; sharpest = here ? Math.max(sharp, sharpest * .95) : 0;
      if (!armed) { gone = avoid.every(a => me.alike(a, m) < .72) ? gone + 1 : 0; if (gone >= 3) armed = true; }
      const still = move < 4.5 && drift <= 3, crisp = sharp >= sharpest * .72 && sharp > 12, light = m.mean > 26;
      if (armed && here && still && crisp && light) good = Math.min(1, good + dt / 620); else good = Math.max(0, good - dt / (here ? 380 : 160));
      const box = [S[2].ok ? S[2].p : me.L - 10, S[0].ok ? S[0].p : me.T - 10, S[3].ok ? S[3].p : me.L + me.gw + 10, S[1].ok ? S[1].p : me.T + me.gh + 10].map((v, i) => i % 2 ? (v - me.T) / me.gh : (v - me.L) / me.gw);
      return { good, here, armed, still, crisp, light, n, mark: m, box, say: !armed ? 'same' : !light ? 'dark' : !here ? 'find' : !still || !crisp ? 'hold' : 'snap' };
    } };
  }
};
