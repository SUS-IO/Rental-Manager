import { h, clear } from './utils.js';
import { icon } from './icons.js';
import { rankOf, roleLabel } from './roles.js';
import { signOut } from './auth.js';
import { initNotify, soundOn, setSound, playSound } from './notify.js';
import { APP_NAME } from '../config.js';

export function buildShell(app, ctx, routes, bottom) {
  const { profile } = ctx;
  const visible = routes.filter((r) => r.nav && rankOf(profile) >= (r.minRank ?? 1));

  const links = new Map(); // route path -> [elements]
  const reg = (path, el) => { (links.get(path) || links.set(path, []).get(path)).push(el); };

  const side = h('aside', { class: 'side', id: 'side' }, h('div', { class: 'brand' }, APP_NAME));
  let sec = null;
  for (const r of visible) {
    if (r.nav.section !== sec) { sec = r.nav.section; if (sec) side.append(h('div', { class: 'nav-sec' }, sec)); }
    const a = h('a', { class: 'nav-a', href: '#' + r.path, onClick: closeDrawer }, icon(r.nav.icon), r.nav.label);
    reg(r.path, a);
    side.append(a);
  }
  side.append(h('div', { class: 'who' }, h('div', { class: 'b', style: { color: '#fff' } }, profile.full_name), roleLabel(profile.role)));

  const scrim = h('div', { class: 'scrim', onClick: closeDrawer });
  function openDrawer() { side.classList.add('open'); scrim.classList.add('open'); }
  function closeDrawer() { side.classList.remove('open'); scrim.classList.remove('open'); }

  const title = h('h1', {}, '');
  const soundBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Sound on or off', onClick: () => {
    setSound(!soundOn()); paintSound(); if (soundOn()) playSound();
  } });
  const paintSound = () => soundBtn.replaceChildren(icon(soundOn() ? 'vol' : 'mute'));
  paintSound();
  const bellSlot = h('span', {});
  const top = h('header', { class: 'top' },
    h('button', { class: 'icon-btn menu-btn', type: 'button', 'aria-label': 'Menu', onClick: openDrawer }, icon('menu')),
    title, soundBtn, bellSlot,
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Sign out', onClick: signOut }, icon('logout')));

  const view = h('main', { id: 'view' });

  const bar = h('nav', { class: 'bottom' });
  for (const path of bottom) {
    const r = visible.find((x) => x.path === path);
    if (!r) continue;
    const a = h('a', { href: '#' + path }, icon(r.nav.icon), r.nav.label);
    reg(path, a);
    bar.append(a);
  }
  bar.append(h('button', { type: 'button', onClick: openDrawer }, icon('menu'), 'Menu'));

  clear(app).append(h('div', { class: 'shell' }, side, h('div', { class: 'main' }, top, view, bar), scrim));
  initNotify(profile, bellSlot);

  return {
    view,
    onRoute(route, hash) {
      const path = '/' + hash.replace(/^#\/?/, '');
      title.textContent = route.title;
      for (const [p, els] of links) els.forEach((e) => e.classList.toggle('on', p === path));
    },
  };
}
