import { sb } from '../../core/supabase.js';
import { h } from '../../core/utils.js';
import { buildForm } from '../../core/form.js';
import { modal, toast, run, empty, pill, friendly } from '../../core/ui.js';
import { ROLES, roleLabel, rankOf, LEVEL } from '../../core/roles.js';
import { icon } from '../../core/icons.js';
import { USERNAME_RE } from '../../core/auth.js';

async function callFn(body) {
  const { data, error } = await sb.functions.invoke('create-user', { body });
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error || error.message);
  if (data?.error) throw new Error(data.error);
  return data;
}

export async function render(container, ctx) {
  const me = ctx.profile;
  const isSuper = rankOf(me) >= LEVEL.SUPER;
  // Only a Super Admin hands out Admin and Super Admin.
  const roleOptions = ROLES.filter((r) => isSuper || r.rank < LEVEL.ADMIN).map((r) => ({ value: r.value, label: r.label }));
  const tbody = h('tbody');
  container.append(
    h('div', { class: 'head' }, h('h2', {}, 'Users'),
      h('button', { class: 'btn pri', type: 'button', onClick: () => openForm(null) }, icon('plus'), 'Add user')),
    h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
      h('thead', {}, h('tr', {}, ['Name', 'User ID', 'Phone', 'Role', 'Status'].map((t) => h('th', {}, t)))), tbody)));

  async function load() {
    const { data, error } = await sb.from('profiles').select('*').order('full_name');
    if (error) return toast(friendly(error), 'bad');
    tbody.replaceChildren(...(data.length ? data.map((u) => h('tr', { onClick: () => openForm(u), tabIndex: 0 },
      h('td', {}, u.full_name, u.id === me.id ? ' (you)' : ''), h('td', {}, u.username || '—'), h('td', {}, u.phone || '—'),
      h('td', {}, roleLabel(u.role)), h('td', {}, pill(u.active ? 'Active' : 'Off', u.active ? 'p-ok' : 'p-free'))))
      : [h('tr', {}, h('td', { colspan: 5 }, empty()))]));
  }

  function openForm(u) {
    const locked = u && (u.id === me.id || (rankOf(u) >= LEVEL.ADMIN && !isSuper));
    const fields = [
      { name: 'full_name', label: 'Name', type: 'text', required: true },
      { name: 'phone', label: 'Phone', type: 'tel' },
      ...(u ? [{ name: 'username', label: 'User ID', type: 'text', disabled: true }] : [
        { name: 'username', label: 'User ID', type: 'text', required: true, pattern: USERNAME_RE, patternMsg: '3 to 30: letters, numbers . _ -', hint: 'Used to sign in. Lower case.' },
        { name: 'password', label: 'Password', type: 'password', required: true },
      ]),
      { name: 'role', label: 'Role', type: 'select', required: true, options: roleOptions },
      ...(u ? [{ name: 'active', label: 'Active', type: 'checkbox' }] : []),
    ];
    const form = buildForm(fields, u || { role: 'executive', active: true });
    const body = h('div', {}, locked ? h('p', { class: 'hint', style: { marginBottom: '8px' } }, 'You cannot change this user.') : null, form.el);
    modal({
      title: u ? 'Edit user' : 'New user', body,
      actions: [
        { label: 'Cancel', onClick: (c) => c() },
        ...(u && (!locked || u.id === me.id) ? [{ label: 'Reset password', onClick: () => resetPassword(u) }] : []),
        ...(locked ? [] : [{ label: 'Save', kind: 'pri', onClick: (c, btn) => {
          if (!form.validate()) return;
          run(btn, async () => {
            const v = form.values();
            if (u) {
              const { error } = await sb.from('profiles').update({ full_name: v.full_name, phone: v.phone || null, role: v.role, active: v.active }).eq('id', u.id);
              if (error) throw error;
            } else {
              await callFn({ ...v, username: v.username.toLowerCase(), phone: v.phone || null });
            }
            toast('Saved'); c(); load();
          });
        } }]),
      ],
    });
  }

  function resetPassword(u) {
    const form = buildForm([{ name: 'password', label: 'New password', type: 'password', required: true }], {});
    modal({
      title: `Reset password: ${u.username || u.full_name}`, small: true, body: form.el,
      actions: [
        { label: 'Cancel', onClick: (c) => c() },
        { label: 'Set password', kind: 'pri', onClick: (c, btn) => {
          if (!form.validate()) return;
          run(btn, async () => { await callFn({ action: 'reset_password', user_id: u.id, password: form.values().password }); toast('Password changed'); c(); });
        } },
      ],
    });
  }

  await load();
}
