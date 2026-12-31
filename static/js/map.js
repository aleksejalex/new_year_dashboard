import { light, rnd, wxKind, TAU } from './draw.js';
// The world is painted in the background (mappaint.js) and here only moved and scaled, which even old graphics chips do smoothly.
// When the camera reaches a region, a sharp close-up painted in the meantime fades in.
const BW = 4096, LAT0 = 80, LAT1 = -57;
const miller = a => 1.25 * Math.log(Math.tan(Math.PI / 4 + .4 * a * Math.PI / 180)), K = BW / TAU, TOP = miller(LAT0) * K;
const BH = Math.round(TOP - miller(LAT1) * K);
export const px = lon => (lon + 180) / 360 * BW, py = lat => TOP - miller(Math.max(LAT1 - 3, Math.min(LAT0 + 4, lat))) * K;
const SEA = '#050b18';
let shapes = [], parts = [], small = null, fresh = 0, changed = false, busy = false;
export let zones = [];                       // every UTC offset, earliest midnight first
export let major = [];

/** Asks the painter for a job. Without worker support the same code runs here, in small steps. */
let ask;
async function painter() {
  const plain = async () => { const m = await import('./mappaint.js'), jobs = { init: m.init, world: m.whole_world, close: m.close_up }; let line = Promise.resolve(); return (job, ...args) => line = line.catch(() => {}).then(() => jobs[job](...args)); };
  if (!globalThis.Worker || !globalThis.OffscreenCanvas) return plain();
  return new Promise(ok => {
    let n = 0, w; const open = new Map(); try { w = new Worker(new URL('mappaint.js', import.meta.url), { type: 'module' }); } catch { return ok(plain()); }
    w.onerror = () => { for (const [, no] of open.values()) no(Error('painter stopped')); open.clear(); ok(plain()); ask = null; };
    w.onmessage = ({ data: { id, r, e } }) => { const [yes, no] = open.get(id) || []; open.delete(id); e ? no?.(Error(e)) : yes?.(r); };
    ok((job, ...args) => new Promise((yes, no) => { open.set(++n, [yes, no]); w.postMessage({ id: n, job, args }); }));
  });
}
export async function loadMap() {
  const [m, c] = await Promise.all(['map', 'cities'].map(f => fetch(`data/${f}.json`).then(r => r.json())));
  major = c.major.map(x => ({ ...x, x: px(x.g), y: py(x.a) }));
  shapes = m.shapes.map(s => ({ o: s.o, state: 'wait' }));
  const rings = m.shapes.map(s => s.r.map(r => r.map((v, i) => i % 2 ? py(v / 50) : px(v / 50))));
  const begin = async () => { ask = await painter(); await ask('init', { BW, BH, K, TOP, rings }); take(await ask('world', shapes.map(s => s.state), sunAt(Date.now()))); };
  try { await begin(); } catch { globalThis.Worker = undefined; await begin(); }       // painter broken: do it here
  const offs = [...new Set([...shapes.map(s => s.o), ...major.map(x => x.o)])].sort((a, b) => b - a);
  zones = offs.map(o => ({ o, at: Date.UTC(2027, 0, 1) - o * 60000, cities: major.filter(x => x.o === o) })).filter(z => z.cities.length);
}
function take(w) { for (const p of parts) p.i.close(); small?.close(); ({ parts, small } = w); fresh = 0; }
/** Where the sun stands overhead right now: latitude and longitude in degrees. Good to about a quarter of a degree in these days. */
export function sunAt(now) { const day = (now - Date.UTC(2026, 11, 31)) / 864e5; return { dec: -(23.1 - .08 * day), noon: ((180 - (day % 1) * 360 + .8 + 540) % 360) - 180 }; }
/** Sunrise and sunset in minutes of local time, or 'up' / 'down' if the sun does neither today. */
export function sunTimes(c, now) {
  const { dec } = sunAt(now), s = Math.sin(dec * R), k = (Math.sin(-.833 * R) - Math.sin(c.a * R) * s) / (Math.cos(c.a * R) * Math.cos(dec * R)); if (k > 1) return 'down'; if (k < -1) return 'up';
  const noon = 720 - c.g * 4 + 3.2 + c.o, half = Math.acos(k) / R * 4; return [noon - half, noon + half].map(v => (v + 1440) % 1440);
}
let sunSet = 0;                              // the moment for which the daylight was painted last
/** Recolours regions when the year reaches them, and moves the daylight every few minutes. */
function update(now) {
  const next = zones.find(z => z.at > now)?.o;
  for (const s of shapes) { const st = Date.UTC(2027, 0, 1) - s.o * 60000 <= now ? 'done' : s.o === next ? 'next' : 'wait'; if (st !== s.state) { s.state = st; changed = true; } }
  if (Math.abs(now - sunSet) > 24e4) changed = true;
  if (!changed || busy) return; busy = true; changed = false; sunSet = now;
  ask('world', shapes.map(s => s.state), sunAt(now)).then(take, () => { changed = true; }).finally(() => { setTimeout(() => { busy = false; }, 200); });
}
let close = null, clock = 0;
const drop = () => { close?.c.close(); close = null; };
function order(cam, W, H) {
  const mine = () => tour && (tour.legs.some(l => l.stop?.cam === cam) || tour.sharp === cam);
  ask('close', { x: cam.x, y: cam.y, s: cam.s }, W, H, shapes.map(s => s.state), sunAt(clock)).then(b => { if (mine()) { drop(); close = { c: b, cam }; } else b.close(); }, () => {});
}

// ---- midnight moments: both pictures of the place, before and after, are painted in advance, so its lights come on in the right second
let special = null;
export function prepareMoment(z, city, W, H) {
  special?.a?.close(); special?.b?.close(); const me = special = { z, city, at: z.at, cam: spotFor(city, W, H), W, H, a: null, b: null }, after = zones.find(x => x.at > z.at)?.o;
  const states = done => shapes.map(s => Date.UTC(2027, 0, 1) - s.o * 60000 < z.at || done && s.o === z.o ? 'done' : s.o === (done ? after : z.o) ? 'next' : 'wait');
  for (const [k, done] of [['a', false], ['b', true]]) ask('close', { ...me.cam }, W, H, states(done), sunAt(z.at)).then(b => { if (special === me) me[k] = b; else b.close(); }, () => {});
}
export function beginMoment(z, city, W, H) {
  if (special?.z !== z || special.W !== W || special.H !== H) prepareMoment(z, city, W, H);
  const from = view && view.W === W && view.H === H ? { ...view.cam } : world(W, H), st = { z, kind: 'nextUp', city, cam: special.cam }; touched = performance.now(); lines.clear(); drop();
  if (from.x - st.cam.x > BW / 2) from.x -= BW; if (st.cam.x - from.x > BW / 2) from.x += BW;
  tour = { free: true, moment: true, legs: [{ from, to: st.cam, d: 3.2, stop: st, fly: true }, { from: st.cam, to: st.cam, d: 1e9, stop: st }], i: 0, t: 0, W, H };
}
export function endMoment() { special?.a?.close(); special?.b?.close(); special = null; if (tour?.moment) tour = null; }

// ---- by hand: turn the wheel to zoom, drag to move, click a city to fly there. The tour goes on by itself after a while.
const FREE = 3e4, MAX = 5; let view = null, touched = 0, hover = null;
const bound = (c, W, H) => { const base = world(W, H); c.s = Math.min(MAX, Math.max(base.s, c.s)); c.y = Math.min(Math.max(BH - H * .3 / c.s, H / 2 / base.s), Math.max((tall(W, H) ? .34 : .5) * H / c.s, c.y)); if (c.x < 0) c.x += BW; if (c.x > BW) c.x -= BW; return c; };
function free() {                            // takes the camera over from the tour
  touched = performance.now(); if (tour?.free && !tour.legs[tour.i].stop) return tour; if (!view) return null;
  const cam = { ...view.cam }; tour = { free: true, legs: [{ from: cam, to: cam, d: 1e9, stop: null }], i: 0, t: 0, W: view.W, H: view.H, want: { ...cam }, still: 0 }; return tour;
}
export function zoomBy(f, x, y) {
  const t = free(); if (!t) return; const w = t.want, { W, H } = view, s = Math.min(MAX, Math.max(world(W, H).s, w.s * f)); x ??= W / 2; y ??= H / 2;
  w.x += (x - W / 2) * (1 / w.s - 1 / s); w.y += (y - H / 2) * (1 / w.s - 1 / s); w.s = s; t.still = 0;
}
export function dragBy(dx, dy) { const t = free(); if (!t) return; for (const c of [t.want, t.legs[0].to]) { c.x -= dx / c.s; c.y -= dy / c.s; } t.still = 0; }
export function cityAt(x, y) {
  if (!view) return null; let best = null, d = 16; const { cam, W, H } = view;
  for (const c of major) { let q = c.x - cam.x; if (q > BW / 2) q -= BW; if (q < -BW / 2) q += BW; const l = Math.hypot(W / 2 + q * cam.s - x, H / 2 + (c.y - cam.y) * cam.s - y); if (l < d) { d = l; best = c; } } return best;
}
export function pointAt(x, y) { hover = x === null ? null : { x, y, c: cityAt(x, y) }; return hover?.c; }
export function flyTo(city) {
  if (!view || !city) return; touched = performance.now(); const { W, H, cam } = view, st = { z: zones.find(z => z.o === city.o), kind: 'picked', city, cam: spotFor(city, W, H) }; if (!st.z) return;
  let from = { ...cam }; if (from.x - st.cam.x > BW / 2) from.x -= BW; if (st.cam.x - from.x > BW / 2) from.x += BW;
  const far = Math.hypot(from.x - st.cam.x, from.y - st.cam.y) * st.cam.s / W, d = Math.min(2.6, Math.max(.9, far * .8 + Math.abs(Math.log(from.s / st.cam.s))));
  lines.clear(); tour = { free: true, legs: [{ from, to: st.cam, d, stop: st, fly: true }, { from: st.cam, to: st.cam, d: 1e9, stop: st }], i: 0, t: 0, W, H }; order(st.cam, W, H);
}
const spotFor = (c, W, H) => { if (tall(W, H)) { const s = Math.max(1.15, W / 330); return { x: c.x, y: c.y + H * .25 / s, s }; } const s = W / 520; return { x: c.x + W * .15 / s, y: Math.min(BH - H / 2 / s, Math.max(H / 2 / s, c.y)), s }; };   // close-up: about 45 degrees of longitude, with the place left of the middle to leave room for the panel

// ---- camera tour: world, latest place in 2027, next place, world
const ease = q => q < .5 ? 4 * q ** 3 : 1 - (-2 * q + 2) ** 3 / 2;
let tour = null, turn = 0;
export function startTour() { tour = null; }
const tall = (W, H) => W < H * .95;             // upright screen: map above, panel below
const world = (W, H, x = BW / 2) => { if (tall(W, H)) { const s = Math.max(W / BW, H * .53 / BH); return { x, y: H * .34 / s, s }; } const s = Math.max(W / BW, H * .72 / BH); return { x: BW / 2, y: H / 2 / s, s }; };
function plan(now, W, H, len) {
  turn++; lines.clear();
  const past = zones.filter(z => z.at <= now), next = zones.find(z => z.at > now), stops = [];
  if (past.length) stops.push({ z: past.at(-1), kind: 'justNow' });
  if (next) stops.push({ z: next, kind: 'nextUp' });
  const base = world(W, H);
  for (const st of stops) { st.city = st.z.cities[turn % st.z.cities.length]; st.cam = spotFor(st.city, W, H); }
  if (tall(W, H) && stops.length) base.x = stops[0].city.x;
  const fly = 2.6, open = Math.max(3, len * .2), hold = Math.max(2.5, (len - open - fly * (stops.length + 1)) / Math.max(1, stops.length));
  const legs = [{ from: base, to: base, d: open, stop: null }]; let at = base;
  for (const st of stops) { legs.push({ from: at, to: st.cam, d: fly, stop: st, fly: true }, { from: st.cam, to: st.cam, d: hold, stop: st }); at = st.cam; }
  legs.push({ from: at, to: base, d: fly, stop: null, fly: true });
  tour = { legs, i: 0, t: 0, W, H }; drop(); fresh = 0;
}
function camera(leg, q) {
  const { from: a, to: b } = leg, e = ease(q);
  // Pull back a little on long jumps, so the flight passes over the globe instead of racing across it.
  const far = Math.hypot(a.x - b.x, a.y - b.y) / BW, s = Math.exp(Math.log(a.s) * (1 - e) + Math.log(b.s) * e) * (a.s > .9 && b.s > .9 ? 1 - Math.min(.8, far * 4) * Math.sin(Math.PI * e) : 1);
  // Move sideways early when zooming in, late when zooming out.
  const m = Math.abs(a.s - b.s) < .01 ? e : (1 / s - 1 / a.s) / (1 / b.s - 1 / a.s);
  return { x: a.x + (b.x - a.x) * m, y: a.y + (b.y - a.y) * m, s };
}

const flakes = [...Array(97)].map(() => [rnd(-1, 1), rnd(), rnd(.6, 1.3)]);
export function drawMap(ctx, W, H, dt, now, time, opt) {
  clock = now; update(now); if (tour?.free && performance.now() - touched > FREE) tour = null;
  if (!tour || tour.W !== W || tour.H !== H) plan(now, W, H, opt.length);
  tour.t += dt; let leg = tour.legs[tour.i];
  if (tour.t >= leg.d) {
    tour.t = 0; tour.i++;
    if (tour.i >= tour.legs.length) plan(now, W, H, opt.length);
    leg = tour.legs[tour.i];
    if (leg.fly && leg.stop) {
      drop(); order(leg.stop.cam, W, H);
    }
  }
  if (tour.want) {                              // glide after the hand, then ask for a sharp picture once it rests
    const c = leg.to, w = bound(tour.want, W, H), k = 1 - Math.exp(-dt * 11); let dx = w.x - c.x; if (dx > BW / 2) c.x += BW; if (dx < -BW / 2) c.x -= BW; dx = w.x - c.x;
    const moving = Math.abs(dx) * c.s > .3 || Math.abs(w.y - c.y) * c.s > .3 || Math.abs(Math.log(w.s / c.s)) > .002;
    if (moving) { c.x += dx * k; c.y += (w.y - c.y) * k; c.s *= (w.s / c.s) ** k; tour.still = 0; } else if ((tour.still += dt) > .3 && !tour.asked && c.s > .45) { tour.asked = true; Object.assign(c, w); tour.sharp = { ...c }; order(tour.sharp, W, H); }
    if (moving) tour.asked = false;
  }
  const cam = leg.fly ? camera(leg, Math.min(1, tour.t / leg.d)) : leg.to, held = !leg.fly && !!leg.stop;
  view = { cam, W, H };
  const X = x => { let d = x - cam.x; if (d > BW / 2) d -= BW; if (d < -BW / 2) d += BW; return W / 2 + d * cam.s; }, Y = y => H / 2 + (y - cam.y) * cam.s;

  if (fresh < parts.length) ctx.drawImage(parts[fresh++].i, 0, 0, 1, 1);     // hands the graphics chip one piece per picture, before the flight needs them all
  ctx.fillStyle = SEA; ctx.fillRect(0, 0, W, H);
  const fade = held && close && close.cam === leg.stop.cam ? Math.min(1, tour.t / .5) : 0;
  if (fade < 1) {
    const near = cam.s >= .45, f = small.width / BW;
    for (const wrap of [-BW, 0, BW]) {       // copy only the visible part
      const X0 = x => W / 2 + (x + wrap - cam.x) * cam.s, x0 = Math.max(0, cam.x - W / 2 / cam.s - wrap), x1 = Math.min(BW, cam.x + W / 2 / cam.s - wrap);
      const y0 = Math.max(0, cam.y - H / 2 / cam.s), y1 = Math.min(BH, cam.y + H / 2 / cam.s); if (x1 - x0 <= 1 || y1 <= y0) continue;
      if (!near) ctx.drawImage(small, x0 * f, y0 * f, (x1 - x0) * f, (y1 - y0) * f, X0(x0), Y(y0), (x1 - x0) * cam.s, (y1 - y0) * cam.s);
      else for (const p of parts) if (p.x < x1 && p.x + p.w > x0 && p.y < y1 && p.y + p.h > y0) {      // shared whole-pixel edges, so no seams
        const a = Math.round(X0(p.x)), b = Math.round(Y(p.y)); ctx.drawImage(p.i, a, b, Math.round(X0(p.x + p.w)) - a, Math.round(Y(p.y + p.h)) - b);
      }
    }
  }
  if (fade) { ctx.globalAlpha = fade; ctx.drawImage(close.c, 0, 0); ctx.globalAlpha = 1; }
  else if (tour.moment && held && special) {
    for (const [p, a] of [[special.a, Math.min(1, tour.t / .5)], [special.b, Math.min(1, (now - special.at) / 1800)]]) if (p && a > 0) { ctx.globalAlpha = a; ctx.drawImage(p, 0, 0); ctx.globalAlpha = 1; }
  } else if (tour.free && close) {                // the last sharp picture moves along, until the next one is ready
    const k = cam.s / close.cam.s, x = X(close.cam.x) - W / 2 * k, y = Y(close.cam.y) - H / 2 * k; if (k < 6 && x < W && x + W * k > 0) ctx.drawImage(close.c, x, y, W * k, H * k);
  }

  const up = tall(W, H);
  if (leg.stop && up) { const a = leg.fly ? Math.max(0, tour.t / leg.d * 2 - 1) : 1, g = ctx.createLinearGradient(0, H * .37, 0, H * .46); g.addColorStop(0, 'rgba(5,9,18,0)'); g.addColorStop(1, `rgba(5,9,18,${.88 * a})`); ctx.fillStyle = g; ctx.fillRect(0, H * .37, W, H); }
  else if (leg.stop) {                          // calm background behind the panel
    const a = leg.fly ? Math.max(0, tour.t / leg.d * 2 - 1) : 1, g = ctx.createLinearGradient(opt.panelX - W * .1, 0, opt.panelX + W * .06, 0);
    g.addColorStop(0, 'rgba(5,9,18,0)'); g.addColorStop(1, `rgba(5,9,18,${.8 * a})`); ctx.fillStyle = g; ctx.fillRect(opt.panelX - W * .1, 0, W, H);
  }
  hud(ctx, W, H, now, time, opt, { cam, leg, held, X, Y });
  return { stop: leg.stop, panel: !!leg.stop && (held || tour.t / leg.d > .86), snowing: major.filter(c => opt.weather[c.n] && wxKind(opt.weather[c.n][1]) === 'snow') };
}

// ---- the interface on top: grid, rulers, routes, target rings, name tags. Everything shows something real.
const INK = '#eaf3ff', GOLD = '#ffbe73', R = Math.PI / 180;
const lines = new Map();
function route(a, b) {                         // great circle, the way a plane would fly
  const key = [a.a, a.g, b.a, b.g].join(); if (lines.has(key)) return lines.get(key);
  const v = p => [Math.cos(p.a * R) * Math.cos(p.g * R), Math.cos(p.a * R) * Math.sin(p.g * R), Math.sin(p.a * R)], A = v(a), B = v(b);
  const w = Math.acos(Math.max(-1, Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2]))), out = [];
  for (let i = 0; i <= 80; i++) {
    const q = i / 80, f = w < 1e-4 ? 1 - q : Math.sin((1 - q) * w) / Math.sin(w), g = w < 1e-4 ? q : Math.sin(q * w) / Math.sin(w), P = A.map((c, k) => c * f + B[k] * g);
    out.push([px(Math.atan2(P[1], P[0]) / R), py(Math.asin(Math.max(-1, Math.min(1, P[2]))) / R)]);
  }
  lines.set(key, out); return out;
}
const widths = new Map(), wide = (ctx, text, size) => { const k = text + size; if (!widths.has(k)) widths.set(k, ctx.measureText(text).width); return widths.get(k); };
const degrees = (v, plus, minus) => `${Math.abs(Math.round(v))}°${v === 0 ? '' : v < 0 ? minus : plus}`;
function hud(ctx, W, H, now, time, opt, { cam, leg, held, X, Y }) {
  const up = tall(W, H), U = up ? Math.min(H, W * 1.25) : H, zoom = Math.min(1, Math.max(0, (cam.s - .5) / 1.6)), focus = leg.stop?.city, q = leg.fly ? ease(Math.min(1, tour.t / leg.d)) : 1, thin = Math.max(1, U * .0014), mono = Math.round(U * .021);
  const stroke = (a, color, fn, w = thin) => { ctx.globalAlpha = a; ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); fn(); ctx.stroke(); ctx.globalAlpha = 1; };
  const lon0 = (cam.x - W / 2 / cam.s) / BW * 360 - 180, lon1 = lon0 + W / cam.s / BW * 360, atX = lon => W / 2 + (px(lon) - cam.x) * cam.s;
  const step = cam.s > 1.4 ? 5 : cam.s > .7 ? 10 : 30, top = U * .035, foot = H * (up ? focus ? .42 : .74 : .76);

  // grid with small crosses, rulers along the top and the left edge
  stroke(.085, INK, () => {
    for (let l = Math.ceil(lon0 / step) * step; l <= lon1; l += step) { ctx.moveTo(atX(l), 0); ctx.lineTo(atX(l), H); }
    for (let a = -55; a <= 80; a += step === 30 ? 15 : step) { ctx.moveTo(0, Y(py(a))); ctx.lineTo(W, Y(py(a))); }
  }, 1);
  stroke(.4, INK, () => { for (let l = Math.ceil(lon0 / step) * step; l <= lon1; l += step) for (let a = -45; a <= 75; a += step === 30 ? 30 : step) { const x = atX(l), y = Y(py(a)); ctx.moveTo(x - 4, y); ctx.lineTo(x + 4, y); ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 4); } }, 1);
  if (zoom > .35) {
    ctx.font = `400 ${mono}px Plex, monospace`; ctx.fillStyle = INK; ctx.textBaseline = 'top';
    const show = (zoom - .35) / .65;
    stroke(.6 * show, INK, () => {
      for (let l = Math.ceil(lon0); l <= lon1; l++) { const x = atX(l); ctx.moveTo(x, 0); ctx.lineTo(x, l % 5 ? U * .008 : U * .02); }
      for (let a = -56; a < 80; a++) { const y = Y(py(a)); if (y > U * .05 && y < foot) { ctx.moveTo(0, y); ctx.lineTo(a % 5 ? U * .008 : U * .02, y); } }
    }, 1);
    ctx.globalAlpha = .75 * show;
    for (let l = Math.ceil(lon0 / 5) * 5; l <= lon1; l += 5) { const v = ((l + 540) % 360) - 180; ctx.fillText(degrees(v, 'E', 'W'), atX(l) + 5, U * .012); }
    for (let a = -55; a < 80; a += 5) { const y = Y(py(a)); if (y > U * .07 && y < foot) ctx.fillText(degrees(a, 'N', 'S'), U * .028, y - mono / 2); }
    ctx.globalAlpha = 1;
  }

  // the edge of the day, the place where the sun stands overhead, and the line of solar midnight
  const sun = sunAt(now), tanD = Math.tan(sun.dec * R), edge = lon => Math.atan(-Math.cos((lon - sun.noon) * R) / tanD) / R, words = opt.words;
  ctx.setLineDash([1, 5]); stroke(.42 - zoom * .2, '#ffe2ae', () => { const a = Math.floor(lon0 / 4) * 4; for (let l = a; l <= lon1 + 4; l += 4) { const x = atX(l), y = Y(py(edge(l))); l === a ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } }, thin * 1.2); ctx.setLineDash([]);
  if (zoom < .3) {
    const say = (text, x, y, color = INK) => { ctx.font = `400 ${mono}px Plex, monospace`; const w = ctx.measureText(text).width; ctx.textBaseline = 'top'; ctx.fillStyle = color; ctx.globalAlpha = .75; ctx.fillText(text, x + 8 + w > W ? x - 8 - w : x + 8, y); ctx.globalAlpha = 1; };
    const mx = X(px(((sun.noon + 540 + 180) % 360) - 180)), sx = X(px(sun.noon)), sy = Y(py(sun.dec));
    if (mx > 0 && mx < W) { ctx.setLineDash([2, 6]); stroke(.55, INK, () => { ctx.moveTo(mx, H * .13); ctx.lineTo(mx, foot - U * .02); }); ctx.setLineDash([]); say(words.midnight, mx, H * .135); }
    if (sx > 0 && sx < W && sy < foot - U * .07) { light(ctx, sx, sy, U * .05, '#ffe2ae', .5); stroke(.9, '#ffe2ae', () => { ctx.arc(sx, sy, U * .009, 0, TAU); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; ctx.moveTo(sx + Math.cos(a) * U * .014, sy + Math.sin(a) * U * .014); ctx.lineTo(sx + Math.cos(a) * U * .02, sy + Math.sin(a) * U * .02); } }); say(words.overhead, sx + U * .018, sy - mono / 2, '#ffe2ae'); }
  }

  // snow where it is really snowing: from the weather of the cities and of a grid over the northern land
  if (opt.snow) {
    ctx.fillStyle = '#ffffff'; const each = (opt.quality ? 9 : 6) + Math.round(zoom * 30) * (opt.quality ? 1 : .5);
    for (const [a, g, wide] of opt.snow) {
      const x = X(px(g)), rx = wide / 360 * BW * cam.s * .56, y = Y(py(a)), ry = Math.abs(Y(py(a - 2.8)) - y); if (x < -rx || x > W + rx || y < -ry || y > foot + ry) continue;
      for (let i = 0; i < each; i++) { const [u, v, z] = flakes[(i * 5 + Math.abs(Math.round(g + a))) % flakes.length], f = (v + time * .055 * z / (1 + zoom * 1.4)) % 1, d = U * (.0052 + .0042 * zoom) * z; light(ctx, x + (u + Math.sin(time * .6 + v * 9) * .06) * rx, y + (f * 2 - 1) * ry, d, '#ffffff', Math.sin(f * Math.PI)); }
    }
    ctx.globalAlpha = 1;
  }

  // routes from home to the places of this tour, with a pulse travelling along the active one
  for (const st of new Set(tour.legs.map(l => l.stop).filter(Boolean))) {
    const active = st === leg.stop, path = route(opt.home, st.city), n = active ? Math.max(2, Math.ceil(path.length * q)) : path.length;
    if (!active && focus) continue;
    stroke(active ? .85 : .5, st.kind === 'justNow' ? GOLD : '#a9d3ff', () => {
      let last = null; for (let i = 0; i < n; i++) { const x = X(path[i][0]), y = Y(path[i][1]); last === null || Math.abs(x - last) > W * .5 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); last = x; }
    }, thin * 1.2);
    const p = path[Math.floor((time * .35 % 1) * (n - 1))]; light(ctx, X(p[0]), Y(p[1]), U * .012, '#fff6e8', .9);
  }

  // readout: where the pointer or the middle of the picture is, and a true scale
  const at = hover && tour.free ? hover : { x: W / 2, y: H / 2 }, lon = ((((at.x - W / 2) / cam.s + cam.x) / BW * 360 + 720) % 360) - 180, lat = 2.5 * Math.atan(Math.exp(.8 * (TOP - (at.y - H / 2) / cam.s - cam.y) / K)) / R - 112.5;
  const kmPx = 40075 * Math.cos(lat * R) / BW / cam.s, km0 = [50, 100, 200, 500, 1000, 2000, 5000].find(v => v / kmPx > W * .055) || 5000, bar = km0 / kmPx, bx0 = W * .03, by0 = foot - mono * .4;
  stroke(.7, INK, () => { ctx.moveTo(bx0, by0 - 5); ctx.lineTo(bx0, by0); ctx.lineTo(bx0 + bar, by0); ctx.lineTo(bx0 + bar, by0 - 5); }); ctx.font = `400 ${mono}px Plex, monospace`; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = INK; ctx.globalAlpha = .75;
  const info = `${km0} ${opt.words.km}   ${Math.abs(lat).toFixed(1)}°${lat < 0 ? 'S' : 'N'} ${Math.abs(lon).toFixed(1)}°${lon < 0 ? 'W' : 'E'}   ×${(cam.s / world(W, H).s).toFixed(1)}`; ctx.fillText(info, bx0 + bar + 8, by0); ctx.globalAlpha = 1;

  const boxes = [[0, 0, W, H * (focus ? .06 : up ? .16 : .13)], [0, foot, W, H], [bx0, by0 - mono * 1.1, bx0 + bar + 8 + ctx.measureText(info).width, by0]]; if (focus) boxes.push(up ? [0, foot, W, H] : [opt.panelX - 10, 0, W, H]);
  const over = hover?.c, open = tour.free && !focus && cam.s > .75, sweep = held ? tour.t / 1.1 * W : W * 2, size = Math.round(H * (opt.party ? .034 : .028));
  const stops = tour.legs.map(l => l.stop?.city), seen = major.filter(c => { const x = X(c.x), y = Y(c.y); return x > 0 && x < W && y > 0 && y < foot; }).sort((a, b) => (b === focus) - (a === focus) || (b === over) - (a === over) || stops.includes(b) - stops.includes(a));
  if (focus) { const x = X(focus.x), y = Y(focus.y), r = H * .1; boxes.push([x - r, y - r, x + r, y + r]); }
  for (const c of seen) {
    const x = X(c.x), y = Y(c.y), age = now - (Date.UTC(2027, 0, 1) - c.o * 60000), done = age >= 0, w = opt.weather[c.n], color = done ? GOLD : INK;
    if (done) light(ctx, x, y, U * .02 * (1 + zoom * .6), '#ffd08a', .5 + .3 * Math.sin(time * 1.6 + c.x));
    if (done && age < 36e5 && opt.quality) {     // fresh into the New Year: small bursts
      const b = (time * .5 + c.x * .37) % 1, grow = 1 - (1 - b) ** 2.4, r = U * .058 * grow * (.45 + zoom * .75);
      stroke((1 - b) ** 1.3, ['#ffc071', '#ff8a8a', '#a9d3ff'][Math.floor(time * .5 + c.x * .37) % 3], () => { for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + c.x, l = r * (i % 2 ? .72 : 1), d = b * b * U * .012; ctx.moveTo(x + Math.cos(a) * l * .74, y + Math.sin(a) * l * .74 + d * .6); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l + d); } });
    }
    if (c === focus) continue;
    if (held || open || c === over || (!focus && stops.includes(c))) {   // name tag: marker, slanted line, underlined name
      if (x > sweep && c !== over) continue;
      const seenFor = held ? Math.min(1, Math.max(c === over ? 1 : 0, (sweep - x) / W / .3)) : 1, temp = w ? Math.round(w[0]) + '°' : '';
      ctx.font = `400 ${size}px Jost, sans-serif`; const nw = wide(ctx, opt.name(c.n), size); ctx.font = `400 ${Math.round(size * .82)}px Plex, monospace`; const tw = temp ? temp.length * Math.round(size * .82) * .6 + size * .45 : 0, full = nw + tw;
      for (const [sx, sy] of [[1, -1], [-1, -1], [1, 1], [-1, 1]]) {
        const d = U * .024, ax = x + sx * d, ay = y + sy * d, bx = sx > 0 ? ax : ax - full, by = ay - size * 1.18;
        if (bx < U * .07 || bx + full > W - 8 || boxes.some(b => bx - 6 < b[2] && bx + full + 6 > b[0] && by < b[3] && ay + 5 > b[1])) continue;
        boxes.push([bx, by, bx + full, ay + 4]);
        stroke(.8, color, () => { ctx.rect(x - 2.5, y - 2.5, 5, 5); ctx.moveTo(x + sx * 4, y + sy * 4); ctx.lineTo(ax, ay); ctx.lineTo(ax + sx * full * seenFor, ay); });
        ctx.textBaseline = 'alphabetic'; ctx.globalAlpha = seenFor; ctx.fillStyle = 'rgba(4,8,18,.5)'; ctx.fillRect(bx - 3, by, full + 6, size * 1.18 - 1);
        ctx.fillStyle = '#fff6e8'; ctx.font = `400 ${size}px Jost, sans-serif`; ctx.fillText(opt.name(c.n), bx, ay - size * .26); ctx.fillStyle = color; ctx.font = `400 ${Math.round(size * .82)}px Plex, monospace`; ctx.fillText(temp, bx + nw + size * .45, ay - size * .26); ctx.globalAlpha = 1; break;
      }
    } else if (!done) { ctx.fillStyle = INK; ctx.globalAlpha = .45; ctx.fillRect(x - 1, y - 1, 2, 2); ctx.globalAlpha = 1; }
  }
  if (!focus) return;

  // the target
  const x = X(focus.x), y = Y(focus.y), out = 1 - q, r = U * (.044 + out * .5), a = leg.fly ? .25 + .65 * q : .9, col = Date.UTC(2027, 0, 1) - focus.o * 60000 <= now ? GOLD : '#a9d3ff';
  stroke(leg.fly ? .5 * q : .2, INK, () => { ctx.moveTo(0, y); ctx.lineTo(x - r * 1.9, y); ctx.moveTo(x + r * 1.9, y); ctx.lineTo(W, y); ctx.moveTo(x, 0); ctx.lineTo(x, y - r * 1.9); ctx.moveTo(x, y + r * 1.9); ctx.lineTo(x, foot); }, 1);
  stroke(a, col, () => ctx.arc(x, y, r, 0, TAU), thin * 1.6);
  stroke(a * .8, INK, () => { for (let i = 0; i < 60; i++) { const b = i / 60 * TAU + time * .05 + out * 2, l = i % 5 ? 1.24 : 1.36; ctx.moveTo(x + Math.cos(b) * r * 1.16, y + Math.sin(b) * r * 1.16); ctx.lineTo(x + Math.cos(b) * r * l, y + Math.sin(b) * r * l); } });
  stroke(a, INK, () => { for (let i = 0; i < 3; i++) { const b = -time * .22 - out * 5 + i * TAU / 3; ctx.moveTo(x + Math.cos(b) * r * 1.62, y + Math.sin(b) * r * 1.62); ctx.arc(x, y, r * 1.62, b, b + .9); } }, thin * 1.6);
  if (!held) return;
  const km = 500, ring = km / (111.3 * Math.cos(focus.a * R)) / 360 * BW * cam.s, on = Math.min(1, tour.t / .7);        // a true distance ring
  ctx.setLineDash([3, 7]); stroke(.55 * on, INK, () => ctx.arc(x, y, ring, -TAU / 4, -TAU / 4 + TAU * ease(on))); ctx.setLineDash([]);
  ctx.font = `400 ${mono}px Plex, monospace`; ctx.textBaseline = 'middle'; const label = km + ' ' + opt.words.km, lw = ctx.measureText(label).width, ly = y + ring < foot - mono ? y + ring : y - ring;
  if (ly > U * .06) { ctx.globalAlpha = on; ctx.fillStyle = 'rgba(5,10,22,.8)'; ctx.fillRect(x - lw / 2 - 5, ly - mono * .7, lw + 10, mono * 1.4); ctx.fillStyle = INK; ctx.fillText(label, x - lw / 2, ly); ctx.globalAlpha = 1; }
  if (tour.t < .5) stroke(1 - tour.t * 2, '#ffffff', () => ctx.arc(x, y, r * (1 + tour.t * 5), 0, TAU), thin * 2);
  if (up) return;
  // connector to the panel, which hangs on this line
  const e = ease(Math.min(1, tour.t / .5)), kx = x + r * 1.62 * .7071, ky = y - r * 1.62 * .7071, py0 = H * .11, jx = Math.min(opt.panelX, kx + (ky - py0)), l1 = Math.hypot(jx - kx, py0 - ky), l2 = W * .97 - jx, go = e * (l1 + l2);
  stroke(.9, col, () => { const p = Math.min(1, go / l1); ctx.moveTo(kx, ky); ctx.lineTo(kx + (jx - kx) * p, ky + (py0 - ky) * p); if (go > l1) ctx.lineTo(jx + go - l1, py0); }, thin * 1.3);
  if (tour.t < 1.2) { const g = ctx.createLinearGradient(sweep - W * .12, 0, sweep, 0); g.addColorStop(0, 'rgba(200,225,255,0)'); g.addColorStop(1, 'rgba(200,225,255,.16)'); ctx.fillStyle = g; ctx.fillRect(sweep - W * .12, 0, W * .12, foot); }
}
