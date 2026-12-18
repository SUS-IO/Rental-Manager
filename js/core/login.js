/* =====================================================================
   core/login.js  |  Login screen and the "set your own password" screen
   ===================================================================== */
(function () {
  const WMS = window.WMS;
  const { esc, icon, el } = WMS;

  function pwField(id, label, ac) {
    const w = el('<div class="field"><label for="' + id + '">' + esc(label) + '</label><div class="pw-wrap"><input class="inp" id="' + id + '" type="password" autocomplete="' + ac + '"><button type="button" aria-label="Show password">' + icon('eye') + '</button></div></div>');
    const inp = w.querySelector('input'); w.querySelector('button').onclick = () => { inp.type = inp.type === 'password' ? 'text' : 'password'; };
    return w;
  }
  function frame(inner) {
    const root = document.getElementById('login-root');
    root.hidden = false; root.innerHTML = '';
    const card = el('<div class="auth-screen"><div class="auth-card"><div class="auth-logo"><img alt="' + esc(WMS.config.APP_SHORT) + '" src="' + esc(WMS.config.LOGO) + '"></div></div></div>');
    card.querySelector('.auth-card').appendChild(inner); root.appendChild(card); return card;
  }

  WMS.loginUI = {
    hide() { const r = document.getElementById('login-root'); r.hidden = true; r.innerHTML = ''; },

    showLogin(message) {
      const form = el('<form novalidate>' +
        (WMS.isDemo ? '<div style="text-align:center"><span class="demo-pill">DEMO MODE · fake data stored only in this browser</span></div>' : '') +
        '<h1>Welcome back</h1><p class="sub">Sign in with your User ID</p>' +
        '<div class="callout danger" id="lerr" hidden>' + icon('circle-alert') + '<div></div></div>' +
        '<div class="field"><label for="uid">User ID</label><div class="inp-icon">' + icon('user') + '<input class="inp" id="uid" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="e.g. sfa00001"></div></div>' +
        '</form>');
      const pw = pwField('pw', 'Password', 'current-password'); form.appendChild(pw);
      const btn = el('<button class="btn primary lg block" type="submit" style="margin-top:6px">' + icon('lock') + 'Sign in</button>'); form.appendChild(btn);
      form.appendChild(el('<p class="auth-foot">' + (WMS.isDemo ? 'Demo logins: <b>sfa00001</b> / <b>Welcome@123</b> (Admin) &nbsp;·&nbsp; <b>sfa00002</b> / <b>Tiger@1234</b> (Controller)' : 'Forgot your password? Ask the Admin for a new temporary password.') + '</p>'));
      frame(form);
      const err = form.querySelector('#lerr'), uid = form.querySelector('#uid'), pwi = form.querySelector('#pw');
      const showErr = (m) => { err.hidden = !m; err.lastElementChild.textContent = m || ''; };
      if (message) showErr(message);
      const last = WMS.store.get('wms.lastuid', ''); if (last) { uid.value = last; setTimeout(() => pwi.focus(), 50); } else setTimeout(() => uid.focus(), 50);
      form.addEventListener('submit', async (e) => {
        e.preventDefault(); showErr('');
        if (!uid.value.trim() || !pwi.value) return showErr('Please enter your User ID and password.');
        btn.classList.add('busy');
        try {
          const r = await WMS.auth.login(uid.value, pwi.value);
          WMS.store.set('wms.lastuid', uid.value.trim().toLowerCase());
          WMS.sound.play('click'); WMS.emit('authed', r);
        } catch (ex) { showErr(ex.message); WMS.sound.play('error'); pwi.select(); } finally { btn.classList.remove('busy'); }
      });
    },

    showChangePassword() {
      const me = WMS.auth.me;
      const form = el('<form novalidate><h1>Set your password</h1><p class="sub">Hi ' + esc(me.full_name) + ', please choose your own password to continue.</p>' +
        '<div class="callout danger" id="cerr" hidden>' + icon('circle-alert') + '<div></div></div></form>');
      const f1 = pwField('opw', 'Temporary password (given by Admin)', 'current-password'), f2 = pwField('npw', 'New password', 'new-password'), f3 = pwField('cpw', 'Confirm new password', 'new-password');
      form.append(f1, f2, f3, el('<p class="muted" style="font-size:12.5px;margin:-4px 0 14px">At least 8 characters. Mix letters and numbers.</p>'));
      const btn = el('<button class="btn primary lg block" type="submit">Save password &amp; continue</button>');
      const out = el('<button class="btn ghost block" type="button" style="margin-top:8px">Sign out</button>'); form.append(btn, out);
      frame(form);
      const err = form.querySelector('#cerr'), showErr = (m) => { err.hidden = !m; err.lastElementChild.textContent = m || ''; };
      out.onclick = () => WMS.auth.logout('');
      setTimeout(() => form.querySelector('#opw').focus(), 50);
      form.addEventListener('submit', async (e) => {
        e.preventDefault(); showErr('');
        const o = form.querySelector('#opw').value, n = form.querySelector('#npw').value, c = form.querySelector('#cpw').value;
        if (!o || !n) return showErr('Please fill in all the fields.');
        if (n.length < 8) return showErr('New password must be at least 8 characters.');
        if (n !== c) return showErr('The two new passwords do not match.');
        btn.classList.add('busy');
        try { await WMS.auth.changePassword(o, n); WMS.emit('authed', 'ready'); }
        catch (ex) { showErr(ex.message); WMS.sound.play('error'); } finally { btn.classList.remove('busy'); }
      });
    },

    /* used from the user menu: voluntary password change */
    openChangePasswordModal() {
      const box = el('<div><div class="callout danger" id="merr" hidden>' + icon('circle-alert') + '<div></div></div></div>');
      const a = pwField('mo', 'Current password', 'current-password'), b = pwField('mn', 'New password (min 8 characters)', 'new-password'), c = pwField('mc', 'Confirm new password', 'new-password');
      box.append(a, b, c); [a, b, c].forEach((x) => (x.style.marginBottom = '12px'));
      const err = box.querySelector('#merr'), showErr = (m) => { err.hidden = !m; err.lastElementChild.textContent = m || ''; };
      WMS.ui.modal({
        title: 'Change password', size: 'sm', body: box,
        footer: [{ label: 'Cancel' }, {
          label: 'Update password', cls: 'primary', onClick: async () => {
            const o = box.querySelector('#mo').value, n = box.querySelector('#mn').value, cc = box.querySelector('#mc').value;
            if (!o || n.length < 8) { showErr('Enter your current password and a new one of at least 8 characters.'); return false; }
            if (n !== cc) { showErr('The two new passwords do not match.'); return false; }
            try { await WMS.auth.changePassword(o, n); WMS.notify.success('Password updated', 'Use it next time you sign in.'); } catch (e) { showErr(e.message); return false; }
          }
        }]
      });
    }
  };
})();
