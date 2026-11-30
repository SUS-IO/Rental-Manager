import { crudModule } from '../../core/crud.js';
import { sb } from '../../core/supabase.js';
import { pill } from '../../core/ui.js';

export const HELMET_STATE = {
  at_office: ['At Office', 'p-free'],
  with_customer: ['With customer', 'p-ok'],
  not_returned: ['Not returned', 'p-bad'],
  repair: ['Repair', 'p-dark'],
  lost: ['Lost', 'p-dark'],
};

export const { render, destroy } = crudModule({
  title: 'Helmets',
  singular: 'helmet',
  table: 'helmets',
  select: '*, location:locations(name)',
  order: 'code',
  search: ['code', 'kind', 'color'],
  columns: [
    { label: 'Code', render: (r) => r.code },
    { label: 'Type', key: 'kind' },
    { label: 'Colour', key: 'color' },
    { label: 'Size', key: 'size' },
    { label: 'Status', render: (r) => pill(...(HELMET_STATE[r.state] || [r.state])) },
    { label: 'Location', render: (r) => r.location?.name ?? '—' },
    { label: 'Active', render: (r) => (r.active ? 'Yes' : 'No') },
  ],
  fieldsAsync: async () => {
    const { data } = await sb.from('locations').select('id,name,kind').eq('active', true).order('name');
    return [
      { name: 'code', label: 'Helmet code', type: 'text', required: true, upper: true, hint: 'Example HL-001' },
      { name: 'kind', label: 'Type', type: 'select', options: ['Full face', 'Half face', 'Other'] },
      { name: 'color', label: 'Colour', type: 'text' },
      { name: 'size', label: 'Size', type: 'select', options: ['S', 'M', 'L', 'XL'] },
      { name: 'location_id', label: 'Location', type: 'select', options: (data || []).map((l) => ({ value: l.id, label: `${l.name} (${l.kind})` })) },
      { name: 'active', label: 'Active', type: 'checkbox', default: true },
    ];
  },
  toRow: (v) => ({ ...v, location_id: v.location_id || null }),
});
