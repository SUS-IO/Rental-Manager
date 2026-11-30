import { rankOf } from './roles.js';
import { clear, h } from './utils.js';
import { empty, toast } from './ui.js';

/*
 A route: { path:'/assets/:kind', title, minRank, load: () => import('...'), nav?:{section,label,icon} }
 A module file exports: render(container, ctx, params) and optionally destroy().
*/
const routes = [];
let current = null;
let hooks = {};

export const register = (list) => routes.push(...list);
export const allRoutes = () => routes;

function match(hash) {
  const parts = hash.replace(/^#/, '').split('/').filter(Boolean);
  for (const r of routes) {
    const rp = r.path.split('/').filter(Boolean);
    if (rp.length !== parts.length) continue;
    const params = {};
    if (rp.every((seg, i) => (seg.startsWith(':') ? ((params[seg.slice(1)] = parts[i]), true) : seg === parts[i]))) return { r, params };
  }
  return null;
}

export function start(ctx, view, onChange) {
  hooks = { ctx, view, onChange };
  window.addEventListener('hashchange', go);
  go();
}

async function go() {
  const { ctx, view, onChange } = hooks;
  if (!location.hash || location.hash === '#') { location.hash = '#/dashboard'; return; }
  current?.mod?.destroy?.();
  current = null;
  const m = match(location.hash);
  clear(view);
  if (!m) { view.append(empty('Page not found')); return; }
  if (rankOf(ctx.profile) < (m.r.minRank ?? 1)) { view.append(empty('Not allowed for your role')); return; }
  onChange?.(m.r, location.hash);
  view.append(h('div', { class: 'empty' }, 'Loading…'));
  try {
    const mod = await m.r.load();
    clear(view);
    current = { mod };
    await mod.render(view, ctx, m.params);
  } catch (e) {
    console.error(e);
    clear(view);
    view.append(empty('Could not open this page'));
    toast(e.message || 'Error', 'bad');
  }
}
