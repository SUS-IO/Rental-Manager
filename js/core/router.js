/* =====================================================================
   core/router.js  |  Tiny hash router:  #/vehicles   #/customers/new
   A module is  { id, title, subtitle, icon, group, order, adminOnly, mobileNav, render(root, ctx) -> cleanup? }
   ===================================================================== */
(function () {
  const WMS = window.WMS;
  let cleanup = null, running = false;

  WMS.router = {
    start() { if (running) return; running = true; window.addEventListener('hashchange', WMS.router.render); WMS.router.render(); },
    stop() { running = false; window.removeEventListener('hashchange', WMS.router.render); if (cleanup) { try { cleanup(); } catch (e) { /* ignore */ } cleanup = null; } },
    go(path) { location.hash = '#/' + String(path).replace(/^[#/]+/, ''); },

    render() {
      if (!WMS.auth.me) return;
      const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
      const id = parts[0] || 'dashboard', params = parts.slice(1);
      let mod = WMS.modules.get(id);
      const page = document.getElementById('page'); if (!page) return;
      if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
      page.innerHTML = '';
      if (!mod) { WMS.shell.setTitle('Not found', '', id !== 'dashboard'); page.innerHTML = '<div class="card state-box">' + WMS.icon('circle-alert') + '<b style="color:var(--text)">Page not found</b><p style="margin:6px 0 14px">There is no page called “' + WMS.esc(id) + '”.</p><a class="btn primary" href="#/dashboard">Go to dashboard</a></div>'; return; }
      if ((mod.adminOnly && !WMS.auth.isAdmin()) || !WMS.auth.can(mod.id, 'view')) {
        WMS.shell.setTitle('No access', '', true); page.innerHTML = '<div class="card state-box">' + WMS.icon('lock') + '<b style="color:var(--text)">You do not have access to this page</b><p style="margin-top:6px">Ask the Admin if you need it.</p></div>'; return;
      }
      WMS.shell.setActive(mod.id);
      WMS.shell.setTitle(mod.title, mod.subtitle || '', mod.id !== 'dashboard');
      window.scrollTo(0, 0);
      try { const r = mod.render(page, { params, router: WMS.router }); if (typeof r === 'function') cleanup = r; }
      catch (e) { console.error(e); page.innerHTML = '<div class="card state-box">' + WMS.icon('circle-alert') + '<b style="color:var(--text)">This page crashed</b><p style="margin-top:6px">' + WMS.esc(e.message) + '</p></div>'; }
    }
  };
})();
