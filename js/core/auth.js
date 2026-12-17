import { sb } from './supabase.js';
import { h } from './utils.js';
import { APP_NAME, LOGIN_DOMAIN } from '../config.js';
import { run } from './ui.js';

export const USERNAME_RE = /^[a-z0-9._-]{3,30}$/;
export const usernameToEmail = (u) => `${u.trim().toLowerCase()}@${LOGIN_DOMAIN}`;

export async function loadProfile() {
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const { data } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
  return data || null;
}

export const signOut = () => sb.auth.signOut();

export function renderLogin(container, message = '') {
  const email = h('input', { type: 'text', autocomplete: 'username', autocapitalize: 'none', autocorrect: 'off', spellcheck: false, required: true, placeholder: 'User ID', 'aria-label': 'User ID', class: 'search', style: { width: '100%' } });
  const pass = h('input', { type: 'password', autocomplete: 'current-password', required: true, placeholder: 'Password', 'aria-label': 'Password', class: 'search', style: { width: '100%' } });
  const err = h('div', { class: 'err', role: 'alert' }, message);
  const btn = h('button', { class: 'btn pri', type: 'submit' }, 'Sign in');
  const form = h('form', { class: 'card', onSubmit: (e) => {
    e.preventDefault();
    err.textContent = '';
    run(btn, async () => {
      const { error } = await sb.auth.signInWithPassword({ email: usernameToEmail(email.value), password: pass.value });
      if (error) { err.textContent = 'Wrong user ID or password' + (error.message && !/invalid login/i.test(error.message) ? ' (' + error.message + ')' : ''); return; }
      location.reload();
    });
  } }, h('h2', {}, APP_NAME), email, pass, err, btn);
  container.replaceChildren(h('div', { class: 'login' }, form));
  email.focus();
}
