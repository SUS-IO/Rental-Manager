/* =====================================================================
   core/settings.js  |  App-wide settings (Admin edits them in Admin > Settings)
   ===================================================================== */
(function () {
  const WMS = window.WMS;
  WMS.settings = {
    defaults: { company_name: 'Motorcycle Rental', image_max_kb: 200, image_max_px: 1600, pdf_max_kb: 1024, pdf_compress: true, sound_enabled: true },
    async load() {
      const s = Object.assign({}, this.defaults);
      try {
        const { data } = await WMS.sb.from('app_settings').select('key,value');
        (data || []).forEach((r) => { s[r.key] = r.value; });
      } catch (e) { console.warn('settings not loaded', e); }
      WMS.state.settings = s; return s;
    },
    get(k) { const v = WMS.state.settings[k]; return v === undefined ? this.defaults[k] : v; },
    async save(obj) {
      const rows = Object.keys(obj).map((k) => ({ key: k, value: obj[k], updated_by: WMS.state.user && WMS.state.user.id }));
      await WMS.api.run(WMS.sb.from('app_settings').upsert(rows, { onConflict: 'key' }));
      Object.assign(WMS.state.settings, obj); WMS.emit('settings');
    }
  };
})();
