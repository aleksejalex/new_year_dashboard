// Page clock. Runs on performance.now(), which nobody can adjust, and is corrected from the server.
let base = Date.now() - performance.now();   // epoch ms = performance.now() + base
let slew = 0, last = performance.now(), first = true, suspect = null, sim = null;
export const status = { source: 'local', age: null };

function real() {
  const p = performance.now(), step = Math.min(Math.abs(slew), (p - last) * 0.02);  // glide, at most 20 ms per second
  base += Math.sign(slew) * step; slew -= Math.sign(slew) * step; last = p;
  return p + base;
}
export const now = () => sim ? sim.at + (real() - sim.from) * sim.speed : real();
export function simulate(at, speed = 1) { sim = at == null ? null : { at, from: real(), speed }; }
export const simulated = () => !!sim;

/** Takes one measurement. A big difference must be seen twice before the clock jumps. */
export function measure(serverNow, sent, received) {
  real();
  const want = serverNow - (sent + received) / 2, diff = want - base;
  if (first) { base = want; slew = 0; first = false; return 'set'; }
  if (Math.abs(diff) < 1500) { slew = diff; suspect = null; return 'glide'; }
  if (suspect !== null && Math.abs(suspect - want) < 500) { base = want; slew = 0; suspect = null; return 'jump'; }
  suspect = want; return 'check';
}
export async function sync() {
  let wait = 60000;
  try {
    const sent = performance.now();
    const r = await fetch('/api/time', { signal: AbortSignal.timeout(4000) });
    const j = await r.json(), got = performance.now();
    if (got - sent < 1000 && Number.isFinite(j.now)) {
      if (measure(j.now, sent, got) === 'check') wait = 1500;
      status.source = j.source; status.age = j.age;
      if (j.source === 'local') wait = Math.min(wait, 15000);
    }
  } catch { wait = 10000; }   // the page clock simply keeps running
  setTimeout(sync, wait);
}
/** UTC offset in minutes of a time zone on New Year's Eve 2026. */
export function zoneOffset(zone) {
  const at = Date.UTC(2026, 11, 31, 12), p = {};
  for (const x of new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric',
    day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(at)) p[x.type] = +x.value;
  return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - at) / 60000;
}
