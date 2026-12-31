// The ping and the recorded phrases. Browsers stay silent until somebody clicks or presses a key once.
let ctx = null, free = 0, lang = 'en'; const clips = new Map();
const audio = () => { try { ctx ??= new AudioContext(); } catch { /* no sound device */ } return ctx; };
export const blocked = () => audio()?.state === 'suspended';
export const wake = () => { if (blocked()) ctx.resume().catch(() => {}); };
export function speakIn(code) { if (code !== lang) { lang = code; clips.clear(); } }
export function load(keys) {
  const now = lang; for (const k of keys) if (!clips.has(k) && audio()) clips.set(k, fetch(`voice/${lang}/${k}.ogg`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => ctx.decodeAudioData(b)).then(b => { if (now === lang) clips.set(k, b); return b; }, () => { if (now === lang) clips.delete(k); }));
}
/** Two soft bell tones. */
export function ping() {
  if (!audio() || blocked()) return;
  [[1046.5, 0, .22], [1568, .13, .16], [3136, .13, .03]].forEach(([f, at, v]) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.0004, t + 1.5);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 1.6);
  });
}
/** Phrases wait for each other. Numbers of the final countdown do not (now = true). Returns false if nothing can be played. */
export function say(key, now = false) {
  load([key]); const b = clips.get(key); if (!audio() || blocked()) return false;
  if (b instanceof Promise) { const t = performance.now(); b.then(x => { if (x && performance.now() - t < 1500) say(key, now); }); return true; } if (!b) return false;
  const s = ctx.createBufferSource(), at = now ? ctx.currentTime : Math.max(ctx.currentTime, free); s.buffer = b; s.connect(ctx.destination); s.start(at); free = at + b.duration + .35; return true;
}
