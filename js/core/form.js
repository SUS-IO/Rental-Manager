/* =====================================================================
   core/form.js  |  Config-driven form builder with validation
   ---------------------------------------------------------------------
   const f = WMS.form.build({
     sections: [{ title:'Customer', icon:'user', fields:[ {key,label,type,...}, ... ] }],
     values: existingRowOrEmpty
   });
   container.appendChild(f.el);
   f.validate()          -> true/false (shows red messages)
   f.values()            -> plain object of everything except files
   await f.collect(dir)  -> values + uploaded file paths   (call after validate)
   await f.finalize() / f.rollback()   -> clean up files after DB save succeeded / failed

   Field options:
     type: text | number | date | textarea | select | multiselect | segmented | phone | file | files
     required, requiredIf(values), showIf(values), span: 1|2|3,
     options: [..] or optionsGroup: 'relation' (admin editable list),
     transform: 'upper' | 'lower', placeholder, hint, max (files), min, pattern, validate(value, values)
   ===================================================================== */
(function () {
  const WMS = window.WMS;
  const { esc, icon, el } = WMS;

  const COUNTRY = [['+91', 'IN +91'], ['+1', 'US +1'], ['+44', 'UK +44'], ['+971', 'AE +971'], ['+94', 'LK +94'], ['+977', 'NP +977'], ['+880', 'BD +880'], ['+65', 'SG +65'], ['+60', 'MY +60'], ['+61', 'AU +61']];
  const isEmpty = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);

  function parsePhone(v) {
    v = String(v || '').replace(/[\s-]/g, ''); if (!v) return { cc: '+91', num: '' };
    const c = COUNTRY.map((x) => x[0]).sort((a, b) => b.length - a.length).find((cc) => v.indexOf(cc) === 0);
    return c ? { cc: c, num: v.slice(c.length) } : { cc: '+91', num: v.replace(/^\+/, '') };
  }
  WMS.validatePhone = (v) => {
    if (!v) return true; const p = parsePhone(v);
    if (p.cc === '+91') return /^[6-9]\d{9}$/.test(p.num);
    return /^\d{6,14}$/.test(p.num);
  };

  function makeField(def, form) {
    const f = { def, key: def.key, el: null, get: null, set: null, setError: null, isFile: false };
    const wrap = el('<div class="field"></div>');
    wrap.classList.add('span' + (def.span || 1));
    const label = el('<label>' + esc(def.label || '') + (def.required ? ' <span class="req">*</span>' : '') + '</label>');
    const err = el('<div class="err" hidden></div>');
    const hint = def.hint ? el('<div class="hint">' + esc(def.hint) + '</div>') : null;
    let control, getter, setter;
    const fire = () => { err.hidden = true; wrap.classList.remove('invalid'); form._changed(def.key); };

    switch (def.type) {
      case 'textarea': {
        control = el('<textarea class="txa" rows="3"></textarea>'); control.placeholder = def.placeholder || '';
        control.addEventListener('input', fire); getter = () => control.value.trim(); setter = (v) => { control.value = v == null ? '' : v; }; break;
      }
      case 'select': {
        control = el('<select class="sel"></select>');
        const fill = (keep) => {
          const cur = keep !== undefined ? keep : control.value;
          const opts = def.optionsGroup ? WMS.options.get(def.optionsGroup) : (typeof def.options === 'function' ? def.options() : def.options || []);
          const list = opts.slice(); if (cur && list.indexOf(cur) < 0) list.push(cur);
          control.innerHTML = '<option value="">' + esc(def.placeholder || 'Select…') + '</option>' + list.map((o) => '<option>' + esc(o) + '</option>').join('');
          control.value = cur || '';
        };
        fill(''); f.refresh = fill; control.addEventListener('change', fire);
        getter = () => control.value; setter = (v) => { fill(v == null ? '' : v); };
        if (def.optionsGroup && WMS.auth.isAdmin()) {
          const add = el('<button type="button" class="label-add" title="Add a new option to this list">+ Add</button>'); label.appendChild(add);
          add.onclick = async () => {
            const name = await WMS.ui.prompt({ title: 'Add option', label: (def.label || 'Option') + ' — new value', okText: 'Add' }); if (!name) return;
            try { await WMS.options.add(def.optionsGroup, name); fill(name); fire(); WMS.notify.success('Option added', name); } catch (e) { WMS.notify.error('Could not add', e.message); }
          };
        }
        break;
      }
      case 'multiselect': {
        control = el('<div class="chips"></div>'); let sel = [];
        const draw = () => {
          const opts = def.optionsGroup ? WMS.options.get(def.optionsGroup) : def.options || [];
          const all = opts.concat(sel.filter((s) => opts.indexOf(s) < 0));
          control.innerHTML = '';
          all.forEach((o) => { const b = el('<button type="button" class="chip-opt' + (sel.indexOf(o) > -1 ? ' on' : '') + '">' + (sel.indexOf(o) > -1 ? icon('check') : '') + esc(o) + '</button>'); b.onclick = () => { sel = sel.indexOf(o) > -1 ? sel.filter((x) => x !== o) : sel.concat(o); draw(); fire(); }; control.appendChild(b); });
        };
        draw(); getter = () => sel.slice(); setter = (v) => { sel = Array.isArray(v) ? v.slice() : []; draw(); };
        if (def.optionsGroup && WMS.auth.isAdmin()) {
          const add = el('<button type="button" class="label-add">+ Add</button>'); label.appendChild(add);
          add.onclick = async () => { const name = await WMS.ui.prompt({ title: 'Add option', label: 'New value', okText: 'Add' }); if (!name) return; try { await WMS.options.add(def.optionsGroup, name); sel.push(name); draw(); fire(); } catch (e) { WMS.notify.error('Could not add', e.message); } };
        }
        break;
      }
      case 'segmented': {
        control = el('<div class="seg"></div>'); let val = def.default || '';
        const draw = () => {
          const opts = def.optionsGroup ? WMS.options.get(def.optionsGroup) : def.options || [];
          const list = opts.slice(); if (val && list.indexOf(val) < 0) list.push(val);
          control.innerHTML = ''; list.forEach((o) => { const b = el('<button type="button" class="' + (o === val ? 'on' : '') + '">' + esc(o) + '</button>'); b.onclick = () => { val = o; draw(); fire(); }; control.appendChild(b); });
        };
        draw(); getter = () => val; setter = (v) => { val = v || def.default || ''; draw(); };
        break;
      }
      case 'phone': {
        control = el('<div class="phone-wrap"><select class="sel">' + COUNTRY.map((c) => '<option value="' + c[0] + '">' + c[1] + '</option>').join('') + '</select><input class="inp" type="tel" inputmode="numeric" autocomplete="off" placeholder="' + esc(def.placeholder || 'Mobile number') + '"></div>');
        const cc = control.querySelector('select'), num = control.querySelector('input');
        num.addEventListener('input', () => { num.value = num.value.replace(/[^\d]/g, '').slice(0, 14); fire(); }); cc.addEventListener('change', fire);
        getter = () => (num.value ? cc.value + num.value : ''); setter = (v) => { const p = parsePhone(v); cc.value = p.cc; num.value = p.num; };
        f.focusEl = num; break;
      }
      case 'file': case 'files': {
        f.isFile = true; const fl = WMS.files.field({ max: def.type === 'files' ? (def.max || 5) : 1 });
        control = fl.el; f.file = fl; fl.onChange = fire; getter = () => fl.getValue(); setter = (v) => fl.setValue(v); break;
      }
      default: { // text, number, date
        const t = def.type === 'number' ? 'number' : def.type === 'date' ? 'date' : 'text';
        control = el('<input class="inp" type="' + t + '" autocomplete="off">');
        if (def.type === 'number') { control.inputMode = 'decimal'; control.step = def.step || 'any'; if (def.min != null) control.min = def.min; if (def.max != null) control.max = def.max; }
        control.placeholder = def.placeholder || '';
        control.addEventListener('input', () => {
          if (def.transform === 'upper') { const p = control.selectionStart; control.value = control.value.toUpperCase().replace(/\s+/g, ''); try { control.setSelectionRange(p, p); } catch (e) { /* ignore */ } }
          if (def.transform === 'lower') control.value = control.value.toLowerCase();
          fire();
        });
        getter = () => { const v = control.value.trim(); if (def.type === 'number') return v === '' ? null : Number(v); return v; };
        setter = (v) => { control.value = v == null ? '' : v; };
      }
    }
    if (def.readOnly) { control.setAttribute('readonly', 'readonly'); }
    wrap.appendChild(label); wrap.appendChild(control); if (hint) wrap.appendChild(hint); wrap.appendChild(err);
    f.el = wrap; f.get = getter; f.set = setter;
    f.setError = (m) => { err.textContent = m || ''; err.hidden = !m; wrap.classList.toggle('invalid', !!m); };
    f.show = (v) => { wrap.hidden = !v; f.visible = v; }; f.visible = true;
    f.focus = () => { const x = f.focusEl || (control.querySelector ? control.querySelector('input,select,textarea,button') : null) || control; if (x.focus) x.focus({ preventScroll: true }); };
    return f;
  }

  WMS.form = {
    build(cfg) {
      const form = { fields: {}, el: el('<div class="wms-form"></div>') };
      const sections = cfg.sections || [{ fields: cfg.fields }];
      form._changed = (key) => { applyVisibility(); cfg.onChange && cfg.onChange(key, form.values()); };

      sections.forEach((sec) => {
        const box = el('<section class="card form-section">' + (sec.title ? '<h3>' + (sec.icon ? icon(sec.icon) : '') + esc(sec.title) + '</h3>' : '') + '<div class="fgrid"></div></section>');
        const grid = box.querySelector('.fgrid');
        sec.fields.forEach((def) => { const fld = makeField(def, form); form.fields[def.key] = fld; grid.appendChild(fld.el); });
        if (cfg.plain) { box.className = ''; box.style.cssText = ''; }
        form.el.appendChild(box);
      });

      function applyVisibility() {
        const vals = rawValues();
        Object.values(form.fields).forEach((fld) => { if (fld.def.showIf) fld.show(!!fld.def.showIf(vals)); });
        // hide whole section if all its fields are hidden
        Array.from(form.el.children).forEach((sec) => { sec.hidden = Array.from(sec.querySelectorAll('.field')).every((e) => e.hidden); });
      }
      function rawValues() { const v = {}; Object.values(form.fields).forEach((f) => { v[f.key] = f.isFile ? (f.file.hasValue() ? 'yes' : null) : f.get(); }); return v; }

      form.values = () => {
        const v = {};
        Object.values(form.fields).forEach((f) => {
          if (f.isFile) return;
          let x = f.visible ? f.get() : (f.def.type === 'multiselect' ? [] : null);
          if (x === '' && f.def.type !== 'text' && f.def.type !== 'textarea') x = null;
          if (x === '') x = null; v[f.key] = x;
        });
        return v;
      };
      form.setValues = (vals) => {
        vals = vals || {}; Object.values(form.fields).forEach((f) => { const v = vals[f.key]; if (v !== undefined) f.set(v); else if (f.def.default !== undefined) f.set(f.def.default); });
        applyVisibility();
      };
      form.validate = () => {
        const vals = rawValues(); let first = null;
        Object.values(form.fields).forEach((f) => {
          f.setError(''); if (!f.visible) return;
          const d = f.def, v = vals[f.key];
          const req = d.required || (d.requiredIf && d.requiredIf(vals));
          let msg = '';
          if (req && isEmpty(v)) msg = d.type === 'file' || d.type === 'files' ? 'Please add a photo / file' : 'This field is required';
          else if (!isEmpty(v)) {
            if (d.type === 'phone' && !WMS.validatePhone(v)) msg = String(v).indexOf('+91') === 0 ? 'Enter a valid 10-digit Indian mobile number' : 'Enter a valid mobile number';
            else if (d.type === 'number' && (isNaN(v) || (d.min != null && v < d.min))) msg = 'Enter a valid number' + (d.min != null ? ' (min ' + d.min + ')' : '');
            else if (d.pattern && !new RegExp(d.pattern).test(v)) msg = d.patternMsg || 'Invalid format';
            else if (d.validate) msg = d.validate(v, vals) || '';
          }
          if (msg) { f.setError(msg); if (!first) first = f; }
        });
        if (first) { first.el.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => first.focus && first.focus(), 250); WMS.sound.play('error'); }
        return !first;
      };
      /* upload files (if any) and return the full record values */
      form.collect = async (folder) => {
        const v = form.values();
        for (const f of Object.values(form.fields)) { if (f.isFile) v[f.key] = f.visible ? await f.file.commit(folder) : (f.def.type === 'files' ? [] : null); }
        return v;
      };
      const eachFile = (fn) => Object.values(form.fields).filter((f) => f.isFile).map((f) => fn(f.file));
      form.finalize = () => Promise.all(eachFile((x) => x.finalize()));
      form.rollback = () => Promise.all(eachFile((x) => x.rollback()));
      form.refreshOptions = () => Object.values(form.fields).forEach((f) => f.refresh && f.refresh());
      form.setDisabled = (d) => form.el.querySelectorAll('input,select,textarea,button').forEach((x) => { x.disabled = d; });

      form.setValues(cfg.values || {}); applyVisibility();
      return form;
    }
  };
})();
