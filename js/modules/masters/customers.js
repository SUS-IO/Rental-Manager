import { sb } from '../../core/supabase.js';
import { h, debounce, uuid, fmtDT } from '../../core/utils.js';
import { buildForm } from '../../core/form.js';
import { modal, toast, run, empty, pill, askText, confirmBox, friendly } from '../../core/ui.js';
import { signedUrl, uploadPhoto } from '../../core/images.js';
import { can, LEVEL } from '../../core/roles.js';
import { icon } from '../../core/icons.js';

const STATUS = {
  pending: ['Pending approval', 'p-warn'],
  sent_back: ['Sent back', 'p-bad'],
  active: ['Active', 'p-ok'],
  blocked: ['Blocked', 'p-dark'],
};

const DOCS = [
  ['dl_front', 'Driving licence, front'], ['dl_back', 'Driving licence, back'], ['dl_mobile', 'Mobile verification'],
  ['aadhaar_front', 'Aadhaar, front'], ['aadhaar_back', 'Aadhaar, back'], ['aadhaar_otp', 'Aadhaar OTP proof'],
  ['passport', 'Passport'], ['visa', 'Visa'], ['photo', 'Customer photo'],
];
const isIndian = (v) => v.customer_type === 'Indian';
const isForeign = (v) => v.customer_type === 'Foreign';
const RELATIONS = ['Father', 'Mother', 'Spouse', 'Other'];

// Contact 2 is optional, but once started it must be complete.
const started2 = (v) => !!(v.e2_name || v.e2_mobile || v.e2_relation || v.e2_photo?.path || v.e2_photo?.file);
const need2 = (v, all) => (started2(all) && !(v?.path || v?.file || (typeof v === 'string' && v.trim())) ? 'Required' : '');

function fields() {
  const photo = (name, label, extra = {}) => ({ name, label, type: 'photo', ...extra });
  return [
    { section: 'Customer' },
    { name: 'customer_type', label: 'Customer type', type: 'select', options: ['Indian', 'Foreign'], required: true },
    { name: 'full_name', label: 'Full name', type: 'text', required: true },
    { name: 'mobile', label: 'Mobile number', type: 'tel', required: true },
    { name: 'mobile2', label: 'Second mobile number', type: 'tel' },
    { name: 'nationality', label: 'Nationality', type: 'text', required: true, showIf: isForeign },
    { name: 'address', label: 'Permanent address', type: 'textarea', required: true, full: true },

    { section: 'Driving licence and mobile proof' },
    photo('dl_front', 'Driving licence, front', { required: true }),
    photo('dl_back', 'Driving licence, back', { required: true }),
    photo('dl_mobile', 'Mobile verification', { required: true }),

    { section: 'Aadhaar', showIf: isIndian },
    photo('aadhaar_front', 'Aadhaar, front', { required: true, showIf: isIndian }),
    photo('aadhaar_back', 'Aadhaar, back', { required: true, showIf: isIndian }),
    photo('aadhaar_otp', 'Aadhaar OTP proof', { required: true, showIf: isIndian }),

    { section: 'Passport and visa', showIf: isForeign },
    photo('passport', 'Passport', { required: true, showIf: isForeign }),
    photo('visa', 'Visa', { required: true, showIf: isForeign }),

    { section: 'Emergency contact 1' },
    { name: 'e1_name', label: 'Name', type: 'text', required: true },
    { name: 'e1_relation', label: 'Relation', type: 'select', options: RELATIONS, required: true },
    { name: 'e1_relation_other', label: 'Relation details', type: 'text', required: true, showIf: (v) => v.e1_relation === 'Other' },
    { name: 'e1_mobile', label: 'Mobile number', type: 'tel', required: true },
    photo('e1_photo', 'Verification photo', { required: true }),

    { section: 'Emergency contact 2 (optional)' },
    { name: 'e2_name', label: 'Name', type: 'text', validate: need2 },
    { name: 'e2_relation', label: 'Relation', type: 'select', options: RELATIONS, validate: need2 },
    { name: 'e2_relation_other', label: 'Relation details', type: 'text', showIf: (v) => v.e2_relation === 'Other', required: true },
    { name: 'e2_mobile', label: 'Mobile number', type: 'tel', validate: need2 },
    photo('e2_photo', 'Verification photo', { validate: need2 }),

    { section: 'Photos' },
    photo('photo', 'Customer photo', { required: true }),
    { name: 'extra', label: 'Additional proofs', type: 'photos', max: 5, full: true },
    { name: 'remarks', label: 'Remarks', type: 'textarea', full: true },
  ];
}

function toForm(row) {
  if (!row) return {};
  const d = row.docs || {};
  const [e1 = {}, e2 = {}] = row.emergency || [];
  return {
    ...row,
    ...Object.fromEntries(DOCS.map(([k]) => [k, d[k] || ''])),
    extra: { paths: d.extra || [] },
    e1_name: e1.name, e1_relation: e1.relation, e1_relation_other: e1.relation_other, e1_mobile: e1.mobile, e1_photo: e1.photo || '',
    e2_name: e2.name, e2_relation: e2.relation, e2_relation_other: e2.relation_other, e2_mobile: e2.mobile, e2_photo: e2.photo || '',
  };
}

export async function render(container, ctx) {
  const me = ctx.profile;
  const isMgr = can(me, LEVEL.MANAGER);
  let rows = [];
  let status = 'all';

  const q = h('input', { class: 'search', type: 'search', placeholder: 'Search name or mobile', 'aria-label': 'Search' });
  const chips = h('div', { class: 'chips' });
  const tbody = h('tbody');
  container.append(
    h('div', { class: 'head' }, h('h2', {}, 'Customers'), q,
      h('button', { class: 'btn pri', type: 'button', onClick: () => openForm(null) }, icon('plus'), 'New customer')),
    chips,
    h('p', { class: 'hint', style: { margin: '8px 0' } }, 'New customers wait for an approver.'),
    h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
      h('thead', {}, h('tr', {}, ['', 'Name', 'Mobile', 'Type', 'Status', 'Added by'].map((t) => h('th', {}, t)))), tbody)));

  function drawChips() {
    const counts = rows.reduce((m, r) => ((m[r.status] = (m[r.status] || 0) + 1), m), {});
    const list = [['all', 'All', rows.length], ...Object.entries(STATUS).map(([k, [t]]) => [k, t, counts[k] || 0])];
    chips.replaceChildren(...list.map(([k, t, n]) => h('button', { class: 'chip' + (status === k ? ' on' : ''), type: 'button', onClick: () => { status = k; drawChips(); draw(); } }, `${t} ${n}`)));
  }

  function draw() {
    const term = q.value.trim().toLowerCase();
    const list = rows.filter((r) => (status === 'all' || r.status === status)
      && (!term || r.full_name.toLowerCase().includes(term) || r.mobile.includes(term)));
    tbody.replaceChildren(...(list.length ? list.map((r) => {
      const img = h('img', { class: 'thumb', alt: '' });
      signedUrl(r.docs?.photo).then((u) => u && (img.src = u));
      return h('tr', { onClick: () => openView(r), tabIndex: 0, onKeydown: (e) => { if (e.key === 'Enter') openView(r); } },
        h('td', {}, img), h('td', { class: 'b' }, r.full_name), h('td', {}, r.mobile), h('td', {}, r.customer_type),
        h('td', {}, pill(...STATUS[r.status])), h('td', {}, r.creator?.full_name || '—'));
    }) : [h('tr', {}, h('td', { colspan: 6 }, empty('No customers')))]));
  }

  async function load() {
    const { data, error } = await sb.from('customers')
      .select('*, creator:profiles!customers_created_by_fkey(full_name)')
      .order('created_at', { ascending: false }).limit(500);
    if (error) return toast(friendly(error), 'bad');
    rows = data; drawChips(); draw();
  }
  q.addEventListener('input', debounce(draw, 150));

  const canEdit = (r) => isMgr || (r.created_by === me.id && ['pending', 'sent_back'].includes(r.status));

  // ---------- view + actions ----------
  async function openView(r) {
    const docs = r.docs || {};
    const shots = [...DOCS.filter(([k]) => docs[k]).map(([k, t]) => [t, docs[k]]),
      ...(r.emergency || []).filter((e) => e.photo).map((e, i) => [`Emergency ${i + 1} proof`, e.photo]),
      ...(docs.extra || []).map((p, i) => [`Additional ${i + 1}`, p])];
    const grid = h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(110px,1fr))', gap: '10px' } });
    for (const [t, p] of shots) {
      const img = h('img', { alt: t, style: { width: '100%', height: '90px', objectFit: 'cover', borderRadius: '8px', background: '#e6eaef' } });
      const a = h('a', { target: '_blank', rel: 'noopener', style: { textDecoration: 'none', color: 'inherit', fontSize: '12px' } }, img, h('div', {}, t));
      signedUrl(p).then((u) => { img.src = u; a.href = u; });
      grid.append(a);
    }
    const kv = (a, b) => h('div', { class: 'kv' }, h('span', {}, a), h('span', {}, b || '—'));
    const body = h('div', {}, pill(...STATUS[r.status]),
      r.review_note ? h('p', { class: 'warn-t', style: { margin: '8px 0' } }, 'Sent back: ' + r.review_note) : null,
      h('div', { style: { margin: '10px 0' } },
        kv('Name', r.full_name), kv('Mobile', r.mobile + (r.mobile2 ? ' / ' + r.mobile2 : '')), kv('Type', r.customer_type + (r.nationality ? ' · ' + r.nationality : '')),
        kv('Address', r.address),
        ...(r.emergency || []).map((e, i) => kv(`Emergency ${i + 1}`, `${e.name} · ${e.relation === 'Other' ? e.relation_other : e.relation} · ${e.mobile}`)),
        kv('Remarks', r.remarks), kv('Added', `${r.creator?.full_name || ''} · ${fmtDT(r.created_at)}`)),
      grid);

    const act = (label, kind, fn) => ({ label, kind, onClick: (c, btn) => run(btn, async () => { await fn(); toast('Done'); c(); load(); }) });
    const update = async (patch) => { const { error } = await sb.from('customers').update(patch).eq('id', r.id); if (error) throw error; };
    const actions = [{ label: 'Close', onClick: (c) => c() }];
    if (canEdit(r)) actions.push({ label: 'Edit', onClick: (c) => { c(); openForm(r); } });
    if (isMgr && ['pending', 'sent_back'].includes(r.status)) {
      actions.push({ label: 'Send back', kind: 'bad', onClick: async (c) => {
        const note = await askText('Send back', 'What to correct');
        if (!note) return;
        await update({ status: 'sent_back', review_note: note });
        if (r.created_by) await sb.rpc('notify_user', { p_user: r.created_by, p_kind: 'sent_back', p_title: 'Customer sent back', p_body: `${r.full_name}: ${note}`, p_link: '#/masters/customers' });
        toast('Sent back'); c(); load();
      } });
      if (r.status === 'pending') actions.push(act('Approve customer', 'ok', () => update({ status: 'active', approved_by: me.id, approved_at: new Date().toISOString(), review_note: null })));
    }
    if (isMgr && r.status === 'active') actions.push({ label: 'Block', kind: 'bad', onClick: async (c) => { if (await confirmBox('Block this customer? They cannot take new deliveries.', 'Block', 'bad')) { await update({ status: 'blocked' }); toast('Blocked'); c(); load(); } } });
    if (isMgr && r.status === 'blocked') actions.push(act('Unblock', 'pri', () => update({ status: 'active' })));
    modal({ title: r.full_name, body, actions });
  }

  // ---------- add / edit ----------
  function openForm(row) {
    const form = buildForm(fields(), toForm(row));
    modal({
      title: row ? 'Edit customer' : 'New customer', body: form.el,
      actions: [
        { label: 'Cancel', onClick: (c) => c() },
        { label: row?.status === 'sent_back' ? 'Send for approval' : 'Save', kind: 'pri', onClick: (c, btn) => {
          if (!form.validate()) return;
          run(btn, async () => { await save(row, form.values()); toast('Saved'); c(); load(); });
        } },
      ],
    });
  }

  async function save(row, v) {
    const id = row?.id || uuid();
    if (!row || row.mobile !== v.mobile) {
      const { data: dup } = await sb.from('customers').select('full_name').eq('mobile', v.mobile).neq('id', id).limit(1);
      if (dup?.length) throw new Error(`Already registered: ${dup[0].full_name}`);
    }
    const put = async (name, val) => {
      if (val?.file) return uploadPhoto(`customers/${id}/${name}-${Date.now()}.jpg`, val.file);
      return val?.path || '';
    };
    const docs = {};
    for (const [k] of DOCS) {
      const hidden = (isIndian(v) && ['passport', 'visa'].includes(k)) || (isForeign(v) && k.startsWith('aadhaar'));
      if (!hidden) docs[k] = await put(k, v[k]);
    }
    docs.extra = [...(v.extra?.paths || [])];
    for (const [i, file] of (v.extra?.files || []).entries()) docs.extra.push(await uploadPhoto(`customers/${id}/extra-${Date.now()}-${i}.jpg`, file));

    const emergency = [];
    for (const n of ['e1', 'e2']) {
      if (!v[`${n}_name`]) continue;
      emergency.push({
        name: v[`${n}_name`], relation: v[`${n}_relation`], mobile: v[`${n}_mobile`],
        relation_other: v[`${n}_relation`] === 'Other' ? v[`${n}_relation_other`] : null,
        photo: await put(n, v[`${n}_photo`]),
      });
    }
    const payload = {
      customer_type: v.customer_type, full_name: v.full_name, mobile: v.mobile, mobile2: v.mobile2 || null,
      nationality: isForeign(v) ? v.nationality : null, address: v.address, docs, emergency, remarks: v.remarks || null,
    };
    if (!row) {
      const { error } = await sb.from('customers').insert({ id, ...payload, status: 'pending' });
      if (error) throw error;
      await sb.rpc('notify_roles', { min_rank: LEVEL.MANAGER, p_kind: 'approval', p_title: 'Customer waiting for approval', p_body: v.full_name, p_link: '#/masters/customers' });
    } else {
      if (row.status === 'sent_back') { payload.status = 'pending'; payload.review_note = null; }
      const { error } = await sb.from('customers').update(payload).eq('id', id);
      if (error) throw error;
      if (row.status === 'sent_back') await sb.rpc('notify_roles', { min_rank: LEVEL.MANAGER, p_kind: 'approval', p_title: 'Customer corrected', p_body: v.full_name, p_link: '#/masters/customers' });
    }
  }

  await load();
}
