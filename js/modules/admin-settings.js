/* modules/admin-settings.js | App-wide settings incl. image / PDF size limits */
(function () {
  const WMS = window.WMS; const { esc, icon, el } = WMS;
  WMS.modules.register({
    id: 'admin-settings', title: 'Settings', subtitle: 'Company, uploads and sounds', icon: 'settings', group: 'Admin', order: 130, adminOnly: true,
    render(root) {
      root.appendChild(WMS.ui.pageHead('Settings', 'Applies to everyone immediately after saving'));
      const S = WMS.settings;
      const f = WMS.form.build({ values: { company_name: S.get('company_name'), image_max_kb: S.get('image_max_kb'), image_max_px: S.get('image_max_px'), pdf_max_kb: S.get('pdf_max_kb'), pdf_compress: S.get('pdf_compress') ? 'Compress automatically' : 'Reject if too big', sound_enabled: S.get('sound_enabled') ? 'On' : 'Off' },
        sections: [
          { title: 'Company', icon: 'house', fields: [{ key: 'company_name', label: 'Company name', type: 'text', required: true, span: 2 }, { key: 'sound_enabled', label: 'Notification sounds (everyone)', type: 'segmented', options: ['On', 'Off'] }] },
          { title: 'Photo uploads', icon: 'camera', fields: [
            { key: 'image_max_kb', label: 'Max size per photo (KB)', type: 'number', min: 30, required: true, hint: 'Photos are shrunk automatically to this size, keeping them clear. 150–300 KB is a good range.' },
            { key: 'image_max_px', label: 'Longest side (pixels)', type: 'number', min: 600, required: true, hint: '1600 is sharp enough to read IDs.' }] },
          { title: 'PDF uploads', icon: 'file-text', fields: [
            { key: 'pdf_max_kb', label: 'Max size per PDF (KB)', type: 'number', min: 100, required: true, hint: '1024 KB = 1 MB. Hard cap in the database is 10 MB.' },
            { key: 'pdf_compress', label: 'If a PDF is bigger', type: 'segmented', options: ['Compress automatically', 'Reject if too big'], span: 2, hint: 'Compressing turns pages into images, so text can no longer be selected.' }] }] });
      root.appendChild(f.el);
      const save = WMS.ui.btn('Save settings', 'check', 'primary', async () => {
        if (!f.validate()) return; const v = f.values();
        try { await S.save({ company_name: v.company_name, image_max_kb: v.image_max_kb, image_max_px: v.image_max_px, pdf_max_kb: v.pdf_max_kb, pdf_compress: v.pdf_compress === 'Compress automatically', sound_enabled: v.sound_enabled === 'On' }); WMS.notify.success('Settings saved', 'Active for everyone'); }
        catch (e) { WMS.notify.error('Could not save', e.message); }
      });
      root.appendChild(el('<div class="form-actions"></div>')).append(WMS.ui.btn('Play test sound', 'volume-2', '', () => { WMS.sound.play('success'); }), save);

      // try-it box: shows what a photo/PDF becomes with the CURRENT (saved) limits
      const t = el('<div class="card pad" style="margin-top:14px"><h3 style="margin-bottom:6px">' + icon('zoom-in') + ' Test compression</h3><p class="muted" style="margin-bottom:12px">Pick a photo or PDF to see its size before and after (nothing is uploaded). Uses the saved limits.</p><div class="row wrap"><button class="btn" id="tp">' + icon('upload') + 'Choose file</button><span id="tr" class="muted"></span></div><input type="file" hidden accept="image/*,application/pdf"></div>');
      const inp = t.querySelector('input'); t.querySelector('#tp').onclick = () => inp.click();
      inp.onchange = async () => {
        const file = inp.files[0]; if (!file) return; const out = t.querySelector('#tr'); out.textContent = 'Working…';
        try { const r = await WMS.files.prepare(file, (m) => (out.textContent = m)); out.innerHTML = '<b>' + WMS.fmt.bytes(r.origSize) + '</b> → <b style="color:var(--success)">' + WMS.fmt.bytes(r.size) + '</b>'; } catch (e) { out.textContent = e.message; } inp.value = '';
      };
      root.appendChild(t);
    }
  });
})();
