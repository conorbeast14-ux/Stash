'use strict';
/* Liquid glass. The backdrop and every glass key are worked out once, pixel by pixel, the way a real lens bends light,
   then kept as plain pictures. Nothing is recalculated while things move, so it stays smooth. */
const Glass = {
  size: '', wall: null, src: null, kept: new Map(),
  /* The backdrop: ribbons of light in the icon's coral, gold and pearl over black. */
  backdrop() {
    const W = Math.min(innerWidth, 520), H = innerHeight, id = W + 'x' + H; if (this.size === id) return this.wall;
    const c = document.createElement('canvas'), k = Math.min(2, devicePixelRatio || 1); c.width = W * k; c.height = H * k; c.className = 'wall'; c.setAttribute('aria-hidden', 'true');
    this.paint(c.getContext('2d'), W, H, k);
    const s = document.createElement('canvas'); s.width = W; s.height = H; const g = s.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, W, H);
    this.src = { d: g.getImageData(0, 0, W, H).data, w: W, h: H }; this.size = id; this.wall = c; this.kept.clear(); return c;
  },
  paint(g, W, H, k) {
    g.scale(k, k); g.fillStyle = '#050506'; g.fillRect(0, 0, W, H);
    const glow = (x, y, r, c, a) => { const q = g.createRadialGradient(x * W, y * H, 0, x * W, y * H, r * H); q.addColorStop(0, c + a); q.addColorStop(.5, c + Math.round(parseInt(a, 16) * .38).toString(16).padStart(2, '0')); q.addColorStop(1, c + '00'); g.fillStyle = q; g.fillRect(0, 0, W, H); };
    g.globalCompositeOperation = 'screen';
    glow(-.08, .6, .4, '#ff3b30', 'c8'); glow(1.12, .52, .34, '#ffab1f', 'a8'); glow(.5, 1.06, .36, '#ff5a2a', 'a0'); glow(-.05, 1.04, .32, '#6a2cff', '80'); glow(1.1, 1.0, .3, '#ff2f6e', '78'); glow(.5, -.08, .28, '#f2efe8', '1c');
    /* fine flowing lines give the glass something to bend */
    const stops = [[224, 64, 60], [240, 163, 34], [246, 240, 228]], mix = t => { const a = stops[t < .5 ? 0 : 1], b = stops[t < .5 ? 1 : 2], f = (t % .5) * 2; return a.map((v, i) => Math.round(v + (b[i] - v) * f)).join(','); };
    for (let i = 0; i < 46; i++) {
      const t = i / 45, y0 = H * (.36 + t * .56), amp = H * (.05 + .06 * Math.sin(t * 5)), ph = t * 2.6; g.beginPath();
      for (let x = -10; x <= W + 10; x += 8) { const u = x / W, y = y0 + Math.sin(u * 3.1 + ph) * amp + Math.sin(u * 6.3 - ph * 1.7) * amp * .34 - u * H * .1; x < 0 ? g.moveTo(x, y) : g.lineTo(x, y); }
      g.strokeStyle = `rgba(${mix(Math.min(.999, t))},${(.1 + .3 * Math.sin(Math.PI * t) ** 1.5 * (i % 6 === 0 ? 1 : .42)).toFixed(3)})`; g.lineWidth = i % 6 === 0 ? 1.8 : .9; g.stroke();
    }
    g.globalCompositeOperation = 'source-over'; const v = g.createLinearGradient(0, 0, 0, H * .5); v.addColorStop(0, '#050506e6'); v.addColorStop(.6, '#050506a0'); v.addColorStop(1, '#05050600'); g.fillStyle = v; g.fillRect(0, 0, W, H * .5);
  },
  /* One round lens at (x, y) on screen. Light bends most at the rounded edge and hardly at all in the middle. */
  lens(x, y, w) {
    this.backdrop(); const id = `${Math.round(x)},${Math.round(y)},${Math.round(w)}`; let c = this.kept.get(id); if (c) { const n = c.cloneNode(); n.getContext('2d').drawImage(c, 0, 0); return n; }
    const k = Math.min(3, devicePixelRatio || 1), n = Math.round(w * k), R = n / 2, bev = .46, S = this.src, D = S.d, out = new ImageData(n, n), O = out.data;
    const at = (px, py, ch) => { px = px < 0 ? 0 : px > S.w - 1.01 ? S.w - 1.01 : px; py = py < 0 ? 0 : py > S.h - 1.01 ? S.h - 1.01 : py; const ix = px | 0, iy = py | 0, fx = px - ix, fy = py - iy, i = (iy * S.w + ix) * 4 + ch, j = i + S.w * 4; return (D[i] * (1 - fx) + D[i + 4] * fx) * (1 - fy) + (D[j] * (1 - fx) + D[j + 4] * fx) * fy; };
    /* how far light shifts at each distance from the edge: a rounded slab of glass, by Snell's law */
    const shift = new Float32Array(257), rim = new Float32Array(257);
    for (let i = 0; i <= 256; i++) { const t = Math.min(1, i / 256 / bev), q = 1 - t, q4 = q ** 4, hgt = (1 - q4) ** .25, slope = Math.min(7, q ** 3 / Math.max(.0012, (1 - q4) ** .75)), a = Math.atan(slope), b = Math.asin(Math.sin(a) / 1.5); shift[i] = Math.tan(a - b) * (hgt * bev * .9 + .5); rim[i] = q ** 5; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const dx = (i + .5 - R) / R, dy = (j + .5 - R) / R, d = Math.hypot(dx, dy); if (d >= 1.02) continue;
      const e = Math.max(0, 1 - d), q = Math.min(256, e * 256 | 0), nx = d ? dx / d : 0, ny = d ? dy / d : 0, s = shift[q] * w / 2, o = (j * n + i) * 4, px = x + (i + .5) / k, py = y + (j + .5) / k;
      const m = -.72 * nx - .69 * ny, light = rim[q] * (Math.max(0, m) ** 2 * 150 + Math.max(0, -m) ** 3 * 95) + (1 - e) ** 3 * 9 + 13 + (dy < 0 ? -dy * 9 : 0);
      for (let ch = 0; ch < 3; ch++) { const f = s * (1 + ch * .07); O[o + ch] = at(px - nx * f, py - ny * f, ch) * .9 + light; }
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
