import { crudModule } from '../../core/crud.js';
import { sb } from '../../core/supabase.js';
import { pill } from '../../core/ui.js';

export const VEHICLE_STATE = {
  ready: ['Ready', 'p-free'],
  waiting_approval: ['Waiting', 'p-warn'],
  live: ['Live', 'p-ok'],
  with_staff: ['With staff', 'p-swap'],
  service: ['Service', 'p-dark'],
};

const SLABS = [['d1_6', '1 to 6 days'], ['d7_13', '7 to 13 days'], ['d14_20', '14 to 20 days'], ['d21_27', '21 to 27 days'], ['d28_plus', '28 days or more']];
const KINDS = [['local', 'Local trip'], ['road', 'Road trip']];
const rateFields = KINDS.flatMap(([k, label]) => [
  { section: label },
  { name: `${k}_extra_km`, label: 'Extra km rate', type: 'number', min: 0, required: true },
  ...SLABS.map(([s, t]) => ({ name: `${k}_${s}`, label: `${t} (per day)`, type: 'number', min: 0, required: true })),
]);
const RATE_NAMES = KINDS.flatMap(([k]) => [`${k}_extra_km`, ...SLABS.map(([s]) => `${k}_${s}`)]);

const today = () => new Date().toISOString().slice(0, 10);

export const { render, destroy } = crudModule({
  title: 'Vehicle master',
  singular: 'vehicle',
  table: 'vehicles',
  select: '*, location:locations(name), rates:vehicle_rates(*)',
  order: 'reg_no',
  search: ['reg_no', 'model', 'brand'],
  virtual: RATE_NAMES,
  columns: [
    { label: 'Number', render: (r) => r.reg_no },
    { label: 'Model', render: (r) => `${r.model}${r.brand ? ' · ' + r.brand : ''}` },
    { label: 'Type', key: 'type' },
    { label: 'Insurance', render: (r) => (!r.insurance_end ? '—' : pill(r.insurance_end, r.insurance_end < today() ? 'p-bad' : 'p-ok')) },
    { label: 'State', render: (r) => pill(...(VEHICLE_STATE[r.state] || [r.state])) },
    { label: 'Location', render: (r) => r.location?.name ?? '—' },
    { label: 'Active', render: (r) => (r.active ? 'Yes' : 'No') },
  ],
  fieldsAsync: async () => {
    const { data } = await sb.from('locations').select('id,name,kind').eq('active', true).order('name');
    return [
      { section: 'Vehicle' },
      { name: 'reg_no', label: 'Vehicle number', type: 'text', required: true, upper: true, pattern: /^[A-Z0-9 \-]{6,14}$/, patternMsg: 'Check the number' },
      { name: 'model', label: 'Model', type: 'text', required: true },
      { name: 'brand', label: 'Brand', type: 'text' },
      { name: 'type', label: 'Type', type: 'select', options: ['Scooter', 'Commuter', 'Tourer', 'Sports', 'Other'] },
      { name: 'fuel', label: 'Fuel', type: 'select', options: ['Petrol', 'Electric', 'Diesel'] },
      { name: 'cc', label: 'CC', type: 'number', min: 0 },
      { name: 'year', label: 'Year', type: 'number', min: 1990, max: 2100 },
      { name: 'color', label: 'Colour', type: 'text' },
      { name: 'insurance_end', label: 'Insurance end date', type: 'date' },
      { name: 'owner_name', label: 'Vehicle owner', type: 'text' },
      { name: 'insurance_owner_name', label: 'Insurance owner', type: 'text' },
      { name: 'km_limit_per_day', label: 'Km limit per day', type: 'number', min: 1, required: true, default: 100 },
      { name: 'location_id', label: 'Location', type: 'select', options: (data || []).map((l) => ({ value: l.id, label: `${l.name} (${l.kind})` })) },
      { name: 'active', label: 'Active', type: 'checkbox', default: true },
      ...rateFields,
    ];
  },
  toForm: (row) => {
    if (!row) return { km_limit_per_day: 100, active: true };
    const v = { ...row };
    for (const r of row.rates || []) {
      v[`${r.trip_kind}_extra_km`] = r.extra_km;
      for (const [s] of SLABS) v[`${r.trip_kind}_${s}`] = r[s];
    }
    return v;
  },
  toRow: (v) => {
    const p = { ...v };
    for (const k of ['brand', 'type', 'fuel', 'color', 'owner_name', 'insurance_owner_name', 'insurance_end', 'location_id']) p[k] = p[k] || null;
    return p;
  },
  afterSave: async (id, v) => {
    const rows = KINDS.map(([k]) => ({
      vehicle_id: id, trip_kind: k, extra_km: v[`${k}_extra_km`] ?? 0,
      ...Object.fromEntries(SLABS.map(([s]) => [s, v[`${k}_${s}`]])),
    }));
    const { error } = await sb.from('vehicle_rates').upsert(rows, { onConflict: 'vehicle_id,trip_kind' });
    if (error) throw error;
  },
});
