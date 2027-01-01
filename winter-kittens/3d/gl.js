"use strict";
// Small 3D toolbox in plain WebGL 2: vectors, matrices, shaders with shared light, shadow maps, textures.
// World: metres, x to the right, y away from the viewer, z up.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k, step01 = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), pick = l => l[Math.floor(Math.random() * l.length)];
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.hypot(a[0], a[1], a[2]), unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---- matrices: 16 numbers, column after column
const M4 = {
  id: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  mul(a, b) { const o = new Array(16); for (let c = 0; c < 16; c += 4) for (let r = 0; r < 4; r++) o[c + r] = a[r] * b[c] + a[4 + r] * b[c + 1] + a[8 + r] * b[c + 2] + a[12 + r] * b[c + 3]; return o; },
  move: (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1],
  scale: (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1],
  rotX(a) { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; },
  rotY(a) { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1]; },          // positive: the nose goes up
  rotZ(a) { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; },
  axes: (x, y, z, p) => [...x, 0, ...y, 0, ...z, 0, ...p, 1],
  chain: (...m) => m.reduce((a, b) => M4.mul(a, b)),
  at: (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]],
  dir: (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2], m[1] * p[0] + m[5] * p[1] + m[9] * p[2], m[2] * p[0] + m[6] * p[1] + m[10] * p[2]],
  spin(w, a) { const l = len(w); if (l < 1e-6) return M4.id(); const [x, y, z] = [w[0] / l, w[1] / l, w[2] / l], c = Math.cos(a), s = Math.sin(a), t = 1 - c; return [t * x * x + c, t * x * y + s * z, t * x * z - s * y, 0, t * x * y - s * z, t * y * y + c, t * y * z + s * x, 0, t * x * z + s * y, t * y * z - s * x, t * z * z + c, 0, 0, 0, 0, 1]; },
  look(eye, to, up = [0, 0, 1]) { const f = unit(sub(to, eye)), r = unit(cross(f, up)), u = cross(r, f); return [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, eye), -dot(u, eye), dot(f, eye), 1]; },
  lens(fov, aspect, n, f) { const k = 1 / Math.tan(fov / 2); return [k / aspect, 0, 0, 0, 0, k, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]; },
  flat: (w, h, n, f) => [1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (n + f) / (n - f), 1]
};
/** Turns a rotation matrix back into clean right angles: many small turns add up small errors. */
function tidy(m) { const x = unit([m[0], m[1], m[2]]), z = unit(cross(x, [m[4], m[5], m[6]])), y = cross(z, x); return M4.axes(x, y, z, [0, 0, 0]); }

// ---------------------------------------------------------------- light. One description for all shaders.
const Light = {
  moonDir: unit([.34, .5, .66]), moon: [.3, .4, .62], sky: [.05, .075, .135], fog: [.03, .05, .105], skyTop: [.008, .016, .045],
  lantern: [1.42, -.02, 1.19], lanternColor: [1, .52, .19], lanternPower: .62, tree: [-1.95, 1.75, 1], treeColor: [1, .5, .19], treePower: .3,
  cabin: [2.3, 3.4, .9], cabinColor: [1, .44, .13], cabinPower: .5, exposure: 2.1, flicker: 1
};
const COMMON = `
uniform vec3 eye,moonDir,moonCol,skyCol,fogCol,lanP,lanC,treeP,treeC,cabP,cabC;uniform mat4 VP,SM,SS,SL;uniform float expo;uniform highp sampler2DShadow mapM,mapS,mapL;
float shade(highp sampler2DShadow s,vec4 q,float bias,float r){if(q.w<=0.)return 1.;vec3 c=q.xyz/q.w*.5+.5;if(c.x<.004||c.y<.004||c.x>.996||c.y>.996||c.z>1.)return 1.;c.z-=bias;

#ifdef VERT
 return texture(s,c);
#else
 return (texture(s,c+vec3(-r,-.4*r,0.))+texture(s,c+vec3(.4*r,-r,0.))+texture(s,c+vec3(r,.4*r,0.))+texture(s,c+vec3(-.4*r,r,0.)))*.25;
#endif
}
float one(highp sampler2DShadow s,vec4 q,float bias){vec3 c=q.xyz/q.w*.5+.5;if(c.x<.004||c.y<.004||c.x>.996||c.y>.996||c.z>1.)return 1.;c.z-=bias;return texture(s,c);}
float sawMoon=1.,sawLantern=1.;                       // kept, so that nobody has to look twice
float moonSees(vec3 p){vec4 h=vec4(p,1.);float s=shade(mapM,SM*h,.0025,.0011);vec2 q=p.xy-treeP.xy;if(dot(q,q)<.85&&p.z>treeP.z-.72)return s*.8;return s<.02?0.:s*one(mapS,SS*h,.003);}   // the tree carries its own shade
float lanternSees(vec3 p){return shade(mapL,SL*vec4(p,1.),.0016,.0022);}
float wrapd(float d,float w){return max(0.,(d+w)/(1.+w));}
// Light that arrives at p on a surface facing n. w: how far light wraps around soft things such as fur.
vec3 light(vec3 p,vec3 n,float w){
 float m=wrapd(dot(n,moonDir),w);if(m>.01){sawMoon=moonSees(p+n*.012);m*=sawMoon;}
 vec3 l=lanP-p;float d2=dot(l,l),k=wrapd(dot(n,l)/sqrt(d2),w)/(d2+.05);if(k>.02){sawLantern=lanternSees(p+n*.01);k*=sawLantern;}
 vec3 t=treeP-p;t.z=clamp(t.z,-.6,.9)*.75;float td=dot(t,t),tk=wrapd(dot(n,t)/sqrt(td+.001),.75)/(td+.35);
 vec3 c=cabP-p;c.x=sign(c.x)*max(0.,abs(c.x)-.9);float cd=dot(c,c),ck=wrapd(dot(n,c)/sqrt(cd+.001),.85)/(cd+.5);
 vec3 spill=vec3(0.);
#ifndef VERT
 if(cd<7.&&p.z<cabP.z-.05){vec2 q=HOUSE;if(q.y>0.&&q.y<3.2){float w=.2+q.y*.3,s=.05+q.y*.16;vec2 e=abs(vec2(q.x+.8,q.x-.86));vec2 a=smoothstep(vec2(w+s),vec2(w-s),e)*(1.-.35*smoothstep(.05+q.y*.05,0.,e)*step(q.y,1.6));spill=cabC*(a.x+a.y)*1.25*smoothstep(0.,.35,q.y)/(1.+q.y*q.y*1.5)*(.35+.65*max(0.,n.z));}}      // light from the two windows on the snow
#endif
 return spill+moonCol*m+lanC*k+treeC*tk+cabC*ck+skyCol*(.8+.2*n.z+.55*max(0.,-n.y))+(moonCol*.2+lanC*.05/(d2+.3))*(.55-.45*n.z);}      // the last part: light thrown back by the snow
vec3 haze(vec3 c,vec3 p){float d=distance(p,eye);return mix(c,fogCol,1.-exp(-max(0.,d-4.)*.052));}
vec3 tone(vec3 c){c*=expo;c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);return pow(c,vec3(.4545));}
`;
/** Where a point lies as seen from the cabin: along the wall, and out from it. */
const houseSpace = () => { const C = CABIN, c = Math.cos(C.yaw).toFixed(4), s = Math.sin(C.yaw).toFixed(4); return `vec2(dot(p.xy-vec2(${C.x},${C.y}),vec2(${c},${s})),-dot(p.xy-vec2(${C.x},${C.y}),vec2(-(${s}),${c}))-${(C.d / 2 + .08).toFixed(3)})`; };
let gl, frameNo = 0;
const GPU = { name: "", tris: 0, calls: 0 };
const Unit = { pic: 0, mapM: 1, mapS: 2, mapL: 3, grain: 4, hair: 5, wood: 6, deep: 7 };
function program(vs, fs, attrs, plain = false) {
  const p = gl.createProgram(), head = "#version 300 es\nprecision highp float;precision highp int;precision highp sampler3D;" + (plain ? "uniform mat4 VP;uniform vec3 eye;" : COMMON.replace("HOUSE", houseSpace()));
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, "out vec4 o;" + fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, type === gl.VERTEX_SHADER ? head.replace("\n", "\n#define VERT\n") + src : head + src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s) + "\n" + src.slice(0, 200)); gl.attachShader(p, s);
  }
  attrs.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
  const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace("[0]", ""); u[n] = gl.getUniformLocation(p, n); }
  return { p, u, seen: -1 };
}
const View = { VP: M4.id(), eye: [0, 0, 0], SM: M4.id(), SS: M4.id(), SL: M4.id(), right: [1, 0, 0], up: [0, 0, 1] };
/** Switches to a shader and hands over the shared light once per picture. */
function use(pr, vp) {
  gl.useProgram(pr.p); const u = pr.u, times = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  if (u.VP) gl.uniformMatrix4fv(u.VP, false, vp || View.VP);
  if (pr.seen === frameNo) return u; pr.seen = frameNo;
  for (const k of ["pic", "mapM", "mapS", "mapL", "grain", "hair", "wood"]) if (u[k]) gl.uniform1i(u[k], Unit[k]);
  for (const k of ["SM", "SS", "SL"]) if (u[k]) gl.uniformMatrix4fv(u[k], false, View[k]);
  const L = Light, v = { eye: View.eye, moonDir: L.moonDir, moonCol: L.moon, skyCol: L.sky, fogCol: L.fog, lanP: L.lantern, lanC: times(L.lanternColor, L.lanternPower * L.flicker), treeP: L.tree, treeC: times(L.treeColor, L.treePower), cabP: L.cabin, cabC: times(L.cabinColor, L.cabinPower), right: View.right, upw: View.up };
  for (const k in v) if (u[k]) gl.uniform3fv(u[k], v[k]);
  if (u.expo) gl.uniform1f(u.expo, L.exposure);
  return u;
}
/** A mesh: buffers = [[numbers, [sizes of the attributes], divisor]], attributes numbered in order. */
function mesh(buffers, index, usage) {
  const vao = gl.createVertexArray(), m = { vao, b: [], n: 0, count: 0 }; gl.bindVertexArray(vao); let slot = 0;
  for (const [data, sizes, each = 0] of buffers) {
    const b = gl.createBuffer(), stride = sizes.reduce((a, x) => a + x, 0) * 4; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, each || usage ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); m.b.push(b);
    let at = 0; for (const s of sizes) { gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, s, gl.FLOAT, false, stride, at); if (each) gl.vertexAttribDivisor(slot, each); at += s * 4; slot++; }
    if (!each) m.count = (typeof data === "number" ? data : data.byteLength) / stride;
  }
  if (index) { const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); m.n = index.length; m.type = index.BYTES_PER_ELEMENT === 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; }
  gl.bindVertexArray(null); return m;
}
function draw(m, copies = 0) {
  gl.bindVertexArray(m.vao); GPU.calls++; GPU.tris += (m.n || m.count) / 3 * (copies || 1);
  if (m.n) copies ? gl.drawElementsInstanced(gl.TRIANGLES, m.n, m.type, 0, copies) : gl.drawElements(gl.TRIANGLES, m.n, m.type, 0);
  else copies ? gl.drawArraysInstanced(gl.TRIANGLES, 0, m.count, copies) : gl.drawArrays(gl.TRIANGLES, 0, m.count);
}
function refill(buffer, data, n) { gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n); }
function bind(slot, kind, t) { gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(kind, t); }

// ---- shadow maps: a picture of distances as the light sees them
function shadowMap(size) {
  const t = gl.createTexture(), f = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.clear(gl.DEPTH_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { t, f, size };
}
// ---- textures made at the start
function noise2(N, octaves, seed, fall = .55) {          // tileable height field
  const h = new Float32Array(N * N), R = seeded(seed);
  for (let [o, a] = [octaves[0], 1]; o <= octaves[1]; o *= 2, a *= fall) {
    const g = Array.from({ length: o * o }, R), s = t => t * t * (3 - 2 * t);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const fx = x / N * o, fy = y / N * o, ix = fx | 0, iy = fy | 0, u = s(fx - ix), v = s(fy - iy), q = (i, j) => g[(j % o) * o + i % o]; h[y * N + x] += a * mix(mix(q(ix, iy), q(ix + 1, iy), u), mix(q(ix, iy + 1), q(ix + 1, iy + 1), u), v); }
  }
  return h;
}
function picture(slot, N, data, H = N) {
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, data); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const a = gl.getExtension("EXT_texture_filter_anisotropic"); if (a) gl.texParameteri(gl.TEXTURE_2D, a.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t;
}
function grainTexture() {     // snow: slopes in red and green, glitter seeds in blue, height in alpha
  const N = 256, h = noise2(N, [4, 128], 77, .62), R = seeded(5), d = new Uint8Array(N * N * 4), at = (x, y) => h[((y + N) % N) * N + (x + N) % N];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) d.set([127.5 + (at(x + 1, y) - at(x - 1, y)) * 560, 127.5 + (at(x, y + 1) - at(x, y - 1)) * 560, R() * 255, at(x, y) * 100].map(v => clamp(v, 0, 255)), (y * N + x) * 4);
  return picture(Unit.grain, N, d);
}
function woodTexture() {      // planks along u: colour share in red, slopes in green and blue, dark gaps in alpha
  const N = 256, a = noise2(N, [4, 64], 31, .6), b = noise2(N, [8, 64], 12, .6), h = new Float32Array(N * N), d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const sx = (x >> 3) % N, w = a[y * N + sx] * 5, ring = Math.sin(y * .55 + w * 3 + b[((y >> 2) % N) * N + (x >> 1)] * 2.4); h[y * N + x] = .5 + .22 * ring + .2 * (b[y * N + ((x >> 2) + 64) % N] - .9) + .14 * Math.sin((y * 7 + Math.sin(x * .05) * 3)); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = h[y * N + x]; d.set([v * 255, 127 + (h[y * N + (x + 1) % N] - v) * 300, 127 + (h[((y + 1) % N) * N + x] - v) * 160, 255].map(q => clamp(q, 0, 255)), (y * N + x) * 4); }
  return picture(Unit.wood, N, d);
}
function hairTexture() {      // 3D noise: one cell is one hair
  const N = 32, d = new Uint8Array(N * N * N * 2), R = seeded(9); for (let i = 0; i < d.length; i++) d[i] = R() * 255;
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + Unit.hair); gl.bindTexture(gl.TEXTURE_3D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, N, N, N, 0, gl.RG, gl.UNSIGNED_BYTE, d); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR); return t;
}
async function loadPicture(b64) {
  const im = new Image(); const there = new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(Error("a picture could not be read")); }); im.src = "data:image/webp;base64," + b64; await there; const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t;
}
const numbers = b64 => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Float32Array(u.buffer); };

// ---------------------------------------------------------------- shape from a distance function (surface nets)
/** dist(x, y, z) < 0 inside. Returns points, normals and triangles of a smooth closed surface. */
function skinOf(dist, lo, hi, cell) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 1), [nx, ny, nz] = n, f = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), at = (i, j, k) => i + nx * (j + ny * k), P = [], I = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) f[at(i, j, k)] = dist(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = [0, 1, 2, 3, 4, 5, 6, 7].map(c => f[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]), neg = v.filter(x => x < 0).length; if (!neg || neg === 8) continue;
    let x = 0, y = 0, z = 0, c = 0; for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); x += mix(a & 1, b & 1, t); y += mix(a >> 1 & 1, b >> 1 & 1, t); z += mix(a >> 2, b >> 2, t); c++; }
    id[at(i, j, k)] = P.length / 3; P.push(lo[0] + (i + x / c) * cell, lo[1] + (j + y / c) * cell, lo[2] + (k + z / c) * cell);
  }
  const quad = (a, b, c, d, flip) => flip ? I.push(a, c, b, b, c, d) : I.push(a, b, c, b, d, c);
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = f[at(i, j, k)] < 0;
    if (a !== f[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j - 1, k)], id[at(i, j, k)], !a);
    if (a !== f[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], a);
    if (a !== f[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i - 1, j, k)], id[at(i, j, k)], !a);
  }
  const N = [], e = cell * .6; for (let i = 0; i < P.length; i += 3) { const [x, y, z] = [P[i], P[i + 1], P[i + 2]]; N.push(...unit([dist(x + e, y, z) - dist(x - e, y, z), dist(x, y + e, z) - dist(x, y - e, z), dist(x, y, z + e) - dist(x, y, z - e)])); }
  return { P, N, I };
}
function ballMesh(rows, around) {
  const P = [], I = []; for (let j = 0; j <= rows; j++) for (let i = 0; i <= around; i++) { const a = j / rows * Math.PI, b = i / around * TAU; P.push(Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)); }
  for (let j = 0; j < rows; j++) for (let i = 0; i < around; i++) { const a = j * (around + 1) + i, b = a + around + 1; I.push(a, b, a + 1, a + 1, b, b + 1); } return { P, I };
}
