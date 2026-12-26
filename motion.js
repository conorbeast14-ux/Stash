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
/* Curves iPhone's graphics chip can run on its own, even while the app is busy. The first is the one Apple's sheets use. */
const SPRING = {
  screen: { ms: 480, css: 'cubic-bezier(.32,.72,0,1)' }, sheet: { ms: 440, css: 'cubic-bezier(.32,.72,0,1)' },
  soft: { ms: 520, css: 'cubic-bezier(.22,.7,.1,1)' }, quick: { ms: 260, css: 'cubic-bezier(.3,.5,.2,1)' }, pop: { ms: 380, css: 'cubic-bezier(.3,1.3,.5,1)' }
};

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
/* Lets buttons show their pressed state on iPhone. */
document.addEventListener('touchstart', () => {}, { passive: true });
