'use strict';
/* Motion. Everything moves on one smooth curve per gesture, like iOS, and can be caught mid-way without a jump. Only position, scale and opacity ever animate, which the phone's
   graphics chip handles on its own, so nothing stutters while the app is busy. */

const calm = matchMedia('(prefers-reduced-motion:reduce)');
const FPS = 60, FRAME = 1000 / FPS;

/* One step of a damped spring. response = seconds per swing, damping 1 = no bounce. */
function step(s, target, response, damping, dt = 1 / FPS) {
  const w = 2 * Math.PI / response, k = w * w, c = 2 * damping * w, n = 4, d = dt / n;
  for (let i = 0; i < n; i++) { s.v += (k * (target - s.x) - c * s.v) * d; s.x += s.v * d; }
  return s;
}
/* A real spring, worked out ahead of time and handed to the graphics chip as a curve, so it keeps moving even while the app is busy.
   response = how quick, damping = how settled (1 never overshoots), v = the speed it starts with, in trips per second. */
const LINEAR = CSS.supports('transition-timing-function', 'linear(0,1)'), sprung = new Map();
function spring(response, damping = 1, v = 0) {
  const id = [response, damping, v.toFixed(1)].join(); if (sprung.has(id)) return sprung.get(id);
  const s = { x: 0, v }, xs = [0]; for (let i = 0; i < 150; i++) { step(s, 1, response, damping); xs.push(s.x); if (Math.abs(s.x - 1) < .0016 && Math.abs(s.v) < .06) break; }
  xs[xs.length - 1] = 1; const keep = xs.filter((x, i) => i % 2 === 0 || i === xs.length - 1), n = keep.length - 1;
  const out = { ms: Math.round((xs.length - 1) * FRAME), css: LINEAR ? `linear(${keep.map((x, i) => i && i < n ? x.toFixed(4) + ' ' + (i / n * 100).toFixed(2) + '%' : x === 0 ? '0' : '1').join(',')})` : 'cubic-bezier(.25,.75,.2,1)' };
  if (!LINEAR) out.ms = Math.min(out.ms, 520); if (sprung.size > 60) sprung.clear(); sprung.set(id, out); return out;
}
const SPRING = { screen: spring(.46), sheet: spring(.42), soft: spring(.5), quick: spring(.26), pop: spring(.36, .72), tab: spring(.4, .82) };

/* Stop whatever is animating on el and report where it was. */
function hold(el) {
  const c = getComputedStyle(el), at = { transform: c.transform, opacity: c.opacity };
  el._glide?.cancel(); el._glide = null; return at;
}
/* Move el to a state from wherever it is right now, or from a given start. The end state is written to the
   element first and the animation plays on top, so when it finishes there is nothing left to snap back to. */
function glide(el, to, { from, sp = SPRING.screen, delay = 0 } = {}) {
  const now = hold(el), start = [from || Object.fromEntries(Object.keys(to).map(k => [k, now[k]]))].flat();
  for (const [k, v] of Object.entries(to)) el.style[k] = v === 'none' || (k === 'opacity' && +v === 1) ? '' : v;
  let a;
  if (calm.matches) { if (!('opacity' in to)) return Promise.resolve(); a = el.animate([{ opacity: start[0].opacity ?? 1 }, { opacity: to.opacity }], { duration: 140, fill: 'both' }); }
  else a = el.animate([...start, to], { duration: sp.ms, easing: sp.css, delay, fill: 'both' });
  el._glide = a;
  return a.finished.then(() => { if (el._glide === a) { el._glide = null; a.cancel(); } }, () => {});
}

/* Follow a finger. side: 'down' or 'right'. Lets normal scrolling win unless the drag clearly goes that way. */
function drag(el, { side, ready, move, end, edge }) {
  let on = 0, x0, y0, trail = [];
  el.addEventListener('touchstart', e => { const t = e.touches[0]; on = 0; if (e.touches.length > 1) return; x0 = t.clientX; y0 = t.clientY; trail = [[performance.now(), x0, y0]]; if ((!edge || x0 < edge) && ready(e)) on = 1; }, { passive: true });
  el.addEventListener('touchmove', e => {
    if (!on) return; const t = e.touches[0], dx = t.clientX - x0, dy = t.clientY - y0, along = side === 'down' ? dy : dx, across = Math.abs(side === 'down' ? dx : dy);
    if (on === 1) { if (Math.hypot(dx, dy) < 7) return; if (along <= 0 || along < across || !e.cancelable) { on = 0; return; } on = 2; }
    e.preventDefault(); trail.push([performance.now(), t.clientX, t.clientY]); if (trail.length > 6) trail.shift(); move(dx, dy);
  }, { passive: false });
  const up = () => { if (on !== 2) { on = 0; return; } on = 0; const a = trail[0], b = trail.at(-1), dt = Math.max(1, b[0] - a[0]) / 1000, idle = performance.now() - b[0] > 90; end({ dx: b[1] - x0, dy: b[2] - y0, vx: idle ? 0 : (b[1] - a[1]) / dt, vy: idle ? 0 : (b[2] - a[2]) / dt }); };
  el.addEventListener('touchend', up); el.addEventListener('touchcancel', up);
}

/* Count a number up or down to its new value. */
function roll(from, to, show, ms = 650) {
  if (from === to || calm.matches || document.visibilityState !== 'visible') return show(to);
  const t0 = performance.now(); show(from);
  const tick = t => { const p = Math.min(1, Math.max(0, (t - t0) / ms)), v = p === 1 ? to : Math.round(from + (to - from) * (1 - (1 - p) ** 4)); if (show(v) !== false && p < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
/* Numbers change the way a counter does: digits that differ slide out as the new ones slide in, digits that don't stay put. */
function tick(el, to, up = true) {
  const from = el.dataset.v ?? el.textContent; el.dataset.v = to; el._roll = null;
  if (from === to || !el.isConnected || calm.matches || document.visibilityState !== 'visible') { el.textContent = to; return; }
  const n = Math.max(from.length, to.length), a = from.padStart(n), b = to.padStart(n), d = up ? 1 : -1, all = []; let k = 0;
  el.replaceChildren(...[...b].map((c, i) => {
    if (c === a[i]) return c === ' ' ? '' : c;
    const w = document.createElement('span'), o = document.createElement('span'), e = document.createElement('span'); w.className = 'dg'; o.textContent = a[i]; e.textContent = c; w.append(o, e);
    all.push([o, e, k++]); return w;
  }));
  const run = el._roll = {}, sp = spring(.5, .88);
  Promise.all(all.flatMap(([o, e, i]) => [glide(o, { transform: `translate3d(0,${-62 * d}%,0)`, opacity: 0 }, { from: { transform: 'none', opacity: 1 }, sp, delay: i * 26 }), glide(e, { transform: 'none', opacity: 1 }, { from: { transform: `translate3d(0,${62 * d}%,0)`, opacity: 0 }, sp, delay: i * 26 })])).then(() => { if (el._roll === run) el.textContent = to; });
}
/* Lets buttons show their pressed state on iPhone. */
document.addEventListener('touchstart', () => {}, { passive: true });
