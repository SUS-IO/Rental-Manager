/* modules/admin-employees.js | Employee master = login users. Admin creates temporary passwords only. */
(function () {
  const WMS = window.WMS; const { esc, icon, el } = WMS;

  const roles = async () => (await WMS.api.run(WMS.sb.from('roles').select('name').order('sort_order'))).data.map((r) => r.name);

  function credentialCard(uid, pw, title) {
    const box = el('<div><div class="callout">' + icon('info') + '<div>Share these details with the employee. The temporary password is shown <b>only now</b>. They must set their own password at first sign-in.</div></div>' +
      '<div class="field" style="margin-bottom:10px"><label>User ID</label><div class="pwd-box">' + esc(uid) + '</div></div><div class="field"><label>Temporary password</label><div class="pwd-box">' + esc(pw) + '</div></div></div>');
    WMS.ui.modal({ title: title, size: 'sm', body: box, footer: [{ label: 'Copy both', icon: 'copy', close: false, onClick: () => { WMS.ui.copy('User ID: ' + uid + '\nTemporary password: ' + pw); return false; } }, { label: 'Done', cls: 'primary' }] });
  }

  async function openForm(row, onSaved) {
    const rl = await roles();
    const f = WMS.form.build({ values: row || { role: rl.indexOf('Viewer') > -1 ? 'Viewer' : rl[0] }, sections: [{ fields: [
      { key: 'user_id', label: 'User ID', type: 'text', required: true, transform: 'lower', readOnly: !!row, pattern: '^[a-z0-9._-]{3,30}$', patternMsg: '3-30 letters/numbers (. _ - allowed)', placeholder: 'e.g. sfa00004' },
      { key: 'full_name', label: 'User name', type: 'text', required: true },
      { key: 'role', label: 'Role', type: 'select', options: rl, required: true }, { key: 'phone', label: 'Phone (optional)', type: 'phone' }] }] });
    f.el.querySelector('.fgrid').style.gridTemplateColumns = '1fr 1fr';
    let pw = '';
    if (!row) {
      pw = WMS.genPassword(8);
      const w = el('<div class="field" style="margin-top:4px"><label>Temporary password</label><div class="row"><input class="inp mono" value="' + esc(pw) + '"><button type="button" class="btn">' + icon('refresh-cw') + 'Generate</button></div><div class="hint">Employee must change it at first login. Minimum 6 characters.</div></div>');
      const inp = w.querySelector('input'); inp.oninput = () => { pw = inp.value; }; w.querySelector('button').onclick = () => { pw = WMS.genPassword(8); inp.value = pw; };
      f.el.appendChild(w);
    }
    WMS.ui.modal({ title: row ? 'Edit user' : 'Add user', body: f.el, backdropClose: false, footer: [{ label: 'Cancel' }, { label: row ? 'Save' : 'Create user', cls: 'primary', onClick: async () => {
      if (!f.validate()) return false; const v = f.values();
      try {
        if (row) { await WMS.api.rpc('admin_update_user', { p_id: row.id, p_name: v.full_name, p_role: v.role, p_phone: v.phone }); WMS.notify.success('User updated', v.full_name); onSaved(); }
        else { await WMS.api.rpc('admin_create_user', { p_user_id: v.user_id, p_name: v.full_name, p_role: v.role, p_temp_password: pw, p_phone: v.phone }); WMS.notify.success('User created', v.full_name); onSaved(); setTimeout(() => credentialCard(v.user_id, pw, 'Login details'), 120); }
      } catch (e) { WMS.notify.error('Could not save', e.message); return false; }
    } }] });
  }

  async function resetPw(r) {
    if (!(await WMS.ui.confirm({ title: 'Reset password?', html: 'A new temporary password will be set for <b>' + esc(r.full_name) + '</b> and they will be signed out everywhere.', confirmText: 'Reset' }))) return;
    const pw = WMS.genPassword(8);
    try { await WMS.api.rpc('admin_reset_password', { p_id: r.id, p_temp_password: pw }); credentialCard(r.user_id, pw, 'New temporary password'); } catch (e) { WMS.notify.error('Could not reset', e.message); }
  }

  const COLS = [
    { key: 'user_id', header: 'User Id', type: 'text', required: true, transform: 'lower', aliases: ['UserID'], validate: (v) => (/^[a-z0-9._-]{3,30}$/.test(v) ? '' : 'User Id must be 3-30 letters/numbers') },
    { key: 'full_name', header: 'User Name', type: 'text', required: true, aliases: ['Name', 'Employee Name'] },
    { key: 'role', header: 'Role', type: 'text', required: true },
    { key: 'password', header: 'Password', type: 'text', aliases: ['Temporary Password', 'Temp Password'], validate: (v) => (String(v).length < 6 ? 'Password must be at least 6 characters (or leave blank)' : '') },
    { key: 'phone', header: 'Phone', type: 'phone' }];

  async function importDialog(done) {
    const rl = await roles();
    const cols = COLS.map((c) => (c.key === 'role' ? Object.assign({}, c, { validate: (v) => (rl.some((x) => x.toLowerCase() === String(v).toLowerCase()) ? '' : 'Role "' + v + '" does not exist (' + rl.join(', ') + ')') }) : c));
    WMS.excel.importWizard({
      title: 'Import employees from Excel', columns: cols, keyField: 'user_id', allowUpdate: false, templateName: 'employee-master-template', sampleRow: ['sfa00010', 'Employee Name', 'Viewer', '', ''],
      loadExisting: () => WMS.excel.existingKeys('app_users', 'user_id'),
      async save(rows, o, progress) {
        let ok = 0; const errors = [], creds = [];
        for (let i = 0; i < rows.length; i++) {
          const r = rows[i], pw = r.password || WMS.genPassword(8), role = rl.find((x) => x.toLowerCase() === String(r.role).toLowerCase());
          try { await WMS.api.rpc('admin_create_user', { p_user_id: r.user_id, p_name: r.full_name, p_role: role, p_temp_password: pw, p_phone: r.phone }); ok++; creds.push([r.user_id, r.full_name, role, pw]); }
          catch (e) { errors.push({ index: i, message: e.message }); }
          progress(i + 1, rows.length);
        }
        return { ok, errors, download: ok ? { label: 'Download temporary passwords', filename: 'temporary-passwords', headers: ['User Id', 'User Name', 'Role', 'Temporary Password'], rows: creds } : null };
      }, onDone: done });
  }

  WMS.modules.register({
    id: 'admin-employees', title: 'Employees & Users', subtitle: 'Employee master · logins', icon: 'user-cog', group: 'Admin', order: 100, adminOnly: true,
    render(root) {
      let t; const reload = () => t && t.reload();
      root.appendChild(WMS.ui.pageHead('Employees & Users', 'Create logins, reset passwords, activate or deactivate', [
        WMS.ui.btn('Sign out everyone', 'power', '', async () => {
          if (!(await WMS.ui.confirm({ title: 'Sign out everyone?', message: 'All other users will be signed out immediately and must log in again. You stay signed in.', confirmText: 'Sign out everyone', danger: true }))) return;
          try { await WMS.api.rpc('admin_force_logout', { p_id: null }); WMS.notify.success('Done', 'Everyone else has been signed out'); } catch (e) { WMS.notify.error('Failed', e.message); }
        }),
        WMS.ui.btn('Import Excel', 'upload', '', () => importDialog(reload)), WMS.ui.btn('Add user', 'user-plus', 'primary', () => openForm(null, reload))]));
      const box = el('<div></div>'); root.appendChild(box);
      const stat = (r) => WMS.ui.badge(r.is_active ? 'Active' : 'Inactive', r.is_active ? 'success' : 'danger');
      t = WMS.table.create({
        root: box, table: 'app_users', searchCols: ['user_id', 'full_name', 'role'], searchPlaceholder: 'Search user ID, name, role…', exportName: 'employees',
        tabs: [{ key: 'all', label: 'All' }, { key: 'on', label: 'Active', apply: (q) => q.eq('is_active', true) }, { key: 'off', label: 'Inactive', apply: (q) => q.eq('is_active', false) }],
        filters: [{ key: 'role', label: 'All roles', options: () => (WMS._roles || []), apply: (q, v) => q.eq('role', v) }],
        columns: [
          { key: 'user_id', label: 'User ID', render: (r) => '<span class="mono cell-main">' + esc(r.user_id) + '</span>' },
          { key: 'full_name', label: 'Name', primary: true, render: (r) => '<span class="cell-main">' + esc(r.full_name) + '</span>' },
          { key: 'role', label: 'Role', render: (r) => WMS.ui.badge(r.role, r.role === 'Admin' ? 'danger' : 'info') },
          { key: 'is_active', label: 'Status', render: (r) => stat(r) + (r.must_change_password ? '<span class="sub">Temp password pending</span>' : ''), exportValue: (r) => (r.is_active ? 'Active' : 'Inactive') },
          { key: 'last_login_at', label: 'Last login', render: (r) => (r.last_login_at ? WMS.fmt.datetime(r.last_login_at) : '<span class="muted">never</span>'), exportValue: (r) => (r.last_login_at ? WMS.fmt.datetime(r.last_login_at) : '') },
          { key: 'created_at', label: 'Created', hideMobile: true, render: (r) => WMS.fmt.date(r.created_at), exportValue: (r) => WMS.fmt.date(r.created_at) }],
        exportColumns: [['User Id', 'user_id'], ['User Name', 'full_name'], ['Role', 'role'], ['Phone', 'phone']].map(([h, k]) => ({ header: h, value: (r) => r[k] })).concat([{ header: 'Status', value: (r) => (r.is_active ? 'Active' : 'Inactive') }, { header: 'Last login', value: (r) => (r.last_login_at ? WMS.fmt.datetime(r.last_login_at) : '') }]),
        view: {
          title: (r) => r.full_name,
          render: (r) => '<dl class="kv"><dt>User ID</dt><dd class="mono">' + esc(r.user_id) + '</dd><dt>Name</dt><dd>' + esc(r.full_name) + '</dd><dt>Role</dt><dd>' + esc(r.role) + '</dd><dt>Phone</dt><dd>' + esc(r.phone || '—') + '</dd><dt>Status</dt><dd>' + stat(r) + '</dd><dt>Password</dt><dd>' + (r.must_change_password ? 'Temporary — user has not set their own yet' : 'Set by user') + '</dd><dt>Last login</dt><dd>' + (r.last_login_at ? WMS.fmt.datetime(r.last_login_at) : 'Never') + '</dd><dt>Created</dt><dd>' + WMS.fmt.datetime(r.created_at) + '</dd></dl>',
          actions: (r) => {
            const me = r.id === WMS.auth.me.id;
            return [
              { label: 'Force sign-out', icon: 'log-out', onClick: async () => { try { await WMS.api.rpc('admin_force_logout', { p_id: r.id }); WMS.notify.success('Signed out', r.full_name + ' was signed out'); } catch (e) { WMS.notify.error('Failed', e.message); } } },
              { label: 'Reset password', icon: 'key-round', onClick: () => resetPw(r) },
              me ? null : { label: r.is_active ? 'Deactivate' : 'Activate', icon: 'power', cls: r.is_active ? '' : 'primary', onClick: async () => { try { await WMS.api.rpc('admin_set_active', { p_id: r.id, p_active: !r.is_active }); WMS.notify.success(r.is_active ? 'User deactivated' : 'User activated', r.full_name); reload(); return 'close'; } catch (e) { WMS.notify.error('Failed', e.message); } } },
              { label: 'Edit', icon: 'pencil', cls: 'primary', onClick: (r2, c, m) => { m.close(); openForm(r, reload); } }].filter(Boolean);
          }
        }
      });
      roles().then((r) => { WMS._roles = r; WMS.emit('options'); });
    }
  });
})();
