/* =====================================================================
   core/island.js  |  "Dynamic island" bar + notification log (bell)
     WMS.island.show({ title, text, type, emoji, duration, progress }) -> handle {update, close}
     WMS.notify.success(title, text) / .error / .info / .warning   (island + sound + bell list)
   ===================================================================== */
(function () {
  const WMS = window.WMS;
  const { esc, icon, el } = WMS;
  const ICON = { success: 'circle-check', error: 'circle-alert', info: 'info', warning: 'triangle-alert' };
  let current = null;

  const island = (WMS.island = {
    show(o) {
      const host = document.getElementById('island'); if (!host) return { update() {}, close() {} };
      if (current) current.close(true);
      const type = o.type || 'info';
      const node = el('<div class="isl ' + type + (o.greet ? ' greet' : '') + '" role="status" aria-live="polite"></div>');
      const render = (d) => {
        node.innerHTML =
          (d.emoji ? '<span class="isl-emoji">' + d.emoji + '</span>' : '<span class="isl-ic">' + icon(ICON[type] || 'info') + '</span>') +
          '<div class="isl-t"><b>' + esc(d.title || '') + '</b>' + (d.text ? '<span>' + esc(d.text) + '</span>' : '') +
          (d.progress != null ? '<div class="isl-bar"><i style="width:' + Math.round(d.progress * 100) + '%"></i></div>' : '') + '</div>';
      };
      let data = Object.assign({}, o); render(data); host.appendChild(node);
      requestAnimationFrame(() => requestAnimationFrame(() => node.classList.add('show')));
      let timer = null;
      const handle = {
        update(patch) {
          Object.assign(data, patch); if (patch.type) { node.className = 'isl show ' + patch.type; }
          const bar = node.querySelector('.isl-bar i');
          if (bar && patch.progress != null && !patch.title && !patch.text) bar.style.width = Math.round(patch.progress * 100) + '%'; else render(data);
          if (patch.duration != null) arm(patch.duration);
        },
        close(instant) {
          clearTimeout(timer); if (current === handle) current = null;
          if (instant) return node.remove();
          node.classList.remove('show'); setTimeout(() => node.remove(), 450);
        }
      };
      const arm = (ms) => { clearTimeout(timer); if (ms > 0) timer = setTimeout(() => handle.close(), ms); };
      arm(o.duration == null ? (type === 'error' ? 6000 : 3600) : o.duration);
      node.addEventListener('click', () => handle.close());
      current = handle; return handle;
    },
    greet(name) {
      const d = new Date();
      island.show({
        greet: true, emoji: '👋', type: 'info', duration: 4800,
        title: WMS.greeting() + ', ' + name,
        text: d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) + ' · welcome back'
      });
    }
  });

  /* ---- notification log ---- */
  const log = [];
  WMS.notifications = { list: log, unread: 0 };
  function push(type, title, text, opts) {
    opts = opts || {};
    log.unshift({ type, title, text, at: Date.now() }); if (log.length > 40) log.pop();
    WMS.notifications.unread++; WMS.emit('notif');
    if (opts.island !== false) island.show({ type, title, text, duration: opts.duration });
    if (opts.sound !== false) WMS.sound.play(type === 'error' ? 'error' : type === 'success' ? 'success' : 'notify');
  }
  WMS.notify = {
    success: (t, x, o) => push('success', t, x, o),
    error: (t, x, o) => push('error', t, x, o),
    info: (t, x, o) => push('info', t, x, o),
    warning: (t, x, o) => push('warning', t, x, o)
  };
})();
