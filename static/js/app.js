import * as clock from './clock.js';
import { setLang, t, locale, nameOf, LANGS } from './i18n.js';
import { snow, Fireworks, wxIcon, wxKind } from './draw.js';
import * as pics from './scenes.js';
import { board, bar } from './countdown.js';
import * as live from './tree3d.js';
import { loadMap, drawMap, startTour, zones, zoomBy, dragBy, pointAt, cityAt, flyTo, sunTimes, prepareMoment, beginMoment, endMoment } from './map.js';
import * as sound from './sound.js';

const $ = id => document.getElementById(id), put = (id, text) => { const e = $(id); if (e.textContent !== text) e.textContent = text; };
const SCREENS = ['countdown', 'tree', 'map', 'news', 'city'], YEAR = 2027, DAY = 864e5;
const LOCK = 300e3, PARTY = 300e3;          // countdown stays on 5 min before midnight, fireworks run 5 min after
let S = { city: { n: 'Prague', c: 'CZ', a: 50.08, g: 14.43, z: 'Europe/Prague', o: 60 }, interval: 30, mode: 'party', effects: 'auto', snow: 60, lang: 'en', tree: 'auto', moments: true, sound: 'voice',
  screens: Object.fromEntries(SCREENS.map(s => [s, true])) };
let D = { news: [], cities: {}, local: null, online: null }, stories = [];

// Phones and tablets in the network are guests: they watch the same party with their own language and layout, and change nothing on the host.
const GUEST = !['localhost', '127.0.0.1'].includes(location.hostname); document.body.classList.toggle('guest', GUEST);
let mine = {}; if (GUEST) { try { mine = JSON.parse(localStorage.getItem('mine')) || {}; } catch { /* first visit */ } mine = { sound: 'off', ...mine }; }
const upright = () => innerWidth < innerHeight * .95;

// ---- time helpers
const target = () => Date.UTC(YEAR, 0, 1) - S.city.o * 60000;
const clockText = (now, o, sec) => new Date(now + o * 60000).toISOString().slice(11, sec ? 19 : 16);
const two = n => String(n).padStart(2, '0');
function span(ms) { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600); return (h ? h + ':' + two(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + two(s % 60); }

// ---- which screen is showing
let cur = 'countdown', since = performance.now(), shown = 0, paused = false, override = 0, preview = null, phase = 'normal';
const enabled = () => SCREENS.filter(s => S.screens[s]);
function show(name) {
  const again = name === cur; cur = name; since = performance.now();
  if (!again) shown = since;
  if (!again || name === 'map') startTour();
  if (name === 'tree') story(true); if (name === 'news') headline(true);
}
function step(d) {
  const list = enabled(), i = list.indexOf(cur);
  show(list[(i < 0 ? 0 : i + d + list.length) % list.length]);
}
function manual(fn) {
  const left = target() - clock.now();
  if (Math.abs(left) < 60e3) return;                    // nobody gets to spoil the last and the first minute
  if (left > -PARTY && left < LOCK) override = performance.now() + S.interval * 1000;
  fn();
}
function togglePause() {
  paused = !paused; since = performance.now(); $('b-pause').classList.toggle('held', paused);
  $('b-pause').dataset.tl = paused ? 'play' : 'pause'; $('b-pause').title = $('b-pause').ariaLabel = t(paused ? 'play' : 'pause');
  $('b-pause').querySelector('path').setAttribute('d', paused ? 'M8 5l11 7-11 7z' : 'M8 5v14M16 5v14'); note(paused ? t('paused') : '', 1500);
}
function startPreview() { closePanel(); override = 0; preview = true; fw.clear(); clock.simulate(target() - 16e3); note(t('previewOn'), 5000); }
function previewMoment() { const z = zones.find(z => z.o === 540 && z.at !== target()) || zones.find(z => z.at !== target()); if (!z) return; closePanel(); stopPreview(); override = 0; preview = z; pinged = begun = 0; clock.simulate(z.at - 33e3); }
function stopPreview() { if (preview) { preview = null; pinged = begun = 0; leave(true); clock.simulate(null); fw.clear(); note(''); show('countdown'); } }

// ---- midnight moments: when a place reaches 2027, the map takes over for a quarter of a minute
let greet = {}, moment = null, pinged = 0, begun = 0, before = null;
const MANY = new Set(['US', 'CA', 'RU', 'AU', 'BR', 'MX', 'NZ', 'PF', 'PT', 'KI', 'GL', 'ID', 'KZ', 'MN', 'CL', 'EC', 'ES', 'CD']);      // countries with several time zones: name the city instead
const leader = z => { const g = greet[z.o]; return z.cities.find(c => c.n.replace(/[’‘]/g, "'") === g?.n) || z.cities[0]; };
function leave(stay) { if (!moment) return; const back = moment.back; moment = null; endMoment(); fw.clear(); $('s-map').classList.remove('moment'); if (!stay && cur === 'map') show(back); }
function moments(now) {
  if (moment) {
    if (now > moment.at + 13e3 || now < moment.at - 4e4 || phase !== 'normal' || cur !== 'map') return leave(); since = performance.now();
    if (!moment.said && now >= moment.at) { moment.said = true; if (S.sound === 'voice') sound.say('z' + moment.z.o); } return;
  }
  if (!(S.moments || preview?.at) || phase !== 'normal' || !zones.length || $('panel').open) return;
  const z = zones.find(z => z.at > now && z.at !== target()); if (!z) return; const d = z.at - now, c = leader(z);
  if (d <= 3e4 && d > 6e3 && pinged !== z.at) { pinged = z.at; prepareMoment(z, c, W, H); if (S.sound !== 'off') sound.ping(); if (S.sound === 'voice') sound.load(['z' + z.o]); }
  if (pinged === z.at && d > 4e3) { const text = t('soon', { place: place(c), n: Math.ceil(d / 1000) }); if ($('note').textContent !== text) note(text, 2e3); }
  if (d <= 4e3 && d > 1500 && begun !== z.at) { begun = z.at; const back = cur; note(''); show('map'); beginMoment(z, c, W, H); moment = { z, c, at: z.at, back }; $('s-map').classList.add('moment'); }
}
function momentText(now) {
  const { c, z, at } = moment, g = greet[z.o], live = now >= at, several = MANY.has(c.c), hi = $('mo-hi');
  put('mo-kick', t(live ? 'nowIn' : 'nextUp')); put('mo-title', several ? nameOf(c.n) : country(c) || nameOf(c.n)); hi.classList.toggle('count', !live);
  $('mo-title').style.setProperty('--fit', Math.min(1, 10.5 / Math.max(...$('mo-title').textContent.split(' ').map(x => x.length))));      // long words get smaller letters
  put('mo-hi', live ? g?.hi || t('happy') + '!' : String(Math.ceil((at - now) / 1000))); put('mo-rom', live ? g?.rom || '' : several ? country(c) : nameOf(c.n));
  const also = z.cities.filter(x => x !== c && (several || x.c !== c.c)).slice(0, 4).map(x => nameOf(x.n)); put('mo-also', live && also.length ? t('alsoNow', { list: also.join(', ') }) : '');
}
/** Speaks the agreed phrases when the time left passes their mark. A jump of the clock says nothing. */
const MARKS = [[36e5, 'hour'], [6e5, 'ten'], [6e4, 'minute'], ...[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(n => [n * 1000, 'n' + n]), [0, 'happy']];
function announce(left) {
  const was = before; before = left; if (S.sound !== 'voice' || was === null || was - left > 2000 || was < left) return;
  if (left < 36.2e5 && left > 0) sound.load(MARKS.map(m => m[1]));
  for (const [at, key] of MARKS) if (was > at && left <= at) sound.say(key, key[0] === 'n' || key === 'happy');
}

let noteTimer;
function note(text, ms = 0) { clearTimeout(noteTimer); if (text) $('note').textContent = text; $('note').classList.toggle('on', !!text); if (ms) noteTimer = setTimeout(() => $('note').classList.remove('on'), ms); }

/** Makes the text of a block smaller until the block fits into a share of the window height. */
function fit(el, share) { let k = 1; do el.style.setProperty('--fit', k); while (el.offsetHeight > innerHeight * share && (k -= .06) > .5); }

// ---- text of each screen, refreshed ten times a second at most
const sizes = new Map(); let card = { x1: 0, y1: 0 };       // where the line to the story ends
function fitStory() {
  const el = $('tr-card'), key = [S.lang, storyNo, innerWidth, innerHeight, S.mode, document.fonts.status].join(); if (sizes.has(key)) el.style.setProperty('--fit', sizes.get(key)); else { fit(el, upright() ? .36 : .78); sizes.set(key, el.style.getPropertyValue('--fit')); }
  const box = el.getBoundingClientRect(); card = upright() ? { x1: box.left, y1: box.top - innerHeight * .012 } : { x1: box.left - innerWidth * .014, y1: box.top + innerHeight * .035 };
}
let storyNo = -1, bauble = 0, storyAt = 0, newsNo = -1, newsAt = 0;
const swap = (el, fill) => { el.classList.add('out'); setTimeout(() => { fill(); el.classList.remove('out'); }, 450); };
function story(fresh) {      // the next story; more stories than baubles, so every circle brings new ones
  if (!stories.length) return;
  storyNo = (storyNo + 1) % stories.length; storyAt = performance.now(); const s = stories[storyNo];
  const fill = () => { put('tr-big', s.big); put('tr-title', s.title); put('tr-text', s.text); put('tr-when', s.when); link('tr-src', s.src, s.url); fitStory(); };
  fresh ? fill() : swap($('tr-card'), fill);
}
/** Text with a link to the original story, if there is one. */
function link(id, text, url) { const a = $(id); put(id, text); if (/^https?:\/\//.test(url || '')) { if (a.getAttribute('href') !== url) a.href = url; a.title = t('openStory'); } else { a.removeAttribute('href'); a.title = ''; } }
const told = new Map();                                  // how often each headline was shown, so that fresh ones come first
function nextNews() {
  const low = Math.min(...D.news.map(n => told.get(n.title) ?? 0)), i = D.news.findIndex(n => (told.get(n.title) ?? 0) === low); told.set(D.news[i].title, low + 1); return i;
}
const ago = n => { const m = (clock.now() / 1000 - n.time) / 60; return !n.time || m < -30 ? '' : m < 60 ? t('minAgo', { n: Math.max(1, Math.round(m)) }) : m < 1440 ? t('hoursAgo', { n: Math.round(m / 60) }) : t(m < 2880 ? 'yesterday' : 'daysAgo', { n: Math.floor(m / 1440) }); };
const roughly = s => { const m = Math.round(Math.abs(s) / 60); return m < 60 ? `${m} ${t('min')}` : `${Math.floor(m / 60)} ${t('h')} ${m % 60} ${t('min')}`; };
function kicker(n) {
  if (!n.place) return t(n.kind === 'newyear' ? 'newYearNews' : n.kind === 'science' ? 'topic.' + (n.topic || 'science') : n.kind === 'fact' ? 'didYouKnow' : 'goodNews');
  if (!n.at) return n.place; const s = clock.now() / 1000 - n.at; return s > 86400 ? n.place : t(s < 0 ? 'midnightIn' : 'in2027', { place: n.place, t: roughly(s) });
}
function headline(fresh) {
  if (!D.news.length) return;
  newsNo = nextNews(); newsAt = performance.now(); const n = D.news[newsNo];
  const fill = () => {
    put('nw-kick', kicker(n)); put('nw-title', n.title); link('nw-src', n.source, n.link); put('nw-when', ago(n));
    fit($('nw-box'), upright() ? .5 : .74);
  };
  fresh ? fill() : swap($('s-news'), fill);
}
const country = c => { try { return new Intl.DisplayNames([locale()], { type: 'region' }).of(c.c); } catch { return ''; } };
const place = c => { const n = country(c), m = nameOf(c.n); return n && n !== m ? `${m}, ${n}` : m; };
const cityName = z => place(z.cities[0]);
let mapInfo = null, wireAt = { key: '', at: 0 }, hoursKey = '', typed = { key: '', at: 0 };
const type = (id, text, wait) => put(id, text.slice(0, Math.max(0, Math.floor((performance.now() - typed.at - wait) / 28))));   // letters arrive one by one
const coord = (v, plus, minus) => `${Math.abs(v).toFixed(2)}° ${v < 0 ? minus : plus}`;
const utc = o => 'UTC' + (o < 0 ? '−' : '+') + Math.floor(Math.abs(o) / 60) + (o % 60 ? ':' + two(Math.abs(o) % 60) : '');
function distance(p, q) { const r = Math.PI / 180, h = Math.sin((q.a - p.a) * r / 2) ** 2 + Math.cos(p.a * r) * Math.cos(q.a * r) * Math.sin((q.g - p.g) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); }
function texts(now) {
  const left = target() - now, done = zones.filter(z => z.at <= now), next = zones.find(z => z.at > now), wait = zones.length - done.length;
  if (cur === 'countdown') {
    const days = Math.floor(left / DAY);
    put('cd-title', left > 0 ? t('arrives', { city: nameOf(S.city.n) }) + (days > 0 ? ' ' + t(days === 1 ? 'day' : 'days', { n: days }) : '') : t('happy'));
    const y = left > 0 ? YEAR - 1 : YEAR, q = yearShare(now);
    put('cd-year', t('yearProgress', { y })); put('cd-pct', (Math.floor(q * 1e5) / 1e3).toFixed(3) + '%');
    put('cd-now', clockText(now, S.city.o, true));
    put('cd-more', !zones.length ? '' : next ? `${t('nextPlace')} ${place(next.cities[0])} ${t('inTime', { t: span(next.at - now) })}` : t('worldDone'));
    put('cd-zones', zones.length ? t('zonesDone', { n: done.length, all: zones.length }) : '');
  } else if (cur === 'map' && zones.length) {
    if (moment) momentText(now);
    const st = mapInfo?.stop, c = st?.city, on = !!st && mapInfo.panel;
    put('mp-title', t('zonesDone', { n: done.length, all: zones.length })); put('mp-time', next ? t('nextPlace') + ' ' + t('inTime', { t: span(next.at - now) }) : '');
    $('s-map').classList.toggle('focus', !!st); $('mp-panel').classList.toggle('on', on);
    if (on) {
      if (typed.key !== c.n + st.kind) typed = { key: c.n + st.kind, at: performance.now() };
      const waiting = st.z.at > now, w = D.cities[c.n], others = st.z.cities.filter(x => x !== c).slice(0, 4).map(x => nameOf(x.n));
      type('mp-kind', t(!waiting ? 'justNow' : st.kind === 'picked' ? 'still2026' : 'nextUp'), 0); const own = nameOf(c.n); type('mp-city', own, 120); type('mp-country', country(c) === own ? '' : country(c), 260);
      $('mp-city').className = own.length > 15 ? 'long' : '';
      put('mp-label', t(waiting ? 'celebratesIn' : 'timeThere')); put('mp-big', waiting ? span(st.z.at - now) : clockText(now, c.o, true));
      type('mp-pos', coord(c.a, 'N', 'S') + '  ' + coord(c.g, 'E', 'W'), 400); type('mp-wx', w ? `${Math.round(w[0])}°C, ${t('wx.' + wxKind(w[1])).toLowerCase()}${w[2] != null ? `, ${Math.round(w[2])} ${t('kmh')}` : ''}` : '', 520);
      const sun = sunTimes(c, now), hm = v => two(Math.floor(v / 60)) + ':' + two(Math.floor(v % 60)); type('mp-sun', sun === 'up' ? t('sunNever') : sun === 'down' ? t('polarNight') : `${hm(sun[0])} – ${hm(sun[1])}`, 580);
      type('mp-dist', distance(S.city, c) < 15 ? '' : Math.round(distance(S.city, c)).toLocaleString(locale()) + ' ' + t('km'), 640); put('mp-from', t('fromHome', { city: nameOf(S.city.n) }));
      type('mp-also', others.join(', '), 760);
      for (const r of $('mp-rows').children) r.hidden = !r.lastElementChild.textContent && performance.now() - typed.at > 900;
    }
    if ($('mp-ticks').childElementCount !== zones.length) $('mp-ticks').replaceChildren(...zones.map((z, i) => { const e = document.createElement('i'); e.title = z.cities.slice(0, 4).map(x => nameOf(x.n)).join(', '); e.onclick = () => { touchMap(); flyTo(z.cities[Math.floor(Math.random() * z.cities.length)]); }; if (i % 6 === 0 || i === zones.length - 1) e.dataset.z = utc(z.o); return e; }));
    zones.forEach((z, i) => { $('mp-ticks').children[i].className = (z.at <= now ? 'done' : z === next ? 'next' : '') + (z === st?.z ? ' here' : ''); });
    const sn = mapInfo?.snowing ?? []; put('mp-snow', sn.length ? t('snowing', { list: sn.slice(0, 4).map(x => nameOf(x.n)).join(', ') }) : '');
    // the wire: news from the country on the screen if there is any, otherwise from places near their midnight
    const here = c ? D.news.filter(n => n.in?.includes(c.c)) : [], wire = here.length ? here : D.news.filter(n => n.place || n.kind === 'newyear');
    const n = wire.length ? wire[Math.floor(performance.now() / 1e4) % wire.length] : null; if (wireAt.key !== (n?.title ?? '')) wireAt = { key: n?.title ?? '', at: performance.now() };
    link('mp-news', n ? `${n.source.toUpperCase()}  ${n.title}`.slice(0, Math.floor((performance.now() - wireAt.at) / 14)) : '', n?.link);
  } else if (cur === 'city') {
    put('ct-name', nameOf(S.city.n)); put('ct-clock', clockText(now, S.city.o, true));
    put('ct-date', new Date(now + S.city.o * 60000).toLocaleDateString(locale(), { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
    const old = -left, fresh27 = old >= 0 && old < 2 * DAY; $('ct-age').hidden = !fresh27;
    if (fresh27) put('ct-age', `${t('age', { t: roughly(old / 1000) })} ${wait ? t(wait === 1 ? 'still1' : 'stillN', { n: wait }) : t('worldDone') + '.'}`);
    const w = D.local, hours = w?.hours.filter(h => h[0] * 1000 > now - 36e5) ?? [], cur0 = hours[0];
    $('ct-wx').hidden = !cur0; $('s-city').classList.toggle('nowx', !cur0);
    if (cur0) {
      put('ct-temp', Math.round(w.temp) + '°C'); put('ct-desc', t('wx.' + wxKind(w.code)));
      put('ct-extra', [w.feels != null && t('feels', { t: Math.round(w.feels) }), w.wind != null && t('wind', { v: Math.round(w.wind) })].filter(Boolean).join(', '));
    }
    const mid = target() / 1000, show = hours.slice(1).filter((h, i) => i % 2 === 0 && h[0] !== mid && Math.abs(h[0] - mid) > 1800).slice(0, 5);
    const at = hours.find(h => Math.abs(h[0] - mid) < 1800); if (at && left > 0) show.push(at);
    show.sort((a, b) => a[0] - b[0]);
    const k2 = show.map(h => h.join()).join('|'); if (k2 !== hoursKey) {
      hoursKey = k2; $('ct-hours').replaceChildren(...show.map(h => {
        const d = document.createElement('div'), m = h === at; if (m) d.className = 'mid';
        for (const [tag, x] of [['span', m ? t('atMidnight') : clockText(h[0] * 1000, S.city.o)], ['b', Math.round(h[1]) + '°'], ['small', t('wx.' + wxKind(h[2]))]]) { const e = document.createElement(tag); e.textContent = x; d.append(e); }
        return d;
      }));
    }
    const L = done.at(-1); $('ct-last').parentElement.style.display = L ? '' : 'none'; $('ct-next').parentElement.style.display = next ? '' : 'none';
    if (L) put('ct-last', cityName(L)); if (next) put('ct-next', `${cityName(next)} ${t('inTime', { t: span(next.at - now) })}`);
  }
  $('hush').classList.toggle('on', S.sound !== 'off' && sound.blocked());
  put('status', `${t('time.' + clock.status.source)} · ${t(D.online === false ? 'net.off' : 'net.on')}`);
  if (!$('diag').hidden) put('diag', `screen   ${cur}, ${W} x ${H}\nspeed    ${stats.fps.toFixed(1)} pictures/s, page work ${stats.cost.toFixed(1)} ms\neffects  ${quality} of 2\n3D tree  ${tree3d() ? 'live' : liveState}${live.info.error ? ' (' + live.info.error + ')' : ''}, ${Math.round(share * 100)}% resolution, ${edges() && live.info.edges?.() ? 'full' : 'light'} edge smoothing, graphics chip ${live.info.ms ? `${live.info.ms.toFixed(1)} ms, busy ${Math.min(100, Math.round(live.info.ms / treePace * 100))}%` : 'not measured yet'}, ${live.info.forest ?? 0} forest trees, WebGL${live.info.gl2 ? 2 : 1}\ngraphics ${live.info.name || '?'}`);
  if ($('panel').open) put('set-status', $('status').textContent + (saveFailed ? '. ' + t('notSaved') : ''));
}

// ---- drawing
const cv = $('c'), ctx = cv.getContext('2d', { alpha: false }), fw = new Fireworks();
// How the tree goes easy on weak graphics: 1 = lighter edge smoothing, 2 = also 20 pictures a second instead of 30. Remembered for the next start.
const ease = n => { weak = n > 0; treePace = lag = n > 1 ? 50 : 33; n ? localStorage.setItem('weakGraphics', n) : localStorage.removeItem('weakGraphics'); live.remeasure(); };
let treePace = localStorage.getItem('weakGraphics') === '2' ? 50 : 33, weak = !!localStorage.getItem('weakGraphics'), lag = 33, calm = 33, braked = 0, fails = 0, retries = 0;
let W = 0, H = 0, quality = 2, lastFrame = 0, lastText = 0, slow = 0, warm = 0, smooth = 0, drops = 0;
export const stats = { fps: 0, cost: 0, errors: 0 };
function size() {
  W = cv.width = Math.max(320, innerWidth); H = cv.height = Math.max(240, innerHeight);
  const tall = upright(), root = document.documentElement.style; document.body.classList.toggle('tall', tall); root.setProperty('--h', innerHeight / 100 + 'px'); root.setProperty('--u', (tall ? Math.min(innerHeight, innerWidth * 1.25) : innerHeight) / 100 + 'px'); pics.fitScenes(W, H); fitStory(); fit($('nw-box'), tall ? .5 : .74);
}
fw.onBurst = (hue, size) => { if (phase === 'celebrate') pics.flash(hue, size); };
function countdown(now, time, dt, left, flakes) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); snow(ctx, W, H, dt, flakes, time, null, .32, false);
  const up = upright(); if (left > 0 && left <= 10e3) {                        // the last ten seconds
    const n = Math.ceil(left / 1000), cell = Math.floor(Math.min(W / 13, H * .74 / 7)); board(ctx, String(n), W / 2, H * .45, cell, dt);
    return bar(ctx, W * .1, Math.round(H * .9), W * .8, Math.round(H * .022), 10, left / 10e3);
  }
  const s = Math.ceil(left / 1000) % 86400, text = left > 0 ? [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(two).join(':') : String(YEAR);
  if (up && left > 0) {                                  // one line each for hours, minutes and seconds
    const cell = Math.floor(Math.min(W * .74 / 11, H * .145 / 7)); text.split(':').forEach((x, i) => {
      const y = H * (.255 + i * .195), at = board(ctx, x, W / 2, y, cell, dt, i + 1); ctx.font = `400 ${Math.round(H * .017)}px Plex, monospace`; ctx.textBaseline = 'top'; ctx.fillStyle = '#a89468'; ctx.fillText(t(['unitHours', 'unitMinutes', 'unitSeconds'][i]), at[0], y + cell * 3.9);
    });
    return bar(ctx, W * .05, Math.round(H * .81), W * .9, Math.round(H * .012), 73, yearShare(now));
  }
  const cell = Math.floor(left > 0 ? W * .9 / 39 : W * (up ? .9 : .62) / 23), at = board(ctx, text, W / 2, H * .43, cell, dt);
  if (left > 0) ['unitHours', 'unitMinutes', 'unitSeconds'].forEach((k, i) => { ctx.font = `400 ${Math.round(H * .03)}px Plex, monospace`; ctx.textBaseline = 'top'; ctx.fillStyle = '#a89468'; ctx.fillText(t(k), at[i * 3], H * .43 + cell * 4.1); });
  bar(ctx, W * .05, Math.round(H * .765), W * .9, Math.round(H * .018), 73, yearShare(now));       // 73 cells, five days each
}
const yearShare = now => { const local = now + S.city.o * 60000, y = now < target() ? YEAR - 1 : YEAR, a = Date.UTC(y, 0, 1); return Math.max(0, Math.min(1, (local - a) / (Date.UTC(y + 1, 0, 1) - a))); };
// ---- the tree: live 3D if the computer can do it, otherwise the rendered picture
const SPIN = 3;                                          // degrees per second, two minutes for a full circle
let orbit = 0, share = 1, liveState = 'loading';
const edges = () => S.effects === 'high' ? 4 : S.effects === 'low' || weak ? 0 : 4;      // full edge smoothing doubles the work of the graphics chip
const tree3d = () => S.tree !== 'picture' && liveState === 'on' && live.info.ok;
async function startLive() { try { await live.start($('gl'), S.effects !== 'low'); if (live.info.soft && S.tree === 'auto') { live.info.error = 'no graphics acceleration in this browser'; liveState = 'off'; return; } liveState = 'on'; } catch (e) { live.info.error ||= String(e.message || e).slice(0, 200); liveState = 'off'; console.warn('live tree:', e); } }
/** A fine line from the bauble to its story, for the still picture. The live tree draws its own. */
function lead(p, e) {
  if (!p || upright()) return; const r = H * .034, { x1, y1 } = card, mid = Math.max(p[0] + r * 1.6, x1 - Math.abs(y1 - p[1]) * .6), l1 = mid - p[0] - r, l2 = Math.hypot(x1 - mid, y1 - p[1]), left = (l1 + l2) * e;
  ctx.strokeStyle = 'rgba(255,227,184,.85)'; ctx.lineWidth = Math.max(1, H * .0018); ctx.beginPath(); ctx.arc(p[0], p[1], r * e, 0, 7); ctx.moveTo(p[0] + r, p[1]); ctx.lineTo(p[0] + r + Math.min(l1, left), p[1]);
  if (left > l1) { const q = (left - l1) / l2; ctx.lineTo(mid + (x1 - mid) * q, p[1] + (y1 - p[1]) * q); } ctx.stroke();
}
function scene(now, time, dt) {
  const left = target() - now, party = S.mode === 'party', flakes = Math.round(S.snow * [1.6, 3.2, 4.6][quality]);
  if (cur === 'countdown' && phase !== 'celebrate') return countdown(now, time, dt, left, flakes);
  if (!pics.ready()) { ctx.fillStyle = '#070d1c'; ctx.fillRect(0, 0, W, H); if (cur !== 'map') return; }
  if (phase === 'celebrate') {
    pics.midnight(ctx, -left / 1000, dt, time, () => fw.draw(ctx, W, H, dt, left > -PARTY + 6e3 ? left > -45e3 ? 2.6 : 1.4 : 0, quality));
    return snow(ctx, W, H, dt, flakes * .5, time, [.5, .75, .3]);
  }
  if (cur === 'tree') {
    const e = 1 - (1 - Math.min(1, Math.max(0, (performance.now() - storyAt - 300) / 900))) ** 3;
    if (tree3d()) {                                      // each bauble comes round to the front exactly when its story is told
      orbit = (orbit + dt * SPIN) % 360; const n = Math.round(orbit / 36) % 10; if (n !== bauble && stories.length) { bauble = n; story(false); }
      return live.draw(W, H, orbit, time, share * (GUEST ? Math.min(2, devicePixelRatio || 1) : 1), Math.round(S.snow * [6, 14, 22][quality]), { no: bauble, e, ...card }, edges());
    }
    if (performance.now() - storyAt > Math.max(8e3, S.interval * 1000 / 3)) story();
    pics.tree(ctx, time, storyNo % 10, e); snow(ctx, W, H, dt, flakes, time, [.28, .62, .42]); lead(pics.spot(storyNo % 10), e);
  } else if (cur === 'map') { if (zones.length) mapInfo = drawMap(ctx, W, H, dt, now, time, { party, weather: D.cities, home: S.city, words: { midnight: t('solarMidnight'), overhead: t('sunOverhead'), km: t('km') }, name: nameOf, snow: snowSpots(), panelX: W * .635, quality, length: Math.max(20, S.interval) }), moment && now >= moment.at && fw.draw(ctx, W, H, dt, now < moment.at + 9500 ? 1.5 : 0, quality); else { ctx.fillStyle = '#050b18'; ctx.fillRect(0, 0, W, H); } }
  else {
    pics.cabin(ctx, time); snow(ctx, W, H, dt, flakes, time, [.76, .66, .24]);
    if (cur === 'news') {
      const len = Math.max(8e3, S.interval * 1000 / 3), q = (performance.now() - newsAt) / len;
      $('nw-bar').firstElementChild.style.transform = `scaleX(${Math.min(1, q)})`; if (q >= 1) headline();
    } else if (D.local && !$('ct-wx').hidden) {
      const hr = +clockText(now, S.city.o).slice(0, 2), c = $('ct-icon'), px = c.clientHeight; if (c.width !== px) c.width = c.height = px; if (px) wxIcon(c.getContext('2d'), wxKind(D.local.code), px, hr < 7 || hr > 16, time);
    }
  }
}
function frame(p) {
  const pace = cur === 'tree' && tree3d() && phase !== 'celebrate' ? treePace : 33;      // about 30 pictures a second keeps the fan quiet
  if (pace === 33 || p - lastFrame < 42) requestAnimationFrame(frame); else setTimeout(() => requestAnimationFrame(frame), pace - 21);   // first, so one bad frame can never stop the show. At the slow pace the page sleeps in between
  if (p - lastFrame < pace - 8) return;
  const gap = p - lastFrame, dt = Math.min(.1, gap / 1000); lastFrame = p;
  try {
    const now = clock.now(), left = target() - now, free = performance.now() < override;
    if (preview?.at ? now > preview.at + 14e3 : preview && left < -45e3) stopPreview();
    announce(left);
    phase = left > 0 && left <= 10e3 ? 'final' : left <= 0 && left > -PARTY && !free ? 'celebrate' : left > 0 && left <= LOCK && !free ? 'lock' : 'normal';
    if ((phase === 'lock' || phase === 'final') && cur !== 'countdown') show('countdown');
    if (phase === 'celebrate') since = performance.now(); moments(now);
    if (phase === 'normal' && !paused && !$('panel').open && !free && performance.now() - since > S.interval * 1000) step(1);
    const on = phase === 'celebrate' ? 'party' : cur; $('gl').classList.toggle('on', on === 'tree' && tree3d());
    for (const s of [...SCREENS, 'party']) $('s-' + s).classList.toggle('on', s === on);
    document.body.classList.toggle('final', left > 0 && left <= 10.5e3); document.body.classList.toggle('celebrate', phase === 'celebrate');
    [...$('dots').children].forEach(b => b.setAttribute('aria-current', b.dataset.s === cur));
    if (p - lastText > 100) { lastText = p; texts(now); }
    const t0 = performance.now(); scene(now, p / 1000, dt);
    const dark = 1 - (performance.now() - shown) / 600;     // new screens fade in from the night sky
    if (dark > 0 && phase !== 'final' && phase !== 'celebrate') { ctx.globalAlpha = Math.min(1, dark); ctx.fillStyle = '#050912'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    const cost = performance.now() - t0;
    stats.cost += (cost - stats.cost) * .05; stats.fps += (1000 / gap - stats.fps) * .05;
    if (cur === 'tree' && tree3d() && document.visibilityState === 'visible' && performance.now() - shown > 2500) {      // the 3D tree has its own brake: first fewer pixels, then the picture
      lag = lag * .95 + gap * .05; const t1 = performance.now(), auto = S.effects === 'auto';
      if (auto && live.info.asked > 45) {                    // a chip that works more than half of the time gets hot
        if (!weak && live.info.ms > 13) ease(1); else if (weak && treePace === 33 && live.info.ms > 14) ease(2);
      }
      if (lag > treePace * 1.27 && lag > calm * 1.3 + treePace - 33 && t1 - braked > 2500) {       // calm = pace of the other screens: a page that is slow everywhere is not the tree's fault
        braked = t1; if (auto && !weak) ease(1); else if (treePace === 33) auto ? ease(2) : treePace = 50; else if (share > .55) share = Math.max(.5, share - .15);
        else if (S.tree === 'auto' && ++fails > 2) { liveState = 'off'; live.info.error = 'too slow here'; if (retries++ < 2) setTimeout(() => { if (liveState === 'off' && S.tree === 'auto') { liveState = 'on'; live.info.error = ''; share = .7; fails = 0; } }, 6e5); }
        lag = treePace;
      }
    } else if (cur !== 'tree') calm = calm * .97 + gap * .03;
    if (cur !== 'tree' || !tree3d())
    // Too slow for five seconds: fewer sparks and flakes. Smooth for a while: try more again, waiting longer each time.
    if (S.effects === 'auto' && ++warm > 90 && document.visibilityState === 'visible') { slow = gap > 48 ? slow + gap : Math.max(0, slow - gap); smooth = gap > 40 ? 0 : smooth + gap;
      if (slow > 5000 && quality > 0) { quality--; drops++; slow = smooth = warm = 0; } else if (quality < 2 && smooth > 6e4 * 2 ** drops) { quality++; smooth = 0; } }
  } catch (e) { if (stats.errors++ < 5) console.error(e); }
}

// ---- data and settings
let spoken = '', saveFailed = false, saving = 0;
async function loadState() {
  let wait = 60e3;
  try {
    const mark = saving, lang = S.lang, j = await (await fetch(GUEST ? '/api/state?lang=' + S.lang : '/api/state', { signal: AbortSignal.timeout(5000) })).json();
    if (lang !== S.lang) return loadState();
    D = j; if (newsNo < 0) headline(true);
    if (GUEST) j.settings = { ...j.settings, ...mine, city: j.settings.city };
    if (mark === saving && !saveFailed && JSON.stringify(j.settings) !== JSON.stringify(S)) apply(j.settings);
    if (!j.news.length || !j.newsAt || !j.local || !Object.keys(j.cities).length) wait = 8e3;
  } catch { D.online = false; wait = 10e3; }
  clearTimeout(loadState.timer); loadState.timer = setTimeout(loadState, wait);
}
async function loadStories() {
  try { const j = await (await fetch('data/achievements.json')).json(); stories = j[S.lang] || j.en; storyNo = Math.min(storyNo, stories.length) - 1; story(true); } catch { setTimeout(loadStories, 5e3); }
}
function apply(s) {
  const other = document.documentElement.lang !== s.lang || !spoken; spoken = s.lang; S = s; setLang(S.lang); sound.speakIn(S.lang); if (other) { typed = { key: '', at: 0 }; hoursKey = ''; if (stories.length) loadStories(); } document.body.classList.toggle('party', S.mode === 'party'); if (S.tree !== 'picture' && liveState === 'loading') { liveState = 'busy'; startLive(); } put('pt-title', t('happy'));
  quality = { low: 0, high: 2, auto: quality }[S.effects] ?? 2; hoursKey = '';
  if (!S.screens[cur]) show(enabled()[0]);
  $('dots').replaceChildren(...enabled().map(k => { const b = document.createElement('button'); b.dataset.s = k; b.title = b.ariaLabel = t('scr.' + k); b.onclick = () => manual(() => show(k)); return b; }));
  form(); fitStory();
}
async function save(change) {
  const mark = ++saving, s = structuredClone({ ...S, ...change }); apply(s);
  if (GUEST) { Object.assign(mine, change); localStorage.setItem('mine', JSON.stringify(mine)); if (change.lang) { told.clear(); newsNo = -1; loadState(); } return; }
  localStorage.setItem('settings', JSON.stringify(s));
  try { const r = await fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s) }); if (!r.ok) throw 0; saveFailed = false; if (mark === saving && change.city) { D.local = null; setTimeout(loadState, 2500); } if (change.lang) { told.clear(); newsNo = -1; loadState(); } }
  catch { saveFailed = true; }
}
function choices(id, list, value, pick) {
  $(id).replaceChildren(...list.map(([v, label]) => { const b = document.createElement('button'); b.textContent = label; b.setAttribute('aria-pressed', v === value); b.onclick = () => { pick(v); [...$(id).children].find(x => x.textContent === label)?.focus(); }; return b; }));
}
function form() {
  choices('f-lang', Object.entries(LANGS).map(([k, l]) => [k, l.name]), S.lang, v => save({ lang: v }));
  if (document.activeElement !== $('f-city')) $('f-city').value = nameOf(S.city.n);
  choices('f-interval', [10, 15, 30, 60, 120].map(n => [n, t('seconds', { n })]), S.interval, v => save({ interval: v }));
  choices('f-mode', ['party', 'detailed'].map(v => [v, t(v)]), S.mode, v => save({ mode: v }));
  choices('f-moments', [[true, t('on')], [false, t('off')]], S.moments !== false, v => { if (!v) leave(); save({ moments: v }); });
  choices('f-sound', ['off', 'ping', 'voice'].map(v => [v, t(v)]), S.sound, v => { sound.wake(); if (v !== 'off') setTimeout(sound.ping, 150); if (v === 'voice') setTimeout(() => sound.say('happy'), 900); save({ sound: v }); });
  choices('f-effects', ['auto', 'low', 'high'].map(v => [v, t(v)]), S.effects, v => { quality = 2; slow = 0; share = 1; ease(0); save({ effects: v }); });
  choices('f-tree', ['auto', '3d', 'picture'].map(v => [v, t('tree' + v)]), S.tree, v => { share = 1; fails = 0; lag = 33; if (liveState === 'off') liveState = v === 'picture' ? 'off' : 'loading'; save({ tree: v }); });
  $('f-snow').value = S.snow;
  $('f-screens').replaceChildren(...SCREENS.map(k => {
    const l = document.createElement('label'), i = document.createElement('input'); i.type = 'checkbox'; i.checked = S.screens[k];
    i.disabled = i.checked && enabled().length === 1; i.onchange = () => { save({ screens: { ...S.screens, [k]: i.checked } }); $('f-screens').children[SCREENS.indexOf(k)].firstChild.focus(); };
    l.append(i, t('scr.' + k)); return l;
  }));
}
let typing;
$('f-city').onfocus = e => e.target.select();
$('f-city').oninput = e => { clearTimeout(typing); const q = e.target.value.trim(); if (q.length < 2) { $('f-list').hidden = true; return; } typing = setTimeout(() => find(q), 300); };
$('f-city').onblur = () => setTimeout(() => { if (!$('f-list').contains(document.activeElement)) { $('f-list').hidden = true; $('f-city').value = nameOf(S.city.n); } }, 200);
$('f-city').onkeydown = e => { if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); const b = $('f-list').querySelector('button'); if (!$('f-list').hidden && b) e.key === 'Enter' ? b.click() : b.focus(); } };
async function find(q) {
  let list = []; try { list = await (await fetch('/api/city?q=' + encodeURIComponent(q))).json(); } catch { /* shows "not found" */ }
  if ($('f-city').value.trim() !== q) return;
  const rows = list.map(c => {
    const li = document.createElement('li'), b = document.createElement('button'); b.textContent = [c.n, c.r, c.c].filter((x, i, a) => x && a.indexOf(x) === i).join(', ');
    b.onclick = () => { let o = c.o; try { o ??= clock.zoneOffset(c.z); } catch { return; } $('f-list').hidden = true; $('f-city').blur(); $('f-city').value = c.n; save({ city: { n: c.n, c: c.c, a: c.a, g: c.g, z: c.z, o } }); }; li.append(b); return li;
  });
  if (!rows.length) { const li = document.createElement('li'); li.textContent = t('noCity'); rows.push(li); }
  $('f-list').replaceChildren(...rows); $('f-list').hidden = false;
}

// ---- the map by hand
let snowKey = null, spots = [];
function snowSpots() {                                    // cities and grid points where it is snowing now
  if (snowKey !== D) { snowKey = D; spots = [...(D.snow || []), ...zones.flatMap(z => z.cities).filter(c => D.cities[c.n] && wxKind(D.cities[c.n][1]) === 'snow').map(c => [c.a, c.g, 5])]; } return spots;
}
const onMap = () => cur === 'map' && phase === 'normal' && zones.length > 0;
const touchMap = () => { leave(true); since = performance.now(); };
let grab = null;
cv.addEventListener('wheel', e => { if (!onMap()) return; e.preventDefault(); touchMap(); zoomBy(Math.exp(-Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 30 : 1))) * .0026), e.clientX, e.clientY); }, { passive: false });
const fingers = new Map(); let pinch = 0;                 // two fingers zoom the map, a swipe changes the screen everywhere else
cv.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); if (fingers.size > 1) { grab = null; pinch = 0; return; } } if (onMap() && e.button === 0) { grab = { x: e.clientX, y: e.clientY, far: 0 }; cv.setPointerCapture(e.pointerId); } });
cv.addEventListener('pointermove', e => {
  const f = fingers.get(e.pointerId); if (f) { f.x = e.clientX; f.y = e.clientY; }
  if (fingers.size > 1) { const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (onMap() && pinch) { touchMap(); zoomBy(d / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2); } pinch = d; return; }
  if (!onMap()) { cv.style.cursor = ''; return; }
  if (grab) { const dx = e.clientX - grab.x, dy = e.clientY - grab.y; grab.far += Math.hypot(dx, dy); grab.x = e.clientX; grab.y = e.clientY; if (grab.far > 5) { touchMap(); dragBy(dx, dy); cv.style.cursor = 'grabbing'; } return; }
  cv.style.cursor = pointAt(e.clientX, e.clientY) ? 'pointer' : 'grab';
});
cv.addEventListener('pointerup', e => { const f = fingers.get(e.pointerId), one = fingers.size === 1; fingers.delete(e.pointerId); if (f && one && !onMap() && Math.abs(f.x - f.x0) > 50 && Math.abs(f.x - f.x0) > 2 * Math.abs(f.y - f.y0)) manual(() => step(f.x < f.x0 ? 1 : -1)); const g = grab; grab = null; if (!g || !onMap()) return; cv.style.cursor = 'grab'; if (g.far <= 5) { const c = cityAt(e.clientX, e.clientY); if (c) { touchMap(); flyTo(c); } } });
cv.addEventListener('pointercancel', e => { grab = null; fingers.delete(e.pointerId); }); cv.addEventListener('pointerleave', () => pointAt(null));
cv.addEventListener('dblclick', e => { if (onMap() && !cityAt(e.clientX, e.clientY)) { touchMap(); zoomBy(2, e.clientX, e.clientY); } });

// ---- controls
const openPanel = () => { if (!$('panel').open) { form(); $('panel').showModal(); } }, closePanel = () => { $('panel').close(); since = performance.now(); };
const full = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {});
$('b-prev').onclick = () => manual(() => step(-1)); $('b-next').onclick = () => manual(() => step(1)); $('b-pause').onclick = togglePause;
$('b-set').onclick = openPanel; $('b-close').onclick = closePanel; $('b-preview').onclick = startPreview; $('b-moment').onclick = previewMoment; $('b-full').onclick = full;
$('f-snow').onchange = e => save({ snow: +e.target.value });
$('panel').onclick = e => { if (e.target === $('panel')) { const r = $('panel').getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closePanel(); } };
addEventListener('keydown', e => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
  if ($('panel').open) return;
  const k = e.key, onButton = e.target.closest?.('button');
  if (k === 'ArrowRight') manual(() => step(1)); else if (k === 'ArrowLeft') manual(() => step(-1));
  else if (k === ' ' && !onButton) { e.preventDefault(); togglePause(); } else if (k === 's' || k === 'S') openPanel();
  else if ((k === '+' || k === '=' || k === '-') && onMap()) { touchMap(); zoomBy(k === '-' ? 1 / 1.5 : 1.5); }
  else if (k === 'f' || k === 'F') full(); else if (k === 'm' || k === 'M') preview ? stopPreview() : previewMoment(); else if (k === 't' || k === 'T') preview ? stopPreview() : startPreview();
  else if (k === 'Escape') stopPreview(); else if (k === 'd' || k === 'D') $('diag').hidden = !$('diag').hidden; else if (/^[1-5]$/.test(k) && enabled()[k - 1]) manual(() => show(enabled()[k - 1]));
});
let idle; const awake = () => { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add('idle'), 3000); };
['pointerdown', 'keydown'].forEach(n => addEventListener(n, () => sound.wake(), true));
['mousemove', 'pointerdown', 'keydown'].forEach(n => addEventListener(n, awake)); awake();
addEventListener('resize', size);
let lock; const stayAwake = async () => { try { if (document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen'); } catch { /* the launcher also blocks sleep */ } };
document.addEventListener('visibilitychange', stayAwake); stayAwake();

// ---- start
size(); try { const s = JSON.parse(localStorage.getItem('settings')); if (s?.city && s.screens) S = { ...S, ...s }; if (GUEST) S = { ...S, ...mine }; } catch { /* first run */ }
fetch('data/moments.json').then(r => r.json()).then(j => { greet = j; }, () => {}); apply(S); clock.sync(); loadState(); loadStories();
(async function tryMap() { try { await loadMap(); } catch { setTimeout(tryMap, 5e3); } })();
(async function tryScenes() { try { await pics.loadScenes(); } catch { setTimeout(tryScenes, 5e3); } })();
document.fonts.load('400 20px Plex'); document.fonts.load('500 20px Jost').then(() => { fitStory(); fit($('nw-box'), upright() ? .5 : .74); }); requestAnimationFrame(frame);
window.dash = { clock, stats, show, step, get phase() { return phase; }, get cur() { return cur; }, get S() { return S; }, get D() { return D; }, get quality() { return quality; }, live, get share() { return share; }, ease, get pace() { return treePace; }, set orbit(v) { orbit = v; }, get orbit() { return orbit; }, zones: () => zones, target };   // for tests and curious guests
