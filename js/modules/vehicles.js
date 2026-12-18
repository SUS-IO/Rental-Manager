/* modules/vehicles.js | Vehicle master (table, add/edit, view, Excel import/export) */
(function () {
  const WMS = window.WMS; const { esc, icon, el } = WMS;
  WMS.options.registerGroup('vehicle_brand', 'Vehicle brand');
  WMS.options.registerGroup('vehicle_type', 'Vehicle type');
  WMS.options.registerGroup('vehicle_color', 'Vehicle colour');
  WMS.options.registerGroup('eligible_trip', 'Eligible trip');
  WMS.options.registerGroup('vehicle_status', 'Vehicle status');

  const N = (key, header, extra) => Object.assign({ key, header, type: 'number' }, extra || {});
  const RATES = [['extra_km', 'Extra KM'], ['1_6', '1 to 6 days'], ['7_13', '7 to 13 days'], ['14_20', '14 to 20 days'], ['21_27', '21 to 27 days'], ['28_plus', '28 days or more']];
  const rateCols = (p, label) => RATES.map(([k, h]) => N(p + '_' + k, label + ' trip — ' + h, { aliases: [label + ' trip - ' + h] }));
  // ONE list drives the Excel import, template, export and the form.
  const COLS = [
    { key: 'vehicle_number', header: 'Vehicle Number', type: 'text', required: true, transform: 'upper', aliases: ['Vehicle No', 'Reg No'] },
    { key: 'model', header: 'Model', type: 'text' }, { key: 'brand', header: 'Brand', type: 'text' }, { key: 'type', header: 'Type', type: 'text' },
    { key: 'cc', header: 'CC', type: 'int', validate: (v) => (v <= 0 || v > 3000 ? 'CC looks wrong' : '') },
    { key: 'year', header: 'Year', type: 'int', validate: (v) => (v < 1980 || v > 2100 ? 'Year looks wrong' : '') },
    { key: 'color', header: 'Color', type: 'text', aliases: ['Colour'] },
    { key: 'insurance_end_date', header: 'Insurance End Date', type: 'date' },
    { key: 'vehicle_owner_name', header: 'Vehicle Owner Name', type: 'text' }, { key: 'insurance_owner_name', header: 'Insurance Owner Name', type: 'text' },
    { key: 'eligible_trip', header: 'Eligible Trip', type: 'list', list: () => WMS.options.get('eligible_trip').length ? WMS.options.get('eligible_trip') : ['Local', 'Road'] }
  ].concat(rateCols('local', 'Local'), rateCols('road', 'Road'));
  const SAMPLE = ['KA01AB1234', 'Activa 6G', 'Honda', 'Scooter', 110, 2023, 'Yellow', '2027-03-31', 'Owner Name', 'Owner Name', 'Local, Road', 5, 830, 620, 500, 420, 300, 5, 1060, 940, 860, 770, 650];

  const insBadge = (d) => {
    if (!d) return '<span class="muted">—</span>';
    const days = Math.round((new Date(d + 'T00:00:00') - new Date().setHours(0, 0, 0, 0)) / 864e5);
    return WMS.fmt.date(d) + '<span class="sub">' + (days < 0 ? '<span style="color:var(--danger);font-weight:600">Expired</span>' : days <= 30 ? '<span style="color:var(--warning);font-weight:600">Ends in ' + days + ' d</span>' : 'Valid') + '</span>';
  };
  const statusBadge = (s) => WMS.ui.badge(s || '—', s === 'Available' ? 'success' : s === 'Rented' ? 'info' : s === 'Maintenance' ? 'warning' : 'info');

  const rateFields = (p) => RATES.map(([k, h]) => ({ key: p + '_' + k, label: h, type: 'number', min: 0, placeholder: '₹' }));
  const sections = () => [
    { title: 'Vehicle details', icon: 'bike', fields: [
      { key: 'vehicle_number', label: 'Vehicle number', type: 'text', required: true, transform: 'upper', placeholder: 'e.g. KA01AB1234' },
      { key: 'model', label: 'Model', type: 'text' }, { key: 'brand', label: 'Brand', type: 'select', optionsGroup: 'vehicle_brand' },
      { key: 'type', label: 'Type', type: 'select', optionsGroup: 'vehicle_type' }, { key: 'cc', label: 'CC', type: 'number', min: 1 },
      { key: 'year', label: 'Year', type: 'number', min: 1980 }, { key: 'color', label: 'Colour', type: 'select', optionsGroup: 'vehicle_color' },
      { key: 'status', label: 'Status', type: 'select', optionsGroup: 'vehicle_status', default: 'Available' }] },
    { title: 'Insurance & ownership', icon: 'shield-check', fields: [
      { key: 'insurance_end_date', label: 'Insurance end date', type: 'date' }, { key: 'vehicle_owner_name', label: 'Vehicle owner name', type: 'text' },
      { key: 'insurance_owner_name', label: 'Insurance owner name', type: 'text' },
      { key: 'eligible_trip', label: 'Eligible trip', type: 'multiselect', optionsGroup: 'eligible_trip', span: 3 }] },
    { title: 'Local trip rates (₹)', icon: 'wallet', fields: rateFields('local') },
    { title: 'Road trip rates (₹)', icon: 'wallet', fields: rateFields('road') }
  ];

  function openForm(row, onSaved) {
    const f = WMS.form.build({ sections: sections(), values: row || { status: 'Available' }, plain: false });
    const m = WMS.ui.modal({
      title: row ? 'Edit vehicle · ' + row.vehicle_number : 'Add vehicle', size: 'xl', body: f.el, backdropClose: false,
      footer: [{ label: 'Cancel' }, { label: row ? 'Save changes' : 'Add vehicle', cls: 'primary', icon: 'check', onClick: async () => {
        if (!f.validate()) return false;
        const v = f.values(); if (!v.status) v.status = 'Available';
        try {
          if (row) await WMS.api.run(WMS.sb.from('vehicles').update(v).eq('id', row.id)); else await WMS.api.run(WMS.sb.from('vehicles').insert(v));
          WMS.notify.success(row ? 'Vehicle updated' : 'Vehicle added', v.vehicle_number); onSaved && onSaved();
        } catch (e) { WMS.notify.error('Could not save', e.message); return false; }
      } }]
    });
    return m;
  }

  function importDialog(done) {
    WMS.excel.importWizard({
      title: 'Import vehicles from Excel', columns: COLS, keyField: 'vehicle_number', allowUpdate: true, templateName: 'vehicle-master-template', sampleRow: SAMPLE,
      loadExisting: () => WMS.excel.existingKeys('vehicles', 'vehicle_number'),
      save: (rows, o, p) => WMS.excel.batchSave('vehicles', rows.map((r) => Object.assign({ eligible_trip: [] }, r, { eligible_trip: r.eligible_trip || [] })), { update: o.update, onConflict: 'vehicle_number' }, p),
      onDone: done
    });
  }

  WMS.modules.register({
    id: 'vehicles', title: 'Vehicles', subtitle: 'Vehicle master', icon: 'bike', group: 'Masters', order: 10, mobileNav: true,
    render(root, ctx) {
      let t;
      const reload = () => t && t.reload();
      root.appendChild(WMS.ui.pageHead('Vehicles', 'Fleet master · rates, insurance and eligibility', [
        WMS.ui.btn('Import Excel', 'upload', '', () => importDialog(reload)), WMS.ui.btn('Add vehicle', 'plus', 'primary', () => openForm(null, reload))]));
      const box = el('<div></div>'); root.appendChild(box);
      t = WMS.table.create({
        root: box, table: 'vehicles', searchPlaceholder: 'Search vehicle number, model, brand, owner…', exportName: 'vehicles',
        searchCols: ['vehicle_number', 'model', 'brand', 'vehicle_owner_name', 'color'],
        tabs: [{ key: 'all', label: 'All' }, { key: 'avail', label: 'Available', apply: (q) => q.eq('status', 'Available') }, { key: 'rent', label: 'Rented', apply: (q) => q.eq('status', 'Rented') }, { key: 'mnt', label: 'Maintenance', apply: (q) => q.eq('status', 'Maintenance') }],
        filters: [{ key: 'brand', label: 'All brands', options: () => WMS.options.get('vehicle_brand'), apply: (q, v) => q.eq('brand', v) }, { key: 'type', label: 'All types', options: () => WMS.options.get('vehicle_type'), apply: (q, v) => q.eq('type', v) }],
        columns: [
          { key: 'vehicle_number', label: 'Vehicle', primary: true, render: (r) => '<span class="cell-main">' + esc(r.vehicle_number) + '</span><span class="sub">' + esc(r.model || '') + '</span>', exportValue: (r) => r.vehicle_number },
          { key: 'brand', label: 'Brand', render: (r) => esc(r.brand || '—') + '<span class="sub">' + esc(r.type || '') + '</span>' },
          { key: 'cc', label: 'CC', align: 'right', hideMobile: true }, { key: 'year', label: 'Year', hideMobile: true, align: 'right' }, { key: 'color', label: 'Colour', hideMobile: true },
          { key: 'insurance_end_date', label: 'Insurance end', render: (r) => insBadge(r.insurance_end_date), exportValue: (r) => r.insurance_end_date },
          { key: 'eligible_trip', label: 'Trips', sort: false, hideMobile: true, render: (r) => esc((r.eligible_trip || []).join(', ') || '—'), exportValue: (r) => (r.eligible_trip || []).join(', ') },
          { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) },
          { key: 'created_at', label: 'Created', hideMobile: true, render: (r) => WMS.fmt.date(r.created_at), exportValue: (r) => WMS.fmt.date(r.created_at) }],
        // Export uses the same headings as the import template so the file can be edited and re-imported
        exportColumns: COLS.map((c) => ({ header: c.header, value: (r) => r[c.key] })),
        view: {
          title: (r) => r.vehicle_number + ' · ' + (r.model || ''),
          render(r) {
            const kv = (pairs) => '<dl class="kv">' + pairs.map(([k, v]) => '<dt>' + k + '</dt><dd>' + (v == null || v === '' ? '—' : v) + '</dd>').join('') + '</dl>';
            const rt = (p) => kv(RATES.map(([k, h]) => [h, WMS.fmt.money(r[p + '_' + k])]));
            return '<div class="sec-title">Vehicle</div>' + kv([['Number', esc(r.vehicle_number)], ['Model', esc(r.model)], ['Brand', esc(r.brand)], ['Type', esc(r.type)], ['CC', r.cc], ['Year', r.year], ['Colour', esc(r.color)], ['Status', statusBadge(r.status)]]) +
              '<div class="sec-title">Insurance & ownership</div>' + kv([['Insurance ends', insBadge(r.insurance_end_date)], ['Vehicle owner', esc(r.vehicle_owner_name)], ['Insurance owner', esc(r.insurance_owner_name)], ['Eligible trip', esc((r.eligible_trip || []).join(', '))]]) +
              '<div class="sec-title">Local trip rates</div>' + rt('local') + '<div class="sec-title">Road trip rates</div>' + rt('road');
          },
          actions: (r) => [
            { label: 'Delete', icon: 'trash-2', cls: 'danger', onClick: async () => { if (!(await WMS.ui.confirm({ title: 'Delete vehicle?', message: r.vehicle_number + ' will be removed permanently.', confirmText: 'Delete', danger: true }))) return; try { await WMS.api.run(WMS.sb.from('vehicles').delete().eq('id', r.id)); WMS.notify.success('Vehicle deleted', r.vehicle_number); reload(); return 'close'; } catch (e) { WMS.notify.error('Could not delete', e.message); } } },
            { label: 'Edit', icon: 'pencil', cls: 'primary', onClick: (r2, c, m) => { m.close(); openForm(r, reload); } }]
        }
      });
      // deep links: #/vehicles/new and #/vehicles/import
      if (ctx.params[0] === 'new') { history.replaceState(null, '', '#/vehicles'); openForm(null, reload); }
      if (ctx.params[0] === 'import') { history.replaceState(null, '', '#/vehicles'); importDialog(reload); }
    }
  });
})();
