// Shared drawing: soft lights, snow with depth, fireworks, weather icons.
export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const TAU = Math.PI * 2;
export function sheet(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }

const glows = new Map();
export function light(ctx, x, y, r, color, a = 1) {      // round light that fades to nothing, drawn once per colour
  let c = glows.get(color);
  if (!c) {
    c = sheet(64, 64); const g = c.getContext('2d'), f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (let i = 0; i <= 10; i++) f.addColorStop(i / 10, color + Math.round(255 * (1 - i / 10) ** 2.6).toString(16).padStart(2, '0'));
    g.fillStyle = f; g.fillRect(0, 0, 64, 64); glows.set(color, c);
  }
  ctx.globalAlpha = a; ctx.drawImage(c, x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1;
}

// ---- snow. Three distances: fine dust far away, clear flakes in the middle, a few large blurred ones
// close to the lens. Every flake flutters by itself and all share the same slow gusts of wind.
let shapes = null;
function flakeShapes() {
  const make = (color, size, soft, lumps) => {
    const c = sheet(size, size), g = c.getContext('2d'), m = size / 2;
    g.filter = `blur(${size * soft}px)`; g.fillStyle = color;
    for (let i = 0; i < lumps; i++) { const a = rnd(TAU), d = rnd(size * .11); g.beginPath(); g.ellipse(m + Math.cos(a) * d, m + Math.sin(a) * d, size * rnd(.09, .17), size * rnd(.07, .13), rnd(TAU), 0, TAU); g.fill(); }
    return c;
  };
  const lens = color => { const c = sheet(96, 96), g = c.getContext('2d'); g.filter = 'blur(5px)'; g.fillStyle = color; g.beginPath(); g.ellipse(48, 48, 31, 29, rnd(TAU), 0, TAU); g.fill(); return c; };
  const set = color => ({ mid: [...Array(8)].map(() => make(color, 32, .045, 5)), near: [...Array(4)].map(() => lens(color)) });
  return { cold: set('#e6eefc'), warm: set('#ffdcae') };
}
const flakes = [];
let gust = 0;
/** warm = [x, y, radius] of a light source: flakes passing it take its colour. */
export function snow(ctx, W, H, dt, amount, time, warm = null, speed = .7, lens = true) {
  dt *= speed; time *= .4 + speed * .6;
  shapes ??= flakeShapes();
  const u = H / 768;
  while (flakes.length < amount) {
    const r = Math.random(), k = r < .55 ? 0 : r < .95 ? 1 : 2;
    flakes.push({ k, x: rnd(-.1, 1.1), y: rnd(-.05, 1.05), z: Math.random(), p: rnd(TAU), f: rnd(.5, 1.5), n: Math.floor(rnd(8)), a: rnd(TAU), spin: rnd(-1.2, 1.2) });
  }
  flakes.length = Math.min(flakes.length, amount);
  gust = 14 + 20 * Math.sin(time * .21) + 12 * Math.sin(time * .53 + 1) + 7 * Math.sin(time * 1.13 + 2);
  for (const f of flakes) {
    if (f.k === 2 && !lens) continue;
    const depth = [.38, .75, 2.1][f.k] * (1 + f.z * .45);
    f.y += dt * (46 + 26 * f.z) * depth / 768;
    f.x += dt * (gust * depth + Math.sin(time * f.f * 1.7 + f.p) * 20 * depth) / 1366;
    if (f.y > 1.06) { f.y = -.06; f.x = rnd(-.15, 1.1); }
    if (f.x > 1.12) f.x -= 1.24; else if (f.x < -.12) f.x += 1.24;
    const x = f.x * W, y = f.y * H, near = warm && Math.hypot(x - warm[0] * W, (y - warm[1] * H)) < warm[2] * H;
    const set = near ? shapes.warm : shapes.cold;
    if (f.k === 0) {
      const s = (1.1 + f.z * 1.1) * u; ctx.globalAlpha = (.28 + .4 * f.z) * (near ? 1.3 : 1); ctx.fillStyle = near ? '#ffe3bd' : '#dfe9fb'; ctx.fillRect(x, y, s, s);
    } else if (f.k === 1) {
      const s = (7 + f.z * 8) * u, a = f.a + time * f.spin * .6; ctx.globalAlpha = .55 + .4 * f.z;
      ctx.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), x, y); ctx.drawImage(set.mid[f.n], -s, -s, s * 2, s * 2); ctx.setTransform(1, 0, 0, 1, 0, 0);
    } else { const s = (11 + f.z * 20) * u; ctx.globalAlpha = .17 - .07 * f.z; ctx.drawImage(set.near[f.n % 4], x - s, y - s, s * 2, s * 2); }
  }
  ctx.globalAlpha = 1;
}

// ---- fireworks. Sparks leave trails on their own sheet; a tiny blurred copy of it adds the glow in the air.
export const HUES = ['#ffb347', '#ff4a4a', '#6fb7ff', '#7dffb0', '#ff86d6', '#fff1d6'];
const EMBER = '#ff7a2a';
export class Fireworks {
  constructor() { this.parts = []; this.rockets = []; this.wait = 0; this.next = 0; this.c = sheet(2, 2); this.g = this.c.getContext('2d'); this.b = sheet(2, 2); this.bg = this.b.getContext('2d'); this.onBurst = () => {}; }
  clear() { this.parts = []; this.rockets = []; this.wait = 0; this.g.clearRect(0, 0, this.c.width, this.c.height); }
  burst(x, y, size, quality) {
    const kind = this.next++ % 5, count = Math.round([70, 120, 190][quality] * (.55 + .45 * size)), hue = Math.floor(rnd(HUES.length)), other = HUES[(hue + 2) % HUES.length];
    const willow = kind === 2, color = willow ? '#ffc071' : HUES[hue], tilt = rnd(TAU);
    for (let i = 0; i < count; i++) {
      // Directions spread evenly over a sphere, seen from the side: this gives the round, deep look.
      const h = 1 - 2 * (i + .5) / count, a = i * 2.39996 + tilt, s = Math.sqrt(1 - h * h);
      const v = size * (willow ? .30 : .36) * rnd(.93, 1.05) * (kind === 1 && i % 3 === 0 ? .5 : 1);
      const dx = s * Math.cos(a), dy = h;
      this.parts.push({ x, y, vx: dx * v, vy: dy * v, life: 1, die: willow ? rnd(.26, .36) : rnd(.48, .68), drag: willow ? 1.5 : 1.75, grav: willow ? .062 : .085,
        c: kind === 1 && i % 3 === 0 ? other : color, glitter: kind === 4 || willow, w: rnd(.8, 1.25) });
    }
    light(this.g, x * this.H, y * this.H, this.H * .16 * size, '#fff1d6', 1);
    this.onBurst(willow ? 0 : hue, size, x);
  }
  draw(ctx, W, H, dt, rate, quality) {
    const k = [.5, .7, .9][quality], w = Math.round(W * k), h = Math.round(H * k), g = this.g;
    if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; this.b.width = w / 6; this.b.height = h / 6; }
    this.H = h; const wide = W / H, max = [500, 1100, 2000][quality];
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = `rgba(0,0,0,${Math.min(1, dt * 3.4)})`; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    this.wait -= dt;
    if (rate && this.wait <= 0 && this.parts.length < max) {
      this.wait = Math.random() < .25 ? .12 : rnd(.5, 1.5) / rate;       // now and then two at once
      this.rockets.push({ x: rnd(.1, .9) * wide, y: .8, top: rnd(.1, .36), vx: rnd(-.05, .05), s: rnd(.6, 1.15) });
    }
    this.rockets = this.rockets.filter(r => {
      const ox = r.x, oy = r.y; r.y -= dt * (.12 + (r.y - r.top) * 1.5); r.x += r.vx * dt;
      g.lineWidth = h * .002; g.strokeStyle = '#ffd9a0'; g.globalAlpha = .55; g.beginPath(); g.moveTo(ox * h, oy * h); g.lineTo(r.x * h, r.y * h); g.stroke(); g.globalAlpha = 1;
      if (r.y <= r.top + .015) { this.burst(r.x, r.y, r.s, quality); return false; } return true;
    });
    this.parts = this.parts.filter(p => {
      const ox = p.x, oy = p.y, d = Math.exp(-dt * p.drag); p.vx *= d; p.vy = p.vy * d + p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * p.die;
      if (p.life <= 0) return false;
      // White hot, then the colour of the salt, then a dying ember.
      g.strokeStyle = p.life > .9 ? '#ffffff' : p.life > .3 ? p.c : EMBER;
      g.globalAlpha = p.life > .3 ? Math.min(1, .35 + p.life) : p.life * 1.9 * (p.glitter ? (Math.random() < .4 ? 1.7 : .3) : 1);
      g.lineWidth = Math.max(.8, h * .0026 * p.w * (.45 + p.life * .7)); g.beginPath(); g.moveTo(ox * h, oy * h); g.lineTo(p.x * h, p.y * h + .2); g.stroke(); return true;
    });
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    const b = this.bg; b.clearRect(0, 0, this.b.width, this.b.height); b.drawImage(this.c, 0, 0, this.b.width, this.b.height);
    ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(this.c, 0, 0, W, H); ctx.globalAlpha = .75; ctx.drawImage(this.b, 0, 0, W, H); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}

// ---- weather, in thin lines like the lettering
export function wxKind(code) {
  return code === 0 ? 'clear' : code <= 2 ? 'mostly' : code === 3 ? 'cloudy' : code <= 48 ? 'fog'
    : [71, 73, 75, 77, 85, 86].includes(code) ? 'snow' : code >= 95 ? 'storm' : 'rain';
}
export function wxIcon(ctx, kind, s, night, time) {
  const x = s / 2, y = s / 2; ctx.clearRect(0, 0, s, s); ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = .036; ctx.strokeStyle = '#fff6e8';
  const P = (fn, color) => { if (color) ctx.strokeStyle = color; ctx.beginPath(); fn(); ctx.stroke(); };
  const sun = (cx, cy, r) => night
    ? P(() => { ctx.arc(cx, cy, r, -.35, Math.PI * 1.5 - .05); ctx.arc(cx + r * .62, cy - r * .42, r * .86, Math.PI * 1.19, .62, true); }, '#ffd9a3')
    : P(() => { ctx.arc(cx, cy, r, 0, TAU); for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + time * .05; ctx.moveTo(cx + Math.cos(a) * r * 1.4, cy + Math.sin(a) * r * 1.4); ctx.lineTo(cx + Math.cos(a) * r * 1.75, cy + Math.sin(a) * r * 1.75); } }, '#ffd9a3');
  const cloud = cy => P(() => { ctx.moveTo(-.27, cy + .17); ctx.arc(-.27, cy + .03, .14, Math.PI * .5, Math.PI * 1.42); ctx.arc(-.03, cy - .06, .22, Math.PI * 1.08, Math.PI * 1.9); ctx.arc(.25, cy + .04, .13, Math.PI * 1.45, Math.PI * .5); ctx.closePath(); }, '#fff6e8');
  if (kind === 'clear') sun(0, 0, .25);
  if (kind === 'mostly') { ctx.save(); ctx.beginPath(); ctx.rect(-.5, -.6, 1.2, .56); ctx.clip(); sun(.2, -.14, .17); ctx.restore(); cloud(.12); }
  if (kind === 'cloudy') cloud(0); if (['rain', 'snow', 'storm'].includes(kind)) cloud(-.13);
  if (kind === 'fog') for (let i = 0; i < 4; i++) P(() => { const o = Math.sin(time * .5 + i) * .05; ctx.moveTo(-.33 + o, -.24 + i * .16); ctx.lineTo(.33 + o, -.24 + i * .16); });
  if (['rain', 'snow', 'storm'].includes(kind)) for (let i = 0; i < 4; i++) {
    const q = (time * (kind === 'snow' ? .3 : .9) + i * .39) % 1, px = -.25 + i * .16, py = .14 + q * .28; ctx.globalAlpha = Math.sin(q * Math.PI);
    if (kind === 'snow') { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px + Math.sin(q * 5 + i) * .03, py, .026, 0, TAU); ctx.fill(); } else P(() => { ctx.moveTo(px, py); ctx.lineTo(px - .03, py + .08); }, '#a9d3ff');
  }
  ctx.restore();
}
