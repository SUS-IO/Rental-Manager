import { crudModule } from '../../core/crud.js';
import { pill } from '../../core/ui.js';

// The "Other charge" list that appears in delivery and pickup forms.
export const { render, destroy } = crudModule({
  title: 'Other charges',
  singular: 'charge',
  table: 'charge_types',
  order: 'name',
  search: ['name'],
  columns: [
    { label: 'Name', render: (r) => r.name },
    { label: 'Status', render: (r) => pill(r.active ? 'Active' : 'Off', r.active ? 'p-ok' : 'p-free') },
  ],
  fields: [
    { name: 'name', label: 'Charge name', type: 'text', required: true, hint: 'Example: Challan, Damage, Cleaning' },
    { name: 'active', label: 'Active', type: 'checkbox', default: true },
  ],
});
