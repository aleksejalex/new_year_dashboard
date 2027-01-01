"use strict";
// Kittens. One closed skin over a skeleton of 14 bones; the fur is a stack of thin shells in which every hair is a column.
// Rest pose: standing, nose towards +x, 0.3 m tall. The feet step by themselves when the body moves away from them.
const HIP = [-.07, 0, .118], NECK = [.082, 0, .158], HEAD = [.118, 0, .212], EYES = [[.1625, .0305, .218], [.1625, -.0305, .218]], EYER = .0178;
const LEGS = [[[.062, .034, .105], [.07, .036, .019]], [[.062, -.034, .105], [.07, -.036, .019]], [[-.072, .036, .1], [-.072, .041, .019]], [[-.072, -.036, .1], [-.072, -.041, .019]]];
const TAIL = 5, TAILAT = [-.118, 0, .142], TAILSTEP = .036, EARS = [[.104, .043, .262], [.104, -.043, .262]];
const BONE = { hip: 0, chest: 1, head: 2, leg: 3, tail: 7, ear: 12 };

const capsule = (p, a, b, ra, rb) => { const d = sub(b, a), k = clamp(dot(sub(p, a), d) / dot(d, d), 0, 1); return Math.hypot(p[0] - a[0] - d[0] * k, p[1] - a[1] - d[1] * k, p[2] - a[2] - d[2] * k) - mix(ra, rb, k); };
const egg = (p, c, r) => { const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2], l = Math.hypot(x, y, z); return (l - 1) * Math.min(r[0], r[1], r[2]); };
const PARTS = [           // bone, blend radius, distance
  [0, .03, p => egg(p, [-.06, 0, .125], [.066, .055, .058])], [1, .03, p => egg(p, [.035, 0, .128], [.066, .05, .056])], [1, .03, p => egg(p, [.07, 0, .125], [.036, .042, .046])],
  [2, .022, p => egg(p, HEAD, [.064, .071, .061])], [2, .02, p => egg(p, [.132, .032, .192], [.032, .031, .027])], [2, .02, p => egg(p, [.132, -.032, .192], [.032, .031, .027])],
  [2, .012, p => egg(p, [.1735, .0105, .1925], [.0165, .0155, .0125])], [2, .012, p => egg(p, [.1735, -.0105, .1925], [.0165, .0155, .0125])], [2, .012, p => egg(p, [.165, 0, .178], [.015, .014, .01])], [2, .012, p => egg(p, [.172, 0, .206], [.0115, .0095, .0125])],
  ...LEGS.flatMap(([a, b], i) => { const back = i > 1; return [[3 + i, .024, p => capsule(p, a, [b[0], b[1], .03], back ? .035 : .024, .0165)], [3 + i, .012, p => egg(p, [b[0] + .008, b[1], .0185], [.0245, .0185, .0165])]]; }),
  ...Array.from({ length: TAIL }, (_, i) => [7 + i, .016, p => capsule(p, [TAILAT[0] - i * TAILSTEP, 0, TAILAT[2]], [TAILAT[0] - (i + 1) * TAILSTEP, 0, TAILAT[2]], .0145 - i * .0006, .0139 - i * .0006)]),
  ...EARS.map((e, i) => [12 + i, .012, p => { const s = i ? -1 : 1, q = [(p[0] - e[0]) * 1.9 + (p[2] - e[2]) * .15, p[1] - e[1], p[2] - e[2]], d = capsule(q, [0, 0, -.006], [-.004, s * .011, .038], .0235, .0055), hollow = capsule(q, [.027, s * .001, .002], [.02, s * .011, .03], .0155, .004); return Math.max(d, -hollow) * .62; }])
];
function bodyAt(p) { let d = 9; for (const [, k, f] of PARTS) { const e = f(p), h = clamp(.5 + .5 * (d - e) / k, 0, 1); d = mix(d, e, h) - k * h * (1 - h); } for (const e of EYES) { const s = Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]) - EYER * 1.02, k = .004, h = clamp(.5 - .5 * (d + s) / k, 0, 1); d = mix(d, -s, h) + k * h * (1 - h); } return d; }
const near = (p, q, a, b) => 1 - step01(a, b, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
function furLength(p) {
  let l = .0105; const ax = Math.abs(p[1]);
  l = mix(l, .0026, near(p, [.186, 0, .197], .016, .05)); for (const e of EYES) l = mix(l, .0005, near(p, e, .019, .033)); if (p[2] < .05) l = mix(.0045, l, step01(.02, .06, p[2]));
  if (p[0] < -.12) l = mix(l, .0165, step01(-.12, -.17, p[0])); l += .006 * near(p, [.1, Math.sign(p[1]) * .066, .185], .012, .04); l += .0045 * near(p, [.085, 0, .12], .02, .06);
  if (p[2] > .262 && ax > .018) l = mix(l, .0032, step01(.262, .278, p[2])); return l;
}
const Cat = { skin: null, dark: null };
function buildKitten() {
  const { P, N, I } = skinOf((x, y, z) => bodyAt([x, y, z]), [-.33, -.1, -.006], [.205, .1, .325], .0082), out = [];
  for (let i = 0; i < P.length; i += 3) {
    const p = [P[i], P[i + 1], P[i + 2]], w = new Map(); for (const [b, , f] of PARTS) { const d = Math.max(0, f(p)); w.set(b, Math.max(w.get(b) || 0, Math.exp(-d / .0085))); }
    const top = [...w].sort((a, b) => b[1] - a[1]), a = top[0], b = top[1] || [0, 0]; out.push(...p, N[i], N[i + 1], N[i + 2], a[0], b[0], a[1] / (a[1] + b[1]), furLength(p));
  }
  Cat.skin = mesh([[new Float32Array(out), [3, 3, 4]]], new Uint16Array(I)); Cat.points = P.length / 3;
  const SKIN = `in vec3 a;in vec3 n;in vec4 w;uniform vec4 bone[42];mat3x4 B(float i){int k=int(i+.5)*3;return mat3x4(bone[k],bone[k+1],bone[k+2]);}`;
  Cat.fur = program(`${SKIN}uniform float shells;uniform vec3 pull;out vec3 R;out vec3 L;out float S;out vec3 P;out float F;void main(){mat3x4 m=B(w.x)*w.z+B(w.y)*(1.-w.z);vec3 p=vec4(a,1.)*m,q=normalize(vec4(n,0.)*m);
    S=shells<1.5?0.:float(gl_InstanceID)/(shells-1.);vec3 comb=normalize(vec4(-.75,0.,-.35,0.)*m);comb-=q*dot(comb,q);float l=w.w;p+=q*l*S+(comb*.75+vec3(0.,0.,-.3)+pull)*l*S*S;
    P=p;R=a;F=l;vec3 h=normalize(q+comb*.35*S);L=light(p,h,.38);vec3 v=normalize(eye-p);float rim=pow(1.-max(0.,dot(v,q)),2.6);
    vec3 back=moonCol*pow(max(0.,dot(-v,moonDir)*.5+.5),2.)*.9*sawMoon;vec3 d=lanP-p;back+=lanC*sawLantern/(dot(d,d)+.1)*pow(max(0.,dot(-v,normalize(d))*.5+.5),2.)*.8;L+=back*rim*(.4+.6*S);gl_Position=VP*vec4(p,1.);}`,
  `in vec3 R;in vec3 L;in float S;in vec3 P;in float F;uniform sampler3D hair;uniform vec3 c0,c1,c2;uniform float kind,wet;
    vec3 coat(vec3 p){vec2 z=texture(hair,p*3.1).rg-.5;float y=abs(p.y),q=p.x+z.x*.016,white=0.,dark=0.;
      if(p.z>.17&&p.x>.02){float f=smoothstep(.235,.262,p.z+z.x*.01);dark=f*smoothstep(.25,.75,sin(p.y*205.+z.y*1.2+1.57)*.5+.5)*smoothstep(.185,.13,p.x+.0);dark=max(dark,smoothstep(.55,.9,sin((p.z+y*.35)*150.+z.x*2.)*.5+.5)*smoothstep(.045,.06,y)*smoothstep(.17,.13,p.x)*.9);}
      else if(p.x<-.125)dark=smoothstep(.1,.5,sin(p.x*118.+z.x));else dark=smoothstep(.1,.62,sin(q*92.+z.y*1.6+y*16.))*smoothstep(.095,.14,p.z);
      if(kind>.5&&kind<1.5)dark*=.55;if(kind>1.5)dark=max(smoothstep(.02,.07,sin(p.x*21.+z.x*3.)*sin(p.y*23.+1.)*.5),smoothstep(.258,.28,p.z));
      float m=length((p-vec3(.182,0.,.187))*vec3(1.,.8,1.15));white=smoothstep(.034,.021,m+z.x*.008);white=max(white,smoothstep(.036,.024,p.z+z.y*.012));white=max(white,smoothstep(.05,.03,length((p-vec3(.1,0.,.125))*vec3(1.,1.,.8))+z.x*.012));white=max(white,smoothstep(.088,.07,p.z+z.y*.01)*smoothstep(.034,.02,y));white=max(white,smoothstep(.0075,.004,abs(p.y+z.x*.004))*smoothstep(.2,.212,p.z)*smoothstep(.262,.235,p.z)*step(.13,p.x)*.8);white=max(white,smoothstep(-.272,-.285,p.x));
      vec3 c=mix(c0,c1,dark*.85);return mix(c,c2,white)*(.9+.35*z.x);}
    void main(){vec3 g=R*vec3(390.,390.,390.)/32.;vec2 h=texture(hair,g).rg;float a=1.;if(S>0.){float thick=h.r*1.25-.1;a=smoothstep(S*.92-.08,S*.92+.14,thick)*(1.-S*.35);if(F<.0012)discard;if(a<.05)discard;}
      vec3 c=coat(R);float soft=mix(.42,1.16,pow(S,.75))*mix(.82,1.12,h.g);if(F<.004)soft=mix(soft,1.,smoothstep(.004,.001,F));
      vec3 e=R-vec3(.1,sign(R.y)*.045,.275);if(R.z>.256&&R.x>.1005&&length(e*vec3(.6,1.,.75))<.017)c=mix(c,vec3(.72,.33,.3),.75);
      vec3 k=(R-vec3(.1862,0.,.2035))*vec3(1.,1.,1.25);float nose=length(vec2(k.y,k.z-abs(k.y)*.45));if(R.x>.176&&nose<.0062){c=vec3(.72,.27,.27);soft=1.25;if(S>.2)discard;}
      if(R.x>.166&&S<.5){float ym=abs(R.y),lip=abs(R.z-(.1862+.0032*cos(ym/.0082*3.1416)));if(ym<.0145&&lip<.0011)c*=.2;if(ym<.001&&R.z<.1985&&R.z>.189)c*=.25;}
      c=mix(c,vec3(.8,.86,.95),wet*smoothstep(.25,.29,R.z)*step(.35,h.g)*.9);o=vec4(tone(haze(c*soft*L*1.12,P)),a);}`, ["a", "n", "w"]);
  Cat.dark = program(`${SKIN}void main(){mat3x4 m=B(w.x)*w.z+B(w.y)*(1.-w.z);gl_Position=VP*vec4(vec4(a+n*w.w*.55,1.)*m,1.);}`, "void main(){o=vec4(1.);}", ["a", "n", "w"], true);
  const e = ballMesh(18, 26); Cat.eyeball = mesh([[new Float32Array(e.P), [3]]], new Uint16Array(e.I));
  Cat.eye = program(`in vec3 a;uniform mat4 M;uniform vec3 at;uniform float size;out vec3 D;out vec3 P;out vec3 N;void main(){D=a;vec4 p=M*vec4(at+a*size,1.);P=p.xyz;N=mat3(M)*a;gl_Position=VP*p;}`,
    `in vec3 D;in vec3 P;in vec3 N;uniform vec3 look,iris,lidc;uniform float lid,wide;void main(){vec3 d=normalize(D),n=normalize(N),v=normalize(eye-P);float a=acos(clamp(dot(d,look),-1.,1.));vec3 s=normalize(cross(vec3(0.,0.,1.),look));float u=dot(d,s),t=length(vec2(u*mix(1.3,1.,wide),dot(d,cross(look,s))));
      vec3 L=light(P,n,.5);vec3 c=iris*(.3+.62*smoothstep(.2,.85,a)*(.8+.2*sin(atan(u,dot(d,cross(look,s)))*23.)));c=mix(c,iris*.16,smoothstep(.84,1.,a));c=mix(vec3(.006),c,smoothstep(mix(.5,.74,wide)-.06,mix(.5,.74,wide)+.04,t));c*=L*1.5;
      c*=1.-.45*smoothstep(.1,.8,d.z);                                                                  // the brow throws a little shade
      vec3 r=reflect(-v,n);vec3 k=lanP-P;float w=pow(max(0.,dot(r,normalize(k))),420.);c+=lanC*w*5./(dot(k,k)+.3);c+=(moonCol+skyCol*3.)*pow(max(0.,dot(r,normalize(vec3(-.35,-.75,.62)))),260.)*3.2;k=treeP-P;c+=treeC*pow(max(0.,dot(r,normalize(k))),40.)*.5/(dot(k,k)+.5);c+=skyCol*pow(1.-max(0.,dot(n,v)),4.)*.8;
      float edge=max(d.z-lid+.12*dot(d,s)*sign(look.y),-d.z-(.66+.2*lid));if(edge>0.){c=lidc*L*.7;if(edge<.07)c*=.12;}o=vec4(tone(haze(c,P)),1.);}`, ["a"]);
  Cat.line = program(`in vec3 a;out vec3 C;void main(){C=light(a,vec3(0.,0.,1.),1.)*1.1;gl_Position=VP*vec4(a,1.);}`, "in vec3 C;void main(){o=vec4(tone(C),.55);}", ["a"]);
  Cat.lines = new Float32Array(3 * 12 * 8 * 2 * 3); Cat.lineMesh = mesh([[Cat.lines.byteLength, [3]]], null, true);
  // scarf: a knitted ring and a band that hangs by its own weight
  const ring = [], ri = [], A = 30, B = 10; for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) { const t = i / A * TAU, f = j / B * TAU, c = [Math.cos(t) * .056, Math.sin(t) * .058, 0], n = [Math.cos(t) * Math.cos(f), Math.sin(t) * Math.cos(f), Math.sin(f)]; ring.push(c[0] + n[0] * .0135, c[1] + n[1] * .0135, n[2] * .0155, ...n, i / A * 30, j / B * 9); }
  for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { const a = i * (B + 1) + j, b = a + B + 1; ri.push(a, b, a + 1, a + 1, b, b + 1); }
  Cat.ring = mesh([[new Float32Array(ring), [3, 3, 2]]], new Uint16Array(ri));
  Cat.knit = program(`in vec3 a;in vec3 n;in vec2 t;uniform mat4 M;out vec3 P;out vec3 N;out vec2 T;void main(){vec4 p=M*vec4(a,1.);P=p.xyz;N=mat3(M)*n;T=t;gl_Position=VP*p;}`,
    `in vec3 P;in vec3 N;in vec2 T;uniform vec3 c0,c1;void main(){vec3 n=normalize(N);if(dot(n,eye-P)<0.)n=-n;vec2 f=vec2(fract(T.x),fract(T.y+abs(fract(T.x)-.5)*.9));float h=(1.-pow(abs(f.x*2.-1.),3.))*(1.-pow(abs(f.y*2.-1.),2.));vec3 c=mix(c0,c1,step(.72,fract(T.x/7.5)));o=vec4(tone(haze(c*light(P,n,.3)*(.35+.85*h),P)),1.);}`, ["a", "n", "t"]);
  const fl = [], fi = []; for (let i = 0; i <= 8; i++) for (const x of [-1, 1]) { const k = i / 8; fl.push(x * .034, -.006 * Math.sin(k * 3) - .012 * k, -k * .19, 0, -1, .1, k * 24, x * 3 + 3); if (i && x > 0) { const v = i * 2; fi.push(v - 2, v, v - 1, v - 1, v, v + 1); } } Cat.flap = mesh([[new Float32Array(fl), [3, 3, 2]]], new Uint16Array(fi));
  Cat.strip = new Float32Array(7 * 2 * 8); const si = []; for (let i = 0; i < 6; i++) si.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); Cat.stripMesh = mesh([[Cat.strip, [3, 3, 2]]], new Uint16Array(si), true);
}

const COATS = [
  { kind: 0, c0: [.72, .34, .11], c1: [.42, .14, .035], c2: [.84, .74, .6], iris: [.42, .46, .08], scarf: [[.03, .2, .22], [.6, .55, .42]] },
  { kind: 1, c0: [.34, .35, .39], c1: [.12, .125, .15], c2: [.76, .76, .78], iris: [.62, .36, .05], scarf: [[.5, .025, .03], [.66, .6, .5]] },
  { kind: 2, c0: [.74, .68, .58], c1: [.46, .2, .07], c2: [.84, .8, .73], iris: [.16, .36, .5], scarf: [[.05, .1, .34], [.62, .58, .5]] }
];
const ROLL = ["stand", "sit", "push", "reach", "air", "crouch"];
class Kitten {
  constructor(i, x, y) {
    Object.assign(this, { look: COATS[i], p: [x, y, 0], v: [0, 0, 0], yaw: rand(TAU), turn: 0, goal: null, pace: .42, pose: "sit", w: { stand: 1, sit: 0, push: 0, reach: 0, air: 0, crouch: 0 }, size: [1, .94, .97][i], r: .1, mass: 1.1, air: false, gaze: null, hy: 0, hp: 0, tilt: 0, blink: rand(1, 4), shake: 0, wet: 0, t: rand(99), tail: [0, 0], tailv: 0, ear: [0, 0], stretch: 0, face: null, ground: 0, hold: null, hz: .1, head: { p: [0, 0, 9], r: .085, snow: 0 }, cap: 0 });
    this.feet = LEGS.map(() => ({ p: [x, y, 0], a: [x, y, 0], k: 1, b: [x, y, 0] })); this.bones = new Float32Array(14 * 12); this.M = Array.from({ length: 14 }, () => M4.id()); this.band = Array.from({ length: 7 }, () => ({ p: [x, y, .2], q: [x, y, .2] })); this.ground = Snow.at(x, y); this.p[2] = this.ground;
    this.solid = { p: [x, y, 0], r: .095, hit: (c, s) => { if (c.by && c.by !== this && s > .6) { this.revenge = Math.random() < .65 ? c.by : null; this.idle = Math.min(this.idle || 0, .7); this.wantShake = Math.random() < .5; burst(c.p, 6, .5, .03, .7); c.r *= .55; c.by = null; } if (s > .5) { this.wet = Math.min(1, this.wet + .5); this.startle = .5; this.blink = 0; } for (const a of [0, 1]) this.v[a] += c.v[a] * Math.min(.3, volumeOf(c.r) * 400); } };
  }
  to(x, y, pace = .42) { this.goal = [x, y]; this.pace = pace; }
  jump(vz, vx = 0, vy = 0) { if (this.air || this.ready) return; this.ready = [.16, [vx, vy, vz]]; }
  get busy() { return this.air || this.ready; }
  update(dt, solids) {
    const s = this.size; this.t += dt; const dir = [Math.cos(this.yaw), Math.sin(this.yaw)];
    if (this.ready) { this.ready[0] -= dt; if (this.ready[0] <= 0) { this.v = [...this.ready[1]]; this.ready = null; this.air = true; this.p[2] += .01; for (const f of this.feet) { Snow.press(f.p[0], f.p[1], .035, f.p[2] - .03); } burst([this.p[0], this.p[1], this.ground + .01], 4, .5, .05, .5); } }
    let want = [0, 0], face = this.face;
    if (this.goal && !this.air && !this.ready) {
      let d = [this.goal[0] - this.p[0], this.goal[1] - this.p[1]], l = Math.hypot(...d);
      if (l > .03) {          // steer around whatever stands in the way
        let u = [d[0] / l, d[1] / l]; const speed = Math.min(this.pace, l * 3.5);
        for (const o of solids) { if (o === this.solid || o.ghost || o.soft || o === this.skip) continue; const e = [o.p[0] - this.p[0], o.p[1] - this.p[1]], m = Math.hypot(...e), room = o.r + this.r + .09; if (m < room + .22 && m < l + o.r) { const ahead = (e[0] * u[0] + e[1] * u[1]) / m; if (ahead > .1) { const side = Math.sign(u[0] * e[1] - u[1] * e[0]) || 1, k = clamp((room + .22 - m) / .22, 0, 1) * ahead * 1.7; u = [u[0] + side * e[1] / m * k, u[1] - side * e[0] / m * k]; const q = Math.hypot(...u); u = [u[0] / q, u[1] / q]; } } }
        want = [u[0] * speed, u[1] * speed]; if (l > .09 && !this.back) face = Math.atan2(u[1], u[0]);
      } else this.goal = null;
    }
    if (face !== null && face !== undefined && !this.air) { const e = Math.atan2(Math.sin(face - this.yaw), Math.cos(face - this.yaw)), rate = clamp(e * 6, -4.2, 4.2); this.turn += (rate - this.turn) * Math.min(1, dt * 9); } else this.turn *= Math.exp(-dt * 8); this.yaw += this.turn * dt;
    if (!this.air) { const k = Math.min(1, dt * 8), turnslow = this.pose === "push" ? 1 : clamp(1.15 - Math.abs(this.turn) * .22, .25, 1); this.v[0] += (want[0] * turnslow - this.v[0]) * k; this.v[1] += (want[1] * turnslow - this.v[1]) * k; this.p[0] += this.v[0] * dt; this.p[1] += this.v[1] * dt; }
    else { this.v[2] -= G * dt; this.p = add(this.p, this.v, dt); }
    for (const o of solids) { if (o === this.solid || o.ghost || o === this.skip) continue; const d = [this.p[0] - o.p[0], this.p[1] - o.p[1]], l = Math.hypot(...d), z = o.p[2] - this.p[2] - .1, room = (this.air ? Math.sqrt(Math.max(0, o.r * o.r - z * z * .8)) : o.r) + this.r * .9; if (l < room && l > 1e-4 && Math.abs(z) < o.r + .12) { const k = (room - l) * (o.soft ? .5 : 1); this.p[0] += d[0] / l * k; this.p[1] += d[1] / l * k; if (o.soft && o.owner && !o.owner.air) { o.owner.p[0] -= d[0] / l * k * .5; o.owner.p[1] -= d[1] / l * k * .5; } } }
    this.p[0] = clamp(this.p[0], -2.6, 2.7); this.p[1] = clamp(this.p[1], -1.55, 2.3);
    const g = Snow.at(this.p[0], this.p[1]), planted = this.feet.reduce((a, f) => a + f.p[2], 0) / 4;
    if (this.air) { this.ground = g; if (this.p[2] <= g - .012 && this.v[2] < 0) { const hard = -this.v[2]; this.air = false; this.p[2] = g; this.land = Math.min(1, hard * .4); Snow.press(this.p[0], this.p[1], .12, g - .03 - hard * .008, .8); burst([this.p[0], this.p[1], g + .02], 8, hard * .4, .09, .6); this.v[2] = 0; this.v[0] *= .25; this.v[1] *= .25; for (const f of this.feet) { f.k = 1; } this.plant(true); if (this.onLand) { const fn = this.onLand; this.onLand = null; fn(); } } }
    else { this.ground += (mix(g, planted, this.gait ? 0 : .5) - this.ground) * Math.min(1, dt * 14); this.p[2] = this.ground; }
    this.land = Math.max(0, (this.land || 0) - dt * 2.6);
    const moving = Math.hypot(this.v[0], this.v[1]) > .05, pose = this.air ? "air" : this.ready ? "crouch" : this.pose === "push" ? "push" : this.pose === "reach" ? "reach" : moving || this.goal ? "stand" : this.pose;
    for (const k of ROLL) this.w[k] += ((k === pose ? 1 : 0) - this.w[k]) * (1 - Math.exp(-dt * (this.air ? 16 : this.ready ? 20 : 6.5)));
    this.step(dt, dir); this.feel(dt); this.bone(dt); this.swing(dt);
  }
  homeOf(i) {                 // where a foot wants to be, seen from the body
    const { sit, push, reach } = this.w, side = i % 2 ? -1 : 1, s = this.size;
    return i < 2 ? [s * (.07 - .052 * sit), s * side * (.036 - .012 * sit)] : [s * (-.07 + .062 * sit + .035 * (push + reach)), s * side * (.041 + .026 * sit + .012 * reach)];
  }
  place(h, lead = 0) { const c = Math.cos(this.yaw), n = Math.sin(this.yaw); return [this.p[0] + c * h[0] - n * h[1] + this.v[0] * lead, this.p[1] + n * h[0] + c * h[1] + this.v[1] * lead]; }
  plant() { this.feet.forEach((f, i) => { const q = this.place(this.homeOf(i)); f.p = [q[0], q[1], Snow.at(q[0], q[1])]; f.k = 1; }); }
  /** Trot and gallop run on a beat. Each foot stands still on the ground for its share of the beat, then swings to where it will be needed next. */
  stride(dt, speed) {
    const fast = this.gait === 2, long = fast ? .15 + .2 * speed : .11 + .15 * speed, T = long / speed, share = fast ? clamp(.4 - .07 * speed, .28, .36) : .52, beat = fast ? [.5, .61, 0, .09] : [0, .5, .5, 0]; this.beat = ((this.beat || 0) + dt / T) % 1;
    this.feet.forEach((f, i) => {
      const c = (this.beat + beat[i]) % 1, h = this.homeOf(i); if (fast) h[0] += (i < 2 ? .012 : .008) * this.size;
      if (c < share) { if (f.stands === 0) { const z = Snow.at(f.p[0], f.p[1]), sunk = .012 + speed * .008; Snow.press(f.p[0], f.p[1], .037, z - sunk, .7); f.p[2] = z - sunk * .8; if (speed > .6) puff([f.p[0], f.p[1], z + .01], [-this.v[0] * .25, -this.v[1] * .25, .25 + speed * .15], .016 + speed * .006, .55); } f.stands = 1; f.k = 1; return; }
      if (f.stands !== 0) { f.stands = 0; f.a = [...f.p]; f.from = c; }
      const k = clamp((c - f.from) / (1 - f.from), 0, .999), q = this.place(h, (1 - c) * T + T * share * .5), z = Snow.at(q[0], q[1]), e = step01(0, 1, k); f.k = k; f.p = [mix(f.a[0], q[0], e), mix(f.a[1], q[1], e), mix(f.a[2], z, e) + Math.sin(k * Math.PI) * (fast ? .03 + .012 * speed : .026) * this.size];
    });
  }
  step(dt) {                  // slow walk: a foot is lifted when the body has moved on, and comes down ahead of it
    if (this.air) { this.gait = 0; return; } const now = Math.hypot(this.v[0], this.v[1]), was = this.gait || 0, free = this.pose !== "push" && this.pose !== "reach";
    this.gait = !free ? 0 : now > (was === 2 ? .6 : .7) ? 2 : now > (was ? .29 : .35) ? 1 : 0; if (this.gait) { if (!was) { this.beat = 0; for (const f of this.feet) f.stands = f.k < 1 ? 0 : undefined, f.from = 0; } return this.stride(dt, now); }
    const speed = now, time = clamp(.17 - speed * .1, .085, .17), busy = [0, 3].some(i => this.feet[i].k < 1) ? 0 : [1, 2].some(i => this.feet[i].k < 1) ? 1 : -1;
    this.feet.forEach((f, i) => {
      const pair = i === 0 || i === 3 ? 0 : 1, h = this.homeOf(i);
      if (f.k >= 1) { const q = this.place(h), far = Math.hypot(q[0] - f.p[0], q[1] - f.p[1]); if (far > (speed > .05 ? .03 : .018) && (busy < 0 || busy === pair) || far > .11) { f.a = [...f.p]; f.k = 0; } }
      else {
        f.k = Math.min(1, f.k + dt / time); const q = this.place(h, time * .55 + .02), z = Snow.at(q[0], q[1]), k = step01(0, 1, f.k); f.p = [mix(f.a[0], q[0], k), mix(f.a[1], q[1], k), mix(f.a[2], z, k) + Math.sin(f.k * Math.PI) * .026 * (1 + speed * .8)];
        if (f.k >= 1 && !(i < 2 && this.w.push + this.w.reach > .5)) { const sunk = .011 + speed * .008; Snow.press(q[0], q[1], .037, z - sunk, .7); f.p[2] = z - sunk * .8; if (speed > .7) puff([q[0], q[1], z + .01], [-this.v[0] * .2, -this.v[1] * .2, .3], .018, .5); }
      }
    });
  }
  feel(dt) {                  // gaze, blinking, ears, shaking off the snow
    this.blink -= dt; if (this.blink < -.14) this.blink = rand(1.4, 5.5); this.startle = Math.max(0, (this.startle || 0) - dt);
    const hc = this.M[2], c = M4.at(hc, HEAD); this.head.p = add(c, [0, 0, .02]); if (this.head.snow) { this.wet = Math.min(1, this.wet + .035 * this.head.snow); this.cap = Math.min(1.4, this.cap + .03 * this.head.snow); this.head.snow = 0; }
    if (this.cap > 1.25 && this.shake <= 0 && !this.busy && this.pose !== "push" || this.wantShake) { this.shake = .85; this.wantShake = false; }
    if (this.shake > 0) { this.shake -= dt; this.wet *= Math.exp(-dt * 2.6); this.cap *= Math.exp(-dt * 5); if (Math.random() < dt * 46) { const a = rand(TAU); puff(add(c, [Math.cos(a) * .07, Math.sin(a) * .07, .04]), [Math.cos(a) * .7, Math.sin(a) * .7, rand(0, .5)], rand(.008, .02), .8, 1.6); } }
    else this.wet *= Math.exp(-dt * .012);
    this.nap = (this.nap || 0) + ((this.sleepy && !this.startle ? 1 : 0) - (this.nap || 0)) * Math.min(1, dt * 1.8); this.sleepy = false;
    let yaw = .25 * Math.sin(this.t * .37) * Math.sin(this.t * .23 + 1), pitch = .05 * Math.sin(this.t * .31);
    if (this.gaze) { const d = sub(this.gaze, c), l = Math.hypot(d[0], d[1]), a = Math.atan2(d[1], d[0]) - this.yaw; yaw = clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1.25, 1.25); pitch = clamp(Math.atan2(d[2], l), -.75, .95); }
    yaw *= 1 - this.nap; pitch = mix(pitch, -.42, this.nap); const k = Math.min(1, dt * 5.5); this.hy += (yaw - this.hy) * k; this.hp += (pitch - this.hp) * k; this.tilt += ((this.gaze ? .16 * Math.sin(this.t * .5 + this.size * 9) : .05 * Math.sin(this.t * .4)) - this.tilt) * k;
    for (const i of [0, 1]) { if (Math.random() < dt * .14) this.ear[i] = 1; this.ear[i] *= Math.exp(-dt * 9); }
  }
  bone(dt) {
    const w = this.w, s = this.size, M = this.M, ease = Math.min(1, dt * 9); this.trot = (this.trot || 0) + ((this.gait === 1 && !this.air ? 1 : 0) - (this.trot || 0)) * ease; this.run = (this.run || 0) + ((this.gait === 2 && !this.air ? 1 : 0) - (this.run || 0)) * ease;
    const ph = (this.beat || 0) * TAU, run = this.run, bob = this.trot * .0055 * Math.cos(2 * ph - 2.6) + run * (.013 * Math.cos(2 * ph - .8 * TAU) + .004), breath = Math.sin(this.t * 2.4) * .0016;
    const hz = .118 * (w.stand + w.air) + .06 * w.sit + .104 * w.push + .083 * w.reach + .078 * w.crouch - .03 * (this.land || 0); this.hz += (hz * s - this.hz) * Math.min(1, dt * 22);
    const [sx, sy] = this.air ? [0, 0] : Snow.slope(this.p[0], this.p[1], .09), hill = clamp(sx * Math.cos(this.yaw) + sy * Math.sin(this.yaw), -.5, .5), fly = this.air ? clamp(this.v[2] * .22, -.55, .7) : 0, wob = this.shake > 0 ? Math.sin(this.t * 62) * Math.min(1, this.shake * 4) : 0;
    const pitch = .88 * w.sit + .5 * w.push + 1.18 * w.reach - .1 * w.crouch + fly * w.air + Math.atan(hill) * (w.stand + w.push), fwd = -.072 * (1 - w.sit - w.reach * .6) - .018 * w.sit + .02 * w.crouch;
    const root = M4.chain(M4.move(...this.p), M4.rotZ(this.yaw), M4.scale(s)), hip = M4.chain(root, M4.move(fwd, 0, this.hz / s + bob), M4.rotY(pitch + run * .15 * Math.cos(ph - .36 * TAU)), M4.rotX(wob * .22), M4.move(-HIP[0], -HIP[1], -HIP[2])); M[0] = hip;
    M[1] = M4.chain(hip, M4.move(-.015, 0, .12), M4.rotY(run * (-.05 - .22 * Math.cos(ph - .92 * TAU)) + .16 * w.sit + .1 * w.reach - .12 * w.push + .1 * w.crouch), M4.rotX(-wob * .3), M4.rotZ(clamp(this.turn * .07, -.25, .25) + this.hy * .1), M4.scale(1, 1 + breath * 6, 1 + breath * 6), M4.move(.015, 0, -.12));
    const neck = M4.at(M[1], NECK), lift = this.hp + .05 * w.sit + .12 * w.push - .12 * (this.land || 0);
    M[2] = M4.chain(M4.move(...neck), M4.rotZ(this.yaw + this.hy), M4.rotY(lift), M4.rotX(this.tilt + wob * .5), M4.scale(s), M4.move(-NECK[0] - .004 * w.sit, 0, -NECK[2] - .002));
    LEGS.forEach(([a, b], i) => {
      const from = M4.at(i < 2 ? M[1] : M[0], a), side = i % 2 ? -1 : 1; let to = this.feet[i].p; to = [to[0], to[1], to[2] + .017 * s];
      if (w.air > .02) { const t = M4.at(hip, i < 2 ? [.115 + .03 * fly, side * .034, .05 + .05 * fly] : [-.13 + .02 * fly, side * .04, .055 - .05 * fly]); to = add(to, sub(t, to), w.air); }
      if (i < 2 && w.push > .02 && this.grab) { const g = this.grab, n = [Math.cos(this.yaw), Math.sin(this.yaw)], q = Math.sin(this.t * 7 + i * Math.PI) * .022, t = [g.p[0] - n[0] * g.r * .88 - n[1] * side * .042, g.p[1] - n[1] * g.r * .88 + n[0] * side * .042, clamp(g.p[2] + g.r * .1 + q, this.p[2] + .07, this.p[2] + .2)]; to = add(to, sub(t, to), w.push); }
      if (i < 2 && w.reach > .02) { const q = Math.sin(this.t * 5 + i) * .01, t = M4.at(M[1], [.135, side * .03, .175 + q]); to = add(to, sub(t, to), w.reach); }
      let d = sub(to, from), l = len(d); const rest = sub(b, a), L = len(rest), most = L * s * (1.55 + .2 * Math.max(run, this.trot)); if (l > most) { d = d.map(v => v * most / l); l = most; } l = Math.max(l, L * s * .42);
      const x0 = unit(rest), y0 = unit(cross([0, 0, 1], [1, 0, 0])), z0 = unit(cross(x0, y0)), yy = cross(z0, x0), x1 = unit(d), side1 = [-Math.sin(this.yaw), Math.cos(this.yaw), 0], z1 = unit(cross(x1, side1)), y1 = cross(z1, x1), fat = s * clamp(Math.sqrt(L * s / l), .88, 1.16);
      const R0 = [x0[0], yy[0], z0[0], 0, x0[1], yy[1], z0[1], 0, x0[2], yy[2], z0[2], 0, 0, 0, 0, 1]; M[3 + i] = M4.chain(M4.axes(x1.map(v => v * l / L), y1.map(v => v * fat), z1.map(v => v * fat), from), R0, M4.move(-a[0], -a[1], -a[2]));
    });
    // tail: pulled along by the body, swings past and comes back
    const sway = Math.sin(this.t * (1.3 + w.reach)) * .5 + Math.sin(this.t * 3.1) * .12; this.tailv += ((sway * (w.sit + w.stand * .5) - this.turn * .32 - this.tail[0]) * 34 - this.tailv * 5) * dt; this.tail[0] += this.tailv * dt;
    let at = M4.at(hip, TAILAT), yaw = this.yaw + Math.PI, up = .35 + .25 * w.stand - .75 * w.sit + .2 * w.push - .55 * w.reach + .1 * w.air - run * (.42 + .16 * Math.sin(ph)), floor = this.p[2] + .016;
    for (let i = 0; i < TAIL; i++) {
      yaw += this.tail[0] * .34 + w.sit * .42; up += (.24 * w.stand + .2 * w.push + .05 * w.sit + .16 * w.reach + .1 * Math.sin(this.t * 1.7 - i * .8)) * (1 - .3 * w.air); let e = clamp(up, -1.2, 1.45); if (at[2] - floor < TAILSTEP * 1.2 && e < 0) e = Math.max(e, (floor - at[2]) / TAILSTEP);
      const d = [Math.cos(yaw) * Math.cos(e), Math.sin(yaw) * Math.cos(e), Math.sin(e)], x = [-d[0], -d[1], -d[2]], y = unit(cross([0, 0, 1], x)), z = cross(x, y); M[7 + i] = M4.chain(M4.axes(x.map(v => v * s), y.map(v => v * s), z.map(v => v * s), at), M4.move(-TAILAT[0] + i * TAILSTEP, 0, -TAILAT[2])); at = add(at, d, TAILSTEP * s);
    }
    EARS.forEach((e, i) => { const sd = i ? -1 : 1, flat = .4 * run + .5 * (this.startle ? 1 : 0) + .35 * w.air + (this.shake > 0 ? .5 * Math.sin(this.t * 50 + i) : 0); M[12 + i] = M4.chain(M[2], M4.move(...e), M4.rotX(-sd * (this.ear[i] * .45 + flat * .6)), M4.rotY(flat * .5), M4.move(-e[0], -e[1], -e[2])); });
    for (let i = 0; i < 14; i++) { const m = M[i], o = i * 12; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) this.bones[o + r * 4 + c] = m[c * 4 + r]; }
    this.solid.p = [this.p[0], this.p[1], this.p[2] + .1]; this.solid.soft = true; this.solid.owner = this;
    this.neck = M4.chain(M[1], M4.move(.0775, 0, .1575), M4.rotY(-.42 + .1 * w.stand + .25 * w.sit + .3 * w.reach));
  }
  swing(dt) {                 // the hanging end of the scarf: seven knots on a string
    const b = this.band, link = .0165 * this.size, top = M4.at(this.neck, [.046, -.036, -.006]), n = 2;
    if (len(sub(b[0].p, top)) > .5) b.forEach((k, i) => { k.p = add(top, [0, 0, -i * link]); k.q = [...k.p]; });
    for (const k of b) { const v = sub(k.p, k.q); k.q = [...k.p]; k.p = [k.p[0] + v[0] * .965 + Wind.x * .5 * dt * dt * 6, k.p[1] + v[1] * .965 + Wind.y * dt * dt * 3, k.p[2] + v[2] * .965 - G * dt * dt]; }
    const body = [M4.at(this.M[1], [.055, 0, .12]), M4.at(this.M[0], [-.02, 0, .12])], rad = .062 * this.size;
    for (let it = 0; it < 7; it++) { b[0].p = [...top]; for (let i = 1; i < 7; i++) { const a = b[i - 1], c = b[i], d = sub(c.p, a.p), l = len(d) || 1e-6, e = (l - link) / l; if (i > 1) a.p = add(a.p, d, e * .5); c.p = add(c.p, d, i > 1 ? -e * .5 : -e); for (const o of body) { const q = sub(c.p, o), m = len(q); if (m < rad) c.p = add(o, q, rad / m); } } }
    for (const k of b) { const z = Snow.at(k.p[0], k.p[1]) + .004; if (k.p[2] < z) k.p[2] = z; }
  }
}
function drawKittens(list, shells) {
  let u = use(Cat.fur); gl.uniform3f(u.pull, Wind.x * .25, Wind.y * .25, 0); gl.uniform1f(u.shells, shells); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
  for (const k of list) { const c = k.look; gl.uniform4fv(u.bone, k.bones); gl.uniform3fv(u.c0, c.c0); gl.uniform3fv(u.c1, c.c1); gl.uniform3fv(u.c2, c.c2); gl.uniform1f(u.kind, c.kind); gl.uniform1f(u.wet, k.wet); draw(Cat.skin, shells); }
  gl.disable(gl.BLEND); u = use(Cat.eye); gl.uniform1f(u.size, EYER);
  for (const k of list) {
    gl.uniformMatrix4fv(u.M, false, k.M[2]); gl.uniform3fv(u.iris, k.look.iris); gl.uniform3fv(u.lidc, k.look.c0.map(v => v * .8)); gl.uniform1f(u.wide, k.startle || k.w.air > .5 ? 1 : .75);
    const shut = Math.max(k.blink < 0 ? Math.sin(clamp(-k.blink / .14, 0, 1) * Math.PI) : 0, k.shake > 0 ? 1 : 0, step01(.3, .9, k.nap || 0)); gl.uniform1f(u.lid, mix(.8, -.75, shut));
    EYES.forEach((e, i) => { gl.uniform3fv(u.at, e); gl.uniform3fv(u.look, unit([1, (i ? -1 : 1) * .2 + k.hy * .08, .06 + k.hp * .1])); draw(Cat.eyeball); });
  }
  u = use(Cat.knit);
  for (const k of list) {
    const [a, b] = k.look.scarf; gl.uniform3fv(u.c0, a); gl.uniform3fv(u.c1, b); gl.uniformMatrix4fv(u.M, false, k.neck); draw(Cat.ring);
    const d = Cat.strip, side = [-Math.sin(k.yaw) * .55 + Math.cos(k.yaw) * .3, Math.cos(k.yaw) * .55 + Math.sin(k.yaw) * .3, 0].map(v => v * .019 * k.size / .63); k.band.forEach((q, i) => { const o = k.band[Math.min(6, i + 1)].p, p = k.band[Math.max(0, i - 1)].p, n = unit(cross(side, sub(o, p))); [-1, 1].forEach((g, j) => d.set([q.p[0] + side[0] * g, q.p[1] + side[1] * g, q.p[2], ...n, i * 2.2, j * 3], (i * 2 + j) * 8)); });
    gl.uniformMatrix4fv(u.M, false, M4.id()); gl.disable(gl.CULL_FACE); refill(Cat.stripMesh.b[0], d, d.length); draw(Cat.stripMesh); gl.enable(gl.CULL_FACE);
  }
}
function drawWhiskers(list) {
  const q = Cat.lines; let n = 0;
  for (const k of list) for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { let p = M4.at(k.M[2], [.178, s * .017, .1965 - i * .0035]); for (let j = 1; j <= 4; j++) { const t = j / 4, e = M4.at(k.M[2], [.178 - t * .008 - t * t * .02, s * (.017 + .062 * t), .1965 - i * .0035 + (1.1 - i) * .013 * t - .012 * t * t + Math.sin(k.t * 2 + i) * .0015 * t]); q.set(p, n); q.set(e, n + 3); n += 6; p = e; } }
  refill(Cat.lineMesh.b[0], q, n); use(Cat.line); gl.bindVertexArray(Cat.lineMesh.vao); gl.drawArrays(gl.LINES, 0, n / 3);
}
function shadeKittens(list, vp) { const u = use(Cat.dark, vp); for (const k of list) { gl.uniform4fv(u.bone, k.bones); draw(Cat.skin); } }
