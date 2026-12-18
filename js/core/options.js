/* =====================================================================
   core/options.js  |  Admin-editable dropdown lists
     WMS.options.registerGroup('relation', 'Emergency contact relation')   // in any module file
     WMS.options.get('relation')  -> ['Father','Mother',...]
   Forms use  { type:'select', optionsGroup:'relation' }  and Admin automatically gets a "+ Add" button.
   ===================================================================== */
(function () {
  const WMS = window.WMS;
  WMS.options = {
    groups: {},          // key -> label (what the Admin screen lists)
    rows: [],            // every option row (incl. inactive) for the Admin screen
    registerGroup(key, label) { this.groups[key] = label; },
    async load() {
      try {
        const { data, error } = await WMS.sb.from('dropdown_options').select('*').order('sort_order').order('label');
        if (error) throw error; this.rows = data || [];
      } catch (e) { console.warn('options not loaded', e); this.rows = []; }
      WMS.emit('options');
    },
    get(group) {
      return this.rows.filter((r) => r.group_key === group && r.is_active).sort((a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label)).map((r) => r.label);
    },
    async add(group, label) {
      label = String(label).trim(); if (!label) return;
      const max = Math.max(0, ...this.rows.filter((r) => r.group_key === group).map((r) => r.sort_order));
      const { data } = await WMS.api.run(WMS.sb.from('dropdown_options').insert({ group_key: group, label, sort_order: max + 1 }).select().single());
      this.rows.push(data); WMS.emit('options'); return data;
    }
  };
})();
