/* =====================================================================
 * kamera.js — Ambil foto tamu (kompres ±40 KB) & pindai barcode QR meja
 * ===================================================================== */
(function () {
  'use strict';
  const { ic, esc } = UI;
  const JSQR = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js';

  function pesanGalat(e) {
    if (!window.isSecureContext) return 'Kamera hanya bisa dipakai lewat alamat https://.';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return 'Browser ini tidak mendukung kamera. Gunakan Chrome/Safari terbaru.';
    const n = e && e.name;
    if (n === 'NotAllowedError' || n === 'SecurityError') return 'Izin kamera ditolak. Ketuk ikon gembok di bilah alamat → izinkan Kamera, lalu coba lagi.';
    if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'Kamera tidak ditemukan di perangkat ini.';
    if (n === 'NotReadableError') return 'Kamera sedang dipakai aplikasi lain. Tutup aplikasi itu lalu coba lagi.';
    return 'Kamera tidak dapat dibuka: ' + ((e && e.message) || n || 'galat');
  }
  const henti = (s) => { if (s) s.getTracks().forEach((t) => t.stop()); };
  async function buka(video, facing) {
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } } });
    video.srcObject = s; video.setAttribute('playsinline', ''); video.muted = true;
    await video.play().catch(() => { });
    return s;
  }

  /* Potong tengah jadi persegi & kompres JPEG */
  function kompres(src, w, h, cermin, ukuran) {
    ukuran = ukuran || 480;
    const c = document.createElement('canvas'); c.width = c.height = ukuran;
    const g = c.getContext('2d'), sisi = Math.min(w, h);
    if (cermin) { g.translate(ukuran, 0); g.scale(-1, 1); }
    g.drawImage(src, (w - sisi) / 2, (h - sisi) / 2, sisi, sisi, 0, 0, ukuran, ukuran);
    let q = 0.78, url = c.toDataURL('image/jpeg', q);
    while (url.length > 140000 && q > 0.4) { q -= 0.1; url = c.toDataURL('image/jpeg', q); }
    return url;
  }
  function dariBerkas(file) {
    return new Promise((res, rej) => {
      if (!file || !/^image\//.test(file.type)) return rej(new Error('Pilih berkas gambar.'));
      const img = new Image(), u = URL.createObjectURL(file);
      img.onload = () => { try { res(kompres(img, img.naturalWidth, img.naturalHeight, false)); } finally { URL.revokeObjectURL(u); } };
      img.onerror = () => rej(new Error('Gambar tidak dapat dibaca.'));
      img.src = u;
    });
  }

  /* Modal kamera foto → Promise<dataURL|null> */
  function foto(opt) {
    opt = opt || {};
    return new Promise((selesai) => {
      let stream = null, facing = 'user', hasil = null;
      const m = UI.modal({
        cls: 'cam-modal', dismiss: false,
        body: `<div class="row between" style="margin-bottom:12px"><div><b style="font-size:17px">${esc(opt.judul || 'Foto Tamu')}</b><div style="font-size:13px;opacity:.75">Posisikan wajah tamu di tengah bingkai</div></div>
          <button class="btn icon sm" data-x aria-label="Tutup" style="background:rgba(255,255,255,.12);color:#fff">${ic('x')}</button></div>
          <div class="viewer mirror" id="kmView"><video autoplay playsinline muted></video>
            <div class="idle" id="kmIdle"><div class="spin"></div><span style="font-size:13px">Membuka kamera…</span></div>
            <div class="frame" style="inset:10%;border-radius:50%;border:2px dashed rgba(255,255,255,.55)"></div></div>
          <div class="cam-bar" id="kmBar">
            <label class="btn icon" style="background:rgba(255,255,255,.12);color:#fff;width:52px;min-height:52px;border-radius:50%" title="Unggah dari galeri">${ic('image')}<input type="file" accept="image/*" capture="user" hidden id="kmFile"></label>
            <button class="shutter" id="kmShot" aria-label="Ambil foto" disabled><i></i></button>
            <button class="btn icon" id="kmFlip" style="background:rgba(255,255,255,.12);color:#fff;width:52px;min-height:52px;border-radius:50%" aria-label="Ganti kamera">${ic('switch-cam')}</button>
          </div>
          <div class="cam-bar" id="kmOk" hidden style="gap:10px">
            <button class="btn grow" id="kmUlang" style="background:rgba(255,255,255,.14);color:#fff">${ic('rotate')} Ulangi</button>
            <button class="btn coral grow" id="kmPakai">${ic('check')} Pakai Foto</button></div>`,
        onClose: () => { henti(stream); selesai(hasil); }
      });
      const view = m.$('#kmView'), video = view.querySelector('video'), idle = m.$('#kmIdle');
      const mulai = async () => {
        henti(stream); idle.hidden = false; idle.innerHTML = '<div class="spin"></div><span style="font-size:13px">Membuka kamera…</span>';
        try {
          stream = await buka(video, facing);
          view.classList.toggle('mirror', facing === 'user');
          idle.hidden = true; m.$('#kmShot').disabled = false;
        } catch (e) {
          idle.innerHTML = `<div class="ring">${ic('camera', 'lg')}</div><span style="font-size:13.5px;max-width:300px">${esc(pesanGalat(e))}</span><span style="font-size:12.5px;opacity:.75">Anda tetap bisa memakai tombol galeri di kiri bawah.</span>`;
        }
      };
      const tampil = (url) => {
        hasil = null; let img = view.querySelector('img.cap');
        if (!img) { img = document.createElement('img'); img.className = 'cap'; img.alt = 'Pratinjau foto'; view.appendChild(img); }
        img.src = url; img.hidden = false; view._url = url;
        m.$('#kmBar').hidden = true; m.$('#kmOk').hidden = false;
      };
      m.$('#kmShot').addEventListener('click', () => {
        if (!video.videoWidth) return;
        tampil(kompres(video, video.videoWidth, video.videoHeight, facing === 'user'));
        henti(stream); stream = null;
      });
      m.$('#kmFlip').addEventListener('click', () => { facing = facing === 'user' ? 'environment' : 'user'; mulai(); });
      m.$('#kmFile').addEventListener('change', async (e) => {
        try { tampil(await dariBerkas(e.target.files[0])); henti(stream); stream = null; } catch (er) { UI.toast(er.message, 'bad'); }
      });
      m.$('#kmUlang').addEventListener('click', () => { const i = view.querySelector('img.cap'); if (i) i.hidden = true; m.$('#kmBar').hidden = false; m.$('#kmOk').hidden = true; m.$('#kmShot').disabled = true; mulai(); });
      m.$('#kmPakai').addEventListener('click', () => { hasil = view._url; m.close(); });
      mulai();
    });
  }

  /* Pemindai QR di elemen .viewer → { stop() } */
  function pindai(view, onHasil, onGalat) {
    let stream = null, aktif = true, det = null, timer = null;
    const video = document.createElement('video'); video.setAttribute('playsinline', ''); video.muted = true;
    view.querySelectorAll('video').forEach((v) => v.remove());
    view.prepend(video);
    view.classList.remove('mirror');
    const kanvas = document.createElement('canvas'), g = kanvas.getContext('2d', { willReadFrequently: true });
    const putaran = async () => {
      if (!aktif) return;
      try {
        if (video.readyState >= 2 && video.videoWidth) {
          let teks = null;
          if (det) { const r = await det.detect(video); if (r && r.length) teks = r[0].rawValue; }
          else if (window.jsQR) {
            const w = 480, h = Math.round((video.videoHeight / video.videoWidth) * w);
            kanvas.width = w; kanvas.height = h; g.drawImage(video, 0, 0, w, h);
            const d = g.getImageData(0, 0, w, h), r = window.jsQR(d.data, w, h, { inversionAttempts: 'dontInvert' });
            if (r) teks = r.data;
          }
          if (teks && aktif) { if (navigator.vibrate) navigator.vibrate(60); onHasil(teks); return; }
        }
      } catch (e) { }
      timer = setTimeout(putaran, det ? 160 : 220);
    };
    (async () => {
      try {
        if ('BarcodeDetector' in window) {
          try { const f = await window.BarcodeDetector.getSupportedFormats(); if (f.indexOf('qr_code') > -1) det = new window.BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { det = null; }
        }
        if (!det) await UI.muatSkrip(JSQR).catch(() => UI.muatSkrip('https://unpkg.com/jsqr@1.4.0/dist/jsQR.js'));
        stream = await buka(video, 'environment');
        if (!aktif) { henti(stream); return; }
        putaran();
      } catch (e) { if (onGalat) onGalat(e.name ? pesanGalat(e) : (e.message || 'Pemindai gagal dimuat.')); }
    })();
    return { stop() { aktif = false; clearTimeout(timer); henti(stream); video.remove(); } };
  }

  /* Ambil token meja dari teks QR (URL ?meja=… atau token mentah) */
  function tokenMeja(teks) {
    const t = String(teks || '').trim();
    try { const u = new URL(t); const m = u.searchParams.get('meja'); if (m) return m; } catch (e) { }
    const m2 = t.match(/[?&]meja=([^&#\s]+)/); if (m2) return decodeURIComponent(m2[1]);
    return /^[A-Z0-9]+-[A-Z0-9]+\.[\w-]{6,}$/.test(t) ? t : '';
  }

  window.Kamera = { foto, pindai, tokenMeja, dariBerkas };
})();
