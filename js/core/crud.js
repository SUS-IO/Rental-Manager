import { sb } from './supabase.js';
import { h, debounce } from './utils.js';
import { buildForm } from './form.js';
import { modal, toast, run, empty, friendly } from './ui.js';
import { can, LEVEL } from './roles.js';
import { icon } from './icons.js';

/*
 A generic master screen: list + search + add/edit popup.
 cfg = {
   title, singular, table, select='*', order='created_at', ascending=true,
   columns: [{ label, key | render(row) }],
   fields: [form fields],           // see form.js
   fieldsAsync?: async () => fields // when options come from the database
   editRank = LEVEL.ADMIN,          // who may add / edit
   search: ['name'],                // keys to match in the search box
   toForm?(row) -> initial values, toRow?(values, row) -> payload,
   afterSave?(id, values, row), virtual?: [names that are not columns of the table]
 }
*/
export function crudModule(cfg) {
  let rows = [];
  let box;

  async function render(container, ctx) {
    const editable = can(ctx.profile, cfg.editRank ?? LEVEL.ADMIN);
    const q = h('input', { class: 'search', type: 'search', placeholder: 'Search', 'aria-label': 'Search' });
    const tbody = h('tbody');
    const head = h('div', { class: 'head' }, h('h2', {}, cfg.title), q,
      editable ? h('button', { class: 'btn pri', type: 'button', onClick: () => openForm(null) }, icon('plus'), 'Add') : null);
    const table = h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
      h('thead', {}, h('tr', {}, cfg.columns.map((c) => h('th', {}, c.label)))), tbody));
    box = h('div', {}, head, table);
    container.append(box);

    const draw = () => {
      const term = q.value.trim().toLowerCase();
      const list = term ? rows.filter((r) => (cfg.search || []).some((k) => String(r[k] ?? '').toLowerCase().includes(term))) : rows;
      tbody.replaceChildren(...(list.length ? list.map((r) => h('tr', { onClick: () => openForm(r), tabIndex: 0, onKeydown: (e) => { if (e.key === 'Enter') openForm(r); } },
        cfg.columns.map((c) => h('td', {}, c.render ? c.render(r) : r[c.key] ?? '—'))))
        : [h('tr', {}, h('td', { colspan: cfg.columns.length }, empty()))]));
    };
    q.addEventListener('input', debounce(draw, 150));

    async function load() {
      const { data, error } = await sb.from(cfg.table).select(cfg.select || '*').order(cfg.order || 'created_at', { ascending: cfg.ascending !== false });
      if (error) { toast(friendly(error), 'bad'); return; }
      rows = data; draw();
    }

    async function openForm(row) {
      const fields = cfg.fieldsAsync ? await cfg.fieldsAsync() : cfg.fields;
      const form = buildForm(fields, cfg.toForm ? cfg.toForm(row) : row || {});
      const m = modal({
        title: row ? `Edit ${cfg.singular}` : `New ${cfg.singular}`, body: form.el,
        actions: [
          { label: 'Cancel', onClick: (c) => c() },
          ...(editable ? [{ label: 'Save', kind: 'pri', onClick: (c, btn) => {
            if (!form.validate()) return;
            run(btn, async () => {
              const values = form.values();
              let payload = cfg.toRow ? cfg.toRow(values, row) : { ...values };
              for (const k of cfg.virtual || []) delete payload[k];
              const q2 = row ? sb.from(cfg.table).update(payload).eq('id', row.id) : sb.from(cfg.table).insert(payload);
              const { data, error } = await q2.select('id').single();
              if (error) throw error;
              await cfg.afterSave?.(data.id, values, row);
              toast('Saved');
              c();
              load();
            });
          } }] : []),
        ],
      });
      return m;
    }

    await load();
  }

  return { render, destroy() { box = null; } };
}
