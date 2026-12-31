// Plays the rendered pictures. Each scene is one photo-like base plus layers of pure light that are added on top,
// so lamps can fade and twinkle while their light on the snow and the needles stays physically right.
import { sheet, light, rnd, HUES } from './draw.js';
const BASE = 'scenes/', FULL = ['clearing', 'trees', 'cabin', 'tree', 'year', 'flash'];
let info = null, W = 0, H = 0, img = {}, pic = {}, flashes = [], flashPics = [];
const file = name => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = BASE + name + '.webp'; });

export async function loadScenes() {
  const meta = await fetch(BASE + 'scenes.json').then(r => r.json());
  const names = [...FULL, ...Object.keys(meta.tree).map(n => 'tree_' + n)];
  const got = await Promise.all(names.map(file)); names.forEach((n, i) => { img[n] = got[i]; });
  info = meta; if (W) fitScenes(W, H);
}
export const ready = () => !!info;
export const spot = i => { part('tree'); const s = info?.spots[i]; return s && [s[0] * K.s + K.x, s[1] * K.s + K.y]; };
export const chimney = () => info && [info.cabin.chimney[0] * K.s + K.x, info.cabin.chimney[1] * K.s + K.y];

// The pictures cover the screen like a wallpaper. Everything is scaled once per window size, so later frames only copy.
let K = { s: 1, x: 0, y: 0 }, KS = null, edge = {};
const PART = { mid: [.5, .56], cabin: [.75, .47], tree: [.285, .5] };     // middle and width of what must be seen
export function fitScenes(w, h) {
  W = w; H = h; if (!info) return;
  const s = Math.max(W / info.w, H / info.h); K = { s, x: (W - info.w * s) / 2, y: H - info.h * s }; pic = {}; edge = {}; flashPics = []; KS = null; if (W >= H * .95) return;
  KS = {}; for (const [k, [cx, width]] of Object.entries(PART)) { const s = W / (width * info.w); KS[k] = { s, x: W / 2 - cx * info.w * s, y: k === 'tree' ? 0 : H - info.h * s }; }
}
const part = k => { if (KS) K = KS[k]; };
/** Continues the picture's edge colour over the rest of the screen. */
function beyond(ctx, name) {
  const p = box(name, all()), top = p.y > 0; if (!top && p.y + p.h >= H) return;
  if (!edge[name]) { const c = sheet(1, 1), g = c.getContext('2d'); g.drawImage(p.c, 0, top ? 0 : p.h - 3, p.w, 2, 0, 0, 1, 1); const [r, gr, b] = g.getImageData(0, 0, 1, 1).data; edge[name] = `rgb(${r},${gr},${b})`; }
  ctx.fillStyle = edge[name]; top ? ctx.fillRect(0, 0, W, p.y + 1) : ctx.fillRect(0, p.y + p.h - 1, W, H - p.y - p.h + 1);
}
function box(name, b) {                       // one picture placed at b = [x, y, w, h] of the original
  let p = pic[name];
  if (!p) {
    const x = Math.floor(b[0] * K.s + K.x), y = Math.floor(b[1] * K.s + K.y), w = Math.ceil(b[2] * K.s), h = Math.ceil(b[3] * K.s), c = sheet(w, h), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(img[name], 0, 0, w, h); p = pic[name] = { c, x, y, w, h };
  }
  return p;
}
const all = () => [0, 0, info.w, info.h];
const paint = (ctx, name, first) => { if (KS && first) beyond(ctx, name); const p = box(name, all()); ctx.drawImage(p.c, p.x, p.y); };
function add(ctx, name, b, a = 1) {
  if (a <= .004) return; const p = box(name, b);
  ctx.globalAlpha = Math.min(1, a); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(p.c, p.x, p.y);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
}
function stars(ctx, key, time) {
  ctx.fillStyle = '#dfe9ff';
  info['stars_' + key].forEach(([x, y, m], i) => { ctx.globalAlpha = (.18 + .75 * m) * (.72 + .28 * Math.sin(time * (.6 + i % 7 * .23) + i * 1.7)); const r = (.8 + m * 1.1) * K.s; ctx.fillRect(x * K.s + K.x, y * K.s + K.y, r, r); });
  ctx.globalAlpha = 1;
}

/** Midnight: fireworks behind the trees, their colours on the snow, and the year in lights. */
export function flash(hue, size) { const lit = flashes.reduce((a, f) => a + f.a, 0); flashes.push({ hue, a: Math.max(.04, Math.min(.26 * size, .42 - lit)) }); }
export function midnight(ctx, since, dt, time, fire) {
  part('mid'); paint(ctx, 'clearing', true); stars(ctx, 'clearing', time); fire(); paint(ctx, 'trees');
  flashes = flashes.filter(f => {
    let c = flashPics[f.hue]; const p = box('flash', all());
    if (!c || c.width !== p.w >> 1) {
      c = flashPics[f.hue] = sheet(p.w >> 1, p.h >> 1); const g = c.getContext('2d');
      g.drawImage(p.c, 0, 0, c.width, c.height); g.globalCompositeOperation = 'multiply'; g.fillStyle = HUES[f.hue]; g.fillRect(0, 0, c.width, c.height);
    }
    ctx.globalAlpha = f.a; ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(c, p.x, p.y, p.w, p.h); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    f.a *= Math.exp(-dt * 1.7); return f.a > .01;
  });
  // The sign stutters for a moment, like real tubes, then stays on.
  const s = since, on = s < .08 ? 0 : s < .16 ? .7 : s < .26 ? .1 : s < .36 ? .9 : s < .42 ? .35 : 1; add(ctx, 'year', all(), on * (.97 + .03 * Math.sin(time * 9)));
}
export function tree(ctx, time, active, reveal) {
  part('tree'); paint(ctx, 'tree', true);
  for (let g = 0; g < 5; g++) {
    const slow = .5 + .5 * Math.sin(time * (.55 + g * .13) + g * 2.1), quick = Math.max(0, Math.sin(time * (1.9 + g * .37) + g * 4)) ** 8;
    add(ctx, 'tree_g' + g, info.tree['g' + g], .62 + .38 * slow - .35 * quick);
  }
  add(ctx, 'tree_star', info.tree.star, .9 + .1 * Math.sin(time * 1.1));
  const p = spot(active); if (p) { ctx.globalCompositeOperation = 'lighter'; light(ctx, p[0], p[1], 46 * K.s, '#ffcf8a', .55 * reveal); ctx.globalCompositeOperation = 'source-over'; }
}
const puffs = [...Array(16)].map((_, i) => [i / 16, rnd(-1, 1), rnd(.8, 1.3)]);
export function cabin(ctx, time) {
  part('cabin'); paint(ctx, 'cabin', true); stars(ctx, 'cabin', time);
  const [x, y] = chimney();                              // smoke, drifting with the wind
  for (const [o, d, s] of puffs) { const q = (o + time * .05) % 1; light(ctx, x + (q * q * 130 + Math.sin(q * 7 + d * 3 + time * .2) * 12 * q) * K.s, y - q * 170 * K.s, (7 + q * 46) * s * K.s, '#9fb2d2', .20 * (1 - q) * Math.min(1, q * 9)); }
}
