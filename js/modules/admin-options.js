/* modules/admin-options.js | Admin edits the dropdown lists used in forms */
(function () {
  const WMS = window.WMS; const { esc, icon, el } = WMS;
  WMS.modules.register({
    id: 'admin-options', title: 'Dropdown options', subtitle: 'Lists used in forms', icon: 'list-checks', group: 'Admin', order: 120, adminOnly: true,
    render(root) {
      const keys = Object.keys(WMS.options.groups); let cur = keys[0];
      root.appendChild(WMS.ui.pageHead('Dropdown options', 'Add, rename, reorder or hide the choices shown in forms'));
      const layout = el('<div class="grid-2" style="grid-template-columns:260px 1fr;align-items:start"></div>'); root.appendChild(layout);
      if (window.innerWidth < 800) layout.style.gridTemplateColumns = '1fr';
      const left = el('<div class="card pad" style="padding:8px"></div>'), right = el('<div class="card pad"></div>'); layout.append(left, right);

      function drawLeft() {
        left.innerHTML = keys.map((k) => '<a class="sb-link' + (k === cur ? ' active' : '') + '" style="color:' + (k === cur ? '#fff' : 'var(--text)') + ';cursor:pointer" data-k="' + k + '"><span>' + esc(WMS.options.groups[k]) + '</span></a>').join('') || '<p class="muted" style="padding:12px">No lists registered.</p>';
        left.querySelectorAll('[data-k]').forEach((a) => (a.onclick = () => { cur = a.dataset.k; drawLeft(); drawRight(); }));
      }
      async function patch(id, obj) { try { await WMS.api.run(WMS.sb.from('dropdown_options').update(obj).eq('id', id)); await WMS.options.load(); drawRight(); } catch (e) { WMS.notify.error('Failed', e.message); } }
      function drawRight() {
        if (!cur) return; const rows = WMS.options.rows.filter((r) => r.group_key === cur).sort((a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label));
        right.innerHTML = '<h3 style="margin-bottom:12px">' + esc(WMS.options.groups[cur]) + '</h3><div class="row" style="margin-bottom:14px"><input class="inp" placeholder="New option…" id="newopt"><button class="btn primary" id="addopt">' + icon('plus') + 'Add</button></div><div id="olist"></div>';
        const list = right.querySelector('#olist');
        list.innerHTML = rows.map((r, i) => '<div class="row" style="padding:9px 0;border-bottom:1px solid var(--border);opacity:' + (r.is_active ? 1 : .5) + '"><b style="flex:1">' + esc(r.label) + '</b>' + (r.is_active ? '' : WMS.ui.badge('Hidden', 'warning')) +
          '<button class="icon-btn" data-a="up" data-i="' + i + '" ' + (i === 0 ? 'disabled' : '') + ' title="Move up">' + icon('arrow-up') + '</button><button class="icon-btn" data-a="dn" data-i="' + i + '" ' + (i === rows.length - 1 ? 'disabled' : '') + ' title="Move down">' + icon('arrow-down') + '</button>' +
          '<button class="icon-btn" data-a="ren" data-i="' + i + '" title="Rename">' + icon('pencil') + '</button><button class="btn sm" data-a="tog" data-i="' + i + '">' + (r.is_active ? 'Hide' : 'Show') + '</button></div>').join('') || '<p class="muted">No options yet.</p>';
        list.querySelectorAll('[data-a]').forEach((b) => (b.onclick = async () => {
          const i = +b.dataset.i, r = rows[i], a = b.dataset.a;
          if (a === 'tog') patch(r.id, { is_active: !r.is_active });
          else if (a === 'ren') { const v = await WMS.ui.prompt({ title: 'Rename option', value: r.label, label: 'Name' }); if (v && v !== r.label) patch(r.id, { label: v }); }
          else { const o = rows[a === 'up' ? i - 1 : i + 1]; try { await WMS.api.run(WMS.sb.from('dropdown_options').update({ sort_order: o.sort_order === r.sort_order ? o.sort_order + (a === 'up' ? -1 : 1) : o.sort_order }).eq('id', r.id)); await WMS.api.run(WMS.sb.from('dropdown_options').update({ sort_order: r.sort_order }).eq('id', o.id)); await WMS.options.load(); drawRight(); } catch (e) { WMS.notify.error('Failed', e.message); } }
        }));
        const inp = right.querySelector('#newopt'), add = async () => { const v = inp.value.trim(); if (!v) return; try { await WMS.options.add(cur, v); WMS.notify.success('Option added', v); drawRight(); } catch (e) { WMS.notify.error('Could not add', e.message); } };
        right.querySelector('#addopt').onclick = add; inp.onkeydown = (e) => { if (e.key === 'Enter') add(); };
      }
      drawLeft(); drawRight();
    }
  });
})();
