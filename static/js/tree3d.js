// The Christmas tree as a live 3D scene in plain WebGL, light enough for old laptop graphics.
// Same tree as the rendered pictures: every twig, lamp and bauble stands where it stood there.
// Light is worked out once per twig when the page loads; each frame only turns the camera and fades five groups of lamps.
const TAU = Math.PI * 2, FAR = 60;
// Where the camera stands and how it looks: beside the tree on wide screens, straight on and with the tree in the upper half on upright ones.
const lens = aspect => aspect < .95 ? { R0: [0, -6.6], fy: 2.3, shift: .42 } : { R0: [1.05, -5.6], fy: 40 / 18 * (1366 / 768), shift: 0 };
const FOG = 'const vec3 FOG=vec3(.0075,.0145,.034);';
const TONE = 'vec3 tone(vec3 c){c*=2.2;c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);return pow(c,vec3(.4545));}';
const HEAD = `precision highp float;${FOG}${TONE}const vec3 WARM=vec3(1.,.55,.2);const vec3 MOON=vec3(.62,.78,1.);const vec3 SKY=vec3(.0065,.0135,.033);`;
const V = 'uniform mat4 u;uniform vec4 g0;uniform vec2 g1;', LIT = 'attribute vec4 l0;attribute vec4 l1;varying vec3 lit;', SUM = 'lit=vec3(dot(l0,g0)+l1.x*g1.x+l1.y*g1.y,l1.z,l1.w);';
let gl, ext, st = null, canvas, scene, size = { w: 0, h: 0, k: 1 }, cam = null;
export const info = { ok: false, name: '', tris: 0, error: '', ms: 0, asked: 0 };
/** Forget the measured time, after a change that makes the work lighter or heavier. */
export const remeasure = () => { info.ms = 0; info.asked = 0; };

function program(vs, fs, attrs) {
  const p = gl.createProgram();
  for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
  attrs.forEach(([n], i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
  const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
  return { p, u, attrs, stride: attrs.reduce((a, x) => a + x[1], 0) * 4 };
}
function mesh(prog, data, index) {
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
  let e = null; if (index) { e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW); info.tris += index.length / 3; }
  return { prog, b, e, n: index ? index.length : data.length * 4 / prog.stride };
}
function use(m) {
  const { p, attrs, stride } = m.prog; gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, m.b); if (m.e) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.e);
  let o = 0; for (let i = 0; i < 8; i++) if (i < attrs.length) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, attrs[i][1], gl.FLOAT, false, stride, o); o += attrs[i][1] * 4; } else gl.disableVertexAttribArray(i);
  const u = m.prog.u; if (u.u) gl.uniformMatrix4fv(u.u, false, st.vp); if (u.g0) gl.uniform4fv(u.g0, st.g0); if (u.g1) gl.uniform2fv(u.g1, st.g1); if (u.cut) gl.uniform1f(u.cut, st.aa ? .13 : .3);
  return u;
}
async function texture(name, { cells = 0, wrap = false } = {}) {
  const r = await fetch(`tree/${name}.webp`); if (!r.ok) throw Error(name);
  const im = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
  const pot = Math.log2(im.width) % 1 === 0 && Math.log2(im.height) % 1 === 0, mips = pot || info.gl2; if (mips) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap && mips ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); im.close(); return t;
}

// ---- light, worked out once. The tree is treated as a cone of needles that swallows light on its way through.
let HGT, RAD, lamps;
const cone = z => { const t = (z / HGT - .075) / .915; return t < 0 || t > 1 ? 0 : RAD * (1 - t) ** .88 + .06; };
const MOONDIR = (d => { const l = Math.hypot(...d); return d.map(x => -x / l); })([-.62, .42, -.6]);
function through(p, d, len, steps) {        // how many metres of the way lie inside the tree
  let s = 0; for (let i = 0; i < steps; i++) { const q = (i + .5) / steps * len, x = p[0] + d[0] * q, y = p[1] + d[1] * q, z = p[2] + d[2] * q; if (Math.hypot(x, y) < cone(z) * .86) s++; } return s / steps * len;
}
function light(p, n) {                       // five lamp groups, star, moon, open sky
  const out = [0, 0, 0, 0, 0, 0, 0, 0], up = n || [0, 0, .5];
  for (let i = 0; i < lamps.length; i += 4) {
    const d = [lamps[i] - p[0], lamps[i + 1] - p[1], lamps[i + 2] - p[2]], r2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2]; if (r2 > 9) continue;
    const r = Math.sqrt(r2), u = d.map(x => x / (r + 1e-4)), face = n ? Math.max(0, u[0] * n[0] + u[1] * n[1] + u[2] * n[2]) : .55 + .3 * u[2];
    out[lamps[i + 3]] += face / (r2 + (n ? .0045 : .012)) * Math.exp(-11 * through(p, u, r, r > .25 ? 4 : 2));
  }
  for (let i = 0; i < 5; i++) out[i] *= .17 / (4 * Math.PI * Math.PI) * (n ? 1 : .42);
  const s = [-p[0], -p[1], HGT + .1 - p[2]], sr = Math.hypot(...s), su = s.map(x => x / sr);
  out[5] = 5 / (4 * Math.PI * Math.PI) * (n ? Math.max(0, su[2]) : .22) / (sr * sr + .06) * Math.exp(-7 * through(p, su, sr, 8));
  out[6] = .34 / Math.PI * (n ? Math.max(0, MOONDIR[0] * n[0] + MOONDIR[1] * n[1] + MOONDIR[2] * n[2]) : .62) * Math.exp(-6 * through(p, MOONDIR, 2.4, 10));
  const rad = Math.hypot(p[0], p[1]), c = cone(p[2]); out[7] = n ? 1 - .75 * Math.exp(-Math.max(0, rad - RAD * .7) * 2.2) : c ? .16 + .84 * Math.min(1, rad / c) ** 3 : 1; return out;
}
const rand = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(77);
const hills = (() => { const k = [...Array(7)].map(() => [(.4 + 1.3 * rand()) / 5, rand() * TAU, rand() * TAU, .3 + .7 * rand()]); return (x, y) => { const r = Math.hypot(x, y); let h = 0; for (const [f, d, p, a] of k) h += a * Math.sin(f * (x * Math.cos(d) + y * Math.sin(d)) + p); return .22 * h / 4 * Math.min(1, Math.max(0, (r - 1.2) / 6)) + Math.max(0, r - 9) * .06; }; })();

export async function start(el, smooth = true) {
  canvas = el; const o = { alpha: false, antialias: false, depth: false };
  gl = canvas.getContext('webgl2', o); info.gl2 = !!gl; info.edges = () => formats.length > 0; gl ??= canvas.getContext('webgl', { ...o, antialias: smooth, depth: true }); if (!gl) throw Error('no WebGL');
  ext = gl.getExtension('WEBGL_debug_renderer_info'); info.name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); info.soft = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(info.name); info.tris = 0;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); info.ok = false; info.error = 'graphics context lost'; });
  const [head, bin, tw, fo, mi] = await Promise.all([fetch('tree/scene.json').then(r => r.json()), fetch('tree/scene.bin').then(r => r.arrayBuffer()), texture('twigs'), texture('forest'), texture('mirror', { wrap: true })]);
  const get = k => new Float32Array(bin, head[k][0] * 4, head[k][1] * head[k][2]);
  [HGT, RAD] = head.size; lamps = get('lamps'); scene = { spots: get('spots') };
  st = { vp: new Float32Array(16), g0: new Float32Array(4), g1: new Float32Array(2), tw, fo, mi };

  // twigs: one card seen from above, one from the side, sorted into 32 slices around the trunk
  const card = program(`${V}attribute vec3 a;attribute vec2 t;${LIT}varying vec2 uv;void main(){${SUM}uv=t;gl_Position=u*vec4(a,1.);}`,
    `${HEAD}uniform sampler2D s;uniform float cut;varying vec2 uv;varying vec3 lit;void main(){vec4 c=texture2D(s,uv);float a=clamp((c.a-.30)*2.6+.5*step(.5,c.a),0.,1.);if(a<cut)discard;vec3 k=c.rgb*c.rgb;gl_FragColor=vec4(tone(k*(WARM*lit.x+MOON*lit.y+SKY*lit.z)),a);}`,
    [['a', 3], ['t', 2], ['l0', 4], ['l1', 4]]);
  const T = get('twigs'), kind = get('kind'), slices = [...Array(32)].map(() => []);
  for (let i = 0; i < kind.length; i++) { const m = T.subarray(i * 12, i * 12 + 12), cx = m[9] + m[0] * .5, cy = m[10] + m[1] * .5; slices[Math.floor((Math.atan2(cy, cx) / TAU + 1) % 1 * 32)].push([Math.hypot(cx, cy), m, kind[i]]); }
  const data = [], index = [], range = [];
  for (const s of slices) {
    s.sort((a, b) => b[0] - a[0]); const from = index.length;
    for (const [, m, k] of s) {
      const at = (x, y, z) => [m[9] + m[0] * x + m[3] * y + m[6] * z, m[10] + m[1] * x + m[4] * y + m[7] * z, m[11] + m[2] * x + m[5] * y + m[8] * z];
      const la = light(at(.15, 0, 0)), lb = light(at(.9, 0, 0));
      for (const side of [0, 1]) {                       // strips cut close to the needles: empty corners cost as much as full ones
        const q = side ? [[0, -.03, .055], [.5, -.085, .055], [1.03, -.125, -.01]] : [[0, -.08, .08], [.3, -.49, .49], [.55, -.47, .46], [1.03, -.21, .21]], v0 = data.length / 13;
        q.forEach(([x, lo, hi], i) => { const m = Math.min(1, Math.max(0, x / 1.03)), l = la.map((v, j) => v + (lb[j] - v) * m);
          for (const y of [lo, hi]) data.push(...(side ? at(x, 0, y) : at(x, y, -.05 * x * x)), (k + (x + .06) / 1.2) / 5, (side + .5 - y / 1.2) / 2, ...l);
          if (i) { const v = v0 + i * 2; index.push(v - 2, v, v + 1, v - 2, v + 1, v - 1); } });
      }
    }
    range.push([from, index.length - from]);
  }
  scene.twigs = mesh(card, data, index); scene.range = range;

  // trunk, star and baubles
  const solid = program(`${V}attribute vec3 a;attribute vec3 n;attribute vec4 c;${LIT}uniform vec2 right;varying vec3 nn;varying vec3 pp;varying vec4 cc;void main(){${SUM}nn=n;pp=a;cc=c;if(c.a>1.5)pp=vec3(right*a.x+vec2(-right.y,right.x)*a.y,a.z);gl_Position=u*vec4(pp,1.);}`,
    `${HEAD}uniform sampler2D s;uniform vec3 eye;varying vec3 nn;varying vec3 pp;varying vec4 cc;varying vec3 lit;
    void main(){vec3 n=normalize(nn),v=normalize(pp-eye);vec3 base=cc.rgb*(WARM*lit.x+MOON*lit.y+SKY*lit.z);
    if(cc.a>1.5)base=cc.rgb;else if(cc.a>.0){vec3 r=reflect(v,n);float az=atan(pp.y,pp.x);float b=(1.-cc.a)*0.+0.;vec2 e=vec2(.5-(atan(r.x*-sin(az)+r.y*cos(az),-(r.x*cos(az)+r.y*sin(az))))/6.2832,.5-asin(clamp(r.z,-1.,1.))/3.1416);
    vec3 m=texture2D(s,e,cc.a<.5?5.:.6).rgb;m=m*m*4.;float f=pow(1.-max(0.,-dot(v,n)),4.);vec3 spec=m*mix(cc.rgb,vec3(1.),.08+.8*f)*1.5;vec3 h=normalize(vec3(cos(az)*.4-v.x,sin(az)*.4-v.y,.75-v.z));float hi=pow(max(0.,dot(n,h)),cc.a<.5?18.:260.);base=base*(cc.a<.5?.30:.07)+spec*(cc.a<.5?.6:1.5)+WARM*hi*(cc.a<.5?.25:2.2);}
    gl_FragColor=vec4(tone(base),1.);}`, [['a', 3], ['n', 3], ['c', 4], ['l0', 4], ['l1', 4]]);
  const sd = [], si = [], B = get('balls'), tint = [[.62, .012, .02, 1], [1, .60, .18, 1], [.82, .87, .95, 1], [.62, .02, .02, .3]];
  const add = (p, n, c, l) => { sd.push(...p, ...n, ...c, ...l); return sd.length / 18 - 1; };
  for (let i = 0; i < B.length; i += 5) {
    const [x, y, z, r, c] = B.subarray(i, i + 5), out = 1 + r * 1.2 / Math.hypot(x, y), l = light([x * out, y * out, z]), W = r > .05 ? 20 : 12, H = r > .05 ? 12 : 8, first = sd.length / 18;
    for (let j = 0; j <= H; j++) for (let k = 0; k <= W; k++) { const a = j / H * Math.PI, b = k / W * TAU, n = [Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)]; add([x + n[0] * r, y + n[1] * r, z + n[2] * r], n, tint[c], l); }
    for (let j = 0; j < H; j++) for (let k = 0; k < W; k++) { const a = first + j * (W + 1) + k; si.push(a, a + W + 1, a + 1, a + 1, a + W + 1, a + W + 2); }
    const ring = [0, 1].map(j => [...Array(6)].map((_, k) => { const a = k / 6 * TAU; return add([x + Math.cos(a) * r * .22, y + Math.sin(a) * r * .22, z + r * (.92 + j * .32)], [Math.cos(a), Math.sin(a), 0], [.9, .62, .25, .3], l); }));
    for (let k = 0; k < 6; k++) { const n = (k + 1) % 6; si.push(ring[0][k], ring[0][n], ring[1][k], ring[1][k], ring[0][n], ring[1][n]); }
  }
  for (let k = 0; k <= 8; k++) { const a = k / 8 * TAU, n = [Math.cos(a), Math.sin(a), 0]; for (const [z, r] of [[-.1, .056], [HGT * .95, .008]]) add([n[0] * r, n[1] * r, z], n, [.10, .055, .03, 0], [.02, .02, .02, .02, .02, 0, .01, .3]); if (k) { const b = sd.length / 18; si.push(b - 4, b - 2, b - 3, b - 3, b - 2, b - 1); } }
  const sz = HGT + .10, tip = [...Array(10)].map((_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .056 : .14; return [Math.cos(a) * r, 0, Math.sin(a) * r + sz]; });
  for (let i = 0; i < 10; i++) for (const s of [-1, 1]) { const f = (i % 2 ? .62 : 1) * (s > 0 ? .9 : 1), c = [1.5 * f, 1.02 * f, .5 * f, 2], z8 = [0, 0, 0, 0, 0, 0, 0, 0]; for (const p of [tip[i], tip[(i + 1) % 10], [0, s * .04, sz]]) si.push(add(p, [0, s, 0], c, z8)); }
  scene.solid = mesh(solid, sd, si);

  // snow on the ground: soft hills, the glow of the lamps, the moon shadow of the tree, fine grain and glitter
  const snowy = program(`${V}attribute vec3 a;attribute vec3 n;${LIT}varying vec3 nn;varying vec3 pp;varying float fog;uniform vec3 eye;void main(){${SUM}nn=n;pp=a;fog=smoothstep(7.,46.,distance(a,eye))*.93;gl_Position=u*vec4(a,1.);}`,
    `${HEAD}uniform sampler2D s;uniform vec3 eye;varying vec3 nn;varying vec3 pp;varying vec3 lit;varying float fog;void main(){vec4 a=texture2D(s,pp.xy*.41),b=texture2D(s,pp.yx*1.9+.3),c=texture2D(s,pp.xy*5.3);vec2 g=(a.xy-.5)*.55+(b.xy-.5)*.5+(c.xy-.5)*.35;
    vec2 to=normalize(-pp.xy+1e-4);float w=max(.25,1.+dot(g,to)*1.5),m=max(.2,1.+dot(g,vec2(.65,-.45))*1.5);vec3 col=vec3(.80,.85,.92)*(WARM*lit.x*w+MOON*lit.y*m+SKY*lit.z*(1.+g.x*.4));
    float d=distance(pp,eye);vec3 v=(pp-eye)/d;vec4 k=texture2D(s,pp.xy*9.7+v.xy*.35);float gl=step(.965,k.z)*smoothstep(9.,2.5,d);col+=gl*(WARM*lit.x*1.6+MOON*lit.y*2.4);gl_FragColor=vec4(tone(mix(col,FOG,fog)),1.);}`, [['a', 3], ['n', 3], ['l0', 4], ['l1', 4]]);
  const gd = [], gi = [], SEG = 96, rings = [0]; for (let r = .12; r < 58; r *= 1 + Math.max(.035, .09 * Math.min(1, r / 14)) + (r < 4 ? .02 : .05)) rings.push(r);
  for (const r of rings) for (let k = 0; k <= SEG; k++) { const a = k / SEG * TAU, x = r * Math.cos(a), y = r * Math.sin(a), e = .05, h = hills(x, y), n = [h - hills(x + e, y), h - hills(x, y + e), e], l = Math.hypot(...n); gd.push(x, y, h, ...n.map(v => v / l), ...light([x, y, h + .01], n.map(v => v / l))); }
  for (let j = 0; j < rings.length - 1; j++) for (let k = 0; k < SEG; k++) { const a = j * (SEG + 1) + k; gi.push(a, a + SEG + 1, a + 1, a + 1, a + SEG + 1, a + SEG + 2); }
  scene.ground = mesh(snowy, gd, gi); st.grain = grain();

  // forest: every tree is a cut-out that always faces the camera
  const wood = program(`uniform mat4 u;uniform vec3 eye;uniform vec2 right;attribute vec4 a;attribute vec4 t;varying vec2 uv;varying float fog;varying float k;void main(){vec3 p=a.xyz+vec3(right*t.x,t.y);uv=t.zw;k=a.w;fog=smoothstep(6.5,46.,distance(a.xyz,eye))*.94;gl_Position=u*vec4(p,1.);}`,
    `${HEAD}uniform sampler2D s;uniform float cut;varying vec2 uv;varying float fog;varying float k;void main(){vec4 c=texture2D(s,uv);float a=clamp((c.a-.35)*3.,0.,1.);if(a<cut)discard;vec3 q=c.rgb*c.rgb*(MOON*.115+SKY*.6)*k;gl_FragColor=vec4(tone(mix(q,FOG,fog)),a);}`, [['a', 4], ['t', 4]]);
  const F = get('forest'), trees = []; for (let i = 0; i < F.length; i += 6) trees.push(F.subarray(i, i + 6));
  const fd = [], fi = [], stand = []; for (const [x, y, , s, k, r] of trees) {
    const h = 8.1 * s, w = 4.556 * s, z = hills(x, y) - .2 * s, cell = k * 2 + (r > Math.PI ? 1 : 0), flip = r * 7 % 1 > .5, u0 = (cell + (flip ? .995 : .005)) / 4, u1 = (cell + (flip ? .005 : .995)) / 4, b = .72 + .5 * (r * 3 % 1), v = fd.length / 8; stand.push([x, y, w * .5]);
    fd.push(x, y, z, b, -w / 2, 0, u0, .998, x, y, z, b, w / 2, 0, u1, .998, x, y, z, b, w / 2, h, u1, .002, x, y, z, b, -w / 2, h, u0, .002); fi.push(v, v + 1, v + 2, v, v + 2, v + 3);
  }
  scene.wood = mesh(wood, fd, fi); scene.stand = stand;

  // cheap edge smoothing for weak chips: looks at the neighbours of a pixel and blends along the edge it finds
  const flat = program('attribute vec2 a;varying vec2 q;void main(){q=a*.5+.5;gl_Position=vec4(a,0.,1.);}', `precision highp float;uniform sampler2D s;uniform vec2 px;varying vec2 q;const vec3 L=vec3(.3,.59,.11);
    void main(){vec3 m=texture2D(s,q).rgb;float M=dot(m,L),a=dot(texture2D(s,q+px*vec2(-.5,-.5)).rgb,L),b=dot(texture2D(s,q+px*vec2(.5,-.5)).rgb,L),c=dot(texture2D(s,q+px*vec2(-.5,.5)).rgb,L),d=dot(texture2D(s,q+px*vec2(.5,.5)).rgb,L);
    float lo=min(M,min(min(a,b),min(c,d))),hi=max(M,max(max(a,b),max(c,d)));if(hi-lo<max(.07,hi*.34)){gl_FragColor=vec4(m,1.);return;}
    vec2 g=vec2(-((a+b)-(c+d)),(a+c)-(b+d));g=clamp(g/(min(abs(g.x),abs(g.y))+max((a+b+c+d)*.03,.008)),-4.,4.)*px;
    vec3 e=.5*(texture2D(s,q-g*.1667).rgb+texture2D(s,q+g*.1667).rgb);gl_FragColor=vec4(mix(m,e,.75),1.);}`, [['a', 2]]);
  scene.flat = mesh(flat, [-1, -1, 3, -1, -1, 3]);

  // a fine ring around the bauble and a line to its story, drawn here because a moving line in the page costs a lot of processor time
  scene.lead = mesh(program(`attribute vec2 a;attribute vec3 t;varying vec3 q;void main(){q=t;gl_Position=vec4(a,0.,1.);}`,
    `precision highp float;uniform float R;varying vec3 q;void main(){float d=q.z>.5?(length(q.xy)-1.)*R:q.x;float a=(1.-smoothstep(.45,1.,abs(d)))*.8;if(a<.01)discard;gl_FragColor=vec4(vec3(1.,.89,.72)*a,a);}`, [['a', 2], ['t', 3]]), []);

  // glowing points: lamps and the star. Drawn as light on top, hidden by the twigs in front of them
  const glow = program(`${V}uniform vec3 R;uniform vec3 U;uniform vec3 eye;attribute vec4 a;attribute vec4 t;varying vec2 q;varying float k;varying float star;void main(){float b=t.z<3.5?(t.z<.5?g0.x:t.z<1.5?g0.y:t.z<2.5?g0.z:g0.w):(t.z<4.5?g1.x:g1.y);k=b*t.w;star=step(4.5,t.z);q=t.xy;vec3 c=a.xyz+normalize(eye-a.xyz)*.075;gl_Position=u*vec4(c+(R*t.x+U*t.y)*a.w,1.);}`,
    `precision highp float;varying vec2 q;varying float k;varying float star;void main(){float r=length(q);if(r>1.)discard;float h=1.-r;float core=smoothstep(.15,.08,r)*(1.-star);float ray=star*(pow(max(0.,1.-abs(q.x)*14.),2.)+pow(max(0.,1.-abs(q.y)*14.),2.))*h*h*.35;vec3 c=vec3(1.,.60,.24)*(h*h*h*.55+ray)*k+vec3(1.,.90,.68)*core*k;gl_FragColor=vec4(c,1.);}`, [['a', 4], ['t', 4]]);
  const ld = [], li = [], bulb = (x, y, z, s, g, k) => { const v = ld.length / 8; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) ld.push(x, y, z, s, a, b, g, k); li.push(v, v + 1, v + 2, v, v + 2, v + 3); };
  for (let i = 0; i < lamps.length; i += 4) bulb(lamps[i], lamps[i + 1], lamps[i + 2], .115, lamps[i + 3], 1); bulb(0, 0, sz, .62, 5, .9);
  scene.glow = mesh(glow, ld, li);

  // falling snow, in the scene and not on the glass: near flakes pass quickly when the camera turns
  const flake = program(`uniform mat4 u;uniform vec3 eye;uniform float time;uniform float px;uniform vec2 mid;attribute vec4 a;attribute vec4 t;varying vec4 c;void main(){vec3 b=vec3(11.,11.,5.);vec3 p=a.xyz*b;p.z-=time*(.32+.2*a.w);p.x+=sin(time*t.x+t.y)*.10+time*.10;p.y+=cos(time*t.x*.8+t.z)*.10;vec3 o=vec3(mid,2.1)-b*.5;p=o+mod(p-o,b);float d=distance(p,eye);gl_Position=u*vec4(p,1.);gl_PointSize=min(px*(.011+.010*t.w)/max(gl_Position.w,.05),px*.045);
    float w=exp(-length(p.xy)*1.5)*step(p.z,2.6);float near=smoothstep(.5,1.7,d);c=vec4(mix(vec3(.72,.82,1.),vec3(1.,.80,.52),min(1.,w*2.2)),(.16+.62*near)*smoothstep(11.,5.,d));}`,
    `precision highp float;varying vec4 c;void main(){float r=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.35,r)*c.a;if(a<.01)discard;gl_FragColor=vec4(c.rgb*a,1.);}`, [['a', 4], ['t', 4]]);
  const sn = []; for (let i = 0; i < 2400; i++) sn.push(rand(), rand(), rand(), rand(), .5 + rand() * 1.2, rand() * TAU, rand() * TAU, rand()); scene.snow = mesh(flake, sn);
  info.ok = true;
}
function grain() {                           // tileable: slopes in red and green, glitter seeds in blue
  const N = 256, h = new Float32Array(N * N); for (let o = 4, a = 1; o <= 64; o *= 2, a *= .55) { const g = [...Array(o * o)].map(() => rand()); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const fx = x / N * o, fy = y / N * o, ix = fx | 0, iy = fy | 0, s = t => t * t * (3 - 2 * t), u = s(fx - ix), v = s(fy - iy), q = (i, j) => g[(j % o) * o + i % o]; h[y * N + x] += a * ((q(ix, iy) * (1 - u) + q(ix + 1, iy) * u) * (1 - v) + (q(ix, iy + 1) * (1 - u) + q(ix + 1, iy + 1) * u) * v); } }
  const d = new Uint8Array(N * N * 4), at = (x, y) => h[((y + N) % N) * N + (x + N) % N]; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) d.set([127.5 + (at(x + 1, y) - at(x - 1, y)) * 900, 127.5 + (at(x, y + 1) - at(x, y - 1)) * 900, rand() * 255, 255].map(v => Math.max(0, Math.min(255, v))), (y * N + x) * 4);
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t;
}

/** The sheet the scene is drawn on. samples = 4: best edges, twice the work. 0: plain, smoothed afterwards. */
let sheetOf = null, formats = ['RGB8', 'RGBA8'], proven = false;      // browsers disagree on which format may be copied to the page: the first picture finds out
function surface(w, h, samples) {
  if (sheetOf?.w === w && sheetOf.h === h && sheetOf.samples === samples) return; const old = sheetOf; if (old) { gl.deleteFramebuffer(old.f); gl.deleteRenderbuffer(old.d); old.t ? gl.deleteTexture(old.t) : gl.deleteRenderbuffer(old.c); }
  const o = sheetOf = { w, h, samples, f: gl.createFramebuffer(), d: gl.createRenderbuffer() }; gl.bindFramebuffer(gl.FRAMEBUFFER, o.f); gl.bindRenderbuffer(gl.RENDERBUFFER, o.d);
  if (samples) { gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h); o.c = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, o.c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl[formats[0]], w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, o.c); }
  else { gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); o.t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, o.t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.t, 0); }
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, o.d); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('no drawing sheet');
}
/** Shows the finished sheet. Returns false if this browser cannot copy it. */
function present(w, h) {
  const o = sheetOf; let good = true; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.colorMask(true, true, true, true);
  if (o.samples) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, o.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); if (!proven) good = proven = gl.getError() === 0; gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
  else { gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, o.t); const u = use(scene.flat); gl.uniform2f(u.px, 1 / w, 1 / h); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  return good;
}
/** Which forest trees are in view, nearest first, for every step of the camera's circle. Worked out once per window shape:
    changing it while the chip is drawing makes it stumble, and that shows as jumping trees. */
const STEPS = 240;
function forest(deg, aspect) {
  if (scene.aspect !== aspect) {
    scene.aspect = aspect; const all = [], { R0, fy } = lens(aspect), fx = fy / aspect; scene.views = [];
    for (let k = 0; k < STEPS; k++) {
      const q = (k + .5) / STEPS * TAU, c = Math.cos(q), s = Math.sin(q), ex = R0[0] * c - R0[1] * s, ey = R0[0] * s + R0[1] * c, list = [];
      scene.stand.forEach(([x, y, w], i) => { const dx = x - ex, dy = y - ey, z = dy * c - dx * s; if (z > .5 && (Math.abs(dx * c + dy * s) - w) / z * fx < 1.15) list.push([z, i * 4]); });
      list.sort((a, b) => a[0] - b[0]); scene.views.push([all.length * 2, list.length * 6]); for (const [, v] of list) all.push(v, v + 1, v + 2, v, v + 2, v + 3);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, scene.wood.e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(all), gl.STATIC_DRAW);
  }
  const v = scene.views[Math.floor((deg % 360 + 360) % 360 / 360 * STEPS) % STEPS]; info.forest = v[1] / 6; return v;
}
/** How long the graphics chip needs for one picture, if it can tell. */
let clockExt, asked = null;
const one = new Uint8Array(4), drain = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);      // waits until the chip has finished everything
/** For browsers that hide the chip's own clock, such as Firefox: ten pictures are timed from outside, then never again, because waiting costs time. */
let laps = [], count = 0;
function stopwatch(work) {
  if (info.asked > 45) return work(); if (!info.asked) { laps = []; count = 0; info.asked = 1; }
  if (++count < 25 || count % 3) return work();
  drain(); const t = performance.now(); work(); drain(); laps.push(performance.now() - t);
  if (laps.length === 10) { info.ms = Math.max(.5, laps.sort((a, b) => a - b)[4]); info.asked = 99; }
}
function timed(work) {
  clockExt ??= gl.getExtension('EXT_disjoint_timer_query_webgl2') || false; const T = clockExt.TIME_ELAPSED_EXT;
  if (!clockExt || !info.gl2) return stopwatch(work);
  if (asked) { if (gl.getQueryParameter(asked, gl.QUERY_RESULT_AVAILABLE)) { const ms = gl.getQueryParameter(asked, gl.QUERY_RESULT) / 1e6; if (!gl.getParameter(clockExt.GPU_DISJOINT_EXT) && ms > 0 && ms < 1000 && ++info.asked > 5) info.ms = info.ms ? info.ms * .9 + ms * .1 : ms; gl.deleteQuery(asked); asked = null; } return work(); }
  const q = gl.createQuery(); gl.beginQuery(T, q); work(); gl.endQuery(T); asked = q;
}
export const draw = (...a) => timed(() => picture(...a));
/** deg = where the camera stands on its circle. scale = share of the full resolution. */
function picture(W, H, deg, time, scale, flakes, line, samples = 4) {
  const w = Math.round(W * scale), h = Math.round(H * scale); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  if (!formats.length) samples = 0; st.aa = info.gl2 ? samples : 4; if (samples && !proven) while (gl.getError());
  if (info.gl2) surface(w, h, samples), gl.bindFramebuffer(gl.FRAMEBUFFER, sheetOf.f);
  const { R0, fy, shift } = lens(W / H), fx = fy * H / W;
  gl.viewport(0, 0, w, h); const q = deg * Math.PI / 180, c = Math.cos(q), s = Math.sin(q), lift = 1.27 + .05 * Math.sin(q * 2);
  const right = [c, s, 0], fwd = [-s, c, 0], up = [0, 0, 1], eye = [R0[0] * c - R0[1] * s, R0[0] * s + R0[1] * c, lift];
  const n = .12, a = (FAR + n) / (FAR - n), b = -2 * FAR * n / (FAR - n), dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], e = [-dot(right, eye), -dot(up, eye), -dot(fwd, eye)];
  st.vp.set([right[0] * fx, up[0] * fy + shift * fwd[0], fwd[0] * a, fwd[0], right[1] * fx, up[1] * fy + shift * fwd[1], fwd[1] * a, fwd[1], right[2] * fx, up[2] * fy + shift * fwd[2], fwd[2] * a, fwd[2], e[0] * fx, e[1] * fy + shift * e[2], e[2] * a + b, e[2]]);
  cam = { W, H }; const g = i => .78 + .22 * Math.sin(time * (.55 + i * .17) + i * 1.9) - .30 * Math.max(0, Math.sin(time * (1.7 + i * .31) + i * 4)) ** 10;
  st.g0.set([g(0), g(1), g(2), g(3)]); st.g1.set([g(4), .95 + .05 * Math.sin(time * 1.3)]);
  gl.clearColor(.255, .335, .47, 1); gl.clearColor(...SKYCLEAR, 1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.colorMask(true, true, true, false); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.activeTexture(gl.TEXTURE0);
  const cover = on => {        // soft needle edges: by coverage with full smoothing, by blending without it
    if (st.aa) return gl[on ? 'enable' : 'disable'](gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl[on ? 'enable' : 'disable'](gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
  };

  gl.bindTexture(gl.TEXTURE_2D, st.mi); let u = use(scene.solid); gl.uniform3fv(u.eye, eye); gl.uniform2f(u.right, right[0], right[1]);   // the star always faces the room
  gl.drawElements(gl.TRIANGLES, scene.solid.n, gl.UNSIGNED_SHORT, 0);
  gl.bindTexture(gl.TEXTURE_2D, st.tw); cover(true); use(scene.twigs);           // nearest slices first, the far side is hidden anyway
  const at = Math.floor(((Math.atan2(eye[1], eye[0]) / TAU + 1) % 1) * 32); for (let i = 0; i < 21; i++) { const k = (at + (i % 2 ? (i + 1) / 2 : -i / 2) + 64) % 32, r = scene.range[k]; if (r[1]) gl.drawElements(gl.TRIANGLES, r[1], gl.UNSIGNED_SHORT, r[0] * 2); }
  const view = forest(deg, W / H); gl.bindTexture(gl.TEXTURE_2D, st.fo); cover(true); u = use(scene.wood); gl.uniform3fv(u.eye, eye); gl.uniform2f(u.right, right[0], right[1]); gl.drawElements(gl.TRIANGLES, view[1], gl.UNSIGNED_SHORT, view[0]); cover(false);
  gl.bindTexture(gl.TEXTURE_2D, st.grain); u = use(scene.ground); gl.uniform3fv(u.eye, eye); gl.drawElements(gl.TRIANGLES, scene.ground.n, gl.UNSIGNED_SHORT, 0);   // last, most of it is hidden by then

  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
  u = use(scene.glow); gl.uniform3fv(u.R, right); gl.uniform3fv(u.U, up); gl.uniform3fv(u.eye, eye); gl.drawElements(gl.TRIANGLES, scene.glow.n, gl.UNSIGNED_SHORT, 0);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
  if (flakes > 0) { u = use(scene.snow); gl.uniform3fv(u.eye, eye); gl.uniform1f(u.time, time); gl.uniform1f(u.px, h * fy / 2); gl.uniform2f(u.mid, eye[0] + fwd[0] * 4, eye[1] + fwd[1] * 4); gl.drawArrays(gl.POINTS, 0, Math.min(scene.snow.n, flakes)); }
  if (line) lead(W, H, line);
  if (info.gl2 && !present(w, h)) { formats.shift(); sheetOf.w = 0; picture(W, H, deg, time, scale, flakes, line, samples); }
}
function lead(W, H, { no, e, x1, y1 }) {
  const [x, y] = spot(no), r = H * .034, hw = Math.max(.7, H * .0009) + .6, d = [], X = v => v / W * 2 - 1, Y = v => 1 - v / H * 2; if (e < .02) return;
  const quad = (p, t) => { for (const i of [0, 1, 2, 0, 2, 3]) d.push(X(p[i][0]), Y(p[i][1]), ...t[i]); }, R = r * e, o = 1 + hw * 1.5 / R;
  quad([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * R * o, y + b * R * o]), [[-o, -o, 1], [o, -o, 1], [o, o, 1], [-o, o, 1]]);
  const mid = Math.max(x + r * 1.6, x1 - Math.abs(y1 - y) * .6), pts = W < H * .95 ? [[x, y + r], [x, y1]] : [[x + r, y], [mid, y], [x1, y1]], full = pts.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0); let left = full * e;
  for (let i = 0; i < pts.length - 1 && left > 0; i++) { const [a, b] = pts.slice(i, i + 2), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = (b[0] - a[0]) / l, v = (b[1] - a[1]) / l, m = Math.min(l, left), c = [a[0] + u * m, a[1] + v * m], nx = -v * hw, ny = u * hw; left -= l;
    quad([[a[0] + nx, a[1] + ny], [a[0] - nx, a[1] - ny], [c[0] - nx, c[1] - ny], [c[0] + nx, c[1] + ny]], [[1, 0, 0], [-1, 0, 0], [-1, 0, 0], [1, 0, 0]]); }
  gl.bindBuffer(gl.ARRAY_BUFFER, scene.lead.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.DYNAMIC_DRAW); const k = use(scene.lead);
  gl.disable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform1f(k.R, R / hw); gl.drawArrays(gl.TRIANGLES, 0, d.length / 5);
}
const SKYCLEAR = [.0075, .0145, .034].map(x => { x *= 2.2; return (x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14)) ** .4545; });
/** Where a story bauble is on the screen right now. */
export function spot(i) {
  if (!cam) return null; const p = scene.spots.subarray(i * 3, i * 3 + 3), m = st.vp, v = [0, 1, 3].map(r => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]); return [(v[0] / v[2] + 1) / 2 * cam.W, (1 - v[1] / v[2]) / 2 * cam.H];
}
