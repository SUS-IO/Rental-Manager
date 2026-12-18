/* =====================================================================
   core/files.js  |  Upload field (camera / gallery / drag-drop), auto-compression,
                     private storage, and the image/PDF viewer.
     const f = WMS.files.field({ max: 1 });            // 1 file  (use max:5 for several)
     container.appendChild(f.el);  ...  await f.commit('customers/<id>')  -> path(s)
   ===================================================================== */
(function () {
  const WMS = window.WMS;
  const { esc, icon, el } = WMS;
  const bucket = () => WMS.config.BUCKET;
  const isPdf = (x) => /pdf/i.test(x.type || '') || /\.pdf$/i.test(x.name || x.path || '');
  const isImg = (x) => /^image\//i.test(x.type || '') || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(x.name || x.path || '');
  const base = (p) => String(p || '').split('/').pop();

  /* ---------- image compression ---------- */
  async function loadImage(file) {
    if (window.createImageBitmap) { try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { /* fall through */ } }
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => { URL.revokeObjectURL(url); res(im); };
      im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Could not read this image. Try a JPG or PNG photo.')); };
      im.src = url;
    });
  }
  const toBlob = (canvas, type, q) => new Promise((res) => canvas.toBlob(res, type, q));

  async function compressImage(file, maxKB, maxPx) {
    const img = await loadImage(file);
    const w = img.width || img.naturalWidth, h = img.height || img.naturalHeight;
    let scale = Math.min(1, maxPx / Math.max(w, h));
    if (file.type === 'image/jpeg' && file.size <= maxKB * 1024 && scale === 1) return file;  // already small
    let best = null;
    for (let round = 0; round < 7; round++) {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * scale)); c.height = Math.max(1, Math.round(h * scale));
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
      for (let q = 0.88; q >= 0.5; q -= 0.07) {          // keep quality clear: never below ~0.5
        const b = await toBlob(c, 'image/jpeg', q);
        if (!b) throw new Error('This browser could not compress the image.');
        best = b; if (b.size <= maxKB * 1024) return b;
      }
      scale *= 0.82;                                      // still too big -> shrink dimensions a little and retry
    }
    if (img.close) img.close();
    return best;
  }

  /* ---------- PDF compression (re-draws pages as JPEG; loaded only when needed) ---------- */
  const LIBS = { pdfjs: 'vendor/pdf.min.js', worker: 'vendor/pdf.worker.min.js', jspdf: 'vendor/jspdf.umd.min.js' };
  const loaded = {};
  const loadScript = (src) => loaded[src] || (loaded[src] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { delete loaded[src]; rej(new Error('Could not load ' + src)); }; document.head.appendChild(s);
  }));

  async function compressPdf(file, maxKB, onStep) {
    if (file.size <= maxKB * 1024) return { blob: file, note: '' };
    if (!WMS.settings.get('pdf_compress')) throw new Error('PDF is ' + WMS.fmt.bytes(file.size) + ' but the limit is ' + WMS.fmt.bytes(maxKB * 1024) + '. Please upload a smaller PDF.');
    onStep && onStep('Loading PDF tools…');
    await Promise.all([loadScript(LIBS.pdfjs), loadScript(LIBS.jspdf)]);
    if (!window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
      const txt = await (await fetch(LIBS.worker)).text();
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([txt], { type: 'text/javascript' }));
    }
    const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    if (pdf.numPages > 40) throw new Error('PDF has ' + pdf.numPages + ' pages — too many to compress. Please split it.');
    const tries = [[1.5, .72], [1.25, .62], [1.0, .55], [.85, .5], [.7, .45]];
    let out = null;
    for (let t = 0; t < tries.length; t++) {
      onStep && onStep('Compressing PDF (' + (t + 1) + '/' + tries.length + ')…');
      out = await rebuildPdf(pdf, tries[t][0], tries[t][1]);
      if (out.size <= maxKB * 1024) break;
    }
    if (out.size > maxKB * 1024) throw new Error('Could not reduce this PDF below ' + WMS.fmt.bytes(maxKB * 1024) + ' (best was ' + WMS.fmt.bytes(out.size) + '). Ask Admin to raise the PDF limit or upload fewer pages.');
    return { blob: out, note: 'compressed' };
  }
  async function rebuildPdf(pdf, scale, quality) {
    const { jsPDF } = window.jspdf; let doc = null;
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p), vp = page.getViewport({ scale });
      const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: g, viewport: vp }).promise;
      const data = c.toDataURL('image/jpeg', quality), w = c.width, h = c.height, o = w > h ? 'l' : 'p';
      if (!doc) doc = new jsPDF({ orientation: o, unit: 'pt', format: [w, h], compress: true }); else doc.addPage([w, h], o);
      doc.addImage(data, 'JPEG', 0, 0, w, h, undefined, 'FAST');
    }
    return doc.output('blob');
  }

  /* one entry point: any File -> {blob, name, type, size, origSize} */
  async function prepare(file, onStep) {
    const s = WMS.settings;
    if (isPdf(file)) {
      const r = await compressPdf(file, Number(s.get('pdf_max_kb')) || 1024, onStep);
      return { blob: r.blob, name: file.name, type: 'application/pdf', size: r.blob.size, origSize: file.size };
    }
    if (!isImg(file)) throw new Error('"' + file.name + '" is not a photo or PDF.');
    onStep && onStep('Compressing photo…');
    const b = await compressImage(file, Number(s.get('image_max_kb')) || 200, Number(s.get('image_max_px')) || 1600);
    const name = file.name && /\.jpe?g$/i.test(file.name) ? file.name : (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg';
    return { blob: b, name, type: 'image/jpeg', size: b.size, origSize: file.size };
  }

  /* ---------- storage ---------- */
  const urlCache = new Map();
  const store = {
    async upload(path, blob) {
      const { error } = await WMS.sb.storage.from(bucket()).upload(path, blob, { contentType: blob.type || 'application/octet-stream', upsert: false, cacheControl: '3600' });
      if (error) throw new Error('Upload failed: ' + WMS.api.friendly(error));
      return path;
    },
    async remove(paths) {
      paths = [].concat(paths).filter(Boolean); if (!paths.length) return;
      try { await WMS.sb.storage.from(bucket()).remove(paths); } catch (e) { console.warn('remove failed', e); }
      paths.forEach((p) => urlCache.delete(p));
    },
    async url(path) {
      const c = urlCache.get(path); if (c && c.exp > Date.now()) return c.url;
      const { data, error } = await WMS.sb.storage.from(bucket()).createSignedUrl(path, 3600);
      if (error) throw new Error(WMS.api.friendly(error));
      urlCache.set(path, { url: data.signedUrl, exp: Date.now() + 3300 * 1000 }); return data.signedUrl;
    },
    async urls(paths) {                // fast path for many thumbnails at once
      paths = paths.filter(Boolean); const out = {};
      const need = paths.filter((p) => { const c = urlCache.get(p); if (c && c.exp > Date.now()) { out[p] = c.url; return false; } return true; });
      if (need.length) {
        const { data } = await WMS.sb.storage.from(bucket()).createSignedUrls(need, 3600);
        (data || []).forEach((d) => { if (d && d.signedUrl) { out[d.path] = d.signedUrl; urlCache.set(d.path, { url: d.signedUrl, exp: Date.now() + 3300 * 1000 }); } });
      }
      return out;
    }
  };

  /* ---------- viewer (lightbox) ---------- */
  function view(items, start) {
    items = items.filter(Boolean); if (!items.length) return;
    let i = start || 0;
    const lb = el('<div class="lightbox" tabindex="-1"><header><b></b><button class="icon-btn" data-a="dl" title="Download">' + icon('download') + '</button><button class="icon-btn" data-a="zi" title="Zoom in">' + icon('zoom-in') + '</button><button class="icon-btn" data-a="zo" title="Zoom out">' + icon('zoom-out') + '</button><button class="icon-btn" data-a="rot" title="Rotate">' + icon('rotate-cw') + '</button><button class="icon-btn" data-a="x" title="Close">' + icon('x') + '</button></header><div class="lb-stage"></div><div class="lb-foot"></div></div>');
    const stage = lb.querySelector('.lb-stage'), title = lb.querySelector('b'), foot = lb.querySelector('.lb-foot');
    let zoom = 1, rot = 0, curUrl = '';
    const prev = el('<button class="lb-nav prev" aria-label="Previous">' + icon('chevron-left') + '</button>'), next = el('<button class="lb-nav next" aria-label="Next">' + icon('chevron-right') + '</button>');
    stage.appendChild(prev); stage.appendChild(next); prev.hidden = next.hidden = items.length < 2;
    async function show() {
      const it = items[i]; zoom = 1; rot = 0;
      Array.from(stage.children).forEach((c) => { if (c !== prev && c !== next) c.remove(); });
      title.textContent = it.name || base(it.path) || 'File'; foot.textContent = (items.length > 1 ? (i + 1) + ' / ' + items.length + '   ·   ' : '') + (it.size ? WMS.fmt.bytes(it.size) : '');
      const loading = el('<div style="color:#fff">Loading…</div>'); stage.appendChild(loading);
      try {
        curUrl = it.url || (it.blob ? URL.createObjectURL(it.blob) : await store.url(it.path));
        loading.remove();
        if (isPdf(it)) { const f = el('<iframe title="PDF"></iframe>'); f.src = curUrl; stage.appendChild(f); }
        else { const im = el('<img alt="">'); im.src = curUrl; im.addEventListener('dblclick', () => { zoom = zoom > 1 ? 1 : 2; apply(im); }); stage.appendChild(im); }
      } catch (e) { loading.textContent = 'Could not open file: ' + e.message; }
    }
    const apply = (im) => { if (im) im.style.transform = 'rotate(' + rot + 'deg) scale(' + zoom + ')'; };
    const go = (d) => { i = (i + d + items.length) % items.length; show(); };
    const close = () => { document.removeEventListener('keydown', key, true); lb.remove(); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1); };
    prev.onclick = () => go(-1); next.onclick = () => go(1);
    lb.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, im = stage.querySelector('img');
      if (a === 'x') close(); else if (a === 'zi') { zoom = Math.min(4, zoom + .5); apply(im); } else if (a === 'zo') { zoom = Math.max(.5, zoom - .5); apply(im); }
      else if (a === 'rot') { rot = (rot + 90) % 360; apply(im); }
      else if (a === 'dl') { const a2 = document.createElement('a'); a2.href = curUrl; a2.download = items[i].name || base(items[i].path) || 'file'; a2.target = '_blank'; document.body.appendChild(a2); a2.click(); a2.remove(); }
    });
    document.addEventListener('keydown', key, true);
    document.body.appendChild(lb); show();
  }

  /* ---------- webcam capture (for PCs / laptops) ---------- */
  function cameraModal() {
    return new Promise((resolve) => {
      let stream = null, facing = 'environment', done = false;
      const box = el('<div><div class="cam"><video playsinline autoplay muted></video></div><p class="muted" style="margin-top:10px;font-size:12.5px">Hold the document steady and make sure the text is readable.</p></div>');
      const video = box.querySelector('video');
      const stop = () => { if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; };
      async function start() {
        stop();
        try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 } }, audio: false }); video.srcObject = stream; }
        catch (e) { box.innerHTML = '<div class="callout danger">' + icon('circle-alert') + '<div>Camera not available. Allow camera access in the browser (padlock icon near the address bar), or use "Choose file" instead.</div></div>'; }
      }
      const m = WMS.ui.modal({
        title: 'Take photo', size: 'lg', body: box,
        footer: [
          { label: 'Switch camera', icon: 'switch-camera', close: false, onClick: () => { facing = facing === 'user' ? 'environment' : 'user'; start(); return false; } },
          { label: 'Cancel', onClick: () => { stop(); done = true; resolve(null); } },
          { label: 'Capture', cls: 'primary', icon: 'camera', onClick: async () => {
            if (!video.videoWidth) return false;
            const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight; c.getContext('2d').drawImage(video, 0, 0);
            const b = await toBlob(c, 'image/jpeg', .92); stop(); done = true;
            resolve(new File([b], 'camera-' + Date.now() + '.jpg', { type: 'image/jpeg' }));
          } }
        ],
        onClose: () => { stop(); if (!done) resolve(null); }
      });
      start();
    });
  }

  /* ---------- the upload field ---------- */
  function field(opts) {
    const o = Object.assign({ max: 1 }, opts), multi = o.max > 1;
    const st = { items: [], removed: [], uploaded: [] };
    const touch = matchMedia('(pointer:coarse)').matches;
    const root = el('<div class="dz' + (multi ? '' : ' single') + '"><div class="thumbs"></div><div class="dz-hint">' + icon('upload') + (touch ? 'Take a photo or choose from gallery' : 'Drag &amp; drop photos / PDFs here') + (multi ? ' (up to ' + o.max + ')' : '') + '</div><div class="dz-btns"></div></div>');
    const thumbs = root.querySelector('.thumbs'), btns = root.querySelector('.dz-btns');
    const camIn = el('<input type="file" accept="image/*" capture="environment" hidden>');
    const fileIn = el('<input type="file" accept="image/*,application/pdf" ' + (multi ? 'multiple' : '') + ' hidden>');
    const bCam = el('<button type="button" class="btn sm">' + icon('camera') + 'Take photo</button>');
    const bFile = el('<button type="button" class="btn sm">' + icon('image') + (touch ? 'Gallery / files' : 'Choose file') + '</button>');
    btns.append(bCam, bFile); root.append(camIn, fileIn);
    const api = { el: root, isFile: true, onChange: null };

    const changed = () => { render(); api.onChange && api.onChange(); };
    async function addFiles(files) {
      files = Array.from(files || []); if (!files.length) return;
      const room = multi ? o.max - st.items.length : 1;
      if (room <= 0) return WMS.notify.warning('Limit reached', 'You can add up to ' + o.max + ' files here.');
      if (files.length > room) { WMS.notify.warning('Too many files', 'Only the first ' + room + ' file(s) were added.'); files = files.slice(0, room); }
      const h = WMS.island.show({ title: 'Preparing ' + (files.length > 1 ? files.length + ' files' : 'file') + '…', text: 'Compressing for fast upload', type: 'info', duration: 0, progress: 0.1 });
      let n = 0;
      for (const f of files) {
        try {
          const r = await prepare(f, (t) => h.update({ text: t }));
          if (!multi) removeAt(0, true);
          st.items.push({ id: WMS.uuid(), blob: r.blob, name: r.name, type: r.type, size: r.size, origSize: r.origSize, preview: isPdf(r) ? null : URL.createObjectURL(r.blob) });
          n++; h.update({ progress: n / files.length });
        } catch (e) { WMS.notify.error('Could not add file', e.message); }
      }
      h.close(); if (n) WMS.sound.play('click'); changed();
    }
    function removeAt(i, silent) {
      const it = st.items[i]; if (!it) return;
      if (it.path) st.removed.push(it.path); if (it.preview && it.blob) URL.revokeObjectURL(it.preview);
      st.items.splice(i, 1); if (!silent) changed();
    }
    function render() {
      thumbs.innerHTML = ''; root.classList.toggle('has-one', !multi && st.items.length > 0);
      st.items.forEach((it, i) => {
        const t = el('<div class="thumb" title="Click to view"><div class="tp"></div><div class="tm"><b>' + esc(it.name || base(it.path)) + '</b>' + (it.blob ? (it.origSize && it.origSize > it.size ? WMS.fmt.bytes(it.origSize) + ' → ' + WMS.fmt.bytes(it.size) : WMS.fmt.bytes(it.size)) : 'Saved') + '</div><button type="button" class="tx" aria-label="Remove">' + icon('x') + '</button>' + (it.blob ? '<span class="tnew">NEW</span>' : '') + '</div>');
        const tp = t.querySelector('.tp');
        if (isPdf(it)) tp.innerHTML = icon('file-text');
        else if (it.preview) tp.innerHTML = '<img alt="" src="' + it.preview + '">';
        else { tp.innerHTML = icon('image'); store.url(it.path).then((u) => { it.preview = u; if (tp.isConnected || true) tp.innerHTML = '<img alt="" src="' + u + '">'; }).catch(() => {}); }
        t.querySelector('.tx').onclick = (e) => { e.stopPropagation(); removeAt(i); };
        t.onclick = () => view(st.items.map((x) => ({ path: x.path, blob: x.blob, name: x.name || base(x.path), type: x.type, size: x.size })), i);
        thumbs.appendChild(t);
      });
      const full = multi ? st.items.length >= o.max : false; btns.hidden = full;
      bFile.innerHTML = icon('image') + (!multi && st.items.length ? 'Replace' : touch ? 'Gallery / files' : 'Choose file');
    }

    bFile.onclick = () => fileIn.click();
    bCam.onclick = async () => {
      if (touch || !(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) return camIn.click();
      const f = await cameraModal(); if (f) addFiles([f]);
    };
    fileIn.onchange = () => { addFiles(fileIn.files); fileIn.value = ''; };
    camIn.onchange = () => { addFiles(camIn.files); camIn.value = ''; };
    ['dragenter', 'dragover'].forEach((ev) => root.addEventListener(ev, (e) => { e.preventDefault(); root.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((ev) => root.addEventListener(ev, (e) => { e.preventDefault(); root.classList.remove('over'); }));
    root.addEventListener('drop', (e) => addFiles(e.dataTransfer.files));
    root.setAttribute('tabindex', '0');
    root.addEventListener('paste', (e) => { const fs = Array.from((e.clipboardData && e.clipboardData.files) || []); if (fs.length) { e.preventDefault(); addFiles(fs); } });

    api.setValue = (v) => {
      st.items.forEach((it) => it.preview && it.blob && URL.revokeObjectURL(it.preview));
      const paths = [].concat(v || []).filter(Boolean);
      st.items = paths.map((p) => ({ id: p, path: p, name: base(p), type: /\.pdf$/i.test(p) ? 'application/pdf' : 'image/jpeg' }));
      st.removed = []; render();
    };
    api.hasValue = () => st.items.length > 0;
    api.getValue = () => { const p = st.items.map((i) => i.path).filter(Boolean); return multi ? p : p[0] || null; };
    api.setDisabled = (d) => { root.style.opacity = d ? .6 : 1; root.style.pointerEvents = d ? 'none' : ''; };
    /* upload everything that is new; returns the final path(s) */
    api.commit = async (folder) => {
      const total = st.items.filter((i) => i.blob).length; let n = 0;
      const h = total ? WMS.island.show({ title: 'Uploading…', text: n + ' / ' + total, type: 'info', duration: 0, progress: 0 }) : null;
      try {
        for (const it of st.items) {
          if (!it.blob) continue;
          const ext = isPdf(it) ? 'pdf' : 'jpg';
          const path = folder + '/' + WMS.uuid() + '.' + ext;
          await store.upload(path, it.blob); st.uploaded.push(path); it.path = path; it._blob = it.blob; it.blob = null; n++;
          h && h.update({ text: n + ' / ' + total, progress: n / total });
        }
      } finally { h && h.close(); }
      return api.getValue();
    };
    api.finalize = async () => { await store.remove(st.removed); st.removed = []; st.uploaded = []; };
    api.rollback = async () => {
      await store.remove(st.uploaded);
      st.items.forEach((it) => { if (it._blob && st.uploaded.indexOf(it.path) > -1) { it.blob = it._blob; it.path = null; } });
      st.uploaded = []; render();
    };
    render(); return api;
  }

  WMS.files = { field, view, store, prepare, isPdf, isImg, base };
})();
