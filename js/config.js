// Fill these two from Supabase > Project Settings > API Keys.
// Use the PUBLISHABLE key (starts with sb_publishable_). Never put the secret key here.
// It is safe in the browser: data is protected by the row security rules in schema.sql.
export const SUPABASE_URL = 'https://niligcpqfnmfwlrghfpe.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_IgJczd6bazFfhPj0OlbPYw_ijIyVUEu';

// Staff sign in with a username. Supabase needs an email, so the app adds this fake domain.
// No mail is ever sent. Keep it the same as in supabase/functions/admin-users/index.ts.
export const LOGIN_DOMAIN = 'rental.local';

export const APP_NAME = 'Rental Manager';
export const TZ = 'Asia/Kolkata';
export const BUCKET = 'customer-docs';
export const isConfigured = !SUPABASE_URL.includes('YOUR-PROJECT') && !SUPABASE_KEY.includes('YOUR-PUBLISHABLE');
