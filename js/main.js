import { isConfigured } from './config.js';
import { h } from './core/utils.js';

const app = document.getElementById('app');

async function boot() {
  if (!isConfigured) {
    app.replaceChildren(h('div', { class: 'login' }, h('div', { class: 'card' },
      h('h2', {}, 'Setup needed'),
      h('p', { class: 'muted' }, 'Open js/config.js and add the Supabase URL and publishable key. Steps are in README.md.'))));
    return;
  }

  const { sb } = await import('./core/supabase.js');
  const { loadProfile, renderLogin } = await import('./core/auth.js');

  const { data: { session } } = await sb.auth.getSession();
  if (!session) return renderLogin(app);

  const profile = await loadProfile();
  if (!profile || !profile.active) {
    await sb.auth.signOut();
    return renderLogin(app, profile ? 'This account is switched off' : 'No access. Ask an Admin to add your user ID');
  }

  sb.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') location.reload(); });

  const [{ ROUTES, BOTTOM }, router, { buildShell }] = await Promise.all([
    import('./routes.js'), import('./core/router.js'), import('./core/shell.js'),
  ]);
  const ctx = { profile, sb };
  router.register(ROUTES);
  const shell = buildShell(app, ctx, ROUTES, BOTTOM);
  router.start(ctx, shell.view, shell.onRoute);
}

boot().catch((e) => {
  console.error(e);
  app.replaceChildren(h('div', { class: 'login' }, h('div', { class: 'card' }, h('h2', {}, 'Could not start'), h('p', { class: 'muted' }, e.message))));
});
