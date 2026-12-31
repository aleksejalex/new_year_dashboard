import en from '../i18n/en.js';
import cs from '../i18n/cs.js';
import ru from '../i18n/ru.js';
export const LANGS = { en, cs, ru };
let cur = en, places = {};
fetch('data/places.json').then(r => r.json()).then(j => { places = j; }, () => {});
/** The name of a place in the current language. The data files use the English one. */
export const nameOf = n => places[document.documentElement.lang]?.[n] ?? n;
export function setLang(code) {
  cur = LANGS[code] || en;
  document.documentElement.lang = LANGS[code] ? code : 'en';
  document.title = `${t('happy')} 2027`;
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = t(e.dataset.t); });
  document.querySelectorAll('[data-tl]').forEach(e => { e.ariaLabel = e.title = t(e.dataset.tl); });
}
export const locale = () => cur.locale;
export function t(key, vars = {}) {
  const get = o => key.split('.').reduce((a, k) => a?.[k], o);
  return String(get(cur) ?? get(en) ?? key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}
