import { h, dayParts, istDayStart, addDays, DAY_MS } from '../../core/utils.js';
import { empty } from '../../core/ui.js';

/*
 Pure drawing. No database calls here.
 renderTimeline(el, { rows, from, days, firstCol, colHead, selectedId, onSelect, mobile })
 row: { id, title, sub, pill:{text,cls}, who, whoSub, bars:[{ cls, label, start, end, key, data }] }
*/
export function renderTimeline(el, { rows, from, days, firstCol, selectedId, onSelect, mobile }) {
  const start = new Date(from).getTime();
  const end = addDays(from, days).getTime();
  const span = end - start;
  const now = Date.now();
  const nowPct = now >= start && now <= end ? ((now - start) / span) * 100 : null;
  const pct = (t) => ((t - start) / span) * 100;

  el.replaceChildren();
  if (!rows.length) { el.append(empty('Nothing to show')); return; }

  if (mobile) {
    el.append(h('div', { class: 'mlist' }, rows.map((r) => {
      const mini = h('div', { class: 'mini' }, nowPct != null ? h('div', { class: 'td', style: { left: nowPct + '%' } }) : null,
        r.bars.map((b) => {
          const s = Math.max(new Date(b.start).getTime(), start), e = Math.min(new Date(b.end).getTime(), end);
          if (e <= s) return null;
          return h('i', { class: b.cls, style: { left: pct(s) + '%', width: Math.max(pct(e) - pct(s), 2) + '%', opacity: '.9', border: '0' } });
        }));
      return h('div', { class: 'mcard' + (r.id === selectedId ? ' sel' : ''), tabIndex: 0, onClick: () => onSelect(r, null), onKeydown: (e) => { if (e.key === 'Enter') onSelect(r, null); } },
        h('div', { class: 'r' }, h('b', {}, r.title), h('span', { class: 'pill ' + r.pill.cls }, r.pill.text)),
        h('div', { class: 'r' }, h('span', { class: 'sm muted' }, r.who || r.sub), h('span', { class: 'sm muted' }, r.whoSub || '')),
        mini);
    })));
    return;
  }

  const todayStart = istDayStart(now).getTime();
  const head = h('div', { class: 'tl-h' },
    h('div', { class: 'hc' }, firstCol), h('div', { class: 'hc' }, 'Status'), h('div', { class: 'hc' }, 'Customer'),
    h('div', { class: 'tl-days' }, Array.from({ length: days }, (_, i) => {
      const d = addDays(from, i);
      const p = dayParts(d);
      const isToday = istDayStart(d).getTime() === todayStart;
      return h('div', { class: isToday ? 'td' : '' }, isToday ? 'Today' : p.mon, h('br'), p.day);
    })));

  const body = rows.map((r) => {
    const area = h('div', { class: 'tl-area' }, nowPct != null ? h('div', { class: 'tl-now', style: { left: nowPct + '%' } }) : null);
    for (const b of r.bars) {
      const bs = new Date(b.start).getTime(), be = new Date(b.end).getTime();
      if (be <= start || bs >= end) continue;
      const s = Math.max(bs, start), e = Math.min(be, end);
      area.append(h('button', {
        type: 'button', class: `bar ${b.cls}` + (bs < start ? ' cl' : '') + (be > end ? ' cr' : ''),
        style: { left: pct(s) + '%', width: Math.max(pct(e) - pct(s), 0.8) + '%' }, title: b.label,
        onClick: (ev) => { ev.stopPropagation(); onSelect(r, b); },
      }, b.label));
    }
    const pick = () => onSelect(r, null);
    return h('div', { class: 'tl-r' + (r.id === selectedId ? ' sel' : '') },
      h('div', { class: 'tl-c', onClick: pick }, h('b', {}, r.title), h('small', {}, r.sub || '')),
      h('div', { class: 'tl-c', onClick: pick }, h('span', { class: 'pill ' + r.pill.cls, style: { alignSelf: 'flex-start' } }, r.pill.text)),
      h('div', { class: 'tl-c', onClick: pick }, h('b', {}, r.who || ''), h('small', {}, r.whoSub || '')),
      area);
  });

  el.append(h('div', { class: 'tl-wrap' }, h('div', { class: 'tl', style: { '--days': days, '--tl-min': 470 + days * 42 + 'px' } }, head, body)));
}

export const LEGEND = {
  vehicles: [['b-live', 'Live'], ['b-ext', 'Extension'], ['b-pend', 'Waiting'], ['b-book', 'Booked'], ['b-swap', 'Swap'], ['b-over', 'Overdue']],
  helmets: [['b-live', 'With customer'], ['b-pend', 'Waiting'], ['b-over', 'Not returned'], ['b-svc', 'Repair']],
};
const BG = { 'b-live': ['#cfeedd', '#2e9e5b'], 'b-ext': ['#8fd6ae', '#2e9e5b'], 'b-pend': ['#ffe3bd', '#e08a1e'], 'b-book': ['#fff', '#2f6fdb'], 'b-swap': ['#e9defb', '#7a4fd6'], 'b-over': ['#fbd5d5', '#d33'], 'b-svc': ['#d6dae0', '#6b7280'] };
export function legend(kind) {
  return h('div', { class: 'legend' }, LEGEND[kind].map(([c, t]) => h('div', { class: 'k' },
    h('i', { style: { background: BG[c][0], border: (c === 'b-book' ? '2px dashed ' : '1px solid ') + BG[c][1] } }), t)));
}

export { DAY_MS };
