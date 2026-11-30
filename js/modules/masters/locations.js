import { crudModule } from '../../core/crud.js';
import { pill } from '../../core/ui.js';

export const { render, destroy } = crudModule({
  title: 'Locations',
  singular: 'location',
  table: 'locations',
  order: 'name',
  search: ['name', 'kind'],
  columns: [
    { label: 'Type', key: 'kind' },
    { label: 'Name', render: (r) => r.name },
    { label: 'Handover', render: (r) => pill(r.available_for_handover ? 'Yes' : 'No', r.available_for_handover ? 'p-ok' : 'p-free') },
    { label: 'Status', render: (r) => pill(r.active ? 'Active' : 'Off', r.active ? 'p-ok' : 'p-free') },
  ],
  fields: [
    { name: 'kind', label: 'Type', type: 'select', options: ['Office', 'Service Center'], required: true },
    { name: 'name', label: 'Name', type: 'text', required: true },
    { name: 'available_for_handover', label: 'Available for handover', type: 'checkbox' },
    { name: 'active', label: 'Active', type: 'checkbox', default: true },
  ],
});
