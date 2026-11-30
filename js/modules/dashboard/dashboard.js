import { sb } from '../../core/supabase.js';
import { h, fmtDT, istDayStart, addDays } from '../../core/utils.js';
import { empty, pill, toast, friendly } from '../../core/ui.js';
import { can, LEVEL } from '../../core/roles.js';
import { debounce } from '../../core/utils.js';

let channel;

export async function render(container, ctx) {
  const isMgr = can(ctx.profile, LEVEL.MANAGER);
  const root = h('div', {});
  container.append(root);

  async function load() {
    const [veh, del, cust] = await Promise.all([
      sb.from('vehicles').select('id,state,insurance_end').eq('active', true),
      sb.from('deliveries').select('id,code,status,planned_at,due_at,vehicle:vehicles(reg_no),customer:customers(full_name),booking_name')
        .in('status', ['booked', 'waiting_approval', 'live', 'pickup_waiting']).limit(500),
      sb.from('customers').select('id,full_name,status').in('status', ['pending', 'sent_back']),
    ]);
    const err = veh.error || del.error || cust.error;
    if (err) { toast(friendly(err), 'bad'); return; }

    const now = Date.now();
    const dayStart = istDayStart(now), dayEnd = addDays(dayStart, 1);
    const D = del.data;
    const who = (d) => d.customer?.full_name || d.booking_name || '—';
    const live = D.filter((d) => d.status === 'live' || d.status === 'pickup_waiting');
    const overdue = live.filter((d) => d.status === 'live' && d.due_at && new Date(d.due_at) < now);
    const dueToday = live.filter((d) => d.due_at && new Date(d.due_at) >= now && new Date(d.due_at) < dayEnd);
    const waiting = D.filter((d) => d.status === 'waiting_approval' || d.status === 'pickup_waiting');
    const bookedToday = D.filter((d) => d.status === 'booked' && d.planned_at && new Date(d.planned_at) >= dayStart && new Date(d.planned_at) < dayEnd);
    const free = veh.data.filter((v) => v.state === 'ready').length;
    const insBad = veh.data.filter((v) => v.insurance_end && new Date(v.insurance_end) < dayStart).length;
    const custWait = cust.data.filter((c) => c.status === 'pending');

    const tile = (n, label, href, cls = '') => h('a', { class: 'tile ' + cls, href }, h('b', {}, n), h('span', {}, label));
    const row = (d, extra) => h('a', { href: '#/assets/vehicles' }, h('span', {}, h('b', {}, d.vehicle?.reg_no || '—'), ' · ', who(d)), h('span', { class: 'muted sm' }, extra));
    const card = (title, items, mk) => h('div', { class: 'card' }, h('h3', {}, title),
      items.length ? h('div', { class: 'list' }, items.map(mk)) : empty('None'));

    root.replaceChildren(
      h('div', { class: 'tiles' },
        tile(live.length, 'Live now', '#/assets/vehicles'),
        tile(overdue.length, 'Overdue', '#/assets/vehicles', overdue.length ? 'bad' : ''),
        tile(waiting.length + custWait.length, 'Waiting approval', '#/assets/vehicles', waiting.length + custWait.length ? 'warn' : ''),
        tile(dueToday.length, 'Due back today', '#/assets/vehicles'),
        tile(bookedToday.length, 'Deliveries today', '#/assets/vehicles'),
        tile(free, 'Vehicles free', '#/assets/vehicles'),
        insBad ? tile(insBad, 'Insurance expired', '#/masters/vehicles', 'bad') : null),
      h('div', { class: 'cols' },
        card('Overdue', overdue, (d) => row(d, 'Due ' + fmtDT(d.due_at))),
        card('Due back today', dueToday, (d) => row(d, fmtDT(d.due_at))),
        isMgr ? card('Needs approval', [...waiting.map((d) => ({ t: 'd', d })), ...custWait.map((c) => ({ t: 'c', c }))], (x) => x.t === 'd'
          ? h('a', { href: '#/assets/vehicles' }, h('span', {}, h('b', {}, x.d.vehicle?.reg_no || '—'), ' · ', who(x.d)), pill(x.d.status === 'pickup_waiting' ? 'Pickup' : 'Delivery', 'p-warn'))
          : h('a', { href: '#/masters/customers' }, h('span', {}, h('b', {}, x.c.full_name)), pill('Customer', 'p-warn'))) : null,
        card('Booked for today', bookedToday, (d) => row(d, fmtDT(d.planned_at)))));
  }

  await load();
  // Live refresh: any change to deliveries, vehicles or customers redraws the numbers.
  const again = debounce(load, 600);
  channel = sb.channel('dash')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'deliveries' }, again)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'vehicles' }, again)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'customers' }, again)
    .subscribe();
}

export function destroy() { channel?.unsubscribe(); channel = null; }
