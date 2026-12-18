/* =====================================================================
   core/ui.js  |  Modal / drawer, confirm, popover menu, busy buttons, theme
   ===================================================================== */
(function () {
  const WMS = window.WMS;
  const { esc, icon, el } = WMS;
  const ui = (WMS.ui = {});

  /* ---- theme ---- */
  ui.applyTheme = (t) => {
    const theme = t || WMS.store.get('wms.theme', null) || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', theme);
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = theme === 'dark' ? '#0d121a' : '#f1f4f9';
    return theme;
  };
  ui.toggleTheme = () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    WMS.store.set('wms.theme', next); ui.applyTheme(next); WMS.emit('theme', next);
  };

  /* ---- busy button ---- */
  ui.busy = async (btn, fn) => {
    if (btn) btn.classList.add('busy');
    try { return await fn(); } finally { if (btn) btn.classList.remove('busy'); }
  };

  /* ---- modal / drawer ----
     WMS.ui.modal({ title, body: Element|html, footer:[{label, cls, onClick(ctl)}], size:'sm|lg|xl', drawer:true, headerExtra: Element }) */
  let escStack = [];
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && escStack.length) { const top = escStack[escStack.length - 1]; if (top.closeOnEsc) top.close(); }
  });
  ui.modal = (o) => {
    const ov = el('<div class="ov' + (o.drawer ? ' drawer' : '') + '"><div class="modal ' + (o.size || '') + '" role="dialog" aria-modal="true"><header><h2></h2></header><div class="mbody"></div></div></div>');
    const modal = ov.firstElementChild, head = modal.querySelector('header'), h2 = head.querySelector('h2'), body = modal.querySelector('.mbody');
    h2.textContent = o.title || '';
    if (o.headerExtra) head.insertBefore(o.headerExtra, h2.nextSibling);
    const x = el('<button class="icon-btn" aria-label="Close" type="button">' + icon('x') + '</button>'); head.appendChild(x);
    if (typeof o.body === 'string') body.innerHTML = o.body; else if (o.body) body.appendChild(o.body);
    const ctl = { el: ov, modal, body, head };
    let closed = false;
    ctl.close = (result) => {
      if (closed) return; closed = true;
      escStack = escStack.filter((s) => s !== ctl); ov.remove();
      if (o.onClose) o.onClose(result);
    };
    ctl.setTitle = (t) => { h2.textContent = t; };
    ctl.closeOnEsc = o.closeOnEsc !== false;
    x.onclick = () => ctl.close();
    ov.addEventListener('mousedown', (e) => { if (e.target === ov && o.backdropClose !== false) ctl.close(); });
    if (o.footer && o.footer.length) {
      const f = el('<footer></footer>'); ctl.footer = f;
      o.footer.forEach((b) => {
        const btn = el('<button type="button" class="btn ' + (b.cls || '') + '">' + (b.icon ? icon(b.icon) : '') + esc(b.label) + '</button>');
        btn.onclick = async () => {
          if (!b.onClick) return ctl.close();
          btn.classList.add('busy');
          try { const r = await b.onClick(ctl, btn); if (r !== false && b.close !== false) ctl.close(r); } finally { btn.classList.remove('busy'); }
        };
        if (b.id) btn.dataset.id = b.id; f.appendChild(btn);
      });
      modal.appendChild(f);
    }
    document.getElementById('overlay-root').appendChild(ov);
    escStack.push(ctl);
    const first = body.querySelector('input:not([type=hidden]):not([type=file]),select,textarea'); if (first && !o.noFocus && !matchMedia('(pointer:coarse)').matches) setTimeout(() => first.focus(), 60);
    return ctl;
  };

  ui.confirm = (o) => new Promise((resolve) => {
    let answered = false;
    ui.modal({
      title: o.title || 'Are you sure?', size: 'sm',
      body: '<p style="line-height:1.6">' + (o.html || esc(o.message || '')) + '</p>',
      footer: [
        { label: o.cancelText || 'Cancel', onClick: () => { answered = true; resolve(false); } },
        { label: o.confirmText || 'Confirm', cls: o.danger ? 'danger' : 'primary', onClick: () => { answered = true; resolve(true); } }
      ],
      onClose: () => { if (!answered) resolve(false); }
    });
  });

  /* small prompt: returns string or null */
  ui.prompt = (o) => new Promise((resolve) => {
    const input = el('<input class="inp" type="text" placeholder="' + esc(o.placeholder || '') + '" value="' + esc(o.value || '') + '">');
    const wrap = el('<div class="field"><label>' + esc(o.label || '') + '</label></div>'); wrap.appendChild(input);
    let done = false;
    const m = ui.modal({
      title: o.title, size: 'sm', body: wrap,
      footer: [
        { label: 'Cancel', onClick: () => { done = true; resolve(null); } },
        { label: o.okText || 'Save', cls: 'primary', onClick: () => { const v = input.value.trim(); if (!v) { input.focus(); return false; } done = true; resolve(v); } }
      ],
      onClose: () => { if (!done) resolve(null); }
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') m.footer.lastElementChild.click(); });
  });

  /* ---- popover menu ---- */
  let openMenu = null;
  ui.closeMenu = () => { if (openMenu) { openMenu.remove(); openMenu = null; } };
  document.addEventListener('mousedown', (e) => { if (openMenu && !openMenu.contains(e.target) && !e.target.closest('[data-menu-anchor]')) ui.closeMenu(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') ui.closeMenu(); });
  window.addEventListener('resize', () => ui.closeMenu());
  ui.menu = (anchor, content, cls) => {
    ui.closeMenu();
    const m = el('<div class="menu ' + (cls || '') + '"></div>');
    if (typeof content === 'string') m.innerHTML = content; else m.appendChild(content);
    document.body.appendChild(m); openMenu = m;
    const r = anchor.getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight;
    let left = Math.min(Math.max(8, r.right - mw), innerWidth - mw - 8), top = r.bottom + 8;
    if (top + mh > innerHeight - 8) top = Math.max(8, r.top - mh - 8);
    m.style.left = left + 'px'; m.style.top = top + 'px';
    return m;
  };

  /* ---- misc ---- */
  ui.badge = (text, kind) => '<span class="badge b-' + (kind || 'info') + '">' + esc(text) + '</span>';
  ui.copy = async (text) => {
    try { await navigator.clipboard.writeText(text); } catch (e) {
      const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
    }
    WMS.notify.success('Copied', 'Copied to clipboard');
  };
  ui.download = (filename, blob) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };

  /* ---- page header + buttons (used by every module) ---- */
  ui.btn = (label, iconName, cls, onClick) => {
    const b = el('<button type="button" class="btn ' + (cls || '') + '">' + (iconName ? icon(iconName) : '') + esc(label) + '</button>');
    if (onClick) b.onclick = () => ui.busy(b, () => onClick(b)); return b;
  };
  ui.pageHead = (title, sub, actions) => {
    const h = el('<div class="page-head"><div><h1>' + esc(title) + '</h1>' + (sub ? '<div class="sub">' + esc(sub) + '</div>' : '') + '</div><div class="actions"></div></div>');
    (actions || []).forEach((a) => a && h.querySelector('.actions').appendChild(a)); return h;
  };
})();
