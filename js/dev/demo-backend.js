/* =====================================================================
   dev/demo-backend.js | A tiny fake Supabase that runs inside the browser (open index.html?demo=1).
   Lets you try the app with no setup. Data lives in this browser only. Safe to delete this folder.
   ===================================================================== */
(function () {
  if (!(window.WMS_CONFIG && window.WMS_CONFIG.DEMO) && !/[?&]demo=1/.test(location.search)) return;
  const KEY = 'wms_demo_db';
  if (/[?&]reset=1/.test(location.search)) { try { localStorage.removeItem(KEY); sessionStorage.removeItem('wms_demo_sess'); } catch (e) { /* */ } }
  const uuid = () => crypto.randomUUID();
  const iso = (d) => (d || new Date()).toISOString();
  let DB, PW, SESS;
  const UNIQUE = { customers: ['mobile'], vehicles: ['vehicle_number'], helmets: ['helmet_id'], dropdown_options: ['group_key', 'label'], app_users: ['user_id'] };

  function seed() {
    const ids = { a: uuid(), b: uuid(), c: uuid() };
    DB = { roles: ['Admin', 'Controller', 'Manager', 'Delivery Executive', 'Tele Callers', 'Viewer'].map((n, i) => ({ name: n, sort_order: i + 1 })), app_users: [
      { id: ids.a, user_id: 'sfa00001', full_name: 'Carso', role: 'Admin', phone: null, is_active: true, must_change_password: true, last_login_at: null, created_at: iso() },
      { id: ids.b, user_id: 'sfa00002', full_name: 'Tiger', role: 'Controller', phone: null, is_active: true, must_change_password: false, last_login_at: null, created_at: iso() },
      { id: ids.c, user_id: 'sfa00005', full_name: 'Leo', role: 'Delivery Executive', phone: null, is_active: true, must_change_password: false, last_login_at: null, created_at: iso() }],
      dropdown_options: [], app_settings: [], vehicles: [], helmets: [], customers: [] };
    PW = { [ids.a]: 'Welcome@123', [ids.b]: 'Tiger@1234', [ids.c]: 'Leo@12345' }; SESS = [];
    const O = (g, arr) => arr.forEach((l, i) => DB.dropdown_options.push({ id: uuid(), group_key: g, label: l, sort_order: i + 1, is_active: true, created_at: iso() }));
    O('relation', ['Father', 'Mother', 'Spouse', 'Son', 'Daughter', 'Others']); O('vehicle_brand', ['TVS', 'Honda', 'Royal Enfield', 'Bajaj', 'Hero', 'Yamaha']);
    O('vehicle_type', ['Scooter', 'Commuter', 'Tourer', 'Sports']); O('vehicle_color', ['Red', 'Black', 'Green', 'Yellow', 'Blue', 'White']);
    O('eligible_trip', ['Local', 'Road']); O('vehicle_status', ['Available', 'Rented', 'Maintenance']); O('customer_status', ['Active', 'Inactive', 'Blacklisted']);
    const base = [['V1000', 'Scooty Zest 110', 'TVS', 'Scooter', 110, 2013, 'Red', 700, 550, 450, 350, 250, 1000, 880, 800, 710, 590], ['V1001', 'CB Shine', 'Honda', 'Commuter', 125, null, 'Black', 830, 620, 500, 420, 300, 1060, 940, 860, 770, 650], ['V1002', 'Scram 411', 'Royal Enfield', 'Tourer', 411, null, 'Green', 2360, 1550, 1240, 990, 730, 2750, 2200, 1900, 1650, 1480], ['V1003', 'Activa 6G', 'Honda', 'Scooter', 110, null, 'Yellow', 830, 620, 500, 420, 300, 1060, 940, 860, 770, 650]];
    const veh = (n, m, b, t, cc, y, c, ins, st, r) => ({ id: uuid(), vehicle_number: n, model: m, brand: b, type: t, cc, year: y, color: c, insurance_end_date: ins, vehicle_owner_name: 'Alan', insurance_owner_name: 'Alan', eligible_trip: ['Local', 'Road'], local_extra_km: 5, local_1_6: r[0], local_7_13: r[1], local_14_20: r[2], local_21_27: r[3], local_28_plus: r[4], road_extra_km: 5, road_1_6: r[5], road_7_13: r[6], road_14_20: r[7], road_21_27: r[8], road_28_plus: r[9], status: st, is_active: true, created_at: iso(new Date(Date.now() - n.slice(1) * 3600e3)) });
    base.forEach((b) => DB.vehicles.push(veh(b[0], b[1], b[2], b[3], b[4], b[5], b[6], '2026-11-19', 'Available', b.slice(7, 12).concat(b.slice(12)))));
    for (let i = 4; i < 130; i++) DB.vehicles.push(veh('V' + (1000 + i), ['Splendor Plus', 'Pulsar 150', 'Jupiter', 'FZ-S', 'Classic 350'][i % 5], ['Hero', 'Bajaj', 'TVS', 'Yamaha', 'Royal Enfield'][i % 5], ['Commuter', 'Sports', 'Scooter', 'Sports', 'Tourer'][i % 5], [100, 150, 110, 150, 350][i % 5], 2015 + (i % 10), ['Red', 'Black', 'Blue', 'White'][i % 4], new Date(Date.now() + (i * 5 - 40) * 864e5).toISOString().slice(0, 10), ['Available', 'Rented', 'Maintenance'][i % 3], [700, 550, 450, 350, 250, 1000, 880, 800, 710, 590]));
    [['H1', 'Vega'], ['H2', 'Astor'], ['H3', 'Rox'], ['H4', 'Studds']].forEach((h, i) => DB.helmets.push({ id: uuid(), helmet_id: h[0], helmet_name: h[1], is_active: true, created_at: iso(new Date(Date.now() - i * 1e6)) }));
    [['Ravi Kumar', '+919876543210', 'Active'], ['Anita Sharma', '+919812345678', 'Active'], ['John Peter', '+919900112233', 'Inactive']].forEach((c, i) => DB.customers.push({ id: uuid(), full_name: c[0], mobile: c[1], mobile2: null, address: '12, MG Road, Bengaluru', ec1_name: 'Suresh', ec1_relation: 'Father', ec1_mobile: '+919000000001', status: c[2], additional_proofs: [], created_at: iso(new Date(Date.now() - i * 5e6)) }));
    save();
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ DB, PW, SESS })); } catch (e) { /* */ } }
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.DB) { DB = s.DB; PW = s.PW; SESS = s.SESS; } else seed(); } catch (e) { seed(); }

  const files = new Map(); let current = null, authCb = [];
  try { const sid = sessionStorage.getItem('wms_demo_sess'); if (sid) current = SESS.find((s) => s.id === sid) || null; } catch (e) { /* */ }
  const me = () => (current ? DB.app_users.find((u) => u.id === current.user_id) : null);
  const sessionOk = () => { const u = me(); return !!(u && u.is_active && SESS.find((s) => s.id === current.id)); };
  const isAdmin = () => sessionOk() && me().role === 'Admin';
  const err = (message, code, details) => ({ message, code, details });

  class Q {
    constructor(t) { this.t = t; this.op = 'select'; this.f = []; this.ord = []; this.rng = null; this.cnt = null; this.head = false; this.ret = false; this.one = null; }
    select(c, o) { if (this.op === 'select') { this.cnt = o && o.count; this.head = !!(o && o.head); } else this.ret = true; return this; }
    insert(r) { this.op = 'insert'; this.pl = [].concat(r); this.multi = Array.isArray(r); return this; }
    upsert(r, o) { this.op = 'upsert'; this.pl = [].concat(r); this.conf = o && o.onConflict; this.multi = Array.isArray(r); return this; }
    update(p) { this.op = 'update'; this.pl = p; return this; }
    delete() { this.op = 'delete'; return this; }
    eq(c, v) { this.f.push((r) => r[c] === v); return this; } neq(c, v) { this.f.push((r) => r[c] !== v); return this; }
    lte(c, v) { this.f.push((r) => r[c] != null && r[c] <= v); return this; } gte(c, v) { this.f.push((r) => r[c] != null && r[c] >= v); return this; }
    in(c, a) { this.f.push((r) => a.indexOf(r[c]) > -1); return this; }
    or(s) { const ps = s.split(',').map((x) => { const m = /^([^.]+)\.ilike\.%(.*)%$/.exec(x); return m ? [m[1], m[2].toLowerCase()] : null; }).filter(Boolean); this.f.push((r) => ps.some(([c, v]) => String(r[c] == null ? '' : r[c]).toLowerCase().indexOf(v) > -1)); return this; }
    order(c, o) { this.ord.push([c, !o || o.ascending !== false]); return this; }
    range(a, b) { this.rng = [a, b]; return this; } limit(n) { this.rng = [0, n - 1]; return this; }
    single() { this.one = 'single'; return this; } maybeSingle() { this.one = 'maybe'; return this; }
    then(res, rej) { return Promise.resolve().then(() => this.exec()).then(res, rej); }
    exec() {
      const t = this.t, tbl = DB[t]; if (!tbl) return { data: null, error: err('Could not find the table ' + t, '42P01') };
      if (!current || !sessionOk()) { if (!(t === 'app_users' && false)) return { data: null, error: err('JWT expired / not signed in', '42501') }; }
      const adminOnlyWrite = { dropdown_options: ['update', 'delete', 'insert'], app_settings: ['update', 'insert', 'upsert'], app_users: ['insert', 'update', 'delete'] };
      if ((adminOnlyWrite[t] || []).indexOf(this.op) > -1 && !isAdmin()) return { data: null, error: err('new row violates row-level security policy', '42501') };
      const dup = (row, ignore) => { const u = UNIQUE[t]; if (!u) return null; return tbl.find((x) => x !== ignore && u.every((k) => String(x[k]).toLowerCase() === String(row[k]).toLowerCase())) ? u : null; };
      let out;
      if (this.op === 'insert' || this.op === 'upsert') {
        out = [];
        for (const raw of this.pl) {
          const row = Object.assign({ id: uuid(), created_at: iso() }, raw); if (t === 'vehicles') { row.status = row.status || 'Available'; row.eligible_trip = row.eligible_trip || []; row.is_active = true; } if (t === 'customers') { row.additional_proofs = row.additional_proofs || []; row.status = row.status || 'Active'; } if (t === 'helmets') row.is_active = true; if (t === 'dropdown_options' && row.is_active == null) row.is_active = true;
          const key = this.op === 'upsert' ? (this.conf || 'id') : null; const ex = key ? tbl.find((x) => String(x[key]).toLowerCase() === String(row[key]).toLowerCase()) : null;
          if (ex) { Object.assign(ex, raw); out.push(ex); continue; }
          const d = dup(row); if (d) return { data: null, error: err('duplicate key value violates unique constraint', '23505', 'Key (' + d.join(', ') + ')=(' + d.map((k) => row[k]).join(', ') + ') already exists.') };
          tbl.push(row); out.push(row);
        }
        save(); if (!this.ret) return { data: null, error: null };
        return this.finish(out);
      }
      let rows = tbl.filter((r) => this.f.every((fn) => fn(r)));
      if (this.op === 'update') {
        for (const r of rows) { const merged = Object.assign({}, r, this.pl); const d = dup(merged, r); if (d) return { data: null, error: err('duplicate key', '23505', 'Key (' + d.join(', ') + ')=(' + d.map((k) => merged[k]).join(', ') + ') already exists.') }; }
        rows.forEach((r) => Object.assign(r, this.pl, { updated_at: iso() })); save(); return this.ret ? this.finish(rows) : { data: null, error: null };
      }
      if (this.op === 'delete') { DB[t] = tbl.filter((r) => rows.indexOf(r) < 0); save(); return { data: null, error: null }; }
      return this.finish(rows, true);
    }
    finish(rows, isSel) {
      const total = rows.length;
      this.ord.slice().reverse().forEach(([c, asc]) => { rows = rows.slice().sort((a, b) => { const x = a[c], y = b[c]; if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1; return (x > y ? 1 : x < y ? -1 : 0) * (asc ? 1 : -1); }); });
      if (this.rng) rows = rows.slice(this.rng[0], this.rng[1] + 1);
      const count = this.cnt ? total : null;
      if (this.head) return { data: null, error: null, count };
      rows = rows.map((r) => JSON.parse(JSON.stringify(r)));
      if (this.one) { if (rows.length !== 1 && this.one === 'single') return { data: null, error: err('JSON object requested, multiple (or no) rows returned', 'PGRST116') }; return { data: rows[0] || null, error: null, count }; }
      return { data: rows, error: null, count };
    }
  }

  const rpcs = {
    me_session_ok: () => sessionOk(),
    me_touch_login: () => { me().last_login_at = iso(); save(); },
    me_change_password: (a) => { const u = me(); if (PW[u.id] !== a.p_old) throw err('Current password is not correct'); if (a.p_new.length < 8) throw err('New password must be at least 8 characters'); PW[u.id] = a.p_new; u.must_change_password = false; save(); },
    admin_create_user: (a) => { need(); const id = uuid(), uid = a.p_user_id.trim().toLowerCase(); if (!/^[a-z0-9._-]{3,30}$/.test(uid)) throw err('User ID must be 3-30 characters: letters, numbers, dot, dash or underscore'); if (DB.app_users.some((u) => u.user_id === uid)) throw err('User ID "' + uid + '" already exists'); if (!a.p_name || !a.p_name.trim()) throw err('User name is required'); if ((a.p_temp_password || '').length < 6) throw err('Temporary password must be at least 6 characters'); DB.app_users.push({ id, user_id: uid, full_name: a.p_name.trim(), role: a.p_role, phone: a.p_phone || null, is_active: true, must_change_password: true, last_login_at: null, created_at: iso() }); PW[id] = a.p_temp_password; save(); return { id, user_id: uid }; },
    admin_update_user: (a) => { need(); const u = DB.app_users.find((x) => x.id === a.p_id); if (a.p_id === me().id && a.p_role !== 'Admin') throw err('You cannot remove your own Admin role'); Object.assign(u, { full_name: a.p_name, role: a.p_role, phone: a.p_phone || null }); save(); },
    admin_reset_password: (a) => { need(); PW[a.p_id] = a.p_temp_password; DB.app_users.find((x) => x.id === a.p_id).must_change_password = true; SESS = SESS.filter((s) => s.user_id !== a.p_id); save(); },
    admin_set_active: (a) => { need(); if (a.p_id === me().id && !a.p_active) throw err('You cannot deactivate your own account'); DB.app_users.find((x) => x.id === a.p_id).is_active = a.p_active; if (!a.p_active) SESS = SESS.filter((s) => s.user_id !== a.p_id); save(); },
    admin_force_logout: (a) => { need(); const keep = me().id; SESS = SESS.filter((s) => (a.p_id ? s.user_id !== a.p_id : s.user_id === keep)); save(); return 1; },
    admin_revoke_session: (a) => { need(); SESS = SESS.filter((s) => s.id !== a.p_session); save(); },
    admin_list_sessions: () => { need(); return SESS.map((s) => { const u = DB.app_users.find((x) => x.id === s.user_id); return { session_id: s.id, user_uuid: s.user_id, user_id: u.user_id, full_name: u.full_name, role: u.role, created_at: s.created_at, updated_at: s.created_at, user_agent: navigator.userAgent, ip: '127.0.0.1', is_current: s.id === current.id }; }); }
  };
  function need() { if (!isAdmin()) throw err('Only Admin can do this'); }

  const auth = {
    async signInWithPassword({ email, password }) {
      const uid = email.split('@')[0], u = DB.app_users.find((x) => x.user_id === uid);
      if (!u || PW[u.id] !== password) return { data: null, error: { message: 'Invalid login credentials' } };
      current = { id: uuid(), user_id: u.id, created_at: iso() }; SESS.push(current); try { sessionStorage.setItem('wms_demo_sess', current.id); } catch (e) { /* */ } save();
      return { data: { session: { user: { id: u.id } } }, error: null };
    },
    async getSession() { return { data: { session: current && sessionOk() ? { user: { id: current.user_id } } : null } }; },
    async signOut() { if (current) { SESS = SESS.filter((s) => s.id !== current.id); save(); } current = null; try { sessionStorage.removeItem('wms_demo_sess'); } catch (e) { /* */ } authCb.forEach((f) => f('SIGNED_OUT')); return { error: null }; },
    onAuthStateChange(cb) { authCb.push(cb); return { data: { subscription: { unsubscribe() {} } } }; }
  };
  const storage = { from: () => ({
    async upload(path, blob) { files.set(path, blob); return { data: { path }, error: null }; },
    async remove(paths) { paths.forEach((p) => files.delete(p)); return { data: [], error: null }; },
    async createSignedUrl(path) { const b = files.get(path); if (!b) return { data: null, error: { message: 'Object not found (demo files vanish when the page reloads)' } }; return { data: { signedUrl: URL.createObjectURL(b) }, error: null }; },
    async createSignedUrls(paths) { return { data: paths.filter((p) => files.has(p)).map((p) => ({ path: p, signedUrl: URL.createObjectURL(files.get(p)) })), error: null }; }
  }) };

  window.WMS_DEMO = { createClient() { return {
    auth, storage,
    from: (t) => new Q(t),
    async rpc(name, args) { try { if (!rpcs[name]) return { data: null, error: err('Function ' + name + ' not found') }; const r = rpcs[name](args || {}); return { data: r === undefined ? null : r, error: null }; } catch (e) { return { data: null, error: e.message ? e : err(String(e)) }; } },
    channel() { const c = { on() { return c; }, subscribe(cb) { setTimeout(() => cb && cb('SUBSCRIBED'), 50); return c; } }; return c; },
    removeChannel() {}
  }; } };
})();
