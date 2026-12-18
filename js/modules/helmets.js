/* modules/helmets.js | Helmet master */
(function () {
  const WMS = window.WMS; const { esc, el } = WMS;
  const COLS = [{ key: 'helmet_id', header: 'Helmet ID', type: 'text', required: true, transform: 'upper' }, { key: 'helmet_name', header: 'Helmet Name', type: 'text', required: true }];

  function openForm(row, onSaved) {
    const f = WMS.form.build({ values: row || {}, sections: [{ fields: [
      { key: 'helmet_id', label: 'Helmet ID', type: 'text', required: true, transform: 'upper', placeholder: 'e.g. H5' },
      { key: 'helmet_name', label: 'Helmet name', type: 'text', required: true, placeholder: 'e.g. Vega' }] }] });
    f.el.querySelector('.fgrid').style.gridTemplateColumns = '1fr 1fr';
    WMS.ui.modal({ title: row ? 'Edit helmet' : 'Add helmet', body: f.el, backdropClose: false, footer: [{ label: 'Cancel' }, { label: 'Save', cls: 'primary', onClick: async () => {
      if (!f.validate()) return false; const v = f.values();
      try { await WMS.api.run(row ? WMS.sb.from('helmets').update(v).eq('id', row.id) : WMS.sb.from('helmets').insert(v)); WMS.notify.success('Helmet saved', v.helmet_id); onSaved(); } catch (e) { WMS.notify.error('Could not save', e.message); return false; }
    } }] });
  }

  function importDialog(done) {
    WMS.excel.importWizard({ title: 'Import helmets from Excel', columns: COLS, keyField: 'helmet_id', allowUpdate: true, templateName: 'helmet-master-template', sampleRow: ['H5', 'Steelbird'],
      loadExisting: () => WMS.excel.existingKeys('helmets', 'helmet_id'),
      save: (rows, o, p) => WMS.excel.batchSave('helmets', rows, { update: o.update, onConflict: 'helmet_id' }, p), onDone: done });
  }

  WMS.modules.register({
    id: 'helmets', title: 'Helmets', subtitle: 'Helmet master', icon: 'hard-hat', group: 'Masters', order: 30,
    render(root) {
      let t; const reload = () => t && t.reload();
      root.appendChild(WMS.ui.pageHead('Helmets', 'Helmet master', [WMS.ui.btn('Import Excel', 'upload', '', () => importDialog(reload)), WMS.ui.btn('Add helmet', 'plus', 'primary', () => openForm(null, reload))]));
      const box = el('<div></div>'); root.appendChild(box);
      t = WMS.table.create({
        root: box, table: 'helmets', searchCols: ['helmet_id', 'helmet_name'], exportName: 'helmets', searchPlaceholder: 'Search helmet ID or name…',
        tabs: [{ key: 'all', label: 'All' }, { key: 'on', label: 'Active', apply: (q) => q.eq('is_active', true) }, { key: 'off', label: 'Inactive', apply: (q) => q.eq('is_active', false) }],
        columns: [
          { key: 'helmet_id', label: 'Helmet ID', primary: true, render: (r) => '<span class="cell-main mono">' + esc(r.helmet_id) + '</span>' },
          { key: 'helmet_name', label: 'Helmet name' },
          { key: 'is_active', label: 'Status', render: (r) => WMS.ui.badge(r.is_active ? 'Active' : 'Inactive', r.is_active ? 'success' : 'danger'), exportValue: (r) => (r.is_active ? 'Active' : 'Inactive') },
          { key: 'created_at', label: 'Created', render: (r) => WMS.fmt.date(r.created_at), exportValue: (r) => WMS.fmt.date(r.created_at) }],
        exportColumns: [{ header: 'Helmet ID', value: (r) => r.helmet_id }, { header: 'Helmet Name', value: (r) => r.helmet_name }, { header: 'Status', value: (r) => (r.is_active ? 'Active' : 'Inactive') }],
        view: {
          title: (r) => 'Helmet ' + r.helmet_id,
          render: (r) => '<dl class="kv"><dt>Helmet ID</dt><dd>' + esc(r.helmet_id) + '</dd><dt>Name</dt><dd>' + esc(r.helmet_name) + '</dd><dt>Status</dt><dd>' + WMS.ui.badge(r.is_active ? 'Active' : 'Inactive', r.is_active ? 'success' : 'danger') + '</dd><dt>Added</dt><dd>' + WMS.fmt.datetime(r.created_at) + '</dd></dl>',
          actions: (r) => [
            { label: 'Delete', icon: 'trash-2', cls: 'danger', onClick: async () => { if (!(await WMS.ui.confirm({ title: 'Delete helmet?', message: r.helmet_id + ' will be removed.', confirmText: 'Delete', danger: true }))) return; try { await WMS.api.run(WMS.sb.from('helmets').delete().eq('id', r.id)); WMS.notify.success('Helmet deleted', r.helmet_id); reload(); return 'close'; } catch (e) { WMS.notify.error('Could not delete', e.message); } } },
            { label: r.is_active ? 'Mark inactive' : 'Mark active', onClick: async () => { try { await WMS.api.run(WMS.sb.from('helmets').update({ is_active: !r.is_active }).eq('id', r.id)); reload(); return 'close'; } catch (e) { WMS.notify.error('Failed', e.message); } } },
            { label: 'Edit', icon: 'pencil', cls: 'primary', onClick: (r2, c, m) => { m.close(); openForm(r, reload); } }]
        }
      });
    }
  });
})();
