import { h } from './utils.js';
import { signedUrl } from './images.js';

/*
 buildForm(fields, initial) -> { el, values(), setValues(v), validate() }
 field: { name, label, type, required, options, hint, full, min, max, upper, showIf(values), validate(value, all), max (photos) }
 types: text tel email password number date datetime-local textarea select checkbox photo photos
 section heading: { section: 'Title', showIf }
 photo value:  { path, file }      photos value: { paths:[], files:[] }
*/
export function buildForm(fields, initial = {}) {
  const root = h('div', { class: 'form' });
  const ctrls = [];

  for (const f of fields) {
    if (f.section) {
      const el = h('h4', { class: 'form-sec' }, f.section);
      root.append(el);
      ctrls.push({ f, wrap: el, section: true });
      continue;
    }
    const c = control(f, initial[f.name], refresh);
    c.f = f;
    root.append(c.wrap);
    ctrls.push(c);
  }

  function values() {
    const v = {};
    for (const c of ctrls) if (!c.section) v[c.f.name] = c.get();
    return v;
  }
  function refresh() {
    const v = values();
    for (const c of ctrls) if (c.f.showIf) c.wrap.hidden = !c.f.showIf(v);
  }
  function setValues(v) {
    for (const c of ctrls) if (!c.section && c.f.name in v) c.set(v[c.f.name]);
    refresh();
  }
  function validate() {
    const v = values();
    let first = null;
    for (const c of ctrls) {
      if (c.section) continue;
      c.error('');
      if (c.wrap.hidden) continue;
      const msg = check(c.f, v[c.f.name], v);
      if (msg) { c.error(msg); first ||= c.wrap; }
    }
    first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return !first;
  }

  refresh();
  return { el: root, values, setValues, validate };
}

function isEmpty(f, v) {
  if (f.type === 'photo') return !v?.path && !v?.file;
  if (f.type === 'photos') return !((v?.paths?.length || 0) + (v?.files?.length || 0));
  if (f.type === 'checkbox') return false;
  return v == null || String(v).trim() === '';
}

function check(f, v, all) {
  if (f.required && isEmpty(f, v)) return 'Required';
  if (!isEmpty(f, v)) {
    if (f.type === 'number') {
      if (f.min != null && v < f.min) return `Min ${f.min}`;
      if (f.max != null && v > f.max) return `Max ${f.max}`;
    }
    if (f.type === 'tel' && !/^[+0-9][0-9 \-]{6,14}$/.test(String(v).trim())) return 'Enter a valid number';
    if (f.type === 'email' && !/^\S+@\S+\.\S+$/.test(v)) return 'Enter a valid email';
    if (f.type === 'password' && String(v).length < 8) return 'At least 8 characters';
    if (f.pattern && !f.pattern.test(String(v))) return f.patternMsg || 'Not valid';
  }
  return f.validate?.(v, all) || '';
}

function optionList(f) {
  const opts = (f.options || []).map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  return opts.map((o) => h('option', { value: o.value }, o.label));
}

function control(f, init, onChange) {
  const errEl = h('div', { class: 'err', role: 'alert' });
  const wrap = h('div', { class: 'field' + (f.full ? ' full' : '') + (f.type === 'checkbox' ? ' chk' : '') });
  const id = 'f_' + f.name + '_' + Math.random().toString(36).slice(2, 6);
  const label = h('label', { for: id }, f.label, f.required ? h('span', { class: 'req' }, ' *') : null);
  const hint = f.hint ? h('div', { class: 'hint' }, f.hint) : null;
  const error = (m) => { errEl.textContent = m; wrap.classList.toggle('bad', !!m); };

  if (f.type === 'photo') {
    let val = { path: typeof init === 'string' ? init : init?.path || '', file: null };
    const pv = h('img', { class: 'pv', alt: '' });
    const input = h('input', { type: 'file', accept: 'image/*', hidden: true, id });
    const btn = h('button', { class: 'btn sm', type: 'button', onClick: () => input.click() });
    const show = async () => {
      btn.textContent = val.path || val.file ? 'Change photo' : 'Add photo';
      if (val.file) pv.src = URL.createObjectURL(val.file);
      else if (val.path) pv.src = await signedUrl(val.path);
      else pv.removeAttribute('src');
    };
    input.addEventListener('change', () => { val = { path: val.path, file: input.files[0] || null }; show(); onChange(); });
    show();
    wrap.append(label, h('div', { class: 'photo' }, pv, btn, input), hint, errEl);
    return { wrap, get: () => val, set: (v) => { val = { path: typeof v === 'string' ? v : v?.path || '', file: v?.file || null }; show(); }, error };
  }

  if (f.type === 'photos') {
    const max = f.max || 5;
    let val = { paths: [...(init?.paths || init || [])], files: [] };
    const list = h('div', { class: 'photos' });
    const input = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, id });
    const add = h('button', { class: 'btn sm', type: 'button', onClick: () => input.click() }, 'Add photos');
    const draw = async () => {
      list.replaceChildren();
      const total = val.paths.length + val.files.length;
      for (const [i, p] of val.paths.entries()) list.append(await thumb(await signedUrl(p), () => { val.paths.splice(i, 1); draw(); onChange(); }));
      for (const [i, file] of val.files.entries()) list.append(await thumb(URL.createObjectURL(file), () => { val.files.splice(i, 1); draw(); onChange(); }));
      add.hidden = total >= max;
      list.append(add);
    };
    input.addEventListener('change', () => {
      for (const file of input.files) if (val.paths.length + val.files.length < max) val.files.push(file);
      input.value = ''; draw(); onChange();
    });
    draw();
    wrap.append(label, list, input, h('div', { class: 'hint' }, `Up to ${max}`), errEl);
    return { wrap, get: () => val, set: (v) => { val = { paths: [...(v?.paths || [])], files: [] }; draw(); }, error };
  }

  let input;
  if (f.type === 'textarea') input = h('textarea', { id, rows: 3, placeholder: f.placeholder });
  else if (f.type === 'select') {
    input = h('select', { id }, h('option', { value: '' }, 'Select'), optionList(f));
  } else if (f.type === 'checkbox') input = h('input', { id, type: 'checkbox' });
  else {
    input = h('input', {
      id, type: f.type || 'text', placeholder: f.placeholder, autocomplete: 'off',
      inputMode: f.type === 'number' ? 'decimal' : f.type === 'tel' ? 'tel' : undefined,
    });
    if (f.type === 'number') { input.type = 'number'; input.step = f.step || 'any'; }
  }
  const set = (v) => {
    if (f.type === 'checkbox') input.checked = !!v;
    else input.value = v == null ? '' : f.type === 'datetime-local' ? toLocalInput(v) : v;
  };
  set(init ?? f.default);
  if (f.disabled) input.disabled = true;
  input.addEventListener('input', () => {
    if (f.upper && input.type === 'text') { const p = input.selectionStart; input.value = input.value.toUpperCase(); input.setSelectionRange(p, p); }
    onChange();
  });
  input.addEventListener('change', onChange);
  const get = () => {
    if (f.type === 'checkbox') return input.checked;
    if (f.type === 'number') return input.value === '' ? null : Number(input.value);
    if (f.type === 'datetime-local') return input.value ? new Date(input.value).toISOString() : null;
    return input.value.trim ? input.value.trim() : input.value;
  };
  if (f.type === 'checkbox') wrap.append(input, label, errEl);
  else wrap.append(label, input, hint, errEl);
  return { wrap, get, set, error };
}

function toLocalInput(iso) {
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

async function thumb(src, onRemove) {
  return h('div', { class: 'th' },
    h('img', { class: 'pv', src, alt: '', style: { width: '64px', height: '64px', borderRadius: '8px', objectFit: 'cover' } }),
    h('button', { type: 'button', 'aria-label': 'Remove photo', onClick: onRemove }, '×'));
}
