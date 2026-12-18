/* =====================================================================
   core/shell.js  |  Sidebar, top bar, bell, user menu, bottom navigation
   ===================================================================== */
(function () {
  const WMS = window.WMS;
  const { esc, icon, el } = WMS;
  let built = false;

  const shell = (WMS.shell = {
    build() {
      const root = document.getElementById('app-root'); root.hidden = false; root.innerHTML = '';
      const me = WMS.auth.me, init = (me.full_name || '?').trim().charAt(0).toUpperCase();
      root.appendChild(el(
        '<div class="shell">' +
        '<aside class="sidebar" id="sidebar"><div class="sb-logo"><img alt="" src="' + esc(WMS.config.LOGO) + '"></div><nav class="sb-scroll" id="sbnav"></nav>' +
        '<div class="sb-foot"><span class="dot" id="syncdot"></span><span id="synctxt">Connecting…</span></div></aside>' +
        '<div class="sb-backdrop" id="sbback"></div>' +
        '<div class="main">' + (WMS.isDemo ? '<div class="demo-banner">DEMO MODE — fake data, stored only in this browser. Nothing is sent to Supabase.</div>' : '') +
        '<header class="topbar">' +
        '<button class="icon-btn tb-menu" id="tbmenu" aria-label="Menu">' + icon('menu') + '</button>' +
        '<button class="tb-back" id="tbback" hidden>' + icon('chevron-left') + 'Back</button>' +
        '<div class="tb-title"><b id="tbtitle"></b><span id="tbsub"></span></div><div class="spacer"></div>' +
        '<button class="icon-btn" id="tbtheme" aria-label="Toggle dark mode"></button>' +
        '<button class="icon-btn" id="tbbell" aria-label="Notifications" data-menu-anchor>' + icon('bell') + '<span class="badge-dot" id="belldot" hidden></span></button>' +
        '<button class="user-chip" id="tbuser" data-menu-anchor><span class="avatar">' + esc(init) + '</span><span class="who"><b>' + esc(me.full_name) + '</b><span>' + esc(me.role) + '</span></span>' + icon('chevron-down', 'ic-chev') + '</button>' +
        '</header><main class="content" id="page"></main></div>' +
        '<nav class="bottomnav" id="bottomnav" aria-label="Quick navigation"></nav></div>'));
      built = true; shell.renderNav(); shell.themeIcon();

      WMS.$('#tbmenu').onclick = () => document.body.classList.add('nav-open');
      WMS.$('#sbback').onclick = () => document.body.classList.remove('nav-open');
      WMS.$('#tbback').onclick = () => history.back();
      WMS.$('#tbtheme').onclick = () => WMS.ui.toggleTheme();
      WMS.$('#tbbell').onclick = (e) => shell.openBell(e.currentTarget);
      WMS.$('#tbuser').onclick = (e) => shell.openUserMenu(e.currentTarget);
      if (!shell._bound) {
        shell._bound = true;
        WMS.on('theme', shell.themeIcon);
        WMS.on('notif', () => { const d = WMS.$('#belldot'); if (d) d.hidden = !WMS.notifications.unread; });
        WMS.on('sync', (st) => shell.setSync(st));
        WMS.on('profile', () => shell.renderNav());
      }
      shell.setSync(WMS.isDemo ? 'DEMO' : 'CONNECTING');
    },

    themeIcon() { const b = WMS.$('#tbtheme'); if (b) b.innerHTML = icon(document.documentElement.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon'); },

    setSync(st) {
      const dot = WMS.$('#syncdot'), txt = WMS.$('#synctxt'); if (!dot) return;
      const m = { SUBSCRIBED: ['on', 'Live sync · connected'], DEMO: ['on', 'Demo · offline data'], CONNECTING: ['', 'Connecting…'], CHANNEL_ERROR: ['off', 'Sync issue · retrying'], TIMED_OUT: ['off', 'Sync timed out'], CLOSED: ['', 'Sync idle'] };
      const x = m[st] || ['', String(st)]; dot.className = 'dot ' + x[0]; txt.textContent = x[1];
    },

    renderNav() {
      if (!built) return;
      const nav = WMS.$('#sbnav'), mods = WMS.modules.visible(), cur = (location.hash.replace(/^#\//, '').split('/')[0]) || 'dashboard';
      let html = '';
      WMS.modules.groupOrder.concat(Array.from(new Set(mods.map((m) => m.group))).filter((g) => WMS.modules.groupOrder.indexOf(g) < 0)).forEach((g) => {
        const items = mods.filter((m) => m.group === g); if (!items.length) return;
        html += '<div class="sb-group">' + esc(g) + '</div>' + items.map((m) => '<a class="sb-link' + (m.id === cur ? ' active' : '') + '" href="#/' + m.id + '" data-id="' + m.id + '">' + icon(m.icon || 'list') + '<span>' + esc(m.title) + '</span></a>').join('');
      });
      nav.innerHTML = html;
      nav.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => document.body.classList.remove('nav-open')));
      // bottom nav (phones): modules flagged mobileNav + "More"
      const bn = WMS.$('#bottomnav'), quick = mods.filter((m) => m.mobileNav).slice(0, 4);
      bn.innerHTML = quick.map((m) => '<a class="bn-item' + (m.id === cur ? ' active' : '') + '" href="#/' + m.id + '" data-id="' + m.id + '" aria-label="' + esc(m.title) + '">' + icon(m.icon) + '</a>').join('') +
        '<button class="bn-item" id="bnmore" aria-label="More">' + icon('menu') + '</button>';
      WMS.$('#bnmore').onclick = () => document.body.classList.add('nav-open');
    },

    setActive(id) {
      WMS.$$('#sbnav .sb-link, #bottomnav .bn-item[data-id]').forEach((a) => a.classList.toggle('active', a.dataset.id === id));
    },

    setTitle(title, sub, showBack) {
      WMS.$('#tbtitle').textContent = title || ''; WMS.$('#tbsub').textContent = sub || '';
      WMS.$('#tbback').hidden = !showBack; document.title = (title ? title + ' · ' : '') + WMS.config.APP_SHORT;
    },

    openBell(anchor) {
      WMS.notifications.unread = 0; WMS.$('#belldot').hidden = true;
      const list = WMS.notifications.list, ico = { success: 'circle-check', error: 'circle-alert', info: 'info', warning: 'triangle-alert' };
      const box = el('<div><header>Notifications<button type="button">Clear</button></header><div class="notif-list"></div></div>');
      const body = box.querySelector('.notif-list');
      body.innerHTML = list.length ? list.map((n) => '<div class="notif-item"><span class="ni-ic ni-' + n.type + '">' + icon(ico[n.type]) + '</span><div><b>' + esc(n.title) + '</b><span>' + esc(n.text || '') + '</span></div><time>' + WMS.fmt.ago(n.at) + '</time></div>').join('') : '<div class="state-box" style="padding:30px">' + icon('bell') + 'You are all caught up</div>';
      box.querySelector('button').onclick = () => { list.length = 0; WMS.ui.closeMenu(); };
      WMS.ui.menu(anchor, box, 'notif-panel');
    },

    openUserMenu(anchor) {
      const me = WMS.auth.me, snd = WMS.sound.enabled();
      const m = el('<div><div class="mhead"><b>' + esc(me.full_name) + '</b><span>' + esc(me.user_id) + ' · ' + esc(me.role) + '</span></div><hr>' +
        '<button class="mi" data-a="pw">' + icon('key-round') + 'Change password</button>' +
        '<button class="mi" data-a="snd">' + icon(snd ? 'volume-2' : 'volume-x') + 'Sounds: ' + (snd ? 'On' : 'Off') + '</button>' +
        '<button class="mi" data-a="theme">' + icon('moon') + 'Dark / light mode</button><hr>' +
        '<button class="mi danger" data-a="out">' + icon('log-out') + 'Sign out</button></div>');
      m.addEventListener('click', async (e) => {
        const a = e.target.closest('[data-a]'); if (!a) return; WMS.ui.closeMenu();
        if (a.dataset.a === 'pw') WMS.loginUI.openChangePasswordModal();
        else if (a.dataset.a === 'snd') { WMS.sound.setEnabled(!snd); if (!snd) WMS.sound.play('notify'); WMS.notify.info('Sounds ' + (!snd ? 'on' : 'off'), '', { sound: false }); }
        else if (a.dataset.a === 'theme') WMS.ui.toggleTheme();
        else if (a.dataset.a === 'out') WMS.auth.logout('You have been signed out.');
      });
      WMS.ui.menu(anchor, m);
    },

    destroy() { built = false; const r = document.getElementById('app-root'); r.hidden = true; r.innerHTML = ''; document.body.classList.remove('nav-open'); }
  });
})();
