// Paints the Earth for the map: moonlit where midnight is still to come, city lights where 2027 has begun, and daylight where the sun is up now.
// Runs as a background worker, so that not even a slow processor makes the picture stutter. map.js uses it directly if workers are missing.
const SEA = '#050b18', T = 512, CPU = { alpha: false, willReadFrequently: true };
const sheet = (w, h) => { if (globalThis.OffscreenCanvas) return new OffscreenCanvas(Math.round(w), Math.round(h)); const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };
// Decoded once. A plain <img> may be decoded again on every use.
const picture = async n => { const r = await fetch(new URL(`../earth/${n}.webp`, import.meta.url)); if (!r.ok) throw Error(n); return createImageBitmap(await r.blob()); };
const breathe = () => new Promise(r => setTimeout(r));
let BW, BH, K, TOP, earth, shapes, world, g0, sunny, g1, tiles = new Map();

export async function init(o) {
  ({ BW, BH, K, TOP } = o); const [wait, done, day] = await Promise.all(['wait', 'done', 'day'].map(picture)); earth = { wait, done, day };
  shapes = o.rings.map(rings => {
    const p = new Path2D(), b = [1e9, 1e9, -1e9, -1e9];
    for (const r of rings) {
      for (let i = 0; i < r.length; i += 2) { const x = r[i], y = r[i + 1]; i ? p.lineTo(x, y) : p.moveTo(x, y); b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
      p.closePath();
    }
    return { p, b, state: 'wait' };
  });
  world = sheet(BW, BH); g0 = world.getContext('2d', CPU); g0.drawImage(wait, 0, 0, BW, BH);
  sunny = sheet(BW, BH); g1 = sunny.getContext('2d', CPU); g1.drawImage(day, 0, 0, BW, BH);
}
function paint(g, s, zoom, draw, day) {
  g.save(); g.clip(s.p, 'evenodd'); draw(g, day ? 'day' : s.state === 'done' ? 'done' : 'wait', s.b[0] - 1, s.b[1] - 1, s.b[2] + 1, s.b[3] + 1); g.restore();
  const wash = s.state === 'next' ? day ? 'rgba(80,165,255,.24)' : 'rgba(96,172,255,.17)' : s.state === 'done' && day ? 'rgba(255,150,40,.27)' : ''; if (wash) { g.fillStyle = wash; g.fill(s.p, 'evenodd'); }
  g.strokeStyle = s.state === 'done' ? `rgba(255,196,120,${day ? .42 : .20})` : s.state === 'next' ? 'rgba(150,205,255,.60)' : `rgba(150,185,240,${day ? .20 : .13})`; g.lineWidth = .8 / zoom; g.stroke(s.p);
}
/** How sunny it is, as a small see-through picture: 0 at night, full by day, soft through dawn and dusk. Covers a part of the map. */
function sunlight(sun, x0, y0, w, h) {
  const n = 160, m = Math.max(2, Math.round(n * h / w)), c = sheet(n, m), g = c.getContext('2d'), d = g.createImageData(n, m), R = Math.PI / 180; let low = 1, high = 0;
  for (let j = 0; j < m; j++) {
    const lat = 2.5 * Math.atan(Math.exp(.8 * (TOP - y0 - (j + .5) / m * h) / K)) - .625 * Math.PI, a = Math.sin(lat) * Math.sin(sun.dec * R), b = Math.cos(lat) * Math.cos(sun.dec * R);
    for (let i = 0; i < n; i++) { const lon = ((x0 + (i + .5) / n * w) / BW * 360 - 180 - sun.noon) * R, q = Math.min(1, Math.max(0, (a + b * Math.cos(lon) + .12) / .30)), v = q * q * (3 - 2 * q); d.data[(j * n + i) * 4 + 3] = v * 255; low = Math.min(low, v); high = Math.max(high, v); }
  }
  g.putImageData(d, 0, 0); return { c, low, high };
}
const whole = (g, kind, x0, y0, x1, y1) => { x0 = Math.max(0, x0); y0 = Math.max(0, y0); const w = Math.min(BW, x1) - x0, h = Math.min(BH, y1) - y0; if (w > 0 && h > 0) g.drawImage(earth[kind], x0, y0, w, h, x0, y0, w, h); };
// Close-ups use tiles with twice the detail; anything not loaded yet falls back to the whole picture.
const each = (x0, y0, x1, y1, fn) => { for (let y = Math.max(0, Math.floor(y0 / T)); y * T < Math.min(BH, y1); y++) for (let x = Math.max(0, Math.floor(x0 / T)); x * T < Math.min(BW, x1); x++) fn(x, y); };
function detail(g, kind, x0, y0, x1, y1) {
  whole(g, kind, x0, y0, x1, y1);
  each(x0, y0, x1, y1, (x, y) => { const i = tiles.get(`${kind}_${x}_${y}`); if (i?.width) g.drawImage(i, x * T, y * T, i.width / 2, i.height / 2); });
}
/** The whole world: one small picture and a set of pieces that the graphics chip can take one at a time. */
export async function whole_world(states, sun) {
  for (let i = 0; i < shapes.length; i++) if (shapes[i].state !== states[i]) { shapes[i].state = states[i]; paint(g0, shapes[i], 1, whole); paint(g1, shapes[i], 1, whole, true); if (!inWorker) await breathe(); }
  const parts = [], mini = sheet(BW / 3, BH / 3), gm = mini.getContext('2d', CPU), f = mini.width / BW; gm.imageSmoothingQuality = 'medium';
  for (let y = 0; y < BH; y += T) for (let x = 0; x < BW; x += T) {
    const w = Math.min(T, BW - x), h = Math.min(T, BH - y), m = sunlight(sun, x, y, w, h), out = sheet(w, h), g = out.getContext('2d', CPU);
    if (m.low < 1) g.drawImage(world, x, y, w, h, 0, 0, w, h);
    if (m.high > 0) g.drawImage(m.low < 1 ? lit(sunny, x, y, w, h, m.c) : sunny, ...(m.low < 1 ? [0, 0] : [x, y, w, h, 0, 0, w, h]));
    gm.drawImage(out, x * f, y * f, w * f + .5, h * f + .5); parts.push({ x, y, w, h, i: await createImageBitmap(out) }); if (!inWorker) await breathe();
  }
  return { parts, small: await createImageBitmap(mini) };
}
/** A piece of the daylight picture, cut out along the edge of the day. */
function lit(from, x, y, w, h, mask) { const c = sheet(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(from, x, y, w, h, 0, 0, w, h); g.globalCompositeOperation = 'destination-in'; g.drawImage(mask, 0, 0, w, h); return c; }
/** One sharp close-up, exactly as large as the window. */
export async function close_up(cam, W, H, states, sun) {
  const m = sunlight(sun, cam.x - W / 2 / cam.s, cam.y - H / 2 / cam.s, W / cam.s, H / cam.s), kinds = [...(m.low < 1 ? ['wait', 'done'] : []), ...(m.high > 0 ? ['day'] : [])];
  const want = new Map(), jobs = [], area = wrap => [cam.x - W / 2 / cam.s - wrap, cam.y - H / 2 / cam.s, cam.x + W / 2 / cam.s - wrap, cam.y + H / 2 / cam.s];
  for (const wrap of [-BW, 0, BW]) each(...area(wrap), (x, y) => { for (const kind of kinds) { const k = `${kind}_${x}_${y}`; want.set(k, tiles.get(k)); if (!want.get(k)) jobs.push(picture(k).then(i => want.set(k, i), () => {})); } });
  await Promise.all(jobs); for (const [k, i] of tiles) if (want.get(k) !== i) i?.close(); tiles = want;
  const one = async day => {
    const c = sheet(W, H), g = c.getContext('2d', CPU); g.fillStyle = SEA; g.fillRect(0, 0, W, H);
    for (const wrap of [-BW, 0, BW]) {
      g.setTransform(cam.s, 0, 0, cam.s, W / 2 + (wrap - cam.x) * cam.s, H / 2 - cam.y * cam.s); const [x0, y0, x1, y1] = area(wrap); detail(g, day ? 'day' : 'wait', x0, y0, x1, y1);
      for (let i = 0; i < shapes.length; i++) { const s = shapes[i]; if (s.b[2] > x0 && s.b[0] < x1 && s.b[3] > y0 && s.b[1] < y1) { paint(g, { ...s, state: states[i] }, cam.s, detail, day); if (!inWorker) await breathe(); } }
    }
    return c;
  };
  if (m.low === 1) return createImageBitmap(await one(true));
  const c = await one(false); if (m.high > 0) { const g = c.getContext('2d', CPU); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(lit(await one(true), 0, 0, c.width, c.height, m.c), 0, 0); }
  return createImageBitmap(c);
}
const jobs = { init, world: whole_world, close: close_up };
const inWorker = typeof document === 'undefined';
if (inWorker) {
  let line = Promise.resolve();                         // one job after the other
  onmessage = ({ data: { id, job, args } }) => { line = line.then(() => jobs[job](...args)).then(r => postMessage({ id, r }, r?.parts ? [...r.parts.map(p => p.i), r.small] : r?.close ? [r] : []), e => postMessage({ id, e: String(e) })); };
}
