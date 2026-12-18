/* modules/admin-sessions.js | Who is signed in where; sign out one session or everyone */
(function () {
  const WMS = window.WMS; const { esc, icon, el } = WMS;
  const device = (ua) => {
    ua = ua || ''; const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Unknown device';
    const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
    return br ? br + ' on ' + os : os;
  };
  WMS.modules.register({
    id: 'admin-sessions', title: 'Sessions', subtitle: 'Signed-in devices', icon: 'monitor-smartphone', group: 'Admin', order: 110, adminOnly: true,
    render(root) {
      const card = el('<div class="card tabs-card"><div class="tbl-wrap" style="border-top:0"></div></div>'), wrap = card.firstChild;
      async function load() {
        wrap.innerHTML = '<div class="state-box">Loading…</div>';
        try {
          const rows = await WMS.api.rpc('admin_list_sessions');
          if (!rows.length) { wrap.innerHTML = '<div class="state-box">' + icon('monitor-smartphone') + 'No active sessions.</div>'; return; }
          wrap.innerHTML = '<table class="tbl"><thead><tr><th>User</th><th>Role</th><th>Device</th><th>IP</th><th>Signed in</th><th>Last active</th><th></th></tr></thead><tbody>' + rows.map((s, i) =>
            '<tr style="cursor:default"><td data-primary data-label="User"><span class="cell-main">' + esc(s.full_name) + '</span><span class="sub mono">' + esc(s.user_id) + '</span></td><td data-label="Role">' + esc(s.role) + '</td><td data-label="Device">' + esc(device(s.user_agent)) + '</td><td data-label="IP" class="mono">' + esc(s.ip || '—') + '</td><td data-label="Signed in">' + WMS.fmt.datetime(s.created_at) + '</td><td data-label="Last active">' + WMS.fmt.ago(s.updated_at) + '</td><td>' + (s.is_current ? WMS.ui.badge('This device', 'success') : '<button class="btn sm danger" data-i="' + i + '">Sign out</button>') + '</td></tr>').join('') + '</tbody></table>';
          wrap.querySelectorAll('[data-i]').forEach((b) => (b.onclick = async () => { b.classList.add('busy'); try { await WMS.api.rpc('admin_revoke_session', { p_session: rows[+b.dataset.i].session_id }); WMS.notify.success('Signed out', rows[+b.dataset.i].full_name); load(); } catch (e) { WMS.notify.error('Failed', e.message); b.classList.remove('busy'); } }));
        } catch (e) { wrap.innerHTML = '<div class="state-box">' + icon('circle-alert') + esc(e.message) + '</div>'; }
      }
      root.appendChild(WMS.ui.pageHead('Sessions', 'Everyone who is currently signed in', [
        WMS.ui.btn('Refresh', 'refresh-cw', '', load),
        WMS.ui.btn('Sign out everyone', 'power', 'danger', async () => {
          if (!(await WMS.ui.confirm({ title: 'Sign out everyone?', message: 'All other users are signed out immediately. You stay signed in.', confirmText: 'Sign out everyone', danger: true }))) return;
          try { await WMS.api.rpc('admin_force_logout', { p_id: null }); WMS.notify.success('Done', 'Everyone else has been signed out'); load(); } catch (e) { WMS.notify.error('Failed', e.message); }
        })]));
      root.appendChild(card); load();
      const iv = setInterval(load, 30000); return () => clearInterval(iv);
    }
  });
})();
