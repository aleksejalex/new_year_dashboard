"use strict";
// Snow in four states that turn into each other without losing volume (cubic metres):
//   flake  - light, carried by the wind, lands on whatever is below
//   ground - a field of depths: takes prints and tracks, slides when too steep, creeps round, packs down slowly
//   clump  - a loose lump with weight, speed and spin: falls, rolls, hits things, sticks, sinks into the ground
//   powder - the cloud thrown up by an impact. Only for the eye
const G = 9.81;
const Field = { x0: -3.6, y0: -2.3, nx: 200, ny: 192, d: .036 };
const wave = (() => { const R = seeded(77), k = Array.from({ length: 7 }, () => [(.4 + 1.3 * R()) / 5, R() * TAU, R() * TAU, .3 + .7 * R()]); return (x, y) => { let h = 0; for (const [f, d, p, a] of k) h += a * Math.sin(f * (x * Math.cos(d) + y * Math.sin(d)) * 1.5 + p); return h / 4; }; })();
/** The hills under the loose snow. */
const landAt = (x, y) => wave(x, y) * .2 * step01(.8, 4, Math.hypot(x, y * .8)) + .035 * Math.sin(x * 2.1 + y * 1.3) * Math.cos(y * 1.7 - x * .6) + Math.max(0, y - 6) * .055 + Math.max(0, Math.abs(x) - 5) * .05;

const Snow = {
  h: null, land: null, flow: null, out: null, dirty: null, mesh: null, row: 0, amount: 1, packed: 0, landed: 0,
  init() {
    const { nx, ny, d, x0, y0 } = Field, n = nx * ny; this.h = new Float32Array(n); this.land = new Float32Array(n); this.flow = new Uint8Array(n); this.out = new Float32Array(n * 3); this.dirty = new Uint8Array(ny).fill(1);
    const still = new Float32Array(n * 3), I = new Uint16Array((nx - 1) * (ny - 1) * 6); let q = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, x = x0 + i * d, y = y0 + j * d; this.land[k] = landAt(x, y); still.set([x, y, this.land[k]], k * 3); this.h[k] = (.008 * Math.sin(x * 9 + Math.sin(y * 6)) + .006 * Math.sin(y * 13 + x * 4)) * this.edge(i, j); }
    for (let j = ny - 2; j >= 0; j--) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; I.set([a, a + 1, a + nx, a + 1, a + nx + 1, a + nx], q); q += 6; }
    this.mesh = mesh([[still, [3]], [this.out, [3], 0]], I, true);
  },
  edge: (i, j) => Math.min(1, i / 9, j / 6, (Field.nx - 1 - i) / 9, (Field.ny - 1 - j) / 9),
  /** Height of the snow surface. */
  at(x, y) {
    const { x0, y0, d, nx, ny } = Field, u = (x - x0) / d, v = (y - y0) / d; if (u < 0 || v < 0 || u >= nx - 1 || v >= ny - 1) return landAt(x, y);
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * nx + i, { h, land } = this; return mix(mix(h[k] + land[k], h[k + 1] + land[k + 1], a), mix(h[k + nx] + land[k + nx], h[k + nx + 1] + land[k + nx + 1], a), b);
  },
  slope(x, y, e = .05) { return [(this.at(x + e, y) - this.at(x - e, y)) / (2 * e), (this.at(x, y + e) - this.at(x, y - e)) / (2 * e)]; },
  each(x, y, r, fn) {
    const { x0, y0, d, nx, ny } = Field, a = Math.max(1, Math.ceil((x - r - x0) / d)), b = Math.min(nx - 2, Math.floor((x + r - x0) / d)), c = Math.max(1, Math.ceil((y - r - y0) / d)), e = Math.min(ny - 2, Math.floor((y + r - y0) / d));
    for (let j = c; j <= e; j++) { this.dirty[j] = 1; for (let i = a; i <= b; i++) fn(j * nx + i, Math.hypot(x0 + i * d - x, y0 + j * d - y) / r, i, j); }
  },
  /** Adds a volume as a soft heap. */
  put(x, y, volume, r) { const { d } = Field; r = Math.max(r, d * 1.5); let sum = 0; const w = q => q >= 1 ? 0 : (1 - q * q) ** 2; this.each(x, y, r, (k, q) => { sum += w(q); }); if (sum > 0) this.each(x, y, r, (k, q) => { this.h[k] += volume / (d * d) * w(q) / sum; }); },
  /** Presses a round hollow down to the height z; returns the volume that gave way. A part of it rises as a rim. */
  press(x, y, r, z, rim = .5) {
    const { h, land } = this, dd = Field.d ** 2; let gone = 0;
    this.each(x, y, r, (k, q) => { if (q >= 1) return; const floor = z + r * .35 * q * q, low = land[k] - .11, cut = h[k] + land[k] - Math.max(floor, low); if (cut > 0) { h[k] -= cut; gone += cut; } });
    if (gone && rim) { let n = 0; this.each(x, y, r * 1.55, (k, q) => { if (q > .66 && q < 1) n++; }); if (n) this.each(x, y, r * 1.55, (k, q) => { if (q > .66 && q < 1) h[k] += gone * rim / n; }); }
    return gone * dd;
  },
  /** One pass over a third of the field. */
  settle(dt) {
    const { nx, ny, d } = Field, { h, land, flow, dirty } = this, first = this.row; this.row = (this.row + 1) % 3; const T = dt * 3, hold = .92 * d, rest = .62 * d, creep = Math.min(.12, T * .16), pack = T / 420;
    for (let i = 0; i < nx; i++) h[i] = h[(ny - 1) * nx + i] = 0;       // the rim stays level with the land around it
    for (let j = 0; j < ny; j++) h[j * nx] = h[j * nx + nx - 1] = 0;
    dirty[0] = dirty[ny - 1] = 1;
    for (let j = 1 + first; j < ny - 1; j += 3) {
      let moved = 0; const row = j * nx;
      for (let i = 1; i < nx - 1; i++) {
        const k = row + i; let z = h[k] + land[k];
        for (let s = 0; s < 4; s++) {
          const o = s === 0 ? k + 1 : s === 1 ? k - 1 : s === 2 ? k + nx : k - nx, down = z - h[o] - land[o]; if (down <= 0) continue;
          let m = 0; if (flow[k] ? down > rest : down > hold) { m = Math.min((down - rest) * .3, h[k] + .11); flow[k] = 5; flow[o] = Math.max(flow[o], 4); }
          m += down * creep * .22 * Math.min(1, Math.abs(h[k] - h[o]) / down); if (m <= 0) continue; h[k] -= m; h[o] += m; z -= m; if (m > 2e-4) { moved = 1; dirty[j + (s === 2 ? 1 : s === 3 ? -1 : 0)] = 1; }
        }
        if (flow[k]) flow[k]--;
        const a = h[k]; h[k] = a - (a > 0 ? a * (1 + a * 9) : a * .8) * pack;
        if (i < 9 || i > nx - 10 || j < 6 || j > ny - 10) h[k] *= 1 - .2 * (1 - this.edge(i, j));
      }
      if (moved || (frameNo + j) % 60 < 3) dirty[j] = 1;
    }
  },
  upload() {                  // only rows that changed are worked out again and sent
    const { nx, ny, d } = Field, { h, land, out, dirty } = this; let a = ny, b = -1;
    for (let j = 0; j < ny; j++) {
      if (!dirty[j] && !(j && dirty[j - 1] === 1) && !(j < ny - 1 && dirty[j + 1] === 1)) continue; a = Math.min(a, j); b = j;
      const up = j < ny - 1 ? nx : 0, dn = j ? nx : 0, row = j * nx, ky = 1 / (d * ((up ? 1 : 0) + (dn ? 1 : 0)));
      for (let i = 0; i < nx; i++) { const k = row + i, r = i < nx - 1 ? 1 : 0, l = i ? 1 : 0; out[k * 3] = h[k]; out[k * 3 + 1] = (h[k - l] + land[k - l] - h[k + r] - land[k + r]) / (d * (r + l)); out[k * 3 + 2] = (h[k - dn] + land[k - dn] - h[k + up] - land[k + up]) * ky; }
    }
    dirty.fill(0); if (b < 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh.b[1]); gl.bufferSubData(gl.ARRAY_BUFFER, a * nx * 12, out, a * nx * 3, (b - a + 1) * nx * 3);
  }
};

// ---------------------------------------------------------------- wind and flakes
const Wind = { x: 0, y: 0, t: 0, gust: 0 };
function blow(dt) { const t = Wind.t += dt; Wind.gust = Math.max(0, Math.sin(t * .11) * Math.sin(t * .047 + 1)) ** 3; Wind.x = .16 * Math.sin(t * .07) + .1 * Math.sin(t * .19 + 2) + .75 * Wind.gust; Wind.y = .08 * Math.sin(t * .09 + 4); }
const flakes = { n: 1500, p: null, v: null, k: null }, ROOM = { x: 3.4, y0: -2.9, y1: 4, top: 3.1 };
function initFlakes() { const n = flakes.n; flakes.p = new Float32Array(n * 3); flakes.v = new Float32Array(n * 3); flakes.k = new Float32Array(n * 3); for (let i = 0; i < n; i++) { flakes.p.set([rand(-ROOM.x, ROOM.x), rand(ROOM.y0, ROOM.y1), rand(0, ROOM.top)], i * 3); flakes.k.set([Math.random() ** 1.6, rand(TAU), rand(.7, 1.5)], i * 3); flakes.v[i * 3 + 2] = -.5; } }
function moveFlakes(dt, number, catchers) {
  const { p, v, k } = flakes, t = Wind.t, drop = 3.4e-5 * Snow.amount * 1100 / Math.max(300, number);      // one drawn flake stands for many
  for (let i = 0; i < number; i++) {
    const a = i * 3, big = k[a], ph = k[a + 1], f = k[a + 2], pull = Math.min(1, dt * (5 - 2.6 * big));      // small flakes follow the air at once
    const eddy = Math.sin(p[a + 2] * 1.9 + t * .8) * .12;
    v[a] += (Wind.x + eddy + Math.sin(t * 2.1 * f + ph) * .13 - v[a]) * pull; v[a + 1] += (Wind.y + Math.cos(t * 1.7 * f + ph * 1.7) * .13 - v[a + 1]) * pull; v[a + 2] += (-(.42 + .5 * big) - Math.sin(t * 2.6 * f + ph) * .07 - v[a + 2]) * pull;
    const x = p[a] += v[a] * dt, y = p[a + 1] += v[a + 1] * dt, z = p[a + 2] += v[a + 2] * dt; let gone = false;
    if (x > ROOM.x) p[a] -= 2 * ROOM.x; else if (x < -ROOM.x) p[a] += 2 * ROOM.x;
    if (z < 1.15) { for (const c of catchers) { const dx = x - c.p[0], dy = y - c.p[1], dz = z - c.p[2]; if (dx * dx + dy * dy + dz * dz < c.r * c.r) { c.snow = (c.snow || 0) + 1; gone = true; break; } } if (!gone && z < Snow.at(x, y)) { Snow.put(x, y, drop * (.5 + big * 1.6), .09); Snow.landed++; gone = true; } }
    if (gone || z < -1) { p[a] = rand(-ROOM.x, ROOM.x); p[a + 1] = rand(ROOM.y0, ROOM.y1); p[a + 2] = ROOM.top + rand(.3); }
  }
}

// ---------------------------------------------------------------- powder
const PUFFS = 260, puffs = Array.from({ length: PUFFS }, () => ({ life: 0, p: [0, 0, 0], v: [0, 0, 0], r: 0, k: 1, a: 1 })); let puffNext = 0;
function puff(p, v, r, a = 1, k = 1) { const q = puffs[puffNext = (puffNext + 1) % PUFFS]; q.p = [...p]; q.v = [...v]; q.r = r; q.life = 1; q.k = k; q.a = a; }
function burst(p, n, speed, r, a = .7) { for (let i = 0; i < n; i++) { const b = rand(TAU), s = speed * rand(.3, 1); puff([p[0] + Math.cos(b) * r, p[1] + Math.sin(b) * r, p[2] + rand(r)], [Math.cos(b) * s, Math.sin(b) * s, s * rand(.4, 1.2)], r * rand(.5, 1.1), a, rand(.7, 1.3)); } }
function movePuffs(dt) { for (const q of puffs) { if (q.life <= 0) continue; q.life -= dt * .9 * q.k; const s = Math.exp(-dt * 3.2); q.v[0] = (q.v[0] - Wind.x) * s + Wind.x; q.v[1] = (q.v[1] - Wind.y) * s + Wind.y; q.v[2] = (q.v[2] + .22) * s - .22; for (let i = 0; i < 3; i++) q.p[i] += q.v[i] * dt; } }

// ---------------------------------------------------------------- clumps
const CLUMPS = 170, clumps = [], volumeOf = r => 4.18879 * r * r * r, radiusOf = v => Math.cbrt(v / 4.18879);
function clump(p, v, r) {
  if (clumps.length >= CLUMPS) { const c = clumps.reduce((a, b) => b.r < a.r ? b : a); Snow.put(c.p[0], c.p[1], volumeOf(c.r), c.r * 1.8); clumps.splice(clumps.indexOf(c), 1); }
  const c = { p: [...p], v: [...v], r, turn: M4.chain(M4.rotX(rand(TAU)), M4.rotZ(rand(TAU))), w: [rand(-4, 4), rand(-4, 4), 0], rest: 0, shape: [rand(.8, 1.3), rand(.75, 1.1), rand(.6, .95)] }; clumps.push(c); return c;
}
/** solids: things that clumps bounce off: { p, r, hit(clump, speed) } */
function moveClumps(dt, solids) {
  for (let i = clumps.length - 1; i >= 0; i--) {
    const c = clumps[i], drag = Math.exp(-dt * .012 / c.r); c.v[2] -= G * dt; for (let a = 0; a < 3; a++) c.v[a] *= drag; c.p = add(c.p, c.v, dt);
    const speed = len(c.w); if (speed > .01) c.turn = M4.mul(M4.spin(c.w, speed * dt), c.turn);
    const ground = Snow.at(c.p[0], c.p[1]), deep = ground + c.r * .72 - c.p[2];
    if (deep > 0) {
      const [sx, sy] = Snow.slope(c.p[0], c.p[1]), n = unit([-sx, -sy, 1]), vn = dot(c.v, n); c.p[2] += deep;
      if (vn < 0) {
        if (vn < -1.1) {       // hard landing: a hollow, a cloud, and part of the lump stays
          const loss = clamp(-vn * .22, .2, .8) * volumeOf(c.r); Snow.press(c.p[0], c.p[1], c.r * 1.2, ground - c.r * .35, .6); Snow.put(c.p[0], c.p[1], loss, c.r * 2.2); burst([c.p[0], c.p[1], ground + .01], Math.min(7, 2 + c.r * 70), -vn * .3, c.r * 1.1); c.r = radiusOf(volumeOf(c.r) - loss);
        }
        c.v = add(c.v, n, -vn * 1.08);
      }
      const grip = Math.exp(-dt * 4.2); for (let a = 0; a < 3; a++) c.v[a] *= grip; c.w = [-c.v[1] / c.r, c.v[0] / c.r, 0];       // rolling without slipping
      if (len(c.v) < .22) c.rest += dt; else c.rest = Math.max(0, c.rest - dt);
      if (c.rest > .3) { const v = volumeOf(c.r), part = Math.min(v, v * dt * 2.8 + 4e-7); Snow.put(c.p[0], c.p[1], part, c.r * 1.9); c.r = radiusOf(Math.max(0, v - part)); }
    }
    if (c.by) c.age += dt; for (const s of solids) { if (s.ghost || c.by && s.owner === c.by && c.age < .35) continue; const d = sub(c.p, s.p), l = len(d), gap = c.r * .85 + s.r - l; if (gap > 0 && l > 1e-4) { const n = [d[0] / l, d[1] / l, d[2] / l], vn = dot(c.v, n); c.p = add(c.p, n, gap); if (vn < 0) { c.v = add(c.v, n, -vn * 1.25); if (vn < -.8) burst(add(c.p, n, -c.r), 2, .3, c.r * .8, .5); if (s.hit) s.hit(c, -vn, n); } } }
    for (let j = 0; j < i; j++) {
      const o = clumps[j], dx = c.p[0] - o.p[0], dy = c.p[1] - o.p[1], dz = c.p[2] - o.p[2], reach = (c.r + o.r) * .8, l2 = dx * dx + dy * dy + dz * dz; if (l2 > reach * reach || l2 < 1e-9) continue;
      const l = Math.sqrt(l2), n = [dx / l, dy / l, dz / l], a = volumeOf(c.r), b = volumeOf(o.r), vn = (c.v[0] - o.v[0]) * n[0] + (c.v[1] - o.v[1]) * n[1] + (c.v[2] - o.v[2]) * n[2];
      if (a + b < 5e-4 && Math.abs(vn) < .8) { for (let q = 0; q < 3; q++) { o.p[q] = (o.p[q] * b + c.p[q] * a) / (a + b); o.v[q] = (o.v[q] * b + c.v[q] * a) / (a + b); } o.r = radiusOf(a + b); c.r = 0; break; }      // soft touch: they stick together
      const gap = reach - l, ka = b / (a + b), kb = a / (a + b); c.p = add(c.p, n, gap * ka * .6); o.p = add(o.p, n, -gap * kb * .6); if (vn < 0) { c.v = add(c.v, n, -vn * ka); o.v = add(o.v, n, vn * kb); }
    }
    if (c.r < .006 || c.p[2] < -2) clumps.splice(i, 1);
  }
}

// ---------------------------------------------------------------- drawing
const SNOWLOOK = `uniform sampler2D grain;
// q: position in the snow's own space, so that the surface turns with a rolling ball
vec3 snow(vec3 p,vec3 n,vec3 q,vec3 qn,float ao,float near){vec3 a=abs(qn);vec2 uv=a.z>max(a.x,a.y)?q.xy:a.x>a.y?q.yz:q.xz;
 vec4 g1=texture(grain,uv*1.3),g2=texture(grain,uv*5.1+.37);vec2 g=(g1.rg-.5)*.5+(g2.rg-.5)*.62*near;vec3 t=normalize(cross(n,vec3(.31,.9,.2))),b=cross(n,t);vec3 m=normalize(n+t*g.x+b*g.y);
 vec3 e=light(p,m,.22)*ao;vec3 c=vec3(.84,.89,.97)*e;c+=vec3(.10,.15,.24)*e.b*(1.-ao*.5)*.5;
 vec3 v=normalize(p-eye);float s=texture(grain,uv*11.).b,w=fract(s*7.+dot(v,vec3(23.,17.,29.))*.6+dot(m,vec3(5.,3.,4.)));float gl=smoothstep(.978,.996,w)*step(.72,s)*near;return c+e*gl*2.6;}`;
const Draw = { lumps: [], balls: [], bits: [], data: new Float32Array(400 * 13), points: new Float32Array(4000 * 6) };
function initSnowDrawing() {
  const GROUNDFS = `in vec3 P;in vec3 N;in float A;void main(){float d=distance(P,eye);vec3 n=normalize(N);o=vec4(tone(haze(snow(P,n,P,n,A,smoothstep(9.,2.,d)),P)),1.);}`;
  const OCC = `uniform vec4 occ[12];float hidden(vec3 p,vec3 n){float a=1.;for(int i=0;i<12;i++){if(occ[i].w<=0.)continue;vec3 d=occ[i].xyz-p;float r2=occ[i].w*occ[i].w,l2=dot(d,d)+1e-4;if(l2>r2*16.)continue;a*=1.-clamp((dot(n,d)/sqrt(l2)*.6+.5)*r2/l2,0.,.82);}return a;}`;
  Draw.occ = OCC;
  Draw.ground = program(`in vec3 a;in vec3 h;out vec3 P;out vec3 N;out float A;${OCC}void main(){P=vec3(a.xy,a.z+h.x);N=normalize(vec3(h.yz,1.));A=hidden(P,N);gl_Position=VP*vec4(P,1.);}`, SNOWLOOK + GROUNDFS, ["a", "h"]);
  Draw.far = program(`in vec3 a;in vec3 n;out vec3 P;out vec3 N;out float A;void main(){P=a;N=n;A=1.;gl_Position=VP*vec4(a,1.);}`, SNOWLOOK + GROUNDFS, ["a", "n"]);
  const LV = `in vec3 a;in vec3 n;in vec4 i0;in vec4 i1;in vec4 i2;in float tint;`, place = `mat3 M=mat3(i0.xyz,i1.xyz,i2.xyz);vec3 dip,da=dent(a,tint,dip);P=M*da+vec3(i0.w,i1.w,i2.w);`;
  // Packed by paws, not turned on a lathe: shallow dents and bulges, different for every seed. dip: their slope, which bends the light as well.
  const DENT = `vec3 dent(vec3 a,float s,out vec3 g){vec3 k1=vec3(2.1,1.3,-1.7),k2=vec3(-1.9,2.9,1.5),k3=vec3(5.2,-4.1,3.7),k4=vec3(-6.3,5.5,8.1);vec4 f=vec4(dot(a,k1)+s*5.,dot(a,k2)+s*8.3,dot(a,k3)+s*3.1,dot(a,k4)+s*11.),m=vec4(.017,.016,.010,.0065);vec4 c=cos(f)*m;g=k1*c.x+k2*c.y+k3*c.z+k4*c.w;return a*(1.+dot(sin(f),m));}`;
  Draw.lump = program(`${LV}out vec3 P;out vec3 N;out vec3 Q;out vec3 K;out float A;${DENT}void main(){${place}vec3 w=normalize(n-(dip-n*dot(dip,n)));N=normalize(M*(w/vec3(dot(M[0],M[0]),dot(M[1],M[1]),dot(M[2],M[2]))));Q=a*length(M[0])+tint;K=n;A=.8+.2*clamp(N.z*.6+.7,0.,1.);gl_Position=VP*vec4(P,1.);}`,
    `in vec3 P;in vec3 N;in vec3 Q;in vec3 K;in float A;${SNOWLOOK}void main(){o=vec4(tone(haze(snow(P,normalize(N),Q,K,A,smoothstep(8.,2.,distance(P,eye))),P)),1.);}`, ["a", "n", "i0", "i1", "i2", "tint"]);
  Draw.lumpDark = program(`${LV}${DENT}void main(){vec3 P;${place}gl_Position=VP*vec4(P,1.);}`, "void main(){o=vec4(1.);}", ["a", "n", "i0", "i1", "i2", "tint"], true);
  const shape = (rows, around, bump, seed) => {
    const { P, I } = ballMesh(rows, around), R = seeded(seed), w = Array.from({ length: 9 }, () => [unit([R() - .5, R() - .5, R() - .5]), 2 + R() * 6, R() * TAU, R()]), f = p => { let s = 0; for (const [d, k, ph, a] of w) s += a * Math.sin(dot(d, p) * k + ph) / Math.sqrt(k); return 1 + bump * s; }, out = [];
    for (let i = 0; i < P.length; i += 3) { const p = [P[i], P[i + 1], P[i + 2]], e = .02, t = unit(cross(p, Math.abs(p[2]) < .9 ? [0, 0, 1] : [1, 0, 0])), b = cross(p, t), at = q => { const u = unit(q); const r = f(u); return [u[0] * r, u[1] * r, u[2] * r]; }; const c = at(p), n = unit(cross(sub(at(add(p, t, e)), c), sub(at(add(p, b, e)), c))); out.push(...c, ...(dot(n, p) < 0 ? [-n[0], -n[1], -n[2]] : n)); }
    return mesh([[new Float32Array(out), [3, 3]], [400 * 52, [4, 4, 4, 1], 1]], new Uint16Array(I));
  };
  Draw.rough = shape(12, 18, .2, 3); Draw.round = shape(24, 36, .022, 8); Draw.small = shape(9, 14, .02, 8);
  // land around the field: coarse, with the same edge points as the field; one row reaches under it, so that no gap shows
  const xs = [], ys = [], { x0, y0, d, nx, ny } = Field, x1 = x0 + d * (nx - 1), y1 = y0 + d * (ny - 1), P = [], I = [];
  for (let v = 34; v > .3; v *= .8) xs.push(x0 - v); for (let i = 0; i < nx; i += 4) xs.push(x0 + i * d); xs.push(x1); for (let v = .3; v < 36; v *= 1.25) xs.push(x1 + v);
  ys.push(y0 - 3, y0 - 1, y0 - .4); for (let i = 0; i < ny; i += 4) ys.push(y0 + i * d); ys.push(y1); for (let v = .25; v < 46; v *= 1.2) ys.push(y1 + v);
  for (const y of ys) for (const x of xs) { const e = .05; const under = x > x0 + .01 && x < x1 - .01 && y > y0 + .01 && y < y1 - .01; P.push(x, y, landAt(x, y) - (under ? .05 : 0), ...unit([landAt(x - e, y) - landAt(x + e, y), landAt(x, y - e) - landAt(x, y + e), 2 * e])); }
  for (let j = ys.length - 2; j >= 0; j--) for (let i = 0; i < xs.length - 1; i++) { if (xs[i] > x0 + .01 && xs[i + 1] < x1 - .01 && ys[j] > y0 + .01 && ys[j + 1] < y1 - .01) continue; const a = j * xs.length + i, b = a + xs.length; I.push(a, a + 1, b, a + 1, b + 1, b); }
  Draw.land = mesh([[new Float32Array(P), [3, 3]]], new Uint16Array(I));
  // flakes and powder: round soft points that take the light around them
  const glowAt = `vec3 air(vec3 p){vec3 l=lanP-p,t=treeP-p,c=cabP-p;return moonCol*.42+skyCol*1.2+lanC*.5/(dot(l,l)+.12)+treeC*.5/(dot(t,t)+.6)+cabC*.35/(dot(c,c)+.9);}`;
  Draw.point = program(`in vec4 a;in vec2 k;uniform float px;out vec4 C;flat out float soft;${glowAt}void main(){gl_Position=VP*vec4(a.xyz,1.);float d=gl_Position.w;gl_PointSize=clamp(px*a.w/max(d,.05),1.,px*.12);soft=k.y;float s=min(1.,px*a.w/max(d,.05));C=vec4(tone(air(a.xyz)*(k.y>.5?.9:1.25)),k.x*s*smoothstep(.35,.9,d)*exp(-max(0.,d-5.)*.09));}`,
    `in vec4 C;flat in float soft;void main(){float r=length(gl_PointCoord-.5)*2.,a=soft>.5?pow(max(0.,1.-r),1.6):smoothstep(1.,.3,r);a*=C.a;if(a<.004)discard;o=vec4(C.rgb,a);}`, ["a", "k"]);
  Draw.pointMesh = mesh([[Draw.points.byteLength, [4, 2]]], null, true);
  // snow in the distance: endless box that moves with the view, no work for the processor
  const R = seeded(4), D = []; for (let i = 0; i < 2600; i++) D.push(R(), R(), R(), R(), R() * TAU, .5 + R());
  Draw.veil = program(`in vec4 a;in vec2 k;uniform float px,time;uniform vec2 drift;out vec4 C;flat out float soft;${glowAt}void main(){vec3 b=vec3(15.,11.,5.2),p=a.xyz*b;p.z-=time*(.5+.35*a.w);p.xy+=drift+vec2(sin(time*k.y*1.6+k.x),cos(time*k.y*1.3+k.x))*.13;p=vec3(-7.5,1.2,-.2)+mod(p,b);gl_Position=VP*vec4(p,1.);float d=gl_Position.w,s=px*(.0095+.008*a.w)/max(d,.1);gl_PointSize=max(1.2,s);soft=0.;C=vec4(tone(air(p)*1.1),min(1.,s)*.75*exp(-max(0.,d-5.)*.07)*step(.05,p.z));}`,
    `in vec4 C;flat in float soft;void main(){float a=smoothstep(1.,.3,length(gl_PointCoord-.5)*2.)*C.a;if(a<.01)discard;o=vec4(C.rgb,a);}`, ["a", "k"]);
  Draw.veilMesh = mesh([[new Float32Array(D), [4, 2]]]);
}
/** One lump of snow: m places a ball of radius 1. */
const lump = (m, seed = 0, smooth = false) => (smooth === 2 ? Draw.bits : smooth ? Draw.balls : Draw.lumps).push([m, seed]), clearLumps = () => { Draw.lumps.length = Draw.balls.length = Draw.bits.length = 0; };
function drawLumps(dark) {
  for (const [list, shape] of [[Draw.lumps, Draw.rough], [Draw.balls, Draw.round], [Draw.bits, Draw.small]]) {
    const n = Math.min(400, list.length); if (!n) continue; const d = Draw.data; if (dark !== 2) { for (let i = 0; i < n; i++) { const [m, s] = list[i]; d.set([m[0], m[1], m[2], m[12], m[4], m[5], m[6], m[13], m[8], m[9], m[10], m[14], s], i * 13); } refill(shape.b[1], d, n * 13); }
    draw(shape, n);
  }
}
function drawPoints(px, number, time) {
  const q = Draw.points, { p, k } = flakes; let n = 0;
  for (let i = 0; i < number; i++) { const a = i * 3; q[n++] = p[a]; q[n++] = p[a + 1]; q[n++] = p[a + 2]; q[n++] = .0085 + .0115 * k[a]; q[n++] = .9; q[n++] = 0; }
  for (const c of puffs) if (c.life > 0) { q[n++] = c.p[0]; q[n++] = c.p[1]; q[n++] = c.p[2]; q[n++] = c.r * (4.4 - 2.6 * c.life); q[n++] = c.a * .5 * c.life * c.life; q[n++] = 1; }
  let u = use(Draw.veil); gl.uniform1f(u.px, px); gl.uniform1f(u.time, time); gl.uniform2f(u.drift, Draw.driftX = (Draw.driftX || 0) + Wind.x / 30, 0); gl.bindVertexArray(Draw.veilMesh.vao); gl.drawArrays(gl.POINTS, 0, Draw.veilMesh.count);
  refill(Draw.pointMesh.b[0], q, n); u = use(Draw.point); gl.uniform1f(u.px, px); gl.bindVertexArray(Draw.pointMesh.vao); gl.drawArrays(gl.POINTS, 0, n / 6);
}
