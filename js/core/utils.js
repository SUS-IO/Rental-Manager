import { TZ } from '../config.js';

export const $ = (sel, root = document) => root.querySelector(sel);

function append(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}

// h('div', {class:'x', onClick: fn}, child, child)
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k in el && k !== 'list') { try { el[k] = v; } catch { el.setAttribute(k, v); } }
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, kids);
  return el;
}

export const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
export const uuid = () => crypto.randomUUID();
export const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

// ---- money and dates (all shown in IST) ----
export const fmtMoney = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
const dt = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const dd = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' });
export const fmtDT = (d) => (d ? dt.format(new Date(d)) : '—');
export const fmtD = (d) => (d ? dd.format(new Date(d)) : '—');
export function dayParts(d) {
  const p = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: '2-digit', month: 'short', weekday: 'short' }).formatToParts(new Date(d));
  const g = (t) => p.find((x) => x.type === t)?.value ?? '';
  return { day: g('day'), mon: g('month'), dow: g('weekday') };
}

const IST_MS = 330 * 60000; // IST is a fixed +05:30, no daylight saving
const DAY = 864e5;
export const istDayStart = (d) => new Date(Math.floor((new Date(d).getTime() + IST_MS) / DAY) * DAY - IST_MS);
export const addDays = (d, n) => new Date(new Date(d).getTime() + n * DAY);
export const sameDay = (a, b) => istDayStart(a).getTime() === istDayStart(b).getTime();
export const DAY_MS = DAY;

export function relTime(d) {
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'now';
  if (s < 3600) return Math.floor(s / 60) + 'm';
  if (s < 86400) return Math.floor(s / 3600) + 'h';
  return Math.floor(s / 86400) + 'd';
}
