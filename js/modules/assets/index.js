import { sb } from '../../core/supabase.js';
import { h, fmtD, fmtDT, fmtMoney, istDayStart, addDays, debounce } from '../../core/utils.js';
import { toast, friendly, pill } from '../../core/ui.js';
import { can, LEVEL } from '../../core/roles.js';
import { icon } from '../../core/icons.js';
import { renderTimeline, legend } from './timeline.js';

let channel, mq, onMq;

const V_PILL = {
  live: ['Live', 'p-ok'], overdue: ['Overdue', 'p-bad'], waiting: ['Waiting', 'p-warn'], free: ['Free', 'p-free'],
  with_staff: ['With staff', 'p-swap'], service: ['Service', 'p-dark'],
};
const H_PILL = {
  at_office: ['At Office', 'p-free', 'free'], with_customer: ['With customer', 'p-ok', 'live'], not_returned: ['Not returned', 'p-bad', 'overdue'],
  repair: ['Repair', 'p-dark', 'service'], lost: ['Lost', 'p-dark', 'service'],
};
const OPEN = ['live', 'waiting_approval', 'pickup_waiting'];

export async function render(container, ctx) {
  const kind = location.hash.includes('/helmets') ? 'helmets' : 'vehicles';
  const showAmt = can(ctx.profile, LEVEL.MANAGER);
  const state = { days: 14, from: addDays(istDayStart(Date.now()), -3), loc: '', status: '', term: '', sel: null, rows: [], bar: null, locs: [] };
  mq = window.matchMedia('(max-width:700px)');

  const tiles = h('div', { class: 'tiles' });
  const tlEl = h('div', {});
  const panels = h('div', { class: 'panels' });

  // ---------- controls ----------
  const rangeChips = h('div', { class: 'chips' });
  const drawRange = () => rangeChips.replaceChildren(...[7, 14, 30].map((n) =>
    h('button', { class: 'chip' + (state.days === n ? ' on' : ''), type: 'button', onClick: () => { state.days = n; drawRange(); load(); } }, n + ' days')));
  drawRange();
  const shift = (dir) => { state.from = addDays(state.from, dir * Math.max(1, Math.floor(state.days / 2))); load(); };
  const nav = h('div', { class: 'row' },
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Earlier', onClick: () => shift(-1) }, icon('left')),
    h('button', { class: 'chip', type: 'button', onClick: () => { state.from = addDays(istDayStart(Date.now()), -3); load(); } }, 'Today'),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Later', onClick: () => shift(1) }, icon('right')));

  const locSel = h('select', { class: 'search', 'aria-label': 'Location', onChange: (e) => { state.loc = e.target.value; draw(); } }, h('option', { value: '' }, 'All locations'));
  const statusOpts = kind === 'vehicles'
    ? [['', 'All status'], ['live', 'Live'], ['overdue', 'Overdue'], ['waiting', 'Waiting'], ['booked', 'Booked'], ['free', 'Free'], ['with_staff', 'With staff']]
    : [['', 'All status'], ['live', 'With customer'], ['overdue', 'Not returned'], ['free', 'At Office'], ['service', 'Repair or lost']];
  const stSel = h('select', { class: 'search', 'aria-label': 'Status', onChange: (e) => { state.status = e.target.value; draw(); } },
    statusOpts.map(([v, t]) => h('option', { value: v }, t)));
  const find = h('input', { class: 'search', type: 'search', placeholder: kind === 'vehicles' ? 'Vehicle or customer' : 'Helmet or customer', 'aria-label': 'Search',
    onInput: debounce((e) => { state.term = e.target.value.trim().toLowerCase(); draw(); }, 150) });

  container.append(
    h('div', { class: 'head' }, h('h2', {}, kind === 'vehicles' ? 'Vehicle timeline' : 'Helmet timeline'), nav, rangeChips),
    tiles,
    h('div', { class: 'row', style: { marginBottom: '12px' } }, locSel, stSel, find, h('div', { class: 'grow' }), legend(kind)),
    tlEl, panels);

  // ---------- data ----------
  async function load() {
    const from = state.from.toISOString(), to = addDays(state.from, state.days).toISOString();
    const [{ data: locs }] = await Promise.all([sb.from('locations').select('name').eq('active', true).order('name')]);
    if (locs && locs.length !== state.locs.length) {
      state.locs = locs;
      locSel.replaceChildren(h('option', { value: '' }, 'All locations'), ...locs.map((l) => h('option', { value: l.name }, l.name)));
    }
    try { state.rows = kind === 'vehicles' ? await vehicleRows(from, to, showAmt) : await helmetRows(from, to); }
    catch (e) { toast(friendly(e), 'bad'); return; }
    draw();
  }

  function visible() {
    return state.rows.filter((r) => (!state.loc || r.loc === state.loc)
      && (!state.status || r.key === state.status || (state.status === 'booked' && r.bars.some((b) => b.cls === 'b-book')))
      && (!state.term || r.search.includes(state.term)));
  }

  function draw() {
    const rows = visible();
    const n = (k) => state.rows.filter((r) => r.key === k).length;
    const tile = (num, label, cls = '') => h('div', { class: 'tile ' + cls }, h('b', {}, num), h('span', {}, label));
    tiles.replaceChildren(...(kind === 'vehicles'
      ? [tile(n('live'), 'Live'), tile(n('waiting'), 'Waiting approval', n('waiting') ? 'warn' : ''), tile(n('overdue'), 'Overdue', n('overdue') ? 'bad' : ''),
         tile(state.rows.filter((r) => r.bars.some((b) => b.cls === 'b-book')).length, 'Booked ahead'), tile(n('free'), 'Free now')]
      : [tile(state.rows.length, 'Total helmets'), tile(n('live'), 'With customers'), tile(n('free'), 'At Office'), tile(n('overdue'), 'Not returned', n('overdue') ? 'bad' : '')]));
    renderTimeline(tlEl, {
      rows, from: state.from, days: state.days, firstCol: kind === 'vehicles' ? 'Vehicle' : 'Helmet', mobile: mq.matches,
      selectedId: state.sel?.id, onSelect: (row, bar) => { state.sel = row; state.bar = bar; draw(); drawPanels(); },
    });
  }

  async function drawPanels() {
    const row = state.sel;
    if (!row) return panels.replaceChildren();
    const kv = (a, b, cls) => h('div', { class: 'kv' }, h('span', {}, a), h('span', { class: cls || '' }, b ?? '—'));
    const d = state.bar?.data?.d || row.current;
    const rental = h('div', { class: 'card' }, h('h3', {}, 'Current rental'),
      d ? [kv('Customer', d.customer?.full_name || d.booking_name), kv('Phone', d.customer?.mobile || d.booking_phone), kv('Code', d.code),
           kv('From', fmtDT(d.start_at || d.planned_at)), kv('Due', fmtDT(d.due_at)),
           showAmt && d.rent_per_day ? kv('Rent', `${fmtMoney(d.rent_per_day)} × ${d.days || '—'} days`) : null,
           kv('Status', d.status.replace('_', ' '))]
        : h('div', { class: 'muted' }, 'Not rented now'));
    const info = h('div', { class: 'card' }, h('h3', {}, kind === 'vehicles' ? 'Vehicle' : 'Helmet'), ...row.info(kv));
    const hist = h('div', { class: 'card' }, h('h3', {}, 'History'), h('div', { class: 'hist muted' }, 'Loading…'));
    panels.replaceChildren(info, rental, hist);
    try {
      const lines = await row.history();
      hist.lastChild.replaceWith(h('div', { class: 'hist' }, lines.length ? lines.map((t) => h('div', {}, t)) : h('div', { class: 'muted' }, 'No history')));
    } catch { hist.lastChild.textContent = 'Could not load'; }
  }

  onMq = () => draw();
  mq.addEventListener('change', onMq);
  await load();
  const again = debounce(load, 700);
  channel = sb.channel('assets-' + kind)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'delivery_legs' }, again)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'deliveries' }, again)
    .on('postgres_changes', { event: '*', schema: 'public', table: kind === 'vehicles' ? 'vehicles' : 'helmets' }, again)
    .subscribe();
}

export function destroy() { channel?.unsubscribe(); channel = null; mq?.removeEventListener('change', onMq); }

// =====================================================================
// vehicles: one row per vehicle, bars from delivery_legs
// =====================================================================
async function vehicleRows(from, to, showAmt) {
  const [veh, legs] = await Promise.all([
    sb.from('vehicles').select('id,reg_no,model,brand,type,cc,state,insurance_end,location:locations(name),holder:profiles(full_name)').eq('active', true).order('reg_no'),
    sb.from('delivery_legs').select('id,vehicle_id,from_at,to_at,ended_by_swap,from_swap,delivery:deliveries(id,code,status,days,ext_days,start_at,planned_at,due_at,orig_due_at,rent_per_day,trip_kind,booking_name,booking_phone,customer:customers(full_name,mobile))')
      .eq('active', true).lt('from_at', to).gt('to_at', from),
  ]);
  if (veh.error) throw veh.error;
  if (legs.error) throw legs.error;
  const now = Date.now();
  const today = new Date(); today.setHours(0, 0, 0, 0);

  return veh.data.map((v) => {
    const bars = [];
    let current = null, overdue = false;
    for (const leg of legs.data.filter((l) => l.vehicle_id === v.id && l.delivery)) {
      const d = leg.delivery;
      const who = d.customer?.full_name || d.booking_name || '';
      const key = leg.id;
      if (d.status === 'booked') { bars.push({ cls: 'b-book', label: `Booked · ${who}`, start: leg.from_at, end: leg.to_at, key, data: { d } }); continue; }
      if (d.status === 'waiting_approval' || d.status === 'pickup_waiting') {
        bars.push({ cls: 'b-pend', label: `${d.status === 'pickup_waiting' ? 'Pickup waiting' : 'Approval pending'} · ${who}`, start: leg.from_at, end: leg.to_at, key, data: { d } });
        if (!leg.ended_by_swap) current = d;
        continue;
      }
      if (d.status !== 'live' && d.status !== 'closed') continue;
      if (leg.ended_by_swap || leg.from_swap) {
        bars.push({ cls: 'b-swap', label: `${leg.ended_by_swap ? 'Swapped out' : 'Swapped in'} · ${who}`, start: leg.from_at, end: leg.to_at, key, data: { d } });
      } else {
        const ext = d.ext_days > 0 && d.orig_due_at && new Date(d.orig_due_at) < new Date(leg.to_at);
        const baseEnd = ext ? d.orig_due_at : leg.to_at;
        const label = showAmt && d.rent_per_day ? `${fmtMoney(d.rent_per_day)}/day · ${d.days}d · ${who}` : `${d.days}d · ${who}`;
        bars.push({ cls: d.status === 'closed' ? 'b-done' : 'b-live', label, start: leg.from_at, end: baseEnd, key, data: { d } });
        if (ext) bars.push({ cls: 'b-ext', label: `+${d.ext_days}d ext`, start: d.orig_due_at, end: leg.to_at, key: key + 'x', data: { d } });
      }
      if (d.status === 'live' && !leg.ended_by_swap) {
        current = d;
        if (d.due_at && now > new Date(d.due_at)) { overdue = true; bars.push({ cls: 'b-over', label: 'Overdue', start: d.due_at, end: new Date(now).toISOString(), key: key + 'o', data: { d } }); }
      }
    }
    const k = overdue ? 'overdue' : v.state === 'live' ? 'live' : v.state === 'waiting_approval' ? 'waiting' : v.state === 'with_staff' ? 'with_staff' : v.state === 'service' ? 'service' : 'free';
    const insExpired = v.insurance_end && new Date(v.insurance_end) < today;
    return {
      id: v.id, key: k, loc: v.location?.name || '', title: v.reg_no,
      sub: `${v.model}${v.state === 'with_staff' && v.holder ? ' · ' + v.holder.full_name : v.location ? ' · ' + v.location.name : ''}`,
      pill: { text: V_PILL[k][0], cls: V_PILL[k][1] }, who: current?.customer?.full_name || current?.booking_name || '', whoSub: current?.customer?.mobile || current?.booking_phone || '',
      bars, current,
      search: `${v.reg_no} ${v.model} ${current?.customer?.full_name || ''} ${bars.map((b) => b.label).join(' ')}`.toLowerCase(),
      info: (kv) => [kv('Number', v.reg_no), kv('Model', `${v.model}${v.brand ? ' · ' + v.brand : ''}`), kv('Type', `${v.type || '—'}${v.cc ? ' · ' + v.cc + ' cc' : ''}`),
        kv('Location', v.location?.name || (v.holder ? 'With ' + v.holder.full_name : '—')),
        kv('Insurance', v.insurance_end ? `${insExpired ? 'Expired ' : ''}${fmtD(v.insurance_end)}` : '—', insExpired ? 'warn-t' : '')],
      history: async () => {
        const { data, error } = await sb.from('delivery_legs').select('from_at,to_at,ended_by_swap,from_swap,delivery:deliveries(code,status,customer:customers(full_name))')
          .eq('vehicle_id', v.id).order('from_at', { ascending: false }).limit(6);
        if (error) throw error;
        return data.map((l) => `${fmtDT(l.from_at)} · ${l.delivery?.code || ''} · ${l.delivery?.customer?.full_name || '—'} · ${l.ended_by_swap ? 'swapped out' : l.from_swap ? 'swapped in' : l.delivery?.status.replace('_', ' ')}`);
      },
    };
  });
}

// =====================================================================
// helmets: one row per helmet, bars from delivery_helmets
// =====================================================================
async function helmetRows(from, to) {
  const [hel, dh] = await Promise.all([
    sb.from('helmets').select('id,code,kind,color,size,state,location:locations(name)').eq('active', true).order('code'),
    sb.from('delivery_helmets').select('id,helmet_id,given_at,returned_at,not_returned,delivery:deliveries(id,code,status,days,start_at,due_at,booking_name,vehicle:vehicles(reg_no),customer:customers(full_name,mobile))')
      .lt('given_at', to).or(`returned_at.is.null,returned_at.gt.${from}`),
  ]);
  if (hel.error) throw hel.error;
  if (dh.error) throw dh.error;
  const now = Date.now();

  return hel.data.map((x) => {
    const bars = [];
    let current = null;
    for (const g of dh.data.filter((r) => r.helmet_id === x.id && r.delivery)) {
      const d = g.delivery;
      const reg = d.vehicle?.reg_no || '';
      const label = `${reg} · ${d.customer?.full_name || d.booking_name || ''}`;
      if (d.status === 'cancelled') continue;
      if (d.status === 'waiting_approval') { bars.push({ cls: 'b-pend', label, start: g.given_at, end: g.returned_at || d.due_at, key: g.id, data: { d } }); current = d; continue; }
      const end = g.returned_at || d.due_at || new Date(now).toISOString();
      bars.push({ cls: g.returned_at ? 'b-done' : 'b-live', label, start: g.given_at, end, key: g.id, data: { d } });
      if (!g.returned_at) {
        current = d;
        if (d.due_at && now > new Date(d.due_at)) bars.push({ cls: 'b-over', label: 'Overdue', start: d.due_at, end: new Date(now).toISOString(), key: g.id + 'o', data: { d } });
      }
      if (g.not_returned) bars.push({ cls: 'b-over', label: 'Not returned', start: g.returned_at || d.due_at, end: new Date(now).toISOString(), key: g.id + 'n', data: { d } });
    }
    const [text, cls, key] = H_PILL[x.state] || [x.state, 'p-free', 'free'];
    return {
      id: x.id, key, loc: x.location?.name || '', title: x.code,
      sub: [x.kind, x.color, x.size].filter(Boolean).join(' · '), pill: { text, cls },
      who: current?.customer?.full_name || current?.booking_name || '', whoSub: current?.code || x.location?.name || '',
      bars, current,
      search: `${x.code} ${x.kind || ''} ${x.color || ''} ${current?.customer?.full_name || ''}`.toLowerCase(),
      info: (kv) => [kv('Code', x.code), kv('Type', [x.kind, x.color, x.size].filter(Boolean).join(' · ')), kv('Status', text), kv('Location', x.location?.name || '—'),
        kv('Vehicle', current?.vehicle?.reg_no || '—')],
      history: async () => {
        const { data, error } = await sb.from('delivery_helmets').select('given_at,returned_at,not_returned,delivery:deliveries(code,customer:customers(full_name))')
          .eq('helmet_id', x.id).order('given_at', { ascending: false }).limit(6);
        if (error) throw error;
        return data.map((g) => `${fmtDT(g.given_at)} · ${g.delivery?.code || ''} · ${g.delivery?.customer?.full_name || '—'} · ${g.not_returned ? 'not returned' : g.returned_at ? 'returned ' + fmtDT(g.returned_at) : 'with customer'}`);
      },
    };
  });
}
