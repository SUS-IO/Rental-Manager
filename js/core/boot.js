/* =====================================================================
   core/boot.js  |  Start-up sequence (loaded LAST)
   ===================================================================== */
(function () {
  const WMS = window.WMS;

  function removeBoot() { const b = document.getElementById('boot'); if (b) b.remove(); }
  function fatal(msg) {
    removeBoot();
    document.body.insertAdjacentHTML('beforeend', '<div class="auth-screen"><div class="auth-card"><h1>Cannot start</h1><p class="sub" style="margin-bottom:0">' + WMS.esc(msg) + '</p></div></div>');
  }

  async function enterApp() {
    WMS.loginUI.hide();
    await Promise.all([WMS.settings.load(), WMS.options.load()]);
    WMS.shell.build(); WMS.router.start(); WMS.auth.startWatch();
    WMS.island.greet(WMS.auth.me.full_name.split(' ')[0]); WMS.sound.play('welcome');
  }

  async function onAuthed(state) {
    if (state === 'change') { WMS.loginUI.showChangePassword(); return; }
    await enterApp();
  }

  WMS.on('authed', (s) => onAuthed(s).catch((e) => { console.error(e); WMS.notify.error('Could not start', e.message); }));
  WMS.on('signedout', (reason) => {
    WMS.router.stop(); WMS.shell.destroy(); WMS.loginUI.showLogin(reason || '');
  });

  async function start() {
    WMS.ui.applyTheme();
    try { WMS.api.init(); } catch (e) { return fatal(e.message); }
    WMS.hookAuthEvents();
    let state = 'login';
    try { state = await WMS.auth.restore(); } catch (e) { console.warn(e); }
    removeBoot();
    if (state === 'login') WMS.loginUI.showLogin(''); else onAuthed(state).catch((e) => fatal(e.message));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
