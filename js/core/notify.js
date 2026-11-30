import { sb } from './supabase.js';
import { h, relTime } from './utils.js';
import { icon } from './icons.js';

const audio = new Audio('assets/sounds/notify.mp3');
audio.preload = 'auto';
let unlocked = false;

export const soundOn = () => localStorage.getItem('sound') !== 'off';
export const setSound = (on) => localStorage.setItem('sound', on ? 'on' : 'off');

// Browsers block sound until the user taps once. Unlock on the first tap anywhere.
function unlock() {
  if (unlocked) return;
  unlocked = true;
  audio.muted = true;
  audio.play().then(() => { audio.pause(); audio.currentTime = 0; audio.muted = false; }).catch(() => { audio.muted = false; });
}
['pointerdown', 'keydown'].forEach((e) => window.addEventListener(e, unlock, { once: true }));

export function playSound() {
  if (!soundOn()) return;
  audio.currentTime = 0;
  audio.play().catch(() => {});
  navigator.vibrate?.(120);
}

let channel;
export function initNotify(profile, mount) {
  let items = [];
  let panel = null;

  const badge = h('span', { class: 'badge', hidden: true });
  const bell = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Alerts', onClick: toggle }, icon('bell'), badge);
  mount.append(bell);

  const unread = () => items.filter((n) => !n.read_at).length;
  function paint() {
    const n = unread();
    badge.hidden = n === 0;
    badge.textContent = n > 99 ? '99+' : n;
    document.title = (n ? `(${n}) ` : '') + 'Rental Manager';
    if (panel) drawPanel();
  }

  async function load() {
    const { data } = await sb.from('notifications').select('*').eq('user_id', profile.id)
      .order('created_at', { ascending: false }).limit(30);
    items = data || [];
    paint();
  }

  async function markRead(ids) {
    if (!ids.length) return;
    const now = new Date().toISOString();
    items.forEach((n) => { if (ids.includes(n.id)) n.read_at = now; });
    paint();
    await sb.from('notifications').update({ read_at: now }).in('id', ids);
  }

  function drawPanel() {
    panel.replaceChildren(
      h('div', { class: 'bh' }, h('b', {}, 'Alerts'),
        h('button', { class: 'btn sm', type: 'button', onClick: () => markRead(items.filter((n) => !n.read_at).map((n) => n.id)) }, 'Mark all read')),
      items.length
        ? items.map((n) => h('div', { class: 'li' + (n.read_at ? '' : ' new'), onClick: () => {
            markRead([n.id]);
            close();
            if (n.link) location.hash = n.link.replace(/^#?/, '#');
          } }, h('b', {}, n.title), n.body ? h('span', { class: 'sm muted' }, n.body) : null,
          h('span', { class: 'sm muted' }, relTime(n.created_at))))
        : h('div', { class: 'empty' }, 'No alerts'));
  }
  function close() { panel?.remove(); panel = null; document.removeEventListener('pointerdown', outside, true); }
  function outside(e) { if (panel && !panel.contains(e.target) && !bell.contains(e.target)) close(); }
  function toggle() {
    if (panel) return close();
    panel = h('div', { class: 'bellpanel' });
    drawPanel();
    document.body.append(panel);
    document.addEventListener('pointerdown', outside, true);
  }

  channel?.unsubscribe();
  channel = sb.channel('notif-' + profile.id)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${profile.id}` },
      (p) => { items.unshift(p.new); paint(); playSound(); })
    .subscribe();

  load();
}
