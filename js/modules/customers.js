/* modules/customers.js | Customer master with document uploads */
(function () {
  const WMS = window.WMS; const { esc, icon, el } = WMS;
  WMS.options.registerGroup('relation', 'Emergency contact relation');
  WMS.options.registerGroup('customer_status', 'Customer status');

  const DOCS = [['dl_front', 'Driving licence – front'], ['dl_back', 'Driving licence – back'], ['mobile_verification', 'Mobile verification'], ['aadhaar_front', 'Aadhaar – front'], ['aadhaar_back', 'Aadhaar – back'], ['aadhaar_otp_proof', 'Aadhaar OTP proof'], ['ec1_photo', 'Emergency contact 1 – photo'], ['ec2_photo', 'Emergency contact 2 – photo'], ['customer_photo', 'Customer photo']];
  const REQUIRED_DOCS = ['dl_front', 'dl_back', 'mobile_verification', 'aadhaar_front', 'aadhaar_back', 'aadhaar_otp_proof', 'ec1_photo', 'customer_photo'];

  const ecFields = (n, req) => [
    { key: 'ec' + n + '_name', label: 'Name', type: 'text', required: req },
    { key: 'ec' + n + '_relation', label: 'Relation', type: 'select', optionsGroup: 'relation', required: req, requiredIf: req ? null : (v) => !!v['ec' + n + '_name'] },
    { key: 'ec' + n + '_relation_other', label: 'Others (specify)', type: 'text', showIf: (v) => v['ec' + n + '_relation'] === 'Others', required: true },
    { key: 'ec' + n + '_mobile', label: 'Mobile number', type: 'phone', required: req, requiredIf: req ? null : (v) => !!v['ec' + n + '_name'] },
    { key: 'ec' + n + '_photo', label: 'Verification photo', type: 'file', required: req, span: 3 }];
  const sections = () => [
    { title: 'Customer', icon: 'user', fields: [
      { key: 'full_name', label: 'Full name', type: 'text', required: true }, { key: 'mobile', label: 'Mobile number', type: 'phone', required: true, hint: 'Customer key — cannot be used twice' },
      { key: 'mobile2', label: 'Second mobile number', type: 'phone' }, { key: 'address', label: 'Permanent address', type: 'textarea', required: true, span: 3 }] },
    { title: 'Driving licence & mobile proof', icon: 'id-card', fields: [
      { key: 'dl_front', label: 'Driving licence, front', type: 'file', required: true }, { key: 'dl_back', label: 'Driving licence, back', type: 'file', required: true }, { key: 'mobile_verification', label: 'Mobile verification', type: 'file', required: true }] },
    { title: 'Aadhaar', icon: 'badge-check', fields: [
      { key: 'aadhaar_front', label: 'Aadhaar, front', type: 'file', required: true }, { key: 'aadhaar_back', label: 'Aadhaar, back', type: 'file', required: true }, { key: 'aadhaar_otp_proof', label: 'Aadhaar OTP proof', type: 'file', required: true }] },
    { title: 'Emergency contact 1', icon: 'phone', fields: ecFields(1, true) },
    { title: 'Emergency contact 2 (optional)', icon: 'phone', fields: ecFields(2, false) },
    { title: 'Photos & remarks', icon: 'camera', fields: [
      { key: 'customer_photo', label: 'Customer photo', type: 'file', required: true }, { key: 'additional_proofs', label: 'Additional proofs (up to 5)', type: 'files', max: 5, span: 2 },
      { key: 'status', label: 'Status', type: 'segmented', optionsGroup: 'customer_status', default: 'Active' },
      { key: 'remarks', label: 'Remarks', type: 'textarea', span: 3, hint: 'Anything the next person should know' }] }
  ];

  function openForm(row, onSaved) {
    const id = row ? row.id : WMS.uuid(), folder = 'customers/' + id;
    const f = WMS.form.build({ sections: sections(), values: row || { status: 'Active' } });
    WMS.ui.modal({
      title: row ? 'Edit customer · ' + row.full_name : 'Add customer', size: 'xl', body: f.el, backdropClose: false,
      footer: [{ label: 'Cancel', onClick: () => { f.rollback(); } }, { label: row ? 'Save changes' : 'Save customer', cls: 'primary', icon: 'check', onClick: async () => {
        if (!f.validate()) return false;
        let rec;
        try {
          rec = await f.collect(folder); if (!rec.status) rec.status = 'Active'; rec.additional_proofs = rec.additional_proofs || [];
          if (row) await WMS.api.run(WMS.sb.from('customers').update(rec).eq('id', id)); else await WMS.api.run(WMS.sb.from('customers').insert(Object.assign({ id }, rec)));
          await f.finalize(); WMS.notify.success(row ? 'Customer updated' : 'Customer saved', rec.full_name); onSaved();
        } catch (e) { await f.rollback(); WMS.notify.error('Could not save', e.message); return false; }
      } }]
    });
  }

  const docCount = (r) => REQUIRED_DOCS.filter((k) => r[k]).length;
  const stBadge = (s) => WMS.ui.badge(s || '—', s === 'Active' ? 'success' : s === 'Blacklisted' ? 'danger' : 'warning');

  function viewBody(r) {
    const kv = (pairs) => '<dl class="kv">' + pairs.map(([k, v]) => '<dt>' + k + '</dt><dd>' + (v == null || v === '' ? '—' : v) + '</dd>').join('') + '</dl>';
    const rel = (n) => esc(r['ec' + n + '_relation'] === 'Others' ? 'Others – ' + (r['ec' + n + '_relation_other'] || '') : r['ec' + n + '_relation']);
    const root = el('<div>' + '<div class="sec-title">Customer</div>' + kv([['Name', esc(r.full_name)], ['Mobile', esc(r.mobile)], ['Second mobile', esc(r.mobile2)], ['Address', esc(r.address)], ['Status', stBadge(r.status)]]) +
      '<div class="sec-title">Emergency contact 1</div>' + kv([['Name', esc(r.ec1_name)], ['Relation', rel(1)], ['Mobile', esc(r.ec1_mobile)]]) +
      (r.ec2_name ? '<div class="sec-title">Emergency contact 2</div>' + kv([['Name', esc(r.ec2_name)], ['Relation', rel(2)], ['Mobile', esc(r.ec2_mobile)]]) : '') +
      (r.remarks ? '<div class="sec-title">Remarks</div><p style="white-space:pre-wrap">' + esc(r.remarks) + '</p>' : '') +
      '<div class="sec-title">Documents &amp; photos (' + docCount(r) + '/' + REQUIRED_DOCS.length + ' required)</div><div class="doc-grid"></div></div>');
    const items = DOCS.filter(([k]) => r[k]).map(([k, l]) => ({ path: r[k], name: l })).concat((r.additional_proofs || []).map((p, i) => ({ path: p, name: 'Additional proof ' + (i + 1) })));
    const grid = root.querySelector('.doc-grid');
    if (!items.length) grid.outerHTML = '<p class="muted">No files uploaded.</p>';
    else {
      items.forEach((it, i) => {
        const pdf = WMS.files.isPdf(it);
        const t = el('<div class="thumb"><div class="tp">' + (pdf ? icon('file-text') : icon('image')) + '</div><div class="tm"><b>' + esc(it.name) + '</b>' + (pdf ? 'PDF' : 'Photo') + '</div></div>');
        t.onclick = () => WMS.files.view(items, i); grid.appendChild(t);
      });
      WMS.files.store.urls(items.filter((x) => !WMS.files.isPdf(x)).map((x) => x.path)).then((u) => {
        Array.from(grid.children).forEach((t, i) => { if (u[items[i].path]) t.querySelector('.tp').innerHTML = '<img alt="" src="' + u[items[i].path] + '">'; });
      }).catch(() => {});
    }
    return root;
  }

  WMS.modules.register({
    id: 'customers', title: 'Customers', subtitle: 'Customer master', icon: 'users', group: 'Masters', order: 20, mobileNav: true,
    render(root, ctx) {
      let t; const reload = () => t && t.reload();
      root.appendChild(WMS.ui.pageHead('Customers', 'Customer master with ID proofs', [WMS.ui.btn('Add customer', 'user-plus', 'primary', () => openForm(null, reload))]));
      const box = el('<div></div>'); root.appendChild(box);
      t = WMS.table.create({
        root: box, table: 'customers', searchCols: ['full_name', 'mobile', 'mobile2', 'address'], searchPlaceholder: 'Search name, mobile, address…', exportName: 'customers',
        tabs: [{ key: 'all', label: 'All' }, { key: 'act', label: 'Active', apply: (q) => q.eq('status', 'Active') }, { key: 'ina', label: 'Inactive', apply: (q) => q.eq('status', 'Inactive') }],
        filters: [{ key: 'status', label: 'All statuses', options: () => WMS.options.get('customer_status'), apply: (q, v) => q.eq('status', v) }],
        columns: [
          { key: 'full_name', label: 'Customer', primary: true, render: (r) => '<span class="cell-main">' + esc(r.full_name) + '</span><span class="sub">' + esc(r.mobile) + '</span>', exportValue: (r) => r.full_name },
          { key: 'mobile', label: 'Mobile', hideMobile: true }, { key: 'address', label: 'Address', sort: false, hideMobile: true, render: (r) => '<span style="display:block;max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(r.address) + '</span>' },
          { key: 'dl_front', label: 'Documents', sort: false, render: (r) => { const n = docCount(r); return WMS.ui.badge(n + '/' + REQUIRED_DOCS.length, n === REQUIRED_DOCS.length ? 'success' : 'warning'); }, exportValue: (r) => docCount(r) + '/' + REQUIRED_DOCS.length },
          { key: 'status', label: 'Status', render: (r) => stBadge(r.status) },
          { key: 'created_at', label: 'Created', render: (r) => WMS.fmt.date(r.created_at), exportValue: (r) => WMS.fmt.date(r.created_at) }],
        exportColumns: [['Full name', 'full_name'], ['Mobile number', 'mobile'], ['Second mobile', 'mobile2'], ['Address', 'address'], ['Emergency 1 name', 'ec1_name'], ['Emergency 1 relation', 'ec1_relation'], ['Emergency 1 mobile', 'ec1_mobile'], ['Emergency 2 name', 'ec2_name'], ['Emergency 2 relation', 'ec2_relation'], ['Emergency 2 mobile', 'ec2_mobile'], ['Status', 'status'], ['Remarks', 'remarks']].map(([h, k]) => ({ header: h, value: (r) => r[k] })).concat([{ header: 'Documents', value: (r) => docCount(r) + '/' + REQUIRED_DOCS.length }, { header: 'Created', value: (r) => WMS.fmt.date(r.created_at) }]),
        view: {
          title: (r) => r.full_name, render: viewBody,
          actions: (r) => [
            { label: 'Delete', icon: 'trash-2', cls: 'danger', onClick: async () => {
              if (!(await WMS.ui.confirm({ title: 'Delete customer?', message: r.full_name + ' and all uploaded documents will be removed permanently.', confirmText: 'Delete', danger: true }))) return;
              try { await WMS.api.run(WMS.sb.from('customers').delete().eq('id', r.id)); await WMS.files.store.remove(DOCS.map(([k]) => r[k]).concat(r.additional_proofs || [])); WMS.notify.success('Customer deleted', r.full_name); reload(); return 'close'; } catch (e) { WMS.notify.error('Could not delete', e.message); } } },
            { label: 'Edit', icon: 'pencil', cls: 'primary', onClick: (r2, c, m) => { m.close(); openForm(r, reload); } }]
        }
      });
      if (ctx.params[0] === 'new') { history.replaceState(null, '', '#/customers'); openForm(null, reload); }
    }
  });
})();
