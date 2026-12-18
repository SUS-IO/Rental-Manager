/* =====================================================================
   core/sound.js  |  Notification sounds generated in the browser (no audio files needed)
   WMS.sound.play('success' | 'error' | 'notify' | 'welcome' | 'click')
   ===================================================================== */
(function () {
  const WMS = window.WMS;
  let ctx = null;
  const PATTERNS = {
    success: [[784, 0, .09, 'sine'], [1175, .09, .18, 'sine']],
    error:   [[330, 0, .14, 'triangle'], [247, .15, .26, 'triangle']],
    notify:  [[988, 0, .1, 'sine'], [1319, .12, .2, 'sine']],
    welcome: [[523, 0, .12, 'sine'], [659, .12, .12, 'sine'], [784, .24, .12, 'sine'], [1047, .36, .34, 'sine']],
    click:   [[660, 0, .04, 'sine']]
  };
  function getCtx() {
    if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  // Browsers only allow sound after the first tap/click: unlock once.
  const unlock = () => { getCtx(); document.removeEventListener('pointerdown', unlock); document.removeEventListener('keydown', unlock); };
  document.addEventListener('pointerdown', unlock); document.addEventListener('keydown', unlock);

  WMS.sound = {
    enabled() { return WMS.store.get('wms.sound', true) !== false && WMS.state.settings.sound_enabled !== false; },
    setEnabled(v) { WMS.store.set('wms.sound', !!v); },
    play(name) {
      if (!this.enabled()) return;
      const c = getCtx(); if (!c || c.state !== 'running') return;
      const now = c.currentTime;
      (PATTERNS[name] || PATTERNS.notify).forEach(([f, t, d, type]) => {
        const o = c.createOscillator(), g = c.createGain();
        o.type = type; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, now + t);
        g.gain.exponentialRampToValueAtTime(0.16, now + t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + t + d + 0.08);
        o.connect(g); g.connect(c.destination); o.start(now + t); o.stop(now + t + d + 0.1);
      });
    }
  };
})();
