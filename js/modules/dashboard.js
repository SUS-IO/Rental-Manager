/* modules/dashboard.js | Home screen: greeting, counts, insurance alerts, quick actions */
(function () {
  const WMS = window.WMS; const { esc, icon, el } = WMS;
  WMS.modules.register({
    id: 'dashboard', title: 'Dashboard', subtitle: 'All branches', icon: 'layout-dashboard', group: 'Overview', order: 0, mobileNav: true,
    render(root) {
      const me = WMS.auth.me, d = new Date();
      root.appendChild(el('<div class="hero"><h1>' + WMS.greeting() + ', ' + esc(me.full_name) + ' 👋</h1><p>' + d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ' · here is your work at a glance.</p><div class="chips"><span class="chip">' + esc(me.role) + '</span><span class="chip">' + esc(WMS.settings.get('company_name')) + '</span></div></div>'));
      const stats = el('<div class="stats"></div>'); root.appendChild(stats);
      const defs = [['Vehicles', 'bike', 'vehicles', 'vehicles', (q) => q], ['Customers', 'users', 'customers', 'customers', (q) => q], ['Helmets', 'hard-hat', 'helmets', 'helmets', (q) => q]];
      if (WMS.auth.isAdmin()) defs.push(['Active users', 'user-cog', 'app_users', 'admin-employees', (q) => q.eq('is_active', true)]);
      defs.forEach(([label, ic, table, route, f]) => {
        const c = el('<div class="card stat" tabindex="0"><span class="si">' + icon(ic) + '</span><b>–</b><span>' + label + '</span></div>');
        c.onclick = () => WMS.router.go(route); stats.appendChild(c);
        f(WMS.sb.from(table).select('id', { count: 'exact', head: true })).then(({ count }) => { c.querySelector('b').textContent = count == null ? '–' : count.toLocaleString('en-IN'); });
      });
      const grid = el('<div class="grid-2"></div>'); root.appendChild(grid);
      const ins = el('<div class="card pad"><h3 style="margin-bottom:12px">' + icon('shield-check') + ' Insurance attention</h3><div id="insb" class="muted">Loading…</div></div>'); grid.appendChild(ins);
      const lim = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
      WMS.sb.from('vehicles').select('id,vehicle_number,model,insurance_end_date').lte('insurance_end_date', lim).order('insurance_end_date').limit(8).then(({ data }) => {
        const b = ins.querySelector('#insb');
        if (!data || !data.length) { b.innerHTML = 'All insurance is valid for the next 30 days. ✅'; return; }
        b.className = ''; b.innerHTML = data.map((v) => { const days = Math.round((new Date(v.insurance_end_date + 'T00:00:00') - new Date().setHours(0, 0, 0, 0)) / 864e5); return '<div class="row" style="padding:8px 0;border-bottom:1px solid var(--border)"><div><b>' + esc(v.vehicle_number) + '</b><div class="muted" style="font-size:12px">' + esc(v.model || '') + '</div></div><span class="spacer"></span>' + WMS.ui.badge(days < 0 ? 'Expired ' + (-days) + ' d ago' : 'Ends in ' + days + ' d', days < 0 ? 'danger' : 'warning') + '</div>'; }).join('');
      });
      const q = el('<div class="card pad"><h3 style="margin-bottom:12px">' + icon('list-checks') + ' Quick actions</h3><div class="quick"></div></div>'); grid.appendChild(q);
      const qa = q.querySelector('.quick');
      [['Add vehicle', 'bike', 'vehicles/new'], ['Add customer', 'user-plus', 'customers/new'], ['Import vehicles', 'file-spreadsheet', 'vehicles/import']].forEach(([l, i, r]) => { const b = WMS.ui.btn(l, i, '', () => WMS.router.go(r)); qa.appendChild(b); });
    }
  });
})();
