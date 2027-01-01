"use strict";
// Camera, pictures, speed control, buttons.
const $ = id => document.getElementById(id), query = new URLSearchParams(location.search);
const MOODS = {
  night: { moon: [.13, .19, .34], sky: [.024, .04, .085], fog: [.02, .036, .078], skyTop: [.005, .011, .034], lanternPower: .5, treePower: .17, cabinPower: .36, exposure: 1.75, stars: 1 },
  dusk: { moon: [.36, .2, .2], sky: [.07, .075, .15], fog: [.2, .12, .15], skyTop: [.03, .05, .15], lanternPower: .42, treePower: .17, cabinPower: .34, exposure: 1.6, stars: .25 },
  morning: { moon: [.62, .43, .27], sky: [.15, .2, .3], fog: [.55, .56, .62], skyTop: [.17, .31, .56], lanternPower: .2, treePower: .1, cabinPower: .14, exposure: 1.1, stars: 0 }
};
const settings = { mood: "night", snow: 1, words: true, hd: true, level: 0 }; try { const old = JSON.parse(localStorage.getItem("snowcat") || "{}"); if ("cool" in old) { old.hd = !old.cool; delete old.cool; } Object.assign(settings, old); } catch (e) { /* defaults */ }
const save = () => { try { localStorage.setItem("snowcat", JSON.stringify(settings)); } catch (e) { /* private window */ } };
// share of the pixels, edge smoothing, fur layers, flakes. The page finds the best one for the computer and remembers it.
const LEVELS = [[1, 4, 10, 1500], [1, 2, 7, 1200], [.86, 2, 6, 1000], [.74, 2, 5, 800], [.62, 0, 4, 600]], PLAIN = 2;      // PLAIN: the best level without HD graphics
let level = 0, time = 0, canvas, sheet = null, mapM, mapS, mapL, paused = false; const look = { at: [0, .2, .3], eye: [0, -3.1, .95], zoom: 0 };
const stats = { ms: 0, cpu: 0, fps: 0, errors: 0 };

// The finished picture goes through one last shader. Far things lie behind more air: they get a little soft, and bright spots there spread a glow.
let copy = null;
const SOFT = `uniform sampler2D pic,deep;uniform vec2 lens;uniform float soft;void main(){ivec2 i=ivec2(gl_FragCoord.xy);vec2 px=1./vec2(textureSize(pic,0)),q=gl_FragCoord.xy*px;vec3 c=texelFetch(pic,i,0).rgb;
  float z=texelFetch(deep,i,0).r*2.-1.,d=lens.y/(z+lens.x),far=smoothstep(4.8,9.5,d);if(far<.03||soft<=0.){o=vec4(c,1.);return;}
  float r=soft*(.55+1.05*far)*far;vec3 s=c*1.4;float w=1.4;vec3 g=vec3(0.);
  for(int k=0;k<8;k++){float a=float(k)*.7854+.3;vec2 v=vec2(cos(a),sin(a))*((k&1)==0?r:r*.55);vec3 t=texture(pic,q+v*px).rgb;float b=1.+1.6*dot(t,t)*.33;s+=t*b;w+=b;}
  if(soft>.8)for(int k=0;k<6;k++){float a=float(k)*1.0472;vec3 t=texture(pic,q+vec2(cos(a),sin(a))*px*soft*((k&1)==0?4.5:8.5)).rgb;g+=max(vec3(0.),t-vec3(.62,.5,.3))*step(t.b*1.12,t.r);}
  s/=w;o=vec4(s+(1.-s)*g*.075*far,1.);}`;
function present(W, H, P) {
  if (!copy || copy.W !== W || copy.H !== H) {
    if (copy) { gl.deleteFramebuffer(copy.f); gl.deleteTexture(copy.t); gl.deleteTexture(copy.z); } copy = { W, H, f: gl.createFramebuffer(), t: gl.createTexture(), z: gl.createTexture(), pr: copy?.pr || program("in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}", SOFT, ["a"], true) }; gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, copy.f); gl.activeTexture(gl.TEXTURE0);
    for (const [t, f, a, m] of [[copy.t, gl.RGBA8, gl.COLOR_ATTACHMENT0, gl.LINEAR], [copy.z, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT, gl.NEAREST]]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, f, W, H); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, m], [gl.TEXTURE_MAG_FILTER, m], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, a, gl.TEXTURE_2D, t, 0); }
  }
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, sheet.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, copy.f); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  bind(0, gl.TEXTURE_2D, copy.t); bind(Unit.deep, gl.TEXTURE_2D, copy.z); const u = use(copy.pr); gl.uniform1i(u.pic, 0); gl.uniform1i(u.deep, Unit.deep); gl.uniform2f(u.lens, P[10], P[14]); gl.uniform1f(u.soft, H / 768); gl.disable(gl.DEPTH_TEST); draw(World.screen); gl.enable(gl.DEPTH_TEST);
}
function makeSheet(w, h, samples) {
  if (sheet && sheet.w === w && sheet.h === h && sheet.samples === samples) return; if (sheet) { gl.deleteFramebuffer(sheet.f); gl.deleteRenderbuffer(sheet.c); gl.deleteRenderbuffer(sheet.d); }
  sheet = { w, h, samples, f: gl.createFramebuffer(), c: gl.createRenderbuffer(), d: gl.createRenderbuffer() }; gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.f);
  for (const [b, f, a] of [[sheet.c, gl.RGBA8, gl.COLOR_ATTACHMENT0], [sheet.d, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) { gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, b); }
}
function shadowPass(map, fn) { gl.bindFramebuffer(gl.FRAMEBUFFER, map.f); gl.viewport(0, 0, map.size, map.size); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3); fn(); gl.disable(gl.POLYGON_OFFSET_FILL); }
function camera(dt, aspect) {       // drifts on a slow path and leans a little towards what is going on
  const s = Story, mid = s.site, K = s.kittens, act = s.step === "run" && s.hero ? s.hero.p : s.thrower ? s.thrower.p : null; let c = [mid[0], mid[1]]; for (const k of K) { c[0] += k.p[0] * .18; c[1] += k.p[1] * .1; } c[0] /= 1.54; c[1] /= 1.3; if (act) c[0] = mix(c[0], act[0], .25);
  const close = { roll: 0, stack: .5, dress: .85, joy: .7 - .5 * Math.sin(time * .07) ** 2, run: .1, rest: .3 }[s.step] || 0, k = 1 - Math.exp(-dt * .35), tall = aspect < 1 ? 1.5 : 1; look.zoom += (close - look.zoom) * k; for (const i of [0, 1]) look.at[i] += (c[i] - look.at[i]) * k;
  const a = .2 * Math.sin(time * .043) + .05 * Math.sin(time * .117 + 1), r = (3.5 - look.zoom * 1.15) * tall, at = [look.at[0] * .85 + .2 * (1 - look.zoom), .25 + look.at[1] * .3, .75 - .2 * look.zoom]; look.eye = [at[0] + Math.sin(a) * r, at[1] - Math.cos(a) * r, .7 + .09 * Math.sin(time * .061 + 2) - .1 * look.zoom]; look.eye[2] = Math.max(look.eye[2], Snow.at(look.eye[0], look.eye[1]) + .3); look.to = at;
}
function paint(w, h) {
  frameNo++; GPU.tris = GPU.calls = 0; const [share, samples, shells, number] = LEVELS[level], W = Math.round(w * share), H = Math.round(h * share), aspect = W / H; if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  // what moves throws new shadows every time; house and tree only once
  const md = Light.moonDir, from = add([0, .15, .2], md, 5); View.SM = M4.mul(M4.flat(2.35, 2, 1, 9), M4.look(from, [0, .15, .2])); View.SL = M4.mul(M4.lens(2.25, 1, .1, 7), M4.look(Light.lantern, [-.25, -.05, .05], [0, 1, .3]));
  clearLumps(); World.moveLantern(0); World.movePads(0); Story.drawSnow(); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND);
  if (!View.still) { View.still = true; View.SS = M4.mul(M4.flat(5.6, 5.2, 1, 22), M4.look(add([.3, 2.3, 0], md, 11), [.3, 2.3, 0])); shadowPass(mapS, () => World.shadeStill(View.SS)); }
  const both = frameNo < 3, turn = frameNo % 2; let first = true; if (!both) turn ? View.SL = View.keepL : View.SM = View.keepM; View.keepL = View.SL; View.keepM = View.SM;       // moon and lantern take turns: each shadow is at most one picture old
  for (const [map, vp] of both ? [[mapM, View.SM], [mapL, View.SL]] : turn ? [[mapM, View.SM]] : [[mapL, View.SL]]) { shadowPass(map, () => { shadeKittens(Story.kittens, vp); use(Draw.lumpDark, vp); drawLumps(first ? 1 : 2); if (map === mapL) { World.drawSolid(World.trunk, M4.id(), World.solidDark, vp); } }); first = false; }
  const P = M4.lens(aspect < 1 ? .86 : .62, aspect, .15, 60), V = M4.look(look.eye, look.to); View.eye = look.eye; View.VP = M4.mul(P, V); View.right = [V[0], V[4], V[8]]; View.up = [V[1], V[5], V[9]];
  makeSheet(W, H, samples); gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.f); gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); bind(Unit.mapM, gl.TEXTURE_2D, mapM.t); bind(Unit.mapS, gl.TEXTURE_2D, mapS.t); bind(Unit.mapL, gl.TEXTURE_2D, mapL.t);
  const occ = new Float32Array(48); Story.occ.slice(0, 12).forEach((o, i) => occ.set(o, i * 4));
  let u = use(Draw.lump); gl.uniform4fv(u.occ, new Float32Array(48)); drawLumps(first ? 1 : 2); World.drawNear(time, samples > 0); Story.drawThings(); u = use(Draw.ground); gl.uniform4fv(u.occ, occ); draw(Snow.mesh); use(Draw.far); draw(Draw.land);
  World.drawSky(inverse(View.VP)); drawKittens(Story.kittens, shells); gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); drawWhiskers(Story.kittens);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); World.drawGlow(); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); World.drawSmoke(H * P[5]); drawPoints(H * P[5] / 2 * 2, Math.round(number * [.45, .8, 1][settings.snow]), time); gl.depthMask(true); gl.disable(gl.BLEND);
  present(W, H, P);
}
function inverse(m) { const o = new Array(16), s = [], c = []; for (let i = 0; i < 6; i++) { const [a, b] = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]][i]; s[i] = m[a] * m[4 + b] - m[4 + a] * m[b]; c[i] = m[8 + a] * m[12 + b] - m[12 + a] * m[8 + b]; }
  const d = 1 / (s[0] * c[5] - s[1] * c[4] + s[2] * c[3] + s[3] * c[2] - s[4] * c[1] + s[5] * c[0]);
  return [m[5] * c[5] - m[6] * c[4] + m[7] * c[3], -m[1] * c[5] + m[2] * c[4] - m[3] * c[3], m[13] * s[5] - m[14] * s[4] + m[15] * s[3], -m[9] * s[5] + m[10] * s[4] - m[11] * s[3], -m[4] * c[5] + m[6] * c[2] - m[7] * c[1], m[0] * c[5] - m[2] * c[2] + m[3] * c[1], -m[12] * s[5] + m[14] * s[2] - m[15] * s[1], m[8] * s[5] - m[10] * s[2] + m[11] * s[1], m[4] * c[4] - m[5] * c[2] + m[7] * c[0], -m[0] * c[4] + m[1] * c[2] - m[3] * c[0], m[12] * s[4] - m[13] * s[2] + m[15] * s[0], -m[8] * s[4] + m[9] * s[2] - m[11] * s[0], -m[4] * c[3] + m[5] * c[1] - m[6] * c[0], m[0] * c[3] - m[1] * c[1] + m[2] * c[0], -m[12] * s[3] + m[13] * s[1] - m[14] * s[0], m[8] * s[3] - m[9] * s[1] + m[10] * s[0]].map(v => v * d); }
function simulate(dt) {             // small equal steps keep the physics steady at any frame rate
  time += dt; blow(dt); Snow.amount = [.45, 1, 1.9][settings.snow]; clearLumps();
  World.moveLantern(dt); World.movePads(dt); World.moveRoof(dt); Story.update(dt); moveFlakes(dt, Math.round(LEVELS[level][3] * [.45, .8, 1][settings.snow]), Story.catchers); movePuffs(dt); Snow.settle(dt);
  World.moveSmoke(dt);
}
function mood(name) { settings.mood = name; for (const [k, v] of Object.entries(MOODS[name] || MOODS.night)) Light[k] = Array.isArray(v) ? [...v] : v; }

const rate = () => settings.hd ? 30 : 20;
let last = 0, slow = 0, quick = 0, patience = 600, left = 0;
let clockExt, asked = null;
function timed(fn) {                // how long the graphics chip needs, if the browser tells
  clockExt ??= gl.getExtension("EXT_disjoint_timer_query_webgl2") || false; if (!clockExt) return fn();
  if (asked) { if (gl.getQueryParameter(asked, gl.QUERY_RESULT_AVAILABLE)) { const ms = gl.getQueryParameter(asked, gl.QUERY_RESULT) / 1e6; if (!gl.getParameter(clockExt.GPU_DISJOINT_EXT) && ms > 0 && ms < 1000) stats.ms = stats.ms ? stats.ms * .9 + ms * .1 : ms; gl.deleteQuery(asked); asked = null; } return fn(); }
  const q = gl.createQuery(); gl.beginQuery(clockExt.TIME_ELAPSED_EXT, q); fn(); gl.endQuery(clockExt.TIME_ELAPSED_EXT); asked = q;
}
function safely(stamp) { try { frame(stamp); } catch (e) { if (stats.errors++ < 5) console.error(e); } }
function frame(stamp) {
  requestAnimationFrame(safely); const gap = stamp - last; if (gap < 1000 / rate() - 4) return; last = stamp; if (paused) return; const t0 = performance.now(), dt = Math.min(gap / 1000, .1);
  left = Math.min(left + dt, .1); const step = 1 / 60; if (!settings.hd && level < PLAIN) level = PLAIN; while (left >= step) { simulate(step); left -= step; } Snow.upload(); camera(dt, innerWidth / innerHeight); timed(() => paint(innerWidth * Math.min(1.25, devicePixelRatio || 1), innerHeight * Math.min(1.25, devicePixelRatio || 1)));
  stats.cpu = stats.cpu * .95 + (performance.now() - t0) * .05; if (gap < 500) { stats.fps = stats.fps * .95 + 1000 / gap * .05; speed(dt, gap); } else slow = 0;
}
/** Too slow for a while: one step simpler. After ten quiet minutes one step back up, since something else may have been busy. */
function speed(dt, gap) { stats.gap = (stats.gap || 33) * .96 + gap * .04; slow = stats.gap > 1000 / rate() * 1.25 || stats.ms > 27 ? slow + dt : 0; quick += dt; if (slow > 6 && level < LEVELS.length - 1) { level++; settings.level = level; save(); if (quick < 60) patience = Math.min(2e4, patience * 2); slow = quick = stats.ms = 0; stats.gap = 1000 / rate(); } else if (quick > patience && level > (settings.hd ? 0 : PLAIN)) { level--; settings.level = level; save(); quick = slow = 0; stats.ms = 0; stats.gap = 1000 / rate(); } }

// ---- words and buttons
const DAY = 864e5, now = () => Date.now() + shift, shift = query.get("now") ? new Date(query.get("now")) - Date.now() : 0;
function words() { const d = new Date(now()), m = d.getMonth(), day = d.getDate(), y = d.getFullYear(), set = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; }; set("clock", d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })); set("date", d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }));
  const n = Math.round((new Date(y, 11, 24) - new Date(y, m, day)) / DAY); set("wish", m === 0 && day <= 14 ? `Happy New Year ${y}` : m === 11 && day >= 24 && day <= 26 ? "Merry Christmas" : m === 11 && day > 26 ? "Happy holidays" : `${n} ${n === 1 ? "day" : "days"} to Christmas Eve`); }
function readout() { if (!$("diag").hidden) $("diag").textContent = `${stats.fps.toFixed(1)} pictures a second, detail ${5 - level} of 5\ngraphics ${stats.ms ? stats.ms.toFixed(1) + " ms" : "time not shown by this browser"}, processor ${stats.cpu.toFixed(1)} ms\n${GPU.name}\n${canvas.width} x ${canvas.height}, errors ${stats.errors}`; }
function buttons() { for (const b of document.querySelectorAll("[data-mood]")) b.setAttribute("aria-pressed", b.dataset.mood === settings.mood); $("snow").textContent = ["Light snow", "Snow", "Heavy snow"][settings.snow]; $("hd").setAttribute("aria-pressed", settings.hd); $("text").setAttribute("aria-pressed", settings.words); document.body.classList.toggle("quiet", !settings.words); document.body.classList.toggle("bright", settings.mood === "morning"); }
const full = () => { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); p?.catch(() => {}); };
let idle = 0; const awake = () => { document.body.classList.remove("idle"); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add("idle"), 3500); };
async function keepOn() { try { if (!document.hidden) await navigator.wakeLock?.request("screen"); } catch (e) { /* not allowed here */ } }
function problem(text) { $("note").textContent = text; $("note").hidden = false; document.body.classList.add("ready"); }

async function build() {
  const size = { w: 0 }; View.still = false; frameNo = 0; sheet = null; gl.getExtension("EXT_color_buffer_float"); const e = gl.getExtension("WEBGL_debug_renderer_info"); GPU.name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  grainTexture(); woodTexture(); hairTexture(); mapM = shadowMap(1024); mapS = shadowMap(1024); mapL = shadowMap(1024); Snow.init(); initFlakes(); initSnowDrawing(); buildKitten(); await World.init(); clearLumps(); Story.start();
}
async function main() {
  for (const b of document.querySelectorAll("[data-mood]")) b.onclick = () => { mood(b.dataset.mood); save(); buttons(); }; $("snow").onclick = () => { settings.snow = (settings.snow + 1) % 3; save(); buttons(); }; $("text").onclick = () => { settings.words = !settings.words; save(); buttons(); }; $("full").onclick = full; $("hd").onclick = () => { settings.hd = !settings.hd; if (settings.hd) level = 0; stats.gap = 1000 / rate(); slow = quick = 0; save(); buttons(); };
  addEventListener("keydown", e => { if (e.ctrlKey || e.altKey || e.metaKey) return; const k = e.key.toLowerCase(), m = Object.keys(MOODS)[k - 1]; if (m) { mood(m); save(); buttons(); } else if (k === "s") $("snow").click(); else if (k === "t") $("text").click(); else if (k === "h" || k === "c") $("hd").click(); else if (k === "n") { if (Story.step === "joy") Story.clock = 99; } else if (k === "f") full(); else if (k === "d") { $("diag").hidden = !$("diag").hidden; readout(); } });
  for (const e of ["pointermove", "pointerdown", "keydown"]) addEventListener(e, awake); document.addEventListener("visibilitychange", keepOn); addEventListener("pointerdown", keepOn, { once: true });
  if (MOODS[query.get("mood")]) settings.mood = query.get("mood"); mood(settings.mood); level = clamp(settings.level | 0, 0, LEVELS.length - 1); buttons(); words(); setInterval(() => { words(); readout(); }, 1000); if (query.has("diag")) $("diag").hidden = false; awake(); keepOn(); canvas = $("view"); canvas.ondblclick = full; gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance" });
  if (!gl) return problem("This browser cannot draw 3D here. The flat version works everywhere.");
  canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); setTimeout(() => location.reload(), 1500); });       // after standby the graphics memory can be gone
  try { await build(); } catch (e) { console.error(e); return problem("The 3D scene could not start: " + String(e.message).slice(0, 140)); }
  document.body.classList.add("ready"); requestAnimationFrame(safely);
}
main();
