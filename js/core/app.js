/* =====================================================================
   core/app.js  |  Global namespace, tiny helpers, module registry
   ===================================================================== */
(function () {
  const WMS = (window.WMS = window.WMS || {});
  WMS.config = window.WMS_CONFIG || {};
  WMS.state = { user: null, settings: {} };

  /* ---- event bus ---- */
  const bus = {};
  WMS.on = (ev, fn) => ((bus[ev] = bus[ev] || []).push(fn), () => WMS.off(ev, fn));
  WMS.off = (ev, fn) => { bus[ev] = (bus[ev] || []).filter((f) => f !== fn); };
  WMS.emit = (ev, data) => (bus[ev] || []).slice().forEach((f) => { try { f(data); } catch (e) { console.error(e); } });

  /* ---- DOM helpers ---- */
  WMS.$ = (s, r) => (r || document).querySelector(s);
  WMS.$$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  WMS.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  WMS.icon = (name, cls) =>
    '<svg class="ic ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    ((window.WMS_ICONS || {})[name] || '') + '</svg>';
  WMS.el = (html) => { const t = document.createElement('template'); t.innerHTML = String(html).trim(); return t.content.firstElementChild; };

  /* ---- misc helpers ---- */
  WMS.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms || 300); }; };
  WMS.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  WMS.uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));
  WMS.genPassword = (len) => {
    const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const a = new Uint32Array(len || 8); crypto.getRandomValues(a);
    return Array.from(a, (n) => chars[n % chars.length]).join('') + (Math.floor(Math.random() * 90) + 10);
  };
  WMS.store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  };

  /* ---- formatting ---- */
  const pad = (n) => String(n).padStart(2, '0');
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  WMS.fmt = {
    date(v) {
      if (!v) return '—';
      const d = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v + 'T00:00:00') : new Date(v);
      return isNaN(d) ? '—' : pad(d.getDate()) + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear();
    },
    datetime(v) {
      if (!v) return '—';
      const d = new Date(v); if (isNaN(d)) return '—';
      let h = d.getHours(); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
      return pad(d.getDate()) + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear() + ', ' + pad(h) + ':' + pad(d.getMinutes()) + ' ' + ap;
    },
    ago(v) {
      if (!v) return 'never';
      const s = Math.round((Date.now() - new Date(v)) / 1000);
      if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago';
      if (s < 86400) return Math.floor(s / 3600) + ' h ago'; return Math.floor(s / 86400) + ' d ago';
    },
    bytes(n) { n = Number(n) || 0; return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; },
    num(n) { return n == null || n === '' ? '—' : Number(n).toLocaleString('en-IN'); },
    money(n) { return n == null || n === '' ? '—' : '₹' + Number(n).toLocaleString('en-IN'); }
  };
  WMS.greeting = () => {
    const h = new Date().getHours();
    return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 21 ? 'Good evening' : 'Good night';
  };

  /* ---- module registry (each file in js/modules/ registers itself) ---- */
  WMS.modules = {
    list: [],
    groupOrder: ['Overview', 'Masters', 'Admin'],
    register(m) { this.list.push(Object.assign({ order: 100, group: 'Masters', adminOnly: false }, m)); },
    get(id) { return this.list.find((m) => m.id === id); },
    visible() {
      return this.list
        .filter((m) => !m.adminOnly || WMS.auth.isAdmin())
        .filter((m) => WMS.auth.can(m.id, 'view'))
        .sort((a, b) => a.order - b.order);
    }
  };
})();
