import { h } from './utils.js';
import { icon } from './icons.js';

let toastBox;
export function toast(msg, kind = 'ok') {
  if (!toastBox) { toastBox = h('div', { class: 'toasts', role: 'status' }); document.body.append(toastBox); }
  const t = h('div', { class: 'toast ' + (kind === 'bad' ? 'bad' : '') }, msg);
  toastBox.append(t);
  setTimeout(() => t.remove(), kind === 'bad' ? 5000 : 2500);
}

// modal({title, body: Node, actions: [{label, kind, onClick(close)}], small})
export function modal({ title, body, actions = [], small = false, onClose }) {
  const back = h('div', { class: 'mback' });
  const close = () => { document.removeEventListener('keydown', esc); back.remove(); onClose?.(); };
  const esc = (e) => { if (e.key === 'Escape') close(); };
  const foot = actions.length
    ? h('div', { class: 'mfoot' }, actions.map((a) => {
        const b = h('button', { class: 'btn ' + (a.kind || ''), type: 'button' }, a.label);
        b.addEventListener('click', () => a.onClick?.(close, b));
        return b;
      }))
    : null;
  const box = h('div', { class: 'modal' + (small ? ' sm' : ''), role: 'dialog', 'aria-modal': 'true' },
    h('div', { class: 'mhead' }, h('h3', {}, title),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', onClick: close }, icon('x'))),
    h('div', { class: 'mbody' }, body), foot);
  back.append(box);
  back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
  document.addEventListener('keydown', esc);
  document.body.append(back);
  box.querySelector('input,select,textarea')?.focus();
  return { close, box, back };
}

export function confirmBox(message, okLabel = 'Yes', kind = 'pri') {
  return new Promise((resolve) => {
    modal({
      title: 'Please confirm', small: true, body: h('p', {}, message), onClose: () => resolve(false),
      actions: [
        { label: 'No', onClick: (c) => { resolve(false); c(); } },
        { label: okLabel, kind, onClick: (c) => { resolve(true); c(); } },
      ],
    });
  });
}

export function askText(title, label, required = true) {
  return new Promise((resolve) => {
    const ta = h('textarea', { rows: 3, style: { width: '100%', border: '1px solid var(--line)', borderRadius: '8px', padding: '8px 12px' }, 'aria-label': label, placeholder: label });
    modal({
      title, small: true, body: ta, onClose: () => resolve(null),
      actions: [
        { label: 'Cancel', onClick: (c) => { resolve(null); c(); } },
        { label: 'OK', kind: 'pri', onClick: (c) => {
          if (required && !ta.value.trim()) { ta.focus(); return; }
          resolve(ta.value.trim()); c();
        } },
      ],
    });
  });
}

// Run an async action on a button: disables it, shows errors as a toast.
export async function run(btn, fn) {
  if (btn) btn.disabled = true;
  try { return await fn(); }
  catch (e) { console.error(e); toast(friendly(e), 'bad'); }
  finally { if (btn) btn.disabled = false; }
}

export function friendly(e) {
  const m = e?.message || String(e);
  if (e?.code === '23505') return 'Already exists';
  if (e?.code === '23P01') return 'Vehicle is already locked in that time';
  if (e?.code === '42501' || /row-level security/i.test(m)) return 'Not allowed for your role';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'No network. Try again';
  return m;
}

export const pill = (text, cls = 'p-free') => h('span', { class: 'pill ' + cls }, text);
export const empty = (text = 'Nothing here') => h('div', { class: 'empty' }, text);
