'use strict';
/* Liquid glass. The backdrop and every glass key are worked out once, pixel by pixel, the way a real lens bends light,
   then kept as plain pictures. Nothing is recalculated while things move, so it stays smooth. */
const Glass = {
  size: '', wall: null, src: null, kept: new Map(),
  backdrop() {
    const W = Math.min(innerWidth, 520), H = innerHeight, id = W + 'x' + H; if (this.size === id) return this.wall;
    const c = document.createElement('canvas'), k = Math.min(2, devicePixelRatio || 1); c.width = W * k; c.height = H * k; c.className = 'wall'; c.setAttribute('aria-hidden', 'true');
    this.paint(c.getContext('2d'), W, H, k);
    const m = 2, s = document.createElement('canvas'); s.width = W * m; s.height = H * m; const g = s.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, s.width, s.height);
    this.src = { d: g.getImageData(0, 0, s.width, s.height).data, w: s.width, h: s.height, m }; this.size = id; this.wall = c; this.kept.clear(); return c;
  },
  /* The lock screen: a fan of glass gift cards in the dark, only their edges catching the light. The sharp lines matter:
     they are what you see bend inside each key. */
  paint(g, W, H, k) {
    g.scale(k, k); let f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, '#0a1430'); f.addColorStop(.5, '#070d1f'); f.addColorStop(1, '#04070f'); g.fillStyle = f; g.fillRect(0, 0, W, H);
    const glow = (x, y, r, c) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c + '73'); q.addColorStop(.45, c + '2b'); q.addColorStop(1, c + '00'); g.fillStyle = q; g.fillRect(0, 0, W, H); };
    glow(W * .9, H * .30, W * 1.1, '#2a5fe6'); glow(W * .02, H * 1.0, W * .95, '#1467b8');
    const w = W * 1.34, h = w / 1.586, n = 6; g.lineJoin = 'round';
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1); g.save(); g.translate(W * (1.0 - t * .30), H * (.62 + t * .36)); g.rotate((-31 + t * 17) * Math.PI / 180); g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, w * .062);
      f = g.createLinearGradient(-w / 2, -h / 2, w * .2, h / 2); f.addColorStop(0, `rgba(46,92,214,${.40 + t * .08})`); f.addColorStop(.35, 'rgba(14,27,66,.62)'); f.addColorStop(1, 'rgba(5,9,22,.7)'); g.fillStyle = f; g.fill();
      f = g.createLinearGradient(-w / 2, -h / 2, w / 2, h * .1); f.addColorStop(0, `rgba(150,190,255,${.35 + t * .2})`); f.addColorStop(.3, `rgba(214,231,255,${.62 + t * .3})`); f.addColorStop(.62, 'rgba(96,142,240,.42)'); f.addColorStop(1, 'rgba(70,110,210,.12)'); g.strokeStyle = f; g.lineWidth = 1.1; g.stroke(); g.restore();
    }
    f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, '#050a1a59'); f.addColorStop(.36, '#050a1a73'); f.addColorStop(.52, '#050a1a00'); f.addColorStop(1, '#04071266'); g.fillStyle = f; g.fillRect(0, 0, W, H);
  },
  /* One round lens at (x, y) on screen. Light bends most at the rounded edge and hardly at all in the middle. */
  lens(x, y, w) {
    this.backdrop(); const id = `${Math.round(x)},${Math.round(y)},${Math.round(w)}`; let c = this.kept.get(id); if (c) { const n = c.cloneNode(); n.getContext('2d').drawImage(c, 0, 0); return n; }
    const k = Math.min(3, devicePixelRatio || 1), n = Math.round(w * k), R = n / 2, bev = .46, S = this.src, D = S.d, out = new ImageData(n, n), O = out.data;
    const at = (px, py, ch) => { px *= S.m; py *= S.m; px = px < 0 ? 0 : px > S.w - 1.01 ? S.w - 1.01 : px; py = py < 0 ? 0 : py > S.h - 1.01 ? S.h - 1.01 : py; const ix = px | 0, iy = py | 0, fx = px - ix, fy = py - iy, i = (iy * S.w + ix) * 4 + ch, j = i + S.w * 4; return (D[i] * (1 - fx) + D[i + 4] * fx) * (1 - fy) + (D[j] * (1 - fx) + D[j + 4] * fx) * fy; };
    /* how far light shifts at each distance from the edge: a rounded slab of glass, by Snell's law */
    const tint = [.74, .88, 1.16], shift = new Float32Array(257), rim = new Float32Array(257);
    for (let i = 0; i <= 256; i++) { const t = Math.min(1, i / 256 / bev), q = 1 - t, q4 = q ** 4, hgt = (1 - q4) ** .25, slope = Math.min(7, q ** 3 / Math.max(.0012, (1 - q4) ** .75)), a = Math.atan(slope), b = Math.asin(Math.sin(a) / 1.5); shift[i] = .26 * Math.tan(a - b) * (hgt * bev * .9 + .5); rim[i] = q ** 5; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const dx = (i + .5 - R) / R, dy = (j + .5 - R) / R, d = Math.hypot(dx, dy); if (d >= 1.02) continue;
      const e = Math.max(0, 1 - d), q = Math.min(256, e * 256 | 0), nx = d ? dx / d : 0, ny = d ? dy / d : 0, z = Math.min(255.99, e * 256), zi = z | 0, s = (shift[zi] + (shift[zi + 1] - shift[zi]) * (z - zi)) * w / 2, o = (j * n + i) * 4, px = x + (i + .5) / k, py = y + (j + .5) / k;
      const m = -.72 * nx - .69 * ny, edge = Math.exp(-(((e * w / 2 - .9) / .75) ** 2)), light = rim[q] * (Math.max(0, m) ** 2 * 105 + Math.max(0, -m) ** 3 * 62) + edge * (30 + Math.max(0, m) ** 1.5 * 150 + Math.max(0, -m) ** 2 * 96) + (1 - e) ** 3 * 12 + 11 + (dy < 0 ? -dy * 9 : 0);
      for (let ch = 0; ch < 3; ch++) { const f = s * (1 + ch * .03); O[o + ch] = at(px - nx * f, py - ny * f, ch) * .94 + light * tint[ch]; }
      O[o + 3] = d <= 1 - 1 / R ? 255 : Math.max(0, (1.0 - d) * R * 255);
    }
    c = document.createElement('canvas'); c.width = c.height = n; c.className = 'lens'; c.setAttribute('aria-hidden', 'true'); c.getContext('2d').putImageData(out, 0, 0); this.kept.set(id, c); if (this.kept.size > 60) this.kept.delete(this.kept.keys().next().value);
    const copy = c.cloneNode(); copy.getContext('2d').drawImage(c, 0, 0); return copy;
  },
  /* Puts a lens into every round key in a box. Measured before anything starts to move. */
  fit(box) {
    if (!box.isConnected) return; const all = [...box.querySelectorAll('.glassy')].map(e => [e, e.getBoundingClientRect()]).filter(x => x[1].width);
    for (const [e, r] of all) { e.querySelector('.lens')?.remove(); e.prepend(this.lens(r.left - (innerWidth - Math.min(innerWidth, 520)) / 2, r.top, r.width)); }
  }
};
