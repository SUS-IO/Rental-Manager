/* =====================================================================
   core/auth.js  |  Login with User ID + password (no e-mail), forced logout, permissions
   ===================================================================== */
(function () {
  const WMS = window.WMS;

  const auth = (WMS.auth = {
    me: null,
    _channel: null, _poll: null,

    email(uid) { return String(uid).trim().toLowerCase() + '@' + WMS.config.LOGIN_DOMAIN; },
    isAdmin() { return !!(auth.me && auth.me.role === 'Admin'); },

    /* PERMISSION HOOK (browser side).  Mirrors wms_can() in the database.
       Later phase: look the answer up in a role_permissions table. */
    can(moduleId, action) {
      if (!auth.me) return false;
      if (String(moduleId).indexOf('admin') === 0) return auth.isAdmin();
      return true;
    },

    async loadProfile() {
      const { data: s } = await WMS.sb.auth.getSession();
      if (!s || !s.session) return null;
      const { data, error } = await WMS.sb.from('app_users').select('*').eq('id', s.session.user.id).maybeSingle();
      if (error) throw new Error(WMS.api.friendly(error));
      return data;
    },

    /* Called at start-up. Returns 'login' | 'change' | 'ready' */
    async restore() {
      const { data } = await WMS.sb.auth.getSession();
      if (!data || !data.session) return 'login';
      let p = null;
      try { p = await auth.loadProfile(); } catch (e) { console.warn(e); }
      if (!p || !p.is_active) { await WMS.sb.auth.signOut().catch(() => {}); return 'login'; }
      auth.me = p; WMS.state.user = p;
      return p.must_change_password ? 'change' : 'ready';
    },

    async login(userId, password) {
      const { data, error } = await WMS.sb.auth.signInWithPassword({ email: auth.email(userId), password });
      if (error) {
        if (/invalid login|invalid credentials|invalid_credentials/i.test(error.message)) throw new Error('Wrong User ID or password.');
        throw new Error(WMS.api.friendly(error));
      }
      const p = await auth.loadProfile();
      if (!p) { await WMS.sb.auth.signOut(); throw new Error('Your login exists but has no profile. Ask the Admin to check your account.'); }
      if (!p.is_active) { await WMS.sb.auth.signOut(); throw new Error('Your account is inactive. Please contact the Admin.'); }
      auth.me = p; WMS.state.user = p;
      WMS.sb.rpc('me_touch_login').then(() => {}, () => {});
      return p.must_change_password ? 'change' : 'ready';
    },

    async changePassword(oldPw, newPw) {
      await WMS.api.rpc('me_change_password', { p_old: oldPw, p_new: newPw });
      if (auth.me) auth.me.must_change_password = false;
    },

    async logout(reason) {
      auth.stopWatch();
      auth.me = null; WMS.state.user = null;
      try { await WMS.sb.auth.signOut(); } catch (e) { /* ignore */ }
      WMS.emit('signedout', reason || '');
    },

    /* ---- keep an eye on the session: instant sign-out when Admin forces it ---- */
    startWatch() {
      auth.stopWatch();
      const id = auth.me.id;
      try {
        auth._channel = WMS.sb.channel('me-' + id)
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'app_users', filter: 'id=eq.' + id }, () => auth.check())
          .subscribe((status) => WMS.emit('sync', status));
      } catch (e) { WMS.emit('sync', 'CLOSED'); }
      auth._poll = setInterval(auth.check, 45000);
      document.addEventListener('visibilitychange', auth._vis);
    },
    _vis() { if (!document.hidden) auth.check(); },
    stopWatch() {
      clearInterval(auth._poll); document.removeEventListener('visibilitychange', auth._vis);
      if (auth._channel) { try { WMS.sb.removeChannel(auth._channel); } catch (e) { /* ignore */ } auth._channel = null; }
    },
    async check() {
      if (!auth.me) return;
      try {
        const { data, error } = await WMS.sb.rpc('me_session_ok');
        if (error) return;                       // network hiccup: ignore
        if (data === false) return auth.logout('Admin signed you out, or your account was deactivated.');
        const p = await auth.loadProfile();
        if (p && (p.role !== auth.me.role || p.full_name !== auth.me.full_name)) { auth.me = p; WMS.state.user = p; WMS.emit('profile'); }
        if (p && p.must_change_password && !auth.me.must_change_password) auth.logout('Your password was reset by Admin. Please sign in with the new temporary password.');
      } catch (e) { /* ignore */ }
    }
  });

  // The library tells us if the refresh token died (e.g. session deleted by Admin)
  WMS.hookAuthEvents = () => {
    WMS.sb.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && auth.me) { auth.stopWatch(); auth.me = null; WMS.state.user = null; WMS.emit('signedout', 'Your session ended. Please sign in again.'); }
    });
  };
})();
