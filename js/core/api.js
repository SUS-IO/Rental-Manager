/* =====================================================================
   core/api.js  |  Supabase client + friendly error messages
   ===================================================================== */
(function () {
  const WMS = window.WMS;
  const FIELD_NAMES = { mobile: 'mobile number', vehicle_number: 'vehicle number', helmet_id: 'helmet ID', user_id: 'user ID', label: 'option' };

  WMS.isDemo = !!(WMS.config.DEMO || /[?&]demo=1/.test(location.search));

  WMS.api = {
    init() {
      const factory = WMS.isDemo ? window.WMS_DEMO : window.supabase;
      if (!factory) throw new Error(WMS.isDemo ? 'Demo backend failed to load.' : 'The Supabase library failed to load (check vendor/supabase.js).');
      WMS.sb = factory.createClient(WMS.config.SUPABASE_URL, WMS.config.SUPABASE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, storageKey: 'mrms-auth', detectSessionInUrl: false }
      });
      return WMS.sb;
    },

    /* turn any error into a sentence a normal person can act on */
    friendly(err) {
      if (!err) return 'Something went wrong.';
      const msg = String(err.message || err), code = err.code || '';
      if (code === '23505') {
        const m = /Key \(([^)]+)\)/.exec(err.details || '') || [];
        const col = (m[1] || '').split(',').pop().trim();
        return 'This ' + (FIELD_NAMES[col] || col || 'value') + ' already exists. It must be unique.';
      }
      if (code === '23503') return 'This record is linked to other data and cannot be changed or removed.';
      if (code === '23502') return 'A required value is missing' + (err.message ? ' (' + (/column "([^"]+)"/.exec(err.message) || [])[1] + ')' : '') + '.';
      if (code === '42501' || /row-level security|permission denied/i.test(msg)) return 'You do not have permission to do this (or your session ended). Please sign in again.';
      if (code === '42P01' || /relation .* does not exist|Could not find the table/i.test(msg)) return 'The database table is missing. Did you run the SQL setup files? (' + msg + ')';
      if (/Failed to fetch|NetworkError|Load failed|network/i.test(msg)) return 'Cannot reach the server. Check your internet connection and try again.';
      if (/JWT|expired/i.test(msg)) return 'Your session expired. Please sign in again.';
      return msg;
    },

    async rpc(name, args) {
      const { data, error } = await WMS.sb.rpc(name, args || {});
      if (error) { const e = new Error(WMS.api.friendly(error)); e.raw = error; throw e; }
      return data;
    },

    /* run a query builder and throw a friendly Error on failure */
    async run(q) {
      const res = await q;
      if (res.error) { const e = new Error(WMS.api.friendly(res.error)); e.raw = res.error; throw e; }
      return res;
    }
  };
})();
