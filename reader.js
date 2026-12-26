/* The card reader. A small neural network (PaddleOCR, Apache-2.0) that finds and reads printed text in a photo.
   It runs here, in the background, on this phone. Photos are never sent anywhere. */
import * as ort from './ort.mjs';

let ready = null;
const parts = { 'ort.wasm': 14.8, 'ai-find.onnx': 4.7, 'ai-read.onnx': 7.7 }, got = {};
async function grab(name) {
  const r = await fetch('./' + name); if (!r.ok) throw new Error('missing ' + name);
  const out = [], rd = r.body.getReader(); let n = 0, last = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); n += value.length; got[name] = n / 1e6; if (n - last > 4e5) { last = n; tell(); } }
  got[name] = parts[name]; tell(); const all = new Uint8Array(n); let o = 0; for (const c of out) { all.set(c, o); o += c.length; } return all;
}
const tell = () => { const t = Object.values(parts).reduce((a, b) => a + b), g = Object.entries(got).reduce((a, [k, v]) => a + Math.min(v, parts[k]), 0); postMessage({ progress: Math.min(1, g / t) }); };
const start = () => ready ||= (async () => {
  const [wasm, find, read] = await Promise.all(Object.keys(parts).map(grab));
  ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.wasm.wasmBinary = wasm.buffer; ort.env.logLevel = 'error';
  const o = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
  return { find: await ort.InferenceSession.create(find, o), read: await ort.InferenceSession.create(read, o) };
})().catch(e => { ready = null; throw e; });

/* A sampled pixel from the photo, smoothly blended between neighbours. */
function sample(im, x, y, out, i, n) {
  const { data: d, width: W, height: H } = im; x = x < 0 ? 0 : x > W - 1.001 ? W - 1.001 : x; y = y < 0 ? 0 : y > H - 1.001 ? H - 1.001 : y;
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, p = (y0 * W + x0) * 4, q = p + W * 4, a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, e = fx * fy;
  for (let k = 0; k < 3; k++) { const s = 2 - k; out[i + k * n] = d[p + s] * a + d[p + 4 + s] * b + d[q + s] * c + d[q + 4 + s] * e; } /* blue, green, red: the order the model learned */
}
function turn(im, quarter) {
  if (!quarter) return im; const { data, width: W, height: H } = im, w = quarter % 2 ? H : W, hh = quarter % 2 ? W : H, src = new Uint32Array(data.buffer, data.byteOffset, W * H), out = new Uint32Array(w * hh);
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) out[y * w + x] = quarter === 1 ? src[(H - 1 - x) * W + y] : quarter === 2 ? src[(H - 1 - y) * W + W - 1 - x] : src[x * W + W - 1 - y];
  return { data: new Uint8ClampedArray(out.buffer), width: w, height: hh };
}
/* The tightest tilted rectangle around a blob of points. */
function tilt(pts) {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = l => { const o = []; for (const p of l) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (p[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (p[0] - o.at(-2)[0]) <= 0) o.pop(); o.push(p); } o.pop(); return o; };
  const hull = [...half(pts), ...half([...pts].reverse())]; let best = null;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length], t = Math.atan2(b[1] - a[1], b[0] - a[0]), c = Math.cos(t), s = Math.sin(t); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const [x, y] of hull) { const u = x * c + y * s, v = -x * s + y * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const area = (u1 - u0) * (v1 - v0); if (!best || area < best.area) best = { area, cx: (u0 + u1) / 2 * c - (v0 + v1) / 2 * s, cy: (u0 + u1) / 2 * s + (v0 + v1) / 2 * c, w: u1 - u0, h: v1 - v0, t };
  }
  if (!best) return null; let { w, h, t } = best; while (t > Math.PI / 4) { t -= Math.PI / 2; [w, h] = [h, w]; } while (t <= -Math.PI / 4) { t += Math.PI / 2; [w, h] = [h, w]; }
  return { cx: best.cx, cy: best.cy, w, h, t };
}
async function findText(M, im, side) {
  const k = side / Math.max(im.width, im.height), W = Math.max(32, Math.round(im.width * k / 32) * 32), H = Math.max(32, Math.round(im.height * k / 32) * 32), n = W * H, x = new Float32Array(3 * n), sx = im.width / W, sy = im.height / H;
  const mean = [.485, .456, .406], sd = [.229, .224, .225], step = Math.max(1, Math.round(Math.max(sx, sy))), tmp = new Float32Array(3);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    let a = 0, b = 0, c = 0; for (let v = 0; v < step; v++) for (let u = 0; u < step; u++) { sample(im, (i + (u + .5) / step) * sx - .5, (j + (v + .5) / step) * sy - .5, tmp, 0, 1); a += tmp[0]; b += tmp[1]; c += tmp[2]; }
    const q = step * step * 255, p = j * W + i; x[p] = (a / q - mean[0]) / sd[0]; x[p + n] = (b / q - mean[1]) / sd[1]; x[p + 2 * n] = (c / q - mean[2]) / sd[2];
  }
  const r = await M.find.run({ [M.find.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, H, W]) }), map = r[M.find.outputNames[0]].data, seen = new Uint8Array(n), out = [], st = [];
  for (let p0 = 0; p0 < n; p0++) {
    if (seen[p0] || map[p0] < .3) continue; seen[p0] = 1; st.push(p0); const lo = new Map(), hi = new Map(); let sum = 0, cnt = 0;
    while (st.length) { const p = st.pop(), px = p % W, py = p / W | 0; sum += map[p]; cnt++; if (!(lo.get(py) <= px)) lo.set(py, px); if (!(hi.get(py) >= px)) hi.set(py, px); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = px + dx, b = py + dy, q = b * W + a; if (a >= 0 && b >= 0 && a < W && b < H && !seen[q] && map[q] >= .3) { seen[q] = 1; st.push(q); } } }
    if (cnt < 12 || sum / cnt < .5) continue; const pts = []; for (const [y, a] of lo) { pts.push([a, y], [hi.get(y) + 1, y], [a, y + 1], [hi.get(y) + 1, y + 1]); }
    const b = tilt(pts); if (!b || Math.min(b.w, b.h) < 3) continue; const grow = b.w * b.h * 1.7 / (2 * (b.w + b.h)); /* the model marks the core of each line, so widen it back out */
    out.push({ cx: b.cx * sx, cy: b.cy * sy, w: (b.w + 2 * grow) * sx, h: (b.h + 2 * grow) * sy, t: b.t });
  }
  return out;
}
const LETTERS = ['', ...'0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~!"#$%&\'()*+,-./ ', ' '];
async function readLine(M, im, b) {
  const H = 48, W = Math.min(1600, Math.max(48, Math.round(H * b.w / b.h))), n = W * H, x = new Float32Array(3 * n), c = Math.cos(b.t), s = Math.sin(b.t);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const u = ((i + .5) / W - .5) * b.w, v = ((j + .5) / H - .5) * b.h; sample(im, b.cx + u * c - v * s - .5, b.cy + u * s + v * c - .5, x, j * W + i, n); }
  for (let i = 0; i < x.length; i++) x[i] = (x[i] / 255 - .5) / .5;
  const r = await M.read.run({ [M.read.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, H, W]) }), o = r[M.read.outputNames[0]], [, T, C] = o.dims, d = o.data; let text = '', last = 0; const sure = [];
  for (let t = 0; t < T; t++) { let m = 0, v = -1; for (let k = 0; k < C; k++) if (d[t * C + k] > v) { v = d[t * C + k]; m = k; } if (m && m !== last) { text += LETTERS[m] ?? ''; sure.push(v); } last = m; }
  return { text, conf: sure.length ? sure.reduce((a, b) => a + b, 0) / sure.length : 0, low: Math.min(1, ...sure.filter((_, i) => text[i] !== ' ')) };
}
/* Work out which way up the photo is by seeing which way reads best, then read everything. */
async function readAll(im, side) {
  const M = await start(); let boxes = await findText(M, im, side), quarter = 0;
  const top = b => [...b].sort((a, z) => z.w * z.h - a.w * a.h).slice(0, 5), score = async (img, b) => { let s = 0; for (const x of top(b)) { const r = await readLine(M, img, x); s += r.conf * Math.min(1, r.text.length / 4); } return b.length ? s / Math.min(5, b.length) : 0; };
  if (boxes.length) {
    const tall = boxes.filter(b => b.h > b.w * 1.6).length > boxes.length / 2, tries = tall ? [1, 3] : [0, 2]; let best = tall ? -1 : await score(im, boxes);
    if (tall || best < .82) for (const q of tall ? tries : [2]) { const img = turn(im, q), b = await findText(M, img, side), v = await score(img, b); if (v > best + .03) { best = v; quarter = q; boxes = b; } }
  }
  const img = turn(im, quarter), lines = []; boxes = boxes.filter(b => b.w > b.h * .6 && b.h > 5).sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 48);
  for (const b of boxes) { const r = await readLine(M, img, b); if (!r.text.trim() || r.conf <= .5) continue;
    /* Anything with digits is read a second time, framed a little differently. If the two disagree, the app asks you to check it. */
    let same = true; if (/\d{3}/.test(r.text)) { const z = await readLine(M, img, { ...b, w: b.w * 1.025, h: b.h * 1.09 }); same = z.text.replace(/[^A-Za-z0-9]/g, '') === r.text.replace(/[^A-Za-z0-9]/g, ''); }
    lines.push({ ...r, same, text: r.text.trim(), x: b.cx - b.w / 2, y: b.cy - b.h / 2, w: b.w, h: b.h, t: b.t }); }
  return { lines, quarter, width: img.width, height: img.height };
}
let queue = Promise.resolve();
onmessage = e => { const { id, image, side = 960 } = e.data; queue = queue.then(async () => { try { postMessage({ id, ...(image ? await readAll(image, side) : (await start(), { ok: true })) }); } catch (x) { postMessage({ id, error: String(x && x.message || x) }); } }); };
