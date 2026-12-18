/* =====================================================================
   core/table.js  |  Standard data table used by every module
   ---------------------------------------------------------------------
   Every table automatically gets: latest-first sorting, click-to-sort headers, search,
   50 rows per page (choose up to 500), Previous / Next, Excel export of ALL matching rows,
   and a record viewer with Previous / Next record buttons.

   const t = WMS.table.create({
     root: element, table: 'vehicles',
     columns: [{ key:'vehicle_number', label:'Vehicle', sort:true, primary:true, render:(r)=>html, exportValue:(r)=>text }],
     searchCols: ['vehicle_number','model'],
     defaultSort: { col:'created_at', asc:false },
     tabs:    [{ key:'all', label:'All' }, { key:'active', label:'Active', apply:(q)=>q.eq('is_active', true) }],
     filters: [{ key:'brand', label:'All brands', options:()=>[..], apply:(q,val)=>q.eq('brand',val) }],
     view:    { title:(r)=>'..', render:(r)=>Element|html, actions:(r)=>[{label,icon,cls,onClick(r,t)}] },
     exportName: 'vehicles'
   });
   t.reload();  t.refreshCounts();
   ===================================================================== */
(function () {
  const WMS = window.WMS;
  const { esc, icon, el } = WMS;
  const SIZES = [50, 100, 200, 300, 400, 500];

  WMS.table = {
    create(cfg) {
      const sb = () => WMS.sb;
      const S = {
        page: 1, size: Math.min(500, Math.max(50, WMS.store.get('wms.pagesize', 50))),
        sort: Object.assign({ col: 'created_at', asc: false }, cfg.defaultSort || {}),
        search: '', tab: cfg.tabs && cfg.tabs.length ? cfg.tabs[0].key : null, filters: {}, rows: [], total: 0, token: 0, loading: false
      };
      const root = cfg.root; root.innerHTML = '';
      const card = el('<div class="card tabs-card"></div>'); root.appendChild(card);

      /* ----- tabs ----- */
      let tabsEl = null;
      if (cfg.tabs && cfg.tabs.length > 1) {
        tabsEl = el('<div class="tabs" role="tablist"></div>');
        cfg.tabs.forEach((t) => {
          const b = el('<button class="tab' + (t.key === S.tab ? ' on' : '') + '" role="tab" data-k="' + t.key + '">' + esc(t.label) + ' <span class="cnt">–</span></button>');
          b.onclick = () => { S.tab = t.key; S.page = 1; Array.from(tabsEl.children).forEach((c) => c.classList.toggle('on', c === b)); load(); };
          tabsEl.appendChild(b);
        });
        card.appendChild(tabsEl);
      }

      /* ----- toolbar ----- */
      const tb = el('<div class="toolbar"><div class="inp-icon search">' + icon('search') + '<input class="inp" type="search" placeholder="' + esc(cfg.searchPlaceholder || 'Search…') + '" aria-label="Search"></div></div>');
      const searchInp = tb.querySelector('input');
      searchInp.addEventListener('input', WMS.debounce(() => { S.search = searchInp.value.trim(); S.page = 1; load(); }, 350));
      (cfg.filters || []).forEach((f) => {
        const sel = el('<select class="sel" aria-label="' + esc(f.label) + '"></select>');
        const fill = () => { const opts = typeof f.options === 'function' ? f.options() : f.options || []; sel.innerHTML = '<option value="">' + esc(f.label) + '</option>' + opts.map((o) => '<option>' + esc(o) + '</option>').join(''); sel.value = S.filters[f.key] || ''; };
        fill(); sel.onchange = () => { S.filters[f.key] = sel.value; S.page = 1; load(); };
        WMS.on('options', fill); tb.appendChild(sel);
      });
      const btnExport = el('<button class="btn" type="button">' + icon('download') + 'Export</button>');
      btnExport.onclick = () => WMS.ui.busy(btnExport, exportAll);
      (cfg.toolbar || []).forEach((n) => tb.appendChild(n));
      tb.appendChild(btnExport);
      card.appendChild(tb);

      /* ----- table + pager ----- */
      const wrap = el('<div class="tbl-wrap"></div>'); card.appendChild(wrap);
      const pager = el('<div class="pager"><div class="pp">Rows per page <select class="sel" aria-label="Rows per page">' + SIZES.map((n) => '<option' + (n === S.size ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></div><div class="info"></div><div class="btns"><button class="btn sm" data-a="prev">' + icon('chevron-left') + 'Previous</button><span class="pg"></span><button class="btn sm" data-a="next">Next' + icon('chevron-right') + '</button></div></div>');
      card.appendChild(pager);
      const sizeSel = pager.querySelector('select'), info = pager.querySelector('.info'), pg = pager.querySelector('.pg');
      const bPrev = pager.querySelector('[data-a=prev]'), bNext = pager.querySelector('[data-a=next]');
      sizeSel.onchange = () => { S.size = +sizeSel.value; WMS.store.set('wms.pagesize', S.size); S.page = 1; load(); };
      bPrev.onclick = () => { if (S.page > 1) { S.page--; load(); } };
      bNext.onclick = () => { if (S.page < pages()) { S.page++; load(); } };
      const pages = () => Math.max(1, Math.ceil(S.total / S.size));

      /* ----- query ----- */
      const cleanSearch = (s) => s.replace(/[,()*%\\]/g, ' ').trim();
      function filtered(q, withSearch) {
        if (cfg.baseFilter) q = cfg.baseFilter(q) || q;
        const tab = (cfg.tabs || []).find((t) => t.key === S.tab); if (tab && tab.apply) q = tab.apply(q) || q;
        (cfg.filters || []).forEach((f) => { const v = S.filters[f.key]; if (v) q = f.apply(q, v) || q; });
        if (withSearch && S.search && cfg.searchCols && cfg.searchCols.length) { const s = cleanSearch(S.search); if (s) q = q.or(cfg.searchCols.map((c) => c + '.ilike.%' + s + '%').join(',')); }
        return q;
      }
      const sortCol = (c) => (typeof c.sort === 'string' ? c.sort : c.key);

      async function load() {
        const my = ++S.token; S.loading = true; drawLoading();
        try {
          const from = (S.page - 1) * S.size;
          let q = sb().from(cfg.table).select(cfg.select || '*', { count: 'exact' });
          q = filtered(q, true).order(S.sort.col, { ascending: S.sort.asc, nullsFirst: false }).order('id', { ascending: false }).range(from, from + S.size - 1);
          const { data, error, count } = await q;
          if (my !== S.token) return;
          if (error) throw error;
          S.total = count || 0;
          if (!data.length && S.total > 0 && S.page > 1) { S.page = pages(); return load(); }
          S.rows = data; S.loading = false; draw();
        } catch (e) { if (my !== S.token) return; S.loading = false; drawError(WMS.api.friendly(e)); }
      }

      async function refreshCounts() {
        if (!tabsEl) return;
        for (const t of cfg.tabs) {
          try {
            let q = sb().from(cfg.table).select('id', { count: 'exact', head: true });
            if (cfg.baseFilter) q = cfg.baseFilter(q) || q; if (t.apply) q = t.apply(q) || q;
            const { count } = await q; const b = tabsEl.querySelector('[data-k="' + t.key + '"] .cnt'); if (b) b.textContent = count == null ? '–' : count.toLocaleString('en-IN');
          } catch (e) { /* ignore */ }
        }
      }

      /* ----- drawing ----- */
      function head() {
        return '<thead><tr>' + cfg.columns.map((c) => {
          const sortable = c.sort !== false, active = sortable && S.sort.col === sortCol(c);
          return '<th class="' + (sortable ? 'sortable ' : '') + (active ? 'sorted ' : '') + (c.align === 'right' ? 'num' : '') + '" data-k="' + esc(sortCol(c)) + '" ' + (sortable ? 'tabindex="0"' : '') + '>' + esc(c.label) + (sortable ? icon(active ? (S.sort.asc ? 'arrow-up' : 'arrow-down') : 'chevrons-up-down') : '') + '</th>';
        }).join('') + '</tr></thead>';
      }
      function bindHead() {
        wrap.querySelectorAll('th.sortable').forEach((th) => {
          const go = () => { const k = th.dataset.k; if (S.sort.col === k) S.sort.asc = !S.sort.asc; else { S.sort.col = k; S.sort.asc = true; } S.page = 1; load(); };
          th.onclick = go; th.onkeydown = (e) => { if (e.key === 'Enter') go(); };
        });
      }
      function drawLoading() {
        if (!S.rows.length) {
          wrap.innerHTML = '<table class="tbl">' + head() + '<tbody>' + Array.from({ length: 6 }, () => '<tr>' + cfg.columns.map(() => '<td><div class="skel" style="width:' + (50 + Math.random() * 40) + '%"></div></td>').join('') + '</tr>').join('') + '</tbody></table>'; bindHead();
        } else wrap.style.opacity = .55;
      }
      function drawError(msg) {
        wrap.style.opacity = 1; wrap.innerHTML = '<div class="state-box">' + icon('circle-alert') + '<b style="color:var(--text)">Could not load data</b><p style="margin:6px 0 14px">' + esc(msg) + '</p><button class="btn" data-r>' + icon('refresh-cw') + 'Try again</button></div>';
        wrap.querySelector('[data-r]').onclick = load; info.textContent = '';
      }
      function draw() {
        wrap.style.opacity = 1;
        if (!S.rows.length) {
          wrap.innerHTML = '<div class="state-box">' + icon('inbox') + '<b style="color:var(--text)">' + (S.search || Object.values(S.filters).some(Boolean) ? 'No matching records' : (cfg.emptyText || 'Nothing here yet')) + '</b><p style="margin-top:4px">' + (S.search ? 'Try a different search.' : (cfg.emptyHint || '')) + '</p></div>';
        } else {
          wrap.innerHTML = '<table class="tbl">' + head() + '<tbody>' + S.rows.map((r, i) =>
            '<tr data-i="' + i + '" tabindex="0">' + cfg.columns.map((c) => '<td data-label="' + esc(c.label) + '"' + (c.primary ? ' data-primary' : '') + ' class="' + (c.align === 'right' ? 'num ' : '') + (c.hideMobile ? 'hide-m' : '') + '">' + (c.render ? c.render(r) : esc(r[c.key] == null ? '—' : r[c.key])) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
          bindHead();
          wrap.querySelectorAll('tbody tr').forEach((tr) => { const open = () => openAt(+tr.dataset.i); tr.onclick = open; tr.onkeydown = (e) => { if (e.key === 'Enter') open(); }; });
        }
        const from = S.total ? (S.page - 1) * S.size + 1 : 0, to = Math.min(S.total, S.page * S.size);
        info.textContent = S.total ? 'Showing ' + from.toLocaleString('en-IN') + '–' + to.toLocaleString('en-IN') + ' of ' + S.total.toLocaleString('en-IN') : '0 records';
        pg.textContent = S.page + ' / ' + pages(); bPrev.disabled = S.page <= 1; bNext.disabled = S.page >= pages();
      }

      /* ----- export (all matching rows, not just this page) ----- */
      async function exportAll() {
        const h = WMS.island.show({ title: 'Preparing Excel…', text: 'Fetching records', type: 'info', duration: 0, progress: 0.05 });
        try {
          const all = [], step = 1000; let from = 0, total = S.total || 1;
          for (;;) {
            let q = sb().from(cfg.table).select(cfg.select || '*');
            q = filtered(q, true).order(S.sort.col, { ascending: S.sort.asc, nullsFirst: false }).order('id', { ascending: false }).range(from, from + step - 1);
            const { data, error } = await q; if (error) throw error;
            all.push(...data); h.update({ progress: Math.min(0.95, all.length / total) });
            if (data.length < step) break; from += step;
          }
          const cols = cfg.exportColumns || cfg.columns.filter((c) => c.export !== false).map((c) => ({ header: c.label, value: c.exportValue || ((r) => r[c.key]) }));
          WMS.excel.exportRows(cfg.exportName || cfg.table, cols.map((c) => c.header), all.map((r) => cols.map((c) => { const v = c.value(r); return Array.isArray(v) ? v.join(', ') : v == null ? '' : v; })));
          h.close(); WMS.notify.success('Excel ready', all.length + ' record(s) exported');
        } catch (e) { h.close(); WMS.notify.error('Export failed', WMS.api.friendly(e)); }
      }

      /* ----- record viewer with previous / next ----- */
      async function openAt(i) {
        if (!cfg.view && !cfg.onOpen) return;
        if (!cfg.view) return cfg.onOpen(S.rows[i], ctl);
        let idx = i, m = null;
        const navPrev = el('<button class="icon-btn" aria-label="Previous record" title="Previous (←)">' + icon('chevron-left') + '</button>');
        const navNext = el('<button class="icon-btn" aria-label="Next record" title="Next (→)">' + icon('chevron-right') + '</button>');
        const counter = el('<span></span>');
        const nav = el('<div class="navbtns"></div>'); nav.append(navPrev, counter, navNext);
        const keyH = (e) => { if (!m || /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '')) return; if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1); };

        async function go(d) {
          const n = idx + d;
          if (n >= 0 && n < S.rows.length) { idx = n; return paint(); }
          if (d > 0 && S.page < pages()) { S.page++; await load(); idx = 0; return paint(); }
          if (d < 0 && S.page > 1) { S.page--; await load(); idx = S.rows.length - 1; return paint(); }
        }
        function paint() {
          const r = S.rows[idx]; if (!r) return m && m.close();
          m.setTitle(cfg.view.title(r));
          const pos = (S.page - 1) * S.size + idx + 1; counter.textContent = pos.toLocaleString('en-IN') + ' / ' + S.total.toLocaleString('en-IN');
          navPrev.disabled = pos <= 1; navNext.disabled = pos >= S.total;
          m.body.innerHTML = ''; const c = cfg.view.render(r, ctl); if (typeof c === 'string') m.body.innerHTML = c; else if (c) m.body.appendChild(c);
          m.body.scrollTop = 0;
          const old = m.modal.querySelector('footer'); if (old) old.remove();
          const acts = cfg.view.actions ? cfg.view.actions(r, ctl) : [];
          if (acts.length) {
            const f = el('<footer></footer>');
            acts.forEach((a) => { const b = el('<button type="button" class="btn ' + (a.cls || '') + '">' + (a.icon ? icon(a.icon) : '') + esc(a.label) + '</button>'); b.onclick = async () => { b.classList.add('busy'); try { const res = await a.onClick(r, ctl, m); if (res === 'close') m.close(); } finally { b.classList.remove('busy'); } }; f.appendChild(b); });
            m.modal.appendChild(f);
          }
        }
        navPrev.onclick = () => go(-1); navNext.onclick = () => go(1);
        m = WMS.ui.modal({ title: '', drawer: true, size: 'lg', body: '', headerExtra: nav, onClose: () => document.removeEventListener('keydown', keyH) });
        document.addEventListener('keydown', keyH); paint();
      }

      const ctl = { reload: () => { load(); refreshCounts(); }, refreshCounts, get rows() { return S.rows; }, state: S, openAt };
      load(); refreshCounts(); return ctl;
    }
  };
})();
