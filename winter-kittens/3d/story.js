"use strict";
// Who does what. Everything here only sets goals, pushes and throws; where things end up is left to the physics.
const Story = {
  step: "", clock: 0, kittens: [], balls: [], parts: [], loose: [], solids: [], site: [0, .2], cat: null, rounds: 0, sights: [],
  start() { this.kittens = [0, 1, 2].map(i => new Kitten(i, -.75 + i * .7, .1 - (i % 2) * .35)); this.begin(); },
  go(step) { this.step = step; this.clock = 0; },
  begin() {
    let best = null; for (let i = 0; i < 24; i++) { const p = [rand(-.5, .55), rand(.0, .5)], h = Math.max(...[0, 1, 2, 3, 4].map(k => Snow.at(p[0] + Math.cos(k * 1.3) * .2, p[1] + Math.sin(k * 1.3) * .2))) - Snow.at(...p) + Math.abs(Snow.h[0]) + Snow.at(...p) * .6; if (!best || h < best[0]) best = [h, p]; }
    this.site = best[1]; this.cat = null; this.parts = []; const crew = this.crew = [...this.kittens].sort(() => Math.random() - .5), a = rand(TAU);
    const plan = this.plan = this.design(this.rounds ? null : query.get("build")), way = Math.random() < .5 ? 1 : -1; const ball = (who, big, turn, wide) => { const p = this.around(a + turn, wide); const at = [p[0], p[1], Snow.at(...p) + .03]; return { p: at, seed: rand(9), shape: [rand(.955, 1.04), rand(.955, 1.04), rand(.945, 1.03)], solid: { p: at, r: .035 }, v: [0, 0], r: .035, big, turn: M4.id(), way: a + turn, wide, spin: way, who, stuck: 0, home: false }; };
    this.balls = plan.m ? [ball(crew[0], plan.r, 0, 1), ball(crew[1], plan.m, TAU / 3, .85), ball(crew[2], plan.q, TAU * 2 / 3, 1.15)] : [ball(crew[0], plan.r, 0, 1), ball(crew[1], plan.q, Math.PI, .8)]; for (const k of this.kittens) { k.pose = "sit"; k.grab = null; k.skip = null; k.face = null; k.gaze = null; k.back = false; }
    this.go("roll"); this.rounds++;
  },
  around(a, wide = 1) { return [clamp(this.site[0] + Math.cos(a) * 1.05 * wide, -1.55, 1.35), clamp(this.site[1] - .12 + Math.sin(a) * .78 * wide, -1.1, 1.3)]; },
  roll(b, dt) {
    const k = b.who; let to = b.goal; const full = b.r >= b.big;
    if (!full) { to = this.around(b.way, b.wide); if (Math.hypot(to[0] - b.p[0], to[1] - b.p[1]) < .22) { b.way += b.spin * .55; to = this.around(b.way, b.wide); } } else to = b.end;
    const d = [to[0] - b.p[0], to[1] - b.p[1]], l = Math.hypot(...d) || 1, u = [d[0] / l, d[1] / l]; if (full && l < .05) { b.home = true; k.pose = "sit"; k.grab = null; k.skip = null; b.v = [0, 0]; return; }
    b.u = b.u ? unit([mix(b.u[0], u[0], Math.min(1, dt * 3)), mix(b.u[1], u[1], Math.min(1, dt * 3)), 0]) : [...u, 0]; const gap = b.r + .125, behind = [b.p[0] - b.u[0] * gap, b.p[1] - b.u[1] * gap], off = Math.hypot(behind[0] - k.p[0], behind[1] - k.p[1]), yaw = Math.atan2(b.p[1] - k.p[1], b.p[0] - k.p[0]), pushing = off < .085;
    k.goal = behind; k.pace = pushing ? .5 : .62; k.back = off < .2; k.face = off < .25 ? yaw : null; k.skip = off < .12 ? b.solid : null; k.pose = pushing ? "push" : "stand"; k.grab = b; k.gaze = add(b.p, [b.u[0] * .4, b.u[1] * .4, b.r * .3]);
    const pull = pushing ? .36 - b.r * .55 : 0, hold = pushing ? 5 : 2.6; for (const i of [0, 1]) b.v[i] += (b.u[i] * pull - b.v[i]) * Math.min(1, dt * hold); b.stuck = pushing ? 0 : b.stuck + dt; if (b.stuck > 9) { k.skip = b.solid; k.p[0] = mix(k.p[0], behind[0], dt * 2); k.p[1] = mix(k.p[1], behind[1], dt * 2); }
  },
  /** Rolling: the track it leaves behind is the snow it has picked up. */
  moveBall(b, dt) {
    const s = Math.hypot(...b.v); b.p[0] += b.v[0] * dt; b.p[1] += b.v[1] * dt; if (s > .004) b.turn = tidy(M4.mul(M4.spin([-b.v[1], b.v[0], 0], s / b.r * dt), b.turn));
    const g = Snow.at(b.p[0], b.p[1]); if (s > .02 && b.r < b.big) { const got = Snow.press(b.p[0] + b.v[0] / s * b.r * .2, b.p[1] + b.v[1] / s * b.r * .2, Math.max(.05, b.r * .74), g - .018 - b.r * .1, .22) + s * dt * b.r * .0022; b.r = Math.min(b.big, radiusOf(volumeOf(b.r) + Math.min(got * 1.5, dt * .0011 * (.25 + b.r * 9)))); }
    else if (s > .02) Snow.press(b.p[0], b.p[1], b.r * .6, g - .003, .3);
    b.p[2] += (Snow.at(b.p[0], b.p[1]) + b.r * .9 - b.p[2]) * Math.min(1, dt * 12); b.solid.p = b.p; b.solid.r = b.r;
  },
  /** A throw that arrives after T seconds. */
  toss: (from, to, T) => [(to[0] - from[0]) / T, (to[1] - from[1]) / T, (to[2] - from[2]) / T + G * T / 2],
  /** What they build this time. Places are measured from the middle of the head, or of the body (on: "body", or "mid" for the middle ball), and grow with the ball. It looks at the viewer. */
  design(name) {
    const some = p => Math.random() < p, side = some(.5) ? 1 : -1, pair = (kind, x, y, z, more) => [-1, 1].map(s => ({ kind, at: [s * x, y, z], s, ...more })), eyes = pair("coal", .062, -.143, .035), scarf = { kind: "scarf", at: [0, 0, -.135] };
    const hat = z => ({ kind: pick(["tophat", "santa", "bobble"]), at: [0, .008, z], last: true, tilt: rand(-.16, .16) }), D = {
      cat: () => ({ r: .225, q: .162, parts: [...pair("ear", .1, 0, .128, { first: true }), ...eyes, { kind: "nose", at: [0, -.163, -.012] }, ...pair("whiskers", .07, -.14, -.028), { kind: "tail", at: [side * .17, .05, -.03], on: "body", s: side }, ...(some(.8) ? [scarf] : []), ...(some(.35) ? [{ ...hat(.148), k: .74 }] : [])] }),
      snowman: () => ({ r: .22, m: .165, q: .125, parts: [...eyes, { kind: "carrot", at: [0, -.155, -.005] }, { kind: "smile", at: [0, 0, 0] }, { kind: "buttons", at: [0, 0, 0], on: "mid" }, ...pair("arm", .15, -.02, .035, { on: "mid" }), ...(some(.85) ? [scarf] : []), hat(.138)] }),
      mouse: () => ({ r: .21, q: .15, parts: [...pair("round", .122, .012, .105, { first: true }), { kind: "snout", at: [0, -.14, -.035], first: true }, ...eyes, { kind: "nose", at: [0, -.243, -.028] }, { kind: "teeth", at: [0, -.196, -.076] }, ...pair("whiskers", .05, -.18, -.03, { k: .85 }), { kind: "feet", at: [0, 0, 0], on: "body" }, { kind: "mousetail", at: [side * .17, .02, -.085], on: "body", s: side }, ...(some(.75) ? [scarf] : []), ...(some(.6) ? [{ kind: "cheese", at: [0, -.235, .0], on: "body" }] : [])] })
    };
    if (!this.bag.length) this.bag = Object.keys(D).sort(() => Math.random() - .5); if (this.bag.length > 1 && this.bag[0] === this.made) this.bag.push(this.bag.shift()); name = D[name] ? name : this.bag.shift(); this.made = name;
    const d = D[name](), size = rand(.86, 1.06), rank = p => (p.first ? 0 : p.last ? 2 : 1) + Math.random() * .99; return { name, r: d.r * size, m: (d.m || 0) * size, q: d.q * size * rand(.95, 1.05), parts: d.parts.map(p => [rank(p), p]).sort((x, y) => x[0] - y[0]).map(x => x[1]).map(p => ({ ...p, seed: rand(9), lean: [rand(-.11, .11), rand(-.09, .09)], fat: [rand(.93, 1.08), rand(.92, 1.08), rand(.93, 1.07)], at: p.at.map(v => v && v + rand(-.0055, .0055)) })), wool: pick([[[.42, .02, .03], [.66, .6, .48]], [[.03, .2, .12], [.66, .6, .48]], [[.05, .1, .34], [.6, .58, .55]], [[.55, .3, .04], [.3, .06, .05]], [[.3, .05, .22], [.62, .5, .55]]]) };
  },
  bag: [], made: "",
  /** The place of a part, seen from the middle of the body. */
  spot(p) { const C = this.cat, k = this.grown(p), at = p.at.map(v => v * k); return p.on === "body" ? at : add(p.on === "mid" ? this.midAt() : this.headAt(), at); },
  grown(p) { const C = this.cat; return p.on === "body" ? C.r / .225 : p.on === "mid" ? C.m / .165 : C.q / .162; },
  partAt(p) { return M4.chain(this.lean(), M4.move(...this.spot(p)), M4.scale(this.grown(p))); },
  lean() { const c = this.cat; return M4.chain(M4.move(c.p[0], c.p[1], c.p[2] - c.r), M4.rotX(c.wob[1]), M4.rotY(c.wob[0]), M4.scale(1 + c.squash * .3, 1 + c.squash * .3, 1 - c.squash), M4.move(0, 0, c.r)); },
  /** A few flat handfuls of snow patted onto a ball: apart from each other, never in the face or under the scarf. */
  pats(n, head) {
    const out = []; for (let i = 0; i < 40 && out.length < n; i++) { const a = rand(TAU), h = rand(-.35, .7), s = Math.sqrt(1 - h * h), d = [Math.cos(a) * s, Math.sin(a) * s, h]; if (d[1] < (head ? .1 : -.72) || out.some(q => dot(q.d, d) > .55)) continue; out.push({ d, w: [rand(.3, .44), rand(.26, .38), rand(.078, .09)], turn: rand(TAU), seed: rand(9) }); } return out;
  },
  /** A ball of the figure with its dents, its own slightly uneven shape and the patted places. */
  drawBall(M, turn, r, shape, seed, pats) {
    lump(M4.chain(M, turn, M4.scale(r * shape[0], r * shape[1], r * shape[2])), seed, true);
    for (const q of pats) { const z = q.d, x = unit(cross(Math.abs(z[2]) < .9 ? [0, 0, 1] : [1, 0, 0], z)), y = cross(z, x); lump(M4.chain(M, M4.axes(x, y, z, z.map(v => v * r * .912)), M4.rotZ(q.turn), M4.scale(q.w[0] * r, q.w[1] * r, q.w[2] * r)), q.seed, 2); }
  },
  /** How far the end of the scarf leans out to lie on the belly below it. */
  drape() { const C = this.cat, k = C.q / .162, R = (C.m || C.r) * 1.05 / k, low = (this.headAt()[2] - (C.m ? this.midAt()[2] : 0)) / k; let a = .12; for (const d of [.06, .11, .155, .19]) { const h = low - .14 - d, y = Math.sqrt(Math.max(0, R * R - h * h)) + .014; a = Math.max(a, Math.atan((y - .16) / d)); } return Math.min(a, .75); },
  midAt() { const C = this.cat; return [0, 0, C.r * .84 + C.m * .84]; },
  headAt() { const C = this.cat; return [0, 0, C.m ? C.r * .84 + C.m * 1.68 + C.q * .82 : C.r * .86 + C.q * .84]; },
  /** The balls above the lowest one, as places to draw, hit and land on. */
  upper() { const C = this.cat, L = this.lean(); return [...(C.m ? [[M4.at(L, this.midAt()), C.m]] : []), ...(C.q ? [[M4.at(L, this.headAt()), C.q]] : [])]; },
  direct(dt) {
    const K = this.kittens, [a, b, c] = this.crew; this.clock += dt; const t = this.clock;
    if (this.step === "roll") {
      const [x, y, z] = this.balls; x.end = this.site; y.side ??= y.p[0] > this.site[0] ? 1 : -1; y.end = [this.site[0] + .47 * y.side, this.site[1] - .12]; if (z) z.end = [this.site[0] - .5 * y.side, this.site[1] - .14];
      for (const q of this.balls) if (!q.home) this.roll(q, dt); else { q.who.gaze = this.balls.find(o => !o.home)?.p || null; q.who.pose = "sit"; }
      if (!z) this.play(c, dt); if (this.balls.every(q => q.home)) { this.cat = { p: x.p, r: x.r, m: 0, q: 0, wob: [0, 0], wv: [0, 0], squash: 0, sv: 0, cap: 0, solid: x.solid, turn: x.turn, head: null, seed: x.seed, shape: x.shape, pats: this.pats(3, false) }; this.balls = z ? [y, z] : [y]; this.wait = 0; this.lifters = null; this.go("stack"); }
    } else if (this.step === "stack") {
      const y = this.balls[0], side = Math.sign(y.p[0] - this.cat.p[0]), mid = this.balls.length > 1; this.lifters ??= [...K].sort((p, q) => Math.hypot(p.p[0] - y.p[0], p.p[1] - y.p[1]) - Math.hypot(q.p[0] - y.p[0], q.p[1] - y.p[1])).slice(0, 2).sort((p, q) => side * (q.p[0] - p.p[0])); const [b, a] = this.lifters, c = K.find(k => !this.lifters.includes(k));
      if (!y.fly) {
        b.goal = [y.p[0] + side * (y.r + .13), y.p[1] - .03]; a.goal = [y.p[0] + side * .03, y.p[1] - y.r - .14]; for (const k of [a, b]) { k.skip = null; k.face = Math.atan2(y.p[1] - k.p[1], y.p[0] - k.p[0]); k.back = Math.hypot(k.goal[0] - k.p[0], k.goal[1] - k.p[1]) < .2; k.pace = .6; k.pose = "sit"; k.gaze = y.p; }
        const ready = [a, b].every(k => !k.goal || Math.hypot(k.goal[0] - k.p[0], k.goal[1] - k.p[1]) < .06); this.wait = ready || t > 8 ? (this.wait || 0) + dt : 0; if (this.wait > .5) for (const k of [a, b]) { k.pose = "push"; k.grab = y; k.skip = y.solid; }
        if (this.wait > 1.15) { for (const k of [a, b]) k.jump(1.5, (y.p[0] - k.p[0]) * .35, (y.p[1] - k.p[1]) * .35); this.wait = -9; y.launch = .17; }
        if (y.launch) { y.launch -= dt; if (y.launch <= 0) { const M = this.cat.p, T = .74; const C = this.cat, top = mid ? C.r * .84 + y.r * .84 : C.m ? C.r * .84 + C.m * 1.68 + y.r * .82 : C.r * .86 + y.r * .84; y.fly = { v: this.toss(y.p, [M[0], M[1], M[2] + top], T), t: T }; y.solid.ghost = true; burst([y.p[0], y.p[1], y.p[2] - y.r * .8], 12, .8, .1, .7); } }
      } else { const f = y.fly; f.v[2] -= G * dt; y.p = add(y.p, f.v, dt); y.turn = M4.mul(M4.spin([.2, -side, .1], dt * 5), y.turn); f.t -= dt; for (const k of K) k.gaze = y.p;
        if (f.t <= 0) { const C = this.cat; if (mid) { C.m = y.r; C.mturn = y.turn; C.mseed = y.seed; C.mshape = y.shape; C.mpats = this.pats(2, false); } else { C.q = y.r; C.head = { p: [...y.p], r: y.r * .8, snow: 0 }; C.hturn = y.turn; C.hseed = y.seed; C.hshape = y.shape; C.hpats = this.pats(2, true); } C.sv = 1.5; C.wv = [-side * .7, .1]; burst(add(y.p, [0, 0, -y.r * .9]), 14, .6, .1, .8); for (let i = 0; i < 5; i++) { const q = rand(TAU); clump(add(y.p, [Math.cos(q) * .15, Math.sin(q) * .15, -y.r * .8]), [Math.cos(q) * .6, Math.sin(q) * .6, .5], rand(.012, .024)); } this.balls.shift(); if (this.balls.length) { this.lifters = null; this.wait = -.5; this.clock = 0; for (const k of K) { k.skip = k.grab = null; k.pose = "sit"; k.goal = null; } } else { this.todo = this.plan.parts.map(p => ({ ...p })); this.next = 1.6; this.go("dress"); } } }
      this.play(c, dt);
    } else if (this.step === "dress") {
      const C = this.cat, seats = this.seats(.62); K.forEach((k, i) => { const s = seats.get(k); if (!k.busy && Math.hypot(s[0] - k.p[0], s[1] - k.p[1]) > .07) { k.goal = s; k.pace = .55; k.back = false; k.face = null; } else if (!k.goal) k.face = Math.atan2(C.p[1] - k.p[1], C.p[0] - k.p[0]); k.skip = null; k.grab = null; if (k !== this.thrower) k.pose = "sit"; k.gaze = this.flying ? this.flying.p : add(C.p, this.headAt()); });
      this.next -= dt; if (this.next < 0 && this.todo.length && !this.thrower) { const ok = K.filter(k => !k.goal && !k.busy); if (ok.length || this.next < -4) { this.thrower = pick(ok.filter(k => k !== this.last)) || ok[0] || K[0]; this.last = this.thrower; this.hold = .75; } }
      const k = this.thrower; if (k) { this.hold -= dt; k.pose = "reach"; if (this.hold < 0) { const p = this.todo.shift(), from = M4.at(k.M[1], [.15, 0, .2]), T = .62; this.flying = { ...p, p: from, v: this.toss(from, M4.at(this.lean(), this.spot(p)), T), t: T, age: 0, turn: M4.id(), size: 0 }; this.thrower = null; this.next = 1; this.release = k; k.land = .3; } }
      if (this.flying) { const f = this.flying; f.v[2] -= G * dt; f.p = add(f.p, f.v, dt); f.t -= dt; f.age += dt; if (f.t <= 0) { this.parts.push({ ...f, grow: 0 }); C.wv[0] += -f.v[0] * .05; C.wv[1] += f.v[1] * .05; burst(f.p, 3, .2, .02, .6); this.flying = null; if (!this.todo.length) { this.stay = rand(30, 52); this.go("joy"); } } }
    } else if (this.step === "joy") {
      const C = this.cat; K.forEach((k, i) => { k.goal = null; k.skip = null; if (!k.busy && t < 6 && Math.random() < dt * 1.1) k.jump(rand(1.3, 2)); k.pose = "sit"; if (t > 5 + i * 2.5 && !k.stroll && Math.random() < dt * .4) k.stroll = rand(6, 13); if (k.stroll > 0) { k.stroll -= dt; this.play(k, dt); } else { k.arm = null; k.stroll = 0; k.face = Math.atan2(C.p[1] - .5 - k.p[1], C.p[0] - k.p[0]) ; k.gaze = Math.sin(k.t * .33 + i * 2) > .2 ? View.eye : add(C.p, [0, 0, .3]); } });
      if (t > this.stay) { this.hero = pick(K); this.hero.stroll = 0; this.side = this.hero.p[0] < C.p[0] ? -1 : 1; const r = Math.random(); this.ending = ["leap", "all", "snowballs"].includes(query.get("end")) ? query.get("end") : r < .4 ? "leap" : r < .65 ? "all" : "snowballs"; C.hits = 0; C.stand = Math.round(rand(8, 13)); this.ready = 0; for (const k of K) { k.placed = k.leapt = false; k.arm = null; k.goal = null; } this.go("run"); }
    } else if (this.step === "run") {
      const C = this.cat, all = this.ending === "all", row = [...K].sort((p, q) => p.p[0] - q.p[0]);
      if (this.ending === "snowballs") {      // from a distance, until it has taken enough
        K.forEach((k, i) => { k.stroll = 0; k.skip = null; k.back = false; const n = row.indexOf(k), x = [-1, .08, .95][n], y = [-.5, -1, -.45][n], g = [clamp(C.p[0] + x, -2, 1.3), Math.max(-1.45, C.p[1] + y)]; if (!k.placed) { k.pose = "sit"; k.face = null; k.goal = g; k.pace = .75; if (Math.hypot(g[0] - k.p[0], g[1] - k.p[1]) < .1 || t > 7) { k.placed = true; k.goal = null; k.wait = rand(.1, 1.2); } return; } k.goal = null; k.face = Math.atan2(C.p[1] - k.p[1], C.p[0] - k.p[0]); k.gaze = add(C.p, [0, 0, .25]); this.hurl(k, dt, () => add(C.p, [rand(-.13, .13), 0, rand(-.02, this.headAt()[2] + C.q * .8)]), .07); });
        if (C.hits >= C.stand || t > 30) { for (const k of K) k.placed = false; this.collapse(this.hero, C.push || [0, .6], false); }
        return this.careFor(dt);
      }
      for (const q of K) if (!all && q !== this.hero) { q.gaze = this.hero.p; q.pose = "sit"; q.stroll = 0; const d = [q.p[0] - C.p[0], q.p[1] - C.p[1]], l = Math.hypot(...d); if (l < .75) q.to(C.p[0] + (d[0] / l) * .85, C.p[1] - Math.abs(d[1] / l) * .6 - .3, .6); }
      const team = all ? K : [this.hero]; for (const k of team) { k.gaze = add(C.p, [0, 0, .25]); k.stroll = 0; }
      if (!this.ready) {
        let set = true; for (const k of team) { const n = row.indexOf(k), x = all ? [-1.4, .1, 1.3][n] : this.side * 1.45, y = all ? [-.3, -1.3, -.4][n] : -.35; k.face = null; k.back = false; k.skip = null; k.pace = .8; k.pose = "sit"; k.goal = [clamp(C.p[0] + x, -2.2, 1.35), Math.max(-1.45, C.p[1] + y)]; if (Math.hypot(k.goal[0] - k.p[0], k.goal[1] - k.p[1]) < .12) { k.goal = null; k.face = Math.atan2(C.p[1] - k.p[1], C.p[0] - k.p[0]); } else set = false; }
        if (set || t > 9) { this.ready = 1; this.clock = 0; }
      } else if (t > 1.1) for (const k of team) {
        const d = [C.p[0] - k.p[0], C.p[1] - k.p[1]], l = Math.hypot(...d) || 1; k.face = null; k.skip = C.solid;
        if (!k.busy && !k.leapt) { k.goal = [C.p[0], C.p[1]]; k.pace = all ? 1.5 : 1.7; if (l < .78) { k.leapt = true; const T = .36; k.jump(2.35, d[0] / l * (l - .12) / T, d[1] / l * (l - .12) / T); if (k.ready) k.ready[0] = .07; } }
        if (l < C.r + .1 || t > 8) { this.ready = 0; for (const q of K) q.leapt = false; this.hero = k; this.collapse(k, [k.v[0] * .55, k.v[1] * .55], true); break; }
      }
    } else {
      for (const k of K) { k.skip = null; k.face = null; k.back = false; if (t > 1.2 && !k.shook && Math.random() < dt) { k.shook = true; k.wantShake = true; } if (t > 4) this.play(k, dt); else { k.goal = null; k.pose = "sit"; k.gaze = this.hero.p === k.p ? View.eye : this.hero.p; } } if (t > 13) { for (const k of K) k.shook = false; this.begin(); }
    }
  },
  seats(far) {               // three places in front and beside, taken so that nobody has to cross
    if (this.step !== this.seatStep || !this.seat) { const C = this.cat, row = [...this.kittens].sort((a, b) => a.p[0] - b.p[0]); this.seatStep = this.step; this.seat = new Map(row.map((k, i) => { const x = [-.62, row[1].p[0] < C.p[0] ? -.38 : .38, .62][i], y = [-.2, -.5, -.16][i]; return [k, [C.p[0] + x * far / .62, C.p[1] + y * far / .62]]; })); } return this.seat;
  },
  /** Scoops up snow and throws it. This one is aimed by eye: it can miss. Returns true while busy. */
  hurl(k, dt, aim, spread) {
    k.wait = (k.wait || 0) - dt; if (k.busy) return true; if (!k.arm) { if (k.wait > 0) { k.pose = "sit"; return false; } k.arm = { t: rand(.5, .8) }; Snow.press(k.p[0] + Math.cos(k.yaw) * .14, k.p[1] + Math.sin(k.yaw) * .14, .05, Snow.at(k.p[0], k.p[1]) - .03, .2); }
    k.pose = "reach"; k.arm.t -= dt; if (k.arm.t > 0) return true;
    const from = M4.at(k.M[1], [.16, 0, .2]), to = aim(), T = clamp(Math.hypot(to[0] - from[0], to[1] - from[1]) * .42, .24, .6), v = this.toss(from, to, T), c = clump(from, v.map(q => q + rand(-spread, spread) * 4), rand(.024, .034)); c.by = k; c.age = 0; k.arm = null; k.wait = rand(.9, 2.6); k.land = .35; return true;
  },
  /** Spare time: chase a flake or a friend, wander about, throw a snowball, doze, look around. */
  play(k, dt) {
    k.idle = (k.idle || 0) - dt; k.skip = null; k.back = false; k.grab = null; if (k.busy) return; const calm = this.step === "roll" || this.step === "stack", mates = this.kittens.filter(q => q !== k);
    if (k.startle > 0 && k.act === "doze") k.idle = -1;
    if (k.idle < 0) {
      const r = Math.random(); k.idle = rand(2, 5); k.face = null; k.prey = -1; k.arm = null; k.goal = null; k.gaze = null; k.act = k.revenge && !calm ? "throw" : r < .27 ? "flake" : r < .5 ? "walk" : r < .63 ? "chase" : r < .8 ? "throw" : r < .9 ? "doze" : "look"; if (calm && (k.act === "throw" || k.act === "chase")) k.act = "walk";
      if (k.act === "flake") { let best = .9; for (let i = 0; i < flakes.n; i += 3) { const p = flakes.p, d = Math.hypot(p[i * 3] - k.p[0], p[i * 3 + 1] - k.p[1]); if (d < best && flakes.k[i * 3] > .5 && p[i * 3 + 2] > .6 && p[i * 3 + 2] < 1.5) { best = d; k.prey = i; } } k.idle = 4; }
      else if (k.act === "walk") { const g = this.around(rand(TAU), rand(1.1, 1.5)); k.to(g[0], g[1], rand(.3, .6)); }
      else if (k.act === "chase") { k.mate = pick(mates); k.idle = rand(3, 6); }
      else if (k.act === "throw") { k.mate = k.revenge || pick(mates); k.revenge = null; k.idle = 2.2; k.wait = .3; }
      else if (k.act === "doze") k.idle = rand(7, 14); else k.gaze = Math.random() < .6 ? View.eye : null;
    }
    k.pose = "sit"; if (k.act === "doze") { k.pose = "crouch"; k.sleepy = true; }
    if (k.act === "chase") { const q = k.mate, d = [q.p[0] - k.p[0], q.p[1] - k.p[1]], l = Math.hypot(...d) || 1; k.gaze = q.head.p; k.goal = [q.p[0], q.p[1]]; k.pace = .8; if (l < .42) { k.jump(1.4, d[0] * 1.3, d[1] * 1.3); q.startle = .5; if (!calm && !q.busy && q.stroll > 0) { q.idle = 2.5; q.act = "walk"; q.to(clamp(q.p[0] + d[0] / l * .9, -2, 1.3), clamp(q.p[1] + d[1] / l * .9, -1.3, 1.2), .85); } k.idle = -1; } }
    if (k.act === "throw") { const q = k.mate; k.face = Math.atan2(q.p[1] - k.p[1], q.p[0] - k.p[0]); k.gaze = q.head.p; const had = k.arm; this.hurl(k, dt, () => add(q.head.p, [q.v[0] * .3, q.v[1] * .3, -.02]), .05); if (had && !k.arm) k.idle = rand(.8, 1.6); }
    if (k.prey >= 0) { const q = k.prey * 3, p = [flakes.p[q], flakes.p[q + 1], flakes.p[q + 2]], d = [p[0] - k.p[0], p[1] - k.p[1]], l = Math.hypot(...d); k.gaze = p; k.face = l > .08 ? Math.atan2(d[1], d[0]) : null; if (p[2] - k.p[2] < .62 && l < .6) { const T = .25; k.jump(clamp((p[2] - k.p[2] - .25) / T + 1.1, 1.2, 2.6), d[0] / T * .6, d[1] / T * .6); k.prey = -1; k.idle = 1.5; } if (p[2] < .3 || l > 1.4) k.prey = -1; }
  },
  careFor() { /* nothing more to do while the snowballs fly */ },
  collapse(k, push, leap) {
    const C = this.cat, L = this.lean(), snowy = { ear: .035, round: .04, tail: .04, snout: .045, feet: .05, mousetail: .026 }; C.solid.ghost = true; if (leap) k.onLand = () => { k.wet = 1; k.cap = 1.2; };
    for (const [p, r, n] of [[C.p, C.r, 38], ...this.upper().map(([p, r]) => [p, r, 20])]) { const each = radiusOf(volumeOf(r) / n); for (let i = 0; i < n; i++) { const h = 1 - 2 * (i + .5) / n, a = i * 2.4, s = Math.sqrt(1 - h * h), q = r * .78 * Math.cbrt(rand(.15, 1)), d = [s * Math.cos(a), s * Math.sin(a), h]; clump(add(p, d, q), [push[0] * rand(.3, 1.2) + d[0] * .55, push[1] * rand(.3, 1.2) + d[1] * .55, d[2] * .5 + rand(0, .5)], each * rand(.75, 1.2)); } burst(p, 24, .9, r * .8, .8); }
    for (const p of this.parts) {
      const at = M4.at(L, this.spot(p)), out = add(at, [0, -.05, 0]); if (snowy[p.kind]) { for (let i = 0; i < ({ ear: 1, round: 1, mousetail: 4 }[p.kind] || 2); i++) clump(add(at, [i * .05, 0, i * .04]), [push[0] + rand(-.3, .3), push[1], rand(.3, .8)], snowy[p.kind] * C.r / .225); continue; }
      const many = p.kind === "smile" ? 4 : p.kind === "buttons" ? 3 : 1; for (let i = 0; i < many; i++) this.loose.push({ kind: many > 1 ? "coal" : p.kind, s: p.s, k: (many > 1 ? .7 : p.k || 1), wool: this.plan.wool, p: many > 1 ? add(out, [rand(-.06, .06), -C.r * .8, rand(-.05, .1)]) : at, v: [push[0] * rand(.5, 1.4) + rand(-.4, .4), push[1] * .7 + rand(-.7, 0), rand(.5, 1.6)], w: [rand(-9, 9), rand(-9, 9), rand(-5, 5)], turn: M4.id(), t: 0, r: { scarf: .03, tophat: .05, santa: .045, bobble: .05, arm: .02, carrot: .02, cheese: .035 }[p.kind] || .018 });
    }
    this.parts = []; this.cat = null; this.hero = k; this.go("rest");
  },
  /** Coal, nose, whiskers and scarf after the collapse: hard little bodies that bounce, come to rest and get snowed in. */
  moveLoose(dt) {
    for (let i = this.loose.length - 1; i >= 0; i--) { const q = this.loose[i]; q.t += dt; q.v[2] -= G * dt; q.p = add(q.p, q.v, dt); const s = len(q.w); if (s > .05) q.turn = tidy(M4.mul(M4.spin(q.w, s * dt), q.turn)); const g = Snow.at(q.p[0], q.p[1]) + q.r * .7; if (q.p[2] < g) { q.p[2] = g; if (q.v[2] < -.5) Snow.press(q.p[0], q.p[1], .04, g - q.r - .012, .5); q.v = [q.v[0] * .55, q.v[1] * .55, Math.abs(q.v[2]) * .18]; q.w = q.w.map(v => v * .6); } q.r0 ??= q.r; if (q.t > 16) q.r -= dt * q.r0 * .2; if (q.t > 22) this.loose.splice(i, 1); }
  },
  moveCat(dt) {
    const C = this.cat; if (!C) return; C.p[2] += (Snow.at(C.p[0], C.p[1]) + C.r * .86 - C.p[2]) * Math.min(1, dt * 3); C.solid.p = C.p; C.solid.r = C.r; for (const i of [0, 1]) { C.wv[i] += (-C.wob[i] * 130 - C.wv[i] * 4.5) * dt; C.wob[i] += C.wv[i] * dt; } C.sv += (-C.squash * 260 - C.sv * 9) * dt; C.squash += C.sv * dt;
    if (C.q) { C.head.p = M4.at(this.lean(), add(this.headAt(), [0, 0, .05])); C.cap += C.head.snow * .012; C.head.snow = 0; if (C.cap > 1.25) { C.cap = .1; const s = pick([-1, 1]); clump(add(C.head.p, [s * .07, -.03, .13]), [s * .35, -.15, .2], .04); } }
  },
  drawSnow() {
    for (const b of this.balls) lump(M4.chain(M4.move(...b.p), b.turn, M4.scale(b.r * b.shape[0], b.r * b.shape[1], b.r * b.shape[2])), b.seed, b.r > .06);
    for (const c of clumps) lump(M4.chain(M4.move(...c.p), c.turn, M4.scale(c.r * c.shape[0], c.r * c.shape[1], c.r * c.shape[2])), c.shape[0] * 7);
    const C = this.cat; if (C) { const L = this.lean(); this.drawBall(L, C.turn, C.r, C.shape, C.seed, C.pats); if (C.m) { this.drawBall(M4.mul(L, M4.move(...this.midAt())), C.mturn, C.m, C.mshape, C.mseed, C.mpats); lump(M4.chain(L, M4.move(0, 0, C.r * .86), M4.scale(C.m * .72, C.m * .72, .038)), 4); }
      if (C.q) { const H = M4.mul(L, M4.move(...this.headAt())); this.drawBall(H, C.hturn, C.q, C.hshape, C.hseed, C.hpats); if (C.m) lump(M4.chain(L, M4.move(0, 0, C.r * .84 + C.m * 1.7), M4.scale(C.q * .72, C.q * .72, .03)), 5); else lump(M4.chain(L, M4.move(0, 0, C.r * .88), M4.scale(C.r * .58, C.r * .58, .045)), 4); const k = Math.cbrt(C.cap), hat = this.parts.find(p => p.last); if (k > .3 && (!hat || hat.kind === "tophat")) { const h = hat ? (.148 + .125 * (hat.k || 1)) * C.q / .162 : C.q * .965, w = hat ? .062 * (hat.k || 1) : .1; lump(M4.chain(H, M4.move(0, .012, h), M4.scale(w * k, w * k, (hat ? .022 : .034) * k)), 6); }
        for (const p of this.parts) { p.grow = Math.min(1, (p.grow || 0) + .06); this.snowPart(p, this.partAt(p), .75 + .25 * p.grow); } } }
    const f = this.flying; if (f) this.snowPart(f, M4.chain(M4.move(...f.p), M4.rotX(f.age * 8)), .7, true);
    const k = this.thrower; if (k && this.hold < .6 && this.snowKind[this.todo[0].kind]) lump(M4.chain(M4.move(...M4.at(k.M[1], [.15, 0, .2])), M4.scale(.034)), 2);
    for (const q of this.kittens) { if (q.arm && q.arm.t < .45) lump(M4.chain(M4.move(...M4.at(q.M[1], [.15, 0, .2])), M4.scale(.03)), 4); if (q.cap > .25) { const n = Math.cbrt(q.cap); lump(M4.chain(q.M[2], M4.move(.108, 0, .279), M4.rotY(-.1), M4.scale(.031 * n, .033 * n, .0125 * n)), q.size * 5); } }
  },
  snowKind: { ear: 1, round: 1, tail: 1, snout: 1, feet: 1, mousetail: 1 },
  snowPart(p, M, g, loose) {
    if (!this.snowKind[p.kind]) return; M = M4.chain(M, M4.rotY(p.lean[0]), M4.rotX(p.lean[1]), M4.scale(...p.fat)); const u = p.seed, off = (i, f, k) => Math.sin(i * f + u * 7) * k;
    if (p.kind === "ear") this.ear(M4.mul(M, M4.rotY(-p.s * .24)), g, u); else if (p.kind === "tail") this.tail(M4.mul(M, M4.scale(p.s < 0 ? -1 : 1, 1, 1)), g, u);
    else if (p.kind === "round") lump(M4.chain(M, M4.rotZ(p.s * -.18), M4.scale(.078 * g, .032 * g, .078 * g)), u, true);
    else if (p.kind === "snout") for (let i = 0; i < 7; i++) { const k = i / 6, w = .07 - .046 * k ** .85; lump(M4.chain(M, M4.move(off(i, .8, .004) * g, (.03 - k * .115) * g, .008 * k + off(i, 1.1, .003)), M4.scale(w * g * (1 + off(i, 1.7, .05)), w * g, w * .9 * g)), u + i * .2, 2); }
    else if (p.kind === "mousetail") for (let i = 0; i < 76; i++) { const k = i / 75; lump(M4.chain(M, M4.scale(p.s < 0 ? -1 : 1, 1, 1), M4.move((k * .4 - .03 - Math.max(0, k - .6) ** 2 * .8) * g, (-.05 * Math.sin(k * 3.4)) * g, (.05 * k + Math.max(0, k - .25) ** 2 * .5 + off(k, 9.7, .007) * k) * g), M4.scale((.031 - .016 * k) * g * (1 + off(k, 22, .09) + off(k, 49, .05)))), u + k * .9, 2); }
    else if (p.kind === "feet") for (const s of [-1, 1]) lump(M4.chain(M, loose ? M4.move(s * .04, 0, 0) : M4.move(s * .105, -.165, -.13), M4.rotZ(s * .25 + off(s, 2, .14)), M4.scale(.06 * g * (1 + off(s, 3, .07)), .085 * g * (1 + off(s, 5, .08)), .05 * g)), u + s, 2);
  },
  ear(M, g, u) { for (let i = 0; i < 15; i++) { const k = i / 14, r = (.05 * (1 - k) + .009) * (1 + .07 * Math.sin(k * 5 + u * 7)); lump(M4.chain(M, M4.move(.006 * Math.sin(k * 4 + u * 5) * k * g, .004 * Math.sin(k * 5 + u * 3) * g, (k * .118 - .03) * g), M4.scale(r * g, r * g * .62, r * g)), u + k * .4, 2); } },
  tail(M, g, u) { for (let i = 0; i < 46; i++) { const a = i / 45, w = 1 + .08 * Math.sin(a * 16 + u * 7) + .045 * Math.sin(a * 36 + u * 4); lump(M4.chain(M, M4.move((Math.sin(a * 2.3) * .17 - .03 + .009 * a * Math.sin(a * 10 + u * 6)) * g, .03 - a * .07, (a * a * .3 + Math.max(0, a - .75) * .1 - .05) * g), M4.scale((.046 - .016 * a) * g * w, (.046 - .016 * a) * g * w * .95, (.046 - .016 * a) * g)), u + a * .7, 2); } },
  drawThings() {
    const P = World.props, flip = s => M4.rotZ(s > 0 ? -TAU / 4 : TAU / 4), show = (p, M, set) => {
      const { kind, s } = p; if (p.k) M = M4.mul(M, M4.scale(p.k));
      if (kind === "coal" || kind === "nose" || kind === "cheese" || kind === "teeth" || kind === "tophat" || kind === "santa" || kind === "bobble") World.drawSolid(P[kind], p.tilt && set ? M4.mul(M, M4.rotY(p.tilt)) : M);
      else if (kind === "carrot") World.drawSolid(P.carrot, set ? M4.mul(M, M4.rotX(.12)) : M);
      else if (kind === "round") { if (set) World.drawSolid(P.inner, M4.chain(M, M4.rotZ(s * -.18), M4.move(0, -.022, 0))); }
      else if (kind === "arm") World.drawSolid(P.arm, M4.chain(M, M4.rotY(s * (.5 + (p.lean ? p.lean[0] * 2 : 0))), M4.rotX(-.15), flip(s)));
      else if (kind === "smile" || kind === "buttons") for (let i = 0; i < (kind === "smile" ? 5 : 3); i++) { const a = (i - 2) * .27, at = !set ? [(i - 1) * .018, (i % 2) * .012, 0] : kind === "smile" ? [Math.sin(a) * .1, -.15 + Math.abs(a) * .035, -.04 - Math.cos(a * 1.9) * .03] : [0, [-.152, -.166, -.155][i], [.066, .008, -.055][i]]; if (set) { at[0] += .0045 * Math.sin(i * 4.1 + p.seed * 7); at[2] += .005 * Math.sin(i * 2.7 + p.seed * 5); } World.drawSolid(P.coal, M4.chain(M, M4.move(...at), M4.scale((kind === "smile" ? .56 : .85) * (1 + .13 * Math.sin(i * 3.3 + (p.seed || 0) * 6))))); }
      else if (kind === "whiskers") for (const [z, r] of [[.018, .2], [0, .02], [-.018, -.16]]) World.drawSolid(P.stick, M4.chain(M, M4.rotZ(s > 0 ? -TAU / 4 - .25 : TAU / 4 + .25), M4.rotX(r + (p.seed ? .07 * Math.sin(z * 190 + p.seed * 7) : 0)), M4.move(0, 0, z)));
      else if (kind === "scarf") { const u = use(Cat.knit), [a, b] = p.wool || this.plan.wool; gl.uniform3f(u.c0, ...a); gl.uniform3f(u.c1, ...b); gl.uniformMatrix4fv(u.M, false, M4.chain(M, M4.rotX(.07), M4.scale(2.35, 2.35, 1.9))); draw(Cat.ring); gl.uniformMatrix4fv(u.M, false, M4.chain(M, M4.move(.06, -.16, -.005), M4.rotZ(.34), M4.rotX(-(set ? this.drape() : .2)))); gl.disable(gl.CULL_FACE); draw(Cat.flap); gl.enable(gl.CULL_FACE); }
    };
    if (this.cat && this.cat.q) for (const p of this.parts) show(p, this.partAt(p), true);
    const f = this.flying; if (f) show(f, M4.chain(M4.move(...f.p), M4.rotX(f.age * 8), M4.rotZ(f.age * 5))); const k = this.thrower; if (k && this.hold < .6) show(this.todo[0], M4.move(...M4.at(k.M[1], [.15, 0, .2])));
    for (const q of this.loose) if (q.r > .002) show(q, M4.chain(M4.move(...q.p), q.turn, M4.scale(Math.min(1, q.r / (q.r0 || q.r)))));
  },
  /** A snowball hits the sculpture: it shakes, and breaks after enough of them. */
  struck(c, speed, n) { const C = this.cat; if (!C || !c.by || speed < .5) return; C.hits = (C.hits || 0) + 1; C.wv[0] += -n[0] * speed * .35; C.wv[1] += n[1] * speed * .35; C.push = [-n[0] * .9, -n[1] * .9]; burst(c.p, 5, .5, .03, .7); c.r *= .6; c.by = null; },
  update(dt) {
    const things = [...this.balls.map(b => b.solid), ...(this.cat ? [this.cat.solid] : [])], fixed = this.fixed ??= [{ p: [TREE[0], TREE[1], World.treeZ + .3], r: .42 }, { p: [World.post[0], World.post[1], World.post[2] + .2], r: .05 }, ...[0, 1, 2, 3].map(i => ({ p: [World.post[0], World.post[1], World.post[2] + .45 + i * .25], r: .045, high: true }))];
    const walk = [...things, ...fixed.slice(0, 2), ...this.kittens.map(k => k.solid)]; this.direct(dt); for (const k of this.kittens) k.update(dt, walk); for (const b of this.balls) if (!b.fly) this.moveBall(b, dt);
    for (const b of this.balls) if (!b.fly) for (const s of things) { if (s === b.solid || s.ghost) continue; const d = [b.p[0] - s.p[0], b.p[1] - s.p[1]], l = Math.hypot(...d) || 1, gap = (b.r + s.r) * 1.02 - l; if (gap > 0) { b.p[0] += d[0] / l * gap * .5; b.p[1] += d[1] / l * gap * .5; } } this.moveCat(dt); this.moveLoose(dt);
    const heads = this.kittens.map(k => ({ p: k.head.p, r: .075, ghost: false, hit: k.solid.hit, owner: k })), C = this.cat ? this.upper().map(([p, r]) => ({ p, r, hit: (c, s, n) => this.struck(c, s, n) })) : []; if (this.cat) this.cat.solid.hit = (c, s, n) => this.struck(c, s, n); moveClumps(dt, [...things.filter(s => !s.ghost), ...fixed.slice(1), ...this.kittens.map(k => k.solid), ...heads, ...C, ...World.pads]);
    this.catchers = [...this.kittens.map(k => k.head), ...this.balls.filter(b => b.r > .1).map(b => b.solid), ...(this.cat && this.cat.head ? [this.cat.head] : [])];
    this.occ = [...this.kittens.flatMap(k => [[k.p[0], k.p[1], k.p[2] + .085, .082], [...k.head.p, .07]]), ...this.balls.map(b => [...b.p, b.r]), ...(this.cat ? [[...this.cat.p, this.cat.r], ...(this.cat.m ? [[...M4.at(this.lean(), this.midAt()), this.cat.m]] : [])] : []), [TREE[0], TREE[1], World.treeZ + .45, .5], [World.post[0], World.post[1], World.post[2] + .03, .05]];
  }
};
