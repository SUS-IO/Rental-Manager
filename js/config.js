/* =====================================================================
   config.js  |  The ONLY file with project-specific settings.
   (The publishable key is designed to be public; security comes from the
    database rules in sql/01_core.sql.  NEVER put a "secret" / service_role key here.)
   ===================================================================== */
window.WMS_CONFIG = {
  SUPABASE_URL: 'https://niligcpqfnmfwlrghfpe.supabase.co',
  SUPABASE_KEY: 'sb_publishable_IgJczd6bazFfhPj0OlbPYw_ijIyVUEu',

  APP_NAME:  'Motorcycle Rental Management System',
  APP_SHORT: 'Rental MS',
  LOGO:      'assets/logo.svg',        // replace this file (or change the path) when your logo is ready

  LOGIN_DOMAIN: 'wms.local',           // invisible; turns User ID "sfa00001" into "sfa00001@wms.local"
  BUCKET: 'wms-files',                 // storage bucket created by 01_core.sql

  DEMO: false                          // true = run with fake in-browser data (also: open index.html?demo=1)
};
