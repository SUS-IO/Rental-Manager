/* =====================================================================
   core/excel.js  |  Excel export + guided import (uses vendor/xlsx.full.min.js)
     WMS.excel.exportRows(filename, headers, rows)
     WMS.excel.importWizard({...})      // see vehicles.js for a complete example
   ===================================================================== */
(function () {
  const WMS = window.WMS;
  const { esc, icon, el } = WMS;
  const norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]/g, '');
  const pad = (n) => String(n).padStart(2, '0');

  function needXLSX() { if (!window.XLSX) throw new Error('Excel library not loaded (vendor/xlsx.full.min.js).'); return window.XLSX; }

  function buildBook(headers, rows, sheetName) {
    const X = needXLSX();
    const ws = X.utils.aoa_to_sheet([headers].concat(rows), { cellDates: true });
    ws['!cols'] = headers.map((h, i) => ({ wch: Math.min(40, Math.max(String(h).length, ...rows.slice(0, 200).map((r) => String(r[i] == null ? '' : r[i]).length)) + 2) }));
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, sheetName || 'Sheet1'); return wb;
  }
  const dateStamp = () => { const d = new Date(); return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()); };

  const excel = (WMS.excel = {
    exportRows(name, headers, rows, sheetName) {
      const X = needXLSX(); const wb = buildBook(headers, rows, sheetName);
      const out = X.write(wb, { bookType: 'xlsx', type: 'array', cellDates: true });
      WMS.ui.download(name + '-' + dateStamp() + '.xlsx', new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    },
    template(name, headers, sample) { excel.exportRows(name, headers, sample ? [sample] : [], 'Template'); },

    async readFile(file) {
      const X = needXLSX(); const buf = await file.arrayBuffer();
      const wb = X.read(buf, { type: 'array', cellDates: true });
      const ws = wb.Sheets[wb.SheetNames[0]]; if (!ws) throw new Error('The Excel file has no sheets.');
      const aoa = X.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true, blankrows: false });
      if (!aoa.length) throw new Error('The sheet is empty.');
      return { headers: aoa[0].map((h) => String(h).trim()), rows: aoa.slice(1).filter((r) => r.some((c) => String(c).trim() !== '')) };
    },

    /* convert a typed cell value; returns {v} or {err} */
    parseCell(col, raw) {
      const blank = raw === '' || raw == null;
      if (blank) return col.required ? { err: col.header + ' is required' } : { v: null };
      const t = col.type || 'text';
      if (t === 'text') { let v = String(raw).trim(); if (col.transform === 'upper') v = v.toUpperCase().replace(/\s+/g, ''); if (col.transform === 'lower') v = v.toLowerCase(); return { v }; }
      if (t === 'int' || t === 'number') {
        const n = Number(String(raw).replace(/,/g, '').trim());
        if (isNaN(n)) return { err: col.header + ' must be a number' };
        if (t === 'int' && !Number.isInteger(n)) return { err: col.header + ' must be a whole number' };
        return { v: n };
      }
      if (t === 'date') {
        let d = raw;
        if (!(d instanceof Date)) {
          const s = String(d).trim(); let m;
          if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12));
          else if ((m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/.exec(s))) d = new Date(Date.UTC(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2] - 1, +m[1], 12));
          else { const p = new Date(s); if (isNaN(p)) return { err: col.header + ' is not a valid date (use DD/MM/YYYY)' }; d = p; }
          return { v: d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) };
        }
        if (isNaN(d)) return { err: col.header + ' is not a valid date' };
        const x = new Date(d.getTime() + 12 * 3600 * 1000);   // noon shift avoids time-zone off-by-one-day
        return { v: x.getUTCFullYear() + '-' + pad(x.getUTCMonth() + 1) + '-' + pad(x.getUTCDate()) };
      }
      if (t === 'list') {
        const allowed = (typeof col.list === 'function' ? col.list() : col.list) || [];
        const parts = String(raw).split(/[,;/|]+/).map((x) => x.trim()).filter(Boolean), out = [];
        for (const p of parts) {
          const hit = allowed.find((a) => norm(a) === norm(p));
          if (!hit) { if (col.strict === false) { out.push(p); continue; } return { err: col.header + ': "' + p + '" is not allowed (use ' + allowed.join(', ') + ')' }; }
          if (out.indexOf(hit) < 0) out.push(hit);
        }
        return { v: out };
      }
      if (t === 'phone') {
        let s = String(raw).replace(/[^\d+]/g, ''); if (/^\d{10}$/.test(s)) s = '+91' + s; else if (/^91\d{10}$/.test(s)) s = '+' + s;
        if (!WMS.validatePhone(s)) return { err: col.header + ' is not a valid phone number' }; return { v: s };
      }
      return { v: raw };
    },

    /* Insert / upsert rows in batches; if a batch fails, retry row-by-row to find the bad rows.
       returns { ok, errors:[{index,message}] }  */
    async batchSave(table, rows, opt, onProgress) {
      opt = opt || {}; const size = 100; let ok = 0; const errors = [];
      const write = (chunk) => opt.update ? WMS.sb.from(table).upsert(chunk, { onConflict: opt.onConflict }) : WMS.sb.from(table).insert(chunk);
      for (let i = 0; i < rows.length; i += size) {
        const chunk = rows.slice(i, i + size);
        const { error } = await write(chunk);
        if (!error) ok += chunk.length;
        else {
          for (let j = 0; j < chunk.length; j++) {
            const r = await write([chunk[j]]);
            if (r.error) errors.push({ index: i + j, message: WMS.api.friendly(r.error) }); else ok++;
          }
        }
        onProgress && onProgress(Math.min(rows.length, i + size), rows.length);
      }
      return { ok, errors };
    },
    /* fetch every value of one column (lower-cased) -> Set, for duplicate detection */
    async existingKeys(table, col) {
      const set = new Set(); let from = 0;
      for (;;) {
        const { data, error } = await WMS.sb.from(table).select(col).range(from, from + 999); if (error) throw error;
        data.forEach((r) => r[col] != null && set.add(String(r[col]).toLowerCase())); if (data.length < 1000) break; from += 1000;
      }
      return set;
    },

    /* =================================================================
       importWizard(cfg)
         title, columns:[{key, header, aliases:[], required, type, list, transform, validate(v,row)}]
         keyField            -> column key used to detect duplicates (e.g. 'vehicle_number')
         loadExisting()      -> Promise<Set of existing key values>   (optional)
         allowUpdate         -> true: offer "update existing rows"; false: existing keys are errors
         save(rows, {update}, onProgress(done,total)) -> Promise<{ ok:Number, errors:[{index,message}], download?:{filename,headers,rows} }>
         templateName, sampleRow:[..], onDone()
       ================================================================= */
    importWizard(cfg) {
      let parsed = null, valid = [], bad = [], existing = new Set(), ctl = null, step = 1;
      const body = el('<div></div>');
      const stepsEl = el('<div class="steps"><span>1 · Choose file</span><span>2 · Check</span><span>3 · Import</span></div>');
      const content = el('<div></div>'); body.append(stepsEl, content);
      const setStep = (n) => { step = n; Array.from(stepsEl.children).forEach((s, i) => { s.className = i + 1 === n ? 'on' : i + 1 < n ? 'done' : ''; }); };
      const headers = cfg.columns.map((c) => c.header);

      function renderPick() {
        setStep(1);
        content.innerHTML = '';
        const colsHtml = cfg.columns.map((c) => '<span class="badge plain ' + (c.required ? 'b-info' : '') + '">' + esc(c.header) + (c.required ? ' *' : '') + '</span>').join(' ');
        const box = el('<div><div class="dz" style="text-align:center;padding:26px 14px"><div class="dz-hint">' + icon('file-spreadsheet') + 'Drop your Excel file (.xlsx) here, or click the button</div><div class="dz-btns"><button class="btn primary" type="button">' + icon('upload') + 'Choose Excel file</button><button class="btn" type="button" data-t>' + icon('download') + 'Download template</button></div><input type="file" hidden accept=".xlsx,.xls,.csv"></div>' +
          '<p class="muted" style="margin:14px 0 8px;font-size:12.5px">Columns in the first row (the order does not matter; * = required):</p><div class="row wrap" style="gap:6px">' + colsHtml + '</div></div>');
        const inp = box.querySelector('input'), dz = box.querySelector('.dz');
        box.querySelector('.btn.primary').onclick = () => inp.click();
        box.querySelector('[data-t]').onclick = () => excel.template(cfg.templateName || 'template', headers, cfg.sampleRow);
        inp.onchange = () => inp.files[0] && handle(inp.files[0]);
        ['dragenter', 'dragover'].forEach((e) => dz.addEventListener(e, (ev) => { ev.preventDefault(); dz.classList.add('over'); }));
        ['dragleave', 'drop'].forEach((e) => dz.addEventListener(e, (ev) => { ev.preventDefault(); dz.classList.remove('over'); }));
        dz.addEventListener('drop', (ev) => ev.dataTransfer.files[0] && handle(ev.dataTransfer.files[0]));
        content.appendChild(box); setFooter([{ label: 'Close', onClick: () => {} }]);
      }

      async function handle(file) {
        try {
          const data = await excel.readFile(file);
          const map = {}; const missing = [];
          cfg.columns.forEach((c) => {
            const names = [c.header].concat(c.aliases || []).map(norm);
            const idx = data.headers.findIndex((h) => names.indexOf(norm(h)) > -1);
            if (idx < 0) { if (c.required) missing.push(c.header); } else map[c.key] = idx;
          });
          if (missing.length) throw new Error('These required columns are missing in your file: ' + missing.join(', ') + '. Download the template to see the correct headings.');
          existing = cfg.loadExisting ? await cfg.loadExisting() : new Set();
          validateAll(data, map); renderReview(file.name);
        } catch (e) { WMS.notify.error('Cannot read file', e.message); }
      }

      function validateAll(data, map) {
        valid = []; bad = []; const seen = new Map(); const kc = cfg.columns.find((c) => c.key === cfg.keyField);
        data.rows.forEach((r, i) => {
          const rowNo = i + 2, rec = {}, errs = [];
          cfg.columns.forEach((c) => {
            const raw = map[c.key] == null ? '' : r[map[c.key]];
            const res = excel.parseCell(c, raw); if (res.err) errs.push(res.err); else {
              rec[c.key] = res.v;
              if (c.validate && res.v != null) { const m = c.validate(res.v, rec); if (m) errs.push(m); }
            }
          });
          if (cfg.keyField && rec[cfg.keyField] != null) {
            const k = String(rec[cfg.keyField]).toLowerCase();
            if (seen.has(k)) errs.push((kc ? kc.header : 'Key') + ' repeated in this file (also row ' + seen.get(k) + ')'); else seen.set(k, rowNo);
            if (existing.has(k) && !cfg.allowUpdate) errs.push((kc ? kc.header : 'Key') + ' already exists');
            rec.__exists = existing.has(k);
          }
          const item = { rowNo, rec, errs, raw: r }; (errs.length ? bad : valid).push(item);
        });
        parsed = { data, map };
      }

      function renderReview(fname) {
        setStep(2); content.innerHTML = '';
        const updCount = valid.filter((v) => v.rec.__exists).length, newCount = valid.length - updCount;
        const box = el('<div><p class="muted" style="margin-bottom:8px">File: <b>' + esc(fname) + '</b></p><div class="sumbox"><div><b>' + (valid.length + bad.length) + '</b>rows found</div><div class="ok"><b>' + valid.length + '</b>ready to import' + (cfg.allowUpdate ? ' (' + newCount + ' new, ' + updCount + ' existing)' : '') + '</div><div class="bad"><b>' + bad.length + '</b>with problems (skipped)</div></div></div>');
        if (cfg.allowUpdate && updCount) box.appendChild(el('<label class="chip-opt on" style="margin-bottom:12px"><input type="checkbox" id="upd" checked style="accent-color:var(--primary)"> Update the ' + updCount + ' existing record(s) that have the same ' + esc((cfg.columns.find((c) => c.key === cfg.keyField) || {}).header || 'key') + '</label>'));
        const keys = cfg.columns.slice(0, 4);
        const rows = bad.concat(valid).slice(0, 150);
        const tbl = el('<div class="prev-wrap"><table><thead><tr><th>Row</th>' + keys.map((c) => '<th>' + esc(c.header) + '</th>').join('') + '<th>Result</th></tr></thead><tbody>' +
          rows.map((x) => '<tr class="' + (x.errs.length ? 'bad' : '') + '"><td>' + x.rowNo + '</td>' + keys.map((c) => '<td>' + esc(x.rec[c.key] == null ? '' : Array.isArray(x.rec[c.key]) ? x.rec[c.key].join(', ') : x.rec[c.key]) + '</td>').join('') + '<td class="' + (x.errs.length ? 'errtxt' : '') + '">' + (x.errs.length ? esc(x.errs.join('; ')) : (x.rec.__exists ? 'Update' : 'New')) + '</td></tr>').join('') + '</tbody></table></div>');
        box.appendChild(tbl); if (valid.length + bad.length > 150) box.appendChild(el('<p class="muted" style="margin-top:6px;font-size:12px">Showing the first 150 rows (problems first).</p>'));
        content.appendChild(box);
        setFooter([
          { label: 'Back', close: false, onClick: () => { renderPick(); return false; } },
          { label: valid.length ? 'Import ' + valid.length + ' row(s)' : 'Nothing to import', cls: 'primary', close: false, onClick: async (c, btn) => { if (!valid.length) return false; await runImport(!!(content.querySelector('#upd') || { checked: false }).checked); return false; } }
        ]);
        if (bad.length) box.insertBefore(el('<div class="callout warning">' + icon('triangle-alert') + '<div>Rows with problems will be skipped. Fix them in Excel and import again, or continue with the valid rows.</div></div>'), box.children[1]);
      }

      async function runImport(update) {
        setStep(3); content.innerHTML = '<p style="margin-bottom:10px"><b>Importing…</b> please keep this window open.</p><div class="progress"><i></i></div><p class="muted" id="ptxt" style="margin-top:8px"></p>';
        setFooter([]);
        const bar = content.querySelector('.progress i'), txt = content.querySelector('#ptxt');
        const rows = valid.map((v) => { const r = Object.assign({}, v.rec); delete r.__exists; return r; });
        let res;
        try { res = await cfg.save(rows, { update }, (d, t) => { bar.style.width = Math.round((d / t) * 100) + '%'; txt.textContent = d + ' of ' + t; }); }
        catch (e) { res = { ok: 0, errors: [{ index: -1, message: e.message }] }; }
        const failed = (res.errors || []).map((e) => ({ rowNo: e.index >= 0 && valid[e.index] ? valid[e.index].rowNo : '—', msg: e.message }));
        content.innerHTML = '';
        const sum = el('<div><div class="sumbox"><div class="ok"><b>' + res.ok + '</b>imported</div><div class="bad"><b>' + (failed.length + bad.length) + '</b>not imported</div></div></div>');
        if (failed.length) sum.appendChild(el('<div class="callout danger">' + icon('circle-alert') + '<div>' + failed.slice(0, 6).map((f) => 'Row ' + f.rowNo + ': ' + esc(f.msg)).join('<br>') + (failed.length > 6 ? '<br>…and ' + (failed.length - 6) + ' more (see error report)' : '') + '</div></div>'));
        if (res.ok) { WMS.notify.success('Import finished', res.ok + ' row(s) imported'); cfg.onDone && cfg.onDone(); }
        content.appendChild(sum);
        const f = [{ label: 'Done', cls: 'primary', onClick: () => {} }];
        const allBad = bad.map((b) => [b.rowNo, b.errs.join('; ')]).concat(failed.map((x) => [x.rowNo, x.msg]));
        if (allBad.length) f.unshift({ label: 'Download error report', icon: 'download', close: false, onClick: () => { excel.exportRows((cfg.templateName || 'import') + '-errors', ['Row', 'Problem'], allBad, 'Errors'); return false; } });
        if (res.download) f.unshift({ label: res.download.label || 'Download list', icon: 'download', close: false, onClick: () => { excel.exportRows(res.download.filename, res.download.headers, res.download.rows, 'Sheet1'); return false; } });
        setFooter(f);
      }

      function setFooter(btns) {
        if (!ctl) return;
        let foot = ctl.modal.querySelector('footer'); if (foot) foot.remove();
        if (!btns.length) return;
        foot = el('<footer></footer>');
        btns.forEach((b) => {
          const btn = el('<button type="button" class="btn ' + (b.cls || '') + '">' + (b.icon ? icon(b.icon) : '') + esc(b.label) + '</button>');
          btn.onclick = async () => { btn.classList.add('busy'); try { const r = await b.onClick(ctl, btn); if (r !== false && b.close !== false) ctl.close(); } finally { btn.classList.remove('busy'); } };
          foot.appendChild(btn);
        });
        ctl.modal.appendChild(foot);
      }

      ctl = WMS.ui.modal({ title: cfg.title || 'Import from Excel', size: 'lg', body, backdropClose: false });
      renderPick();
    }
  });
})();
