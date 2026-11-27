/* =====================================================================
 * pengaturan.js — Pengaturan Unit & WA penerima, Barcode Meja (QR + cetak),
 *                 Gateway Fonnte, Pengguna, Umum, Sistem (impor/log), Akun
 * ===================================================================== */
(function () {
  'use strict';
  const { $, $$, esc, ic } = UI;
  const A = () => window.App;
  const QRLIB = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js';
  const QRLIB2 = 'https://unpkg.com/qrcode-generator@1.4.4/qrcode.js';

  /* ---------- QR ---------- */
  const urlMeja = (u) => { const base = (A().set.APP_URL || (location.origin + location.pathname)).replace(/[?#].*$/, ''); return base + '?meja=' + encodeURIComponent(u.meja); };
  async function qrSvg(teks) {
    try { await UI.muatSkrip(QRLIB); } catch (e) { await UI.muatSkrip(QRLIB2).catch(() => { }); }
    if (!window.qrcode) return `<img alt="Barcode meja" style="width:100%;height:100%" src="https://api.qrserver.com/v1/create-qr-code/?size=600x600&margin=0&data=${encodeURIComponent(teks)}">`;
    const q = window.qrcode(0, 'M'); q.addData(teks); q.make();
    return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true, alt: 'Barcode meja tamu' });
  }
  async function isiQr(el, u) {
    try { el.innerHTML = await qrSvg(urlMeja(u)); }
    catch (e) { el.innerHTML = `<span class="muted" style="font-size:12px;padding:10px">QR gagal dimuat (cek internet). Kode: ${esc(u.kodeMeja)}</span>`; }
  }
  function kartuQr(u, kecil) {
    return `<div class="qr-card" style="--uc:${esc(u.warna)}"><div class="logo-box" style="background:${esc(u.warna)}">${ic('logo')}</div>
      <div class="eyebrow">${esc(A().set.NAMA_YAYASAN)}</div><h3 class="h-md">${esc(u.nama)} <span class="muted" style="font-weight:600;font-size:13px">· ${esc(u.lokasi || 'Meja Tamu')}</span></h3>
      <span class="muted" style="font-size:12.5px">Silakan pindai barcode untuk registrasi tamu digital</span>
      <div class="qr" data-qr="${esc(u.unitId)}"><div class="spin" style="color:var(--primary)"></div></div><span class="code">${esc(u.kodeMeja || '-')}</span>
      ${kecil ? '' : `<ol><li>Pindai QR lewat kamera ponsel</li><li>Isi data tamu &amp; ambil foto wajah</li><li>Notifikasi WhatsApp terkirim ke penerima</li></ol>`}</div>`;
  }
  async function cetak(units) {
    if (!units.length) return;
    UI.toast('Menyiapkan barcode untuk dicetak…', 'info');
    const svgs = await Promise.all(units.map((u) => qrSvg(urlMeja(u)).catch(() => '')));
    $('#printArea').innerHTML = units.map((u, i) => `<div class="print-card" style="--uc:${esc(u.warna)}"><div class="bar">${A().units.map((x) => `<i style="background:${esc(x.warna)}"></i>`).join('')}</div>
      <div style="font-size:10pt;font-weight:700;letter-spacing:2px;color:#4F46E5">${esc(A().set.NAMA_YAYASAN.toUpperCase())}</div><h1>Buku Tamu ${esc(u.nama)}</h1><h2>${esc(u.lokasi || 'Meja Tamu')}</h2>
      <div class="qr">${svgs[i] || '<p>QR gagal dimuat</p>'}</div><div class="code">${esc(u.kodeMeja)}</div>
      <ol><li>Pindai QR dengan kamera ponsel</li><li>Isi data &amp; ambil foto wajah</li><li>Penerima otomatis dikabari lewat WhatsApp</li></ol>
      <div class="foot">Selamat datang · Terima kasih atas kunjungan Anda</div></div>`).join('');
    setTimeout(() => window.print(), 300);
  }

  /* ================= Halaman Barcode Meja ================= */
  const Barcode = {
    render() {
      const v = $('#v-barcode'), units = A().units.filter((u) => u.meja && (A().isAdmin || u.unitId === A().me.unitId));
      v.innerHTML = `<div class="page-h"><div><div class="crumb">Beranda › <b>Barcode Meja</b></div><h1 class="h-lg">Barcode Meja Tamu</h1><p>Cetak (ukuran A5) lalu tempel di meja resepsionis. Tamu atau petugas memindai barcode ini untuk mencatat kunjungan di unit yang tepat.</p></div>
        <div class="row wrap">${A().isAdmin ? `<button class="btn primary" id="bcAll">${ic('printer', 'sm')} Cetak Semua Barcode</button>` : ''}</div></div>
        <div class="qr-grid">${units.map((u) => `<div class="stack" style="gap:10px">${kartuQr(u)}<div class="row"><button class="btn primary grow" data-cetak="${esc(u.unitId)}">${ic('printer', 'sm')} Cetak</button>
          <button class="btn ghost icon" data-salin="${esc(u.unitId)}" title="Salin tautan" aria-label="Salin tautan barcode">${ic('file', 'sm')}</button>${A().isAdmin ? `<button class="btn danger icon" data-rotasi="${esc(u.unitId)}" title="Ganti barcode" aria-label="Ganti barcode">${ic('rotate', 'sm')}</button>` : ''}</div></div>`).join('') || `<div class="empty card">${ic('qr')}<b>Belum ada barcode</b></div>`}</div>
        <div class="note" style="margin-top:16px">${ic('info', 'sm')}<span><b>Tips penempatan:</b> letakkan barcode di dekat pintu masuk/meja resepsionis dengan cahaya terang. Bila barcode hilang atau disalahgunakan, Admin dapat <b>mengganti barcode</b> — barcode lama otomatis tidak berlaku.</span></div>`;
      units.forEach((u) => isiQr($(`[data-qr="${u.unitId}"]`, v), u));
      if ($('#bcAll')) $('#bcAll').addEventListener('click', () => cetak(units));
      $$('[data-cetak]', v).forEach((b) => b.addEventListener('click', () => cetak([A().unit(b.dataset.cetak)])));
      $$('[data-salin]', v).forEach((b) => b.addEventListener('click', () => UI.salin(urlMeja(A().unit(b.dataset.salin)))));
      $$('[data-rotasi]', v).forEach((b) => b.addEventListener('click', () => rotasi(b.dataset.rotasi, () => this.render())));
    }
  };
  async function rotasi(unitId, lalu) {
    const u = A().unit(unitId);
    if (!await UI.konfirmasi({ title: 'Ganti barcode ' + esc(u.nama) + '?', msg: 'Barcode lama yang sudah ditempel akan <b>langsung tidak berlaku</b>. Cetak dan tempel barcode baru setelah ini.', ok: 'Ganti barcode', danger: true })) return;
    try { const j = await API.call('unit.rotasiMeja', { unitId }); if (!j.success) throw new Error(j.message); A().gantiUnit(j.data); UI.toast(j.message); if (lalu) lalu(); }
    catch (e) { UI.toast(e.message, 'bad'); }
  }

  /* ================= Pengaturan (Admin) ================= */
  const Pengaturan = {
    tab: 'unit', dibuat: false, prevUnit: '',
    render(tab) {
      const v = $('#v-pengaturan');
      if (tab) this.tab = tab;
      if (!this.dibuat) {
        v.innerHTML = `<div class="page-h"><div><div class="crumb">Beranda › Yayasan Pusat › <b>Pengaturan</b></div><h1 class="h-lg">Pengaturan Unit &amp; Sistem</h1>
          <p>Kelola unit pendidikan, nomor WhatsApp penerima notifikasi, gateway Fonnte, akun petugas, dan barcode meja tamu.</p></div></div>
          <div class="tabs" role="tablist" id="pgTabs">
            <button data-t="unit">${ic('building', 'sm')} Unit &amp; Penerima WA</button><button data-t="wa">${ic('wa', 'sm')} WhatsApp (Fonnte)</button>
            <button data-t="pengguna">${ic('users', 'sm')} Pengguna</button><button data-t="umum">${ic('sliders', 'sm')} Umum</button><button data-t="sistem">${ic('db', 'sm')} Sistem &amp; Log</button></div>
          <div id="pgIsi"></div>`;
        this.dibuat = true;
        $$('#pgTabs button').forEach((b) => b.addEventListener('click', () => { this.tab = b.dataset.t; this.render(); }));
      }
      $$('#pgTabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === this.tab));
      ({ unit: tabUnit, wa: tabWa, pengguna: tabPengguna, umum: tabUmum, sistem: tabSistem })[this.tab].call(this, $('#pgIsi'));
    }
  };

  /* ---------- Tab Unit ---------- */
  function formUnit(u, baru) {
    return `<div class="grid2">
      <div class="field"><label>Nama unit</label><div class="inp"><input name="nama" value="${esc(u.nama || '')}" maxlength="40" placeholder="Contoh: SMK 3"></div></div>
      <div class="field"><label>Jenjang / keterangan</label><div class="inp"><input name="jenjang" value="${esc(u.jenjang || '')}" maxlength="60"></div></div>
      <div class="field"><label>Lokasi meja tamu</label><div class="inp">${ic('pin', 'sm')}<input name="lokasi" value="${esc(u.lokasi || '')}" maxlength="80" placeholder="Contoh: Lobby Gedung A"></div></div>
      <div class="field"><label>Warna identitas</label><div class="inp"><input type="color" name="warna" value="${esc(u.warna || '#4F46E5')}" style="height:44px;padding:4px 8px;flex:0 0 64px"><span class="muted mono" style="font-size:13px">${esc(u.warna || '#4F46E5')}</span></div></div></div>
      <div class="box" style="margin-top:14px">
        <div class="grid2"><div class="field"><label>Nomor WhatsApp penerima notifikasi <span class="pill ok" style="height:20px">${ic('check-c', 'sm')} Fonnte</span></label>
          <div class="inp">${ic('msg', 'sm')}<input name="noWA" value="${esc(u.noWA || '')}" inputmode="tel" placeholder="0812xxxx, 0857xxxx"></div><span class="hint">Boleh lebih dari satu, pisahkan dengan koma.</span><span class="err"></span></div>
        <div class="field"><label>Penerima pesan default</label><div class="inp">${ic('user-check', 'sm')}<input name="penerima" value="${esc(u.penerima || '')}" maxlength="120" placeholder="Kepala Sekolah & Tata Usaha"></div><span class="hint">Dipakai sebagai sapaan {penerima} &amp; saran "Bertemu dengan".</span></div></div>
        <div class="row wrap" style="gap:20px"><label class="switch"><input type="checkbox" name="mandiri" ${u.mandiri !== false ? 'checked' : ''}><span class="tr"></span> Tamu boleh isi mandiri via QR</label>
          <label class="switch"><input type="checkbox" name="aktif" ${u.aktif !== false ? 'checked' : ''}><span class="tr"></span> Unit aktif</label></div></div>
      ${baru ? '' : `<input type="hidden" name="unitId" value="${esc(u.unitId)}"><input type="hidden" name="urutan" value="${esc(u.urutan || '')}">`}`;
  }
  async function simpanUnit(root, btn) {
    const g = (n) => root.querySelector(`[name="${n}"]`);
    const d = { unitId: g('unitId') ? g('unitId').value : '', urutan: g('urutan') ? g('urutan').value : '', nama: g('nama').value.trim(), jenjang: g('jenjang').value.trim(), lokasi: g('lokasi').value.trim(),
      warna: g('warna').value, noWA: g('noWA').value.trim(), penerima: g('penerima').value.trim(), mandiri: g('mandiri').checked, aktif: g('aktif').checked };
    const salah = d.noWA.split(/[,;\n\/]+/).map((s) => s.trim()).filter(Boolean).filter((s) => !/^(\+?62|0)8\d{7,12}$/.test(s.replace(/[\s\-]/g, '')));
    UI.setField(g('noWA'), salah.length ? 'Nomor tidak valid: ' + salah.join(', ') : '');
    if (salah.length) return null;
    UI.btnLoad(btn, true);
    try {
      const j = await API.call('unit.simpan', { unit: d });
      if (!j.success) throw new Error(j.message);
      A().gantiUnit(j.data); UI.toast(j.message); return j.data;
    } catch (e) { UI.toast(e.message, 'bad'); return null; } finally { UI.btnLoad(btn, false); }
  }
  function tabUnit(el) {
    const units = A().units, pv = A().unit(this.prevUnit) || units[0];
    const st = A().notif || {};
    el.innerHTML = `<div class="kpis" style="margin-bottom:16px">
        <div class="card kpi" style="--kc:#4F46E5"><span class="ic">${ic('building')}</span><div class="eyebrow lb">Status jaringan</div><div class="val" style="font-size:22px">${units.filter((u) => u.aktif).length} unit aktif</div><span class="muted" style="font-size:12.5px">${units.filter((u) => u.noWA).length} unit sudah punya nomor WA</span></div>
        <div class="card kpi" style="--kc:#10B981"><span class="ic">${ic('wa')}</span><div class="eyebrow lb">Gateway WhatsApp</div><div class="val" style="font-size:22px">${st.perangkat && st.perangkat.terhubung ? 'Terhubung' : st.ada ? 'Periksa' : 'Belum diatur'}</div><span class="muted" style="font-size:12.5px">${st.perangkat && st.perangkat.kuota ? 'Kuota ' + esc(st.perangkat.kuota) + ' pesan' : 'Fonnte API'}</span></div>
        <div class="card kpi" style="--kc:#F59E0B"><span class="ic">${ic('qr')}</span><div class="eyebrow lb">Format barcode meja</div><div class="val" style="font-size:22px">QR A5</div><span class="muted" style="font-size:12.5px">Tanda tangan digital anti-palsu</span></div>
        <div class="card kpi" style="--kc:#FB7185"><span class="ic">${ic('image')}</span><div class="eyebrow lb">Penyimpanan foto</div><div class="val" style="font-size:22px">Google Drive</div><span class="muted" style="font-size:12.5px">Folder per unit, tautan terbatas</span></div></div>
      <div class="sgrid two"><div class="stack">
        <div class="row between"><h2 class="h-sm row gap-s">${ic('sliders', 'sm')} Daftar konfigurasi ${units.length} unit</h2><button class="btn soft sm" id="unTambah">${ic('plus', 'sm')} Tambah Unit</button></div>
        ${units.map((u) => `<form class="card ucard" style="--uc:${esc(u.warna)}" data-unit="${esc(u.unitId)}" novalidate>
          <div class="uh"><div class="row" style="align-items:flex-start"><span class="uic">${ic('cap')}</span><div><h3 class="h-sm">${esc(u.nama)} <span class="pill neu" style="height:22px">${esc(u.jenjang)}</span> ${u.aktif ? '' : '<span class="pill bad" style="height:22px">Nonaktif</span>'}</h3>
            <div class="muted" style="font-size:12.5px;margin-top:3px"><span class="mono">${esc(u.kodeMeja)}</span> · ${esc(u.lokasi || '-')}</div></div></div>
            <button type="button" class="btn sm ${this.prevUnit === u.unitId ? 'primary' : 'ghost'}" data-pv="${esc(u.unitId)}">${ic('eye', 'sm')} ${this.prevUnit === u.unitId ? 'Sedang ditinjau' : 'Pratinjau meja'}</button></div>
          ${formUnit(u)}
          <div class="row between wrap" style="margin-top:14px"><span class="faint" style="font-size:12px">${u.diperbarui ? 'Terakhir diperbarui ' + esc(UI.relatif(u.diperbarui)) + ' oleh ' + esc(u.oleh) : ''}</span>
            <div class="row"><button type="button" class="btn ghost sm" data-cetak="${esc(u.unitId)}">${ic('printer', 'sm')} Cetak Barcode</button><button class="btn primary sm" type="submit"><span class="spin"></span>${ic('check', 'sm')} Simpan Perubahan</button></div></div></form>`).join('')}
      </div>
      <div class="stack sticky" style="position:sticky;top:calc(var(--top) + 16px)"><div class="card"><div class="card-h"><div><h3 class="h-sm">Pratinjau Akrilik Barcode</h3><p>Tampilan standar meja resepsionis (A5)</p></div><span class="pill ok">A5 siap</span></div>
        <div id="unPv">${pv ? kartuQr(pv) : ''}</div>
        <div class="row" style="margin-top:12px"><button class="btn ghost grow" id="unSalin">${ic('file', 'sm')} Salin tautan</button><button class="btn primary grow" id="unCetak">${ic('printer', 'sm')} Cetak barcode ini</button></div></div>
        <div class="note">${ic('info', 'sm')}<span>Nomor WA penerima dipakai Fonnte untuk mengirim notifikasi setiap ada tamu baru di unit tersebut.</span></div></div></div>`;
    if (pv) { this.prevUnit = pv.unitId; isiQr($('[data-qr]', $('#unPv')), pv); }
    $$('form[data-unit]', el).forEach((f) => {
      f.addEventListener('submit', async (e) => { e.preventDefault(); const r = await simpanUnit(f, f.querySelector('button[type=submit]')); if (r) Pengaturan.render(); });
      f.querySelector('[name=warna]').addEventListener('input', (e) => { f.style.setProperty('--uc', e.target.value); e.target.nextElementSibling.textContent = e.target.value; });
    });
    $$('[data-pv]', el).forEach((b) => b.addEventListener('click', () => { this.prevUnit = b.dataset.pv; Pengaturan.render(); }));
    $$('[data-cetak]', el).forEach((b) => b.addEventListener('click', () => cetak([A().unit(b.dataset.cetak)])));
    $('#unCetak').addEventListener('click', () => cetak([A().unit(this.prevUnit)]));
    $('#unSalin').addEventListener('click', () => UI.salin(urlMeja(A().unit(this.prevUnit))));
    $('#unTambah').addEventListener('click', () => {
      const m = UI.modal({ title: 'Tambah Unit Baru', sub: 'Barcode meja dibuat otomatis setelah disimpan.', wide: true, body: `<form id="unBaru" novalidate>${formUnit({ warna: '#4F46E5', mandiri: true, aktif: true }, true)}</form>`,
        foot: `<button class="btn ghost" data-x>Batal</button><button class="btn primary" id="unBaruOk"><span class="spin"></span>${ic('plus', 'sm')} Tambah Unit</button>` });
      m.$('#unBaruOk').addEventListener('click', async (e) => { if (await simpanUnit(m.$('#unBaru'), e.currentTarget)) { m.close(); Pengaturan.render(); } });
    });
    if (!A().notif) muatNotif().then(() => { if (Pengaturan.tab === 'unit' && $('#v-pengaturan').classList.contains('on')) { /* segarkan kartu status saja */ } });
  }

  /* ---------- Tab WhatsApp ---------- */
  async function muatNotif(segar) {
    try { const j = await API.call('notif.status', { segar: !!segar }, segar ? { sendiri: true } : {}); if (j.success) { A().notif = j.data; A().perbaruiGw(); } return j.data; } catch (e) { return null; }
  }
  const CONTOH = { penerima: 'Drs. Bambang H., M.Pd', unit: 'SMA', nama: 'Hendra Gunawan', hp: '081288992341', instansi: 'Dinas Pendidikan Wilayah II', keperluan: 'Koordinasi Kurikulum', ditemui: 'Kepala Sekolah', hari: 'Kamis', tanggal: '26 November 2026', jam: '09:15', foto: 'https://drive.google.com/file/d/…/view', petugas: 'Sarah Lestari' };
  function tabWa(el) {
    const set = A().set, st = A().notif || { ada: A().rahasia.FONNTE_TOKEN.ada, samar: A().rahasia.FONNTE_TOKEN.samar };
    const dv = st.perangkat || {};
    el.innerHTML = `<div class="sgrid two"><div class="stack">
      <div class="card"><div class="card-h"><div><h2 class="h-sm row gap-s">${ic('wa', 'sm')} Gateway WhatsApp (Fonnte API) ${dv.terhubung ? '<span class="pill ok">Terhubung</span>' : st.ada ? '<span class="pill warn">Periksa perangkat</span>' : '<span class="pill neu">Belum diatur</span>'}</h2>
        <p>Semua notifikasi tamu dikirim lewat satu akun Fonnte atas nama yayasan.</p></div><button class="btn icon ghost sm" id="waSegar" aria-label="Periksa status">${ic('refresh', 'sm')}</button></div>
        <div class="rep" style="margin-bottom:14px"><div><b>${dv.terhubung ? 'Online' : '—'}</b><span class="muted" style="font-size:12px">Perangkat</span></div><div><b class="mono" style="font-size:14px">${esc(dv.nomor || '—')}</b><span class="muted" style="font-size:12px">Nomor pengirim</span></div>
          <div><b>${esc(dv.kuota || '—')}</b><span class="muted" style="font-size:12px">Kuota pesan</span></div><div><b>${st.antrian != null ? st.antrian : '—'}</b><span class="muted" style="font-size:12px">Antrean</span></div></div>
        ${dv.status && !dv.terhubung ? `<div class="note warn" style="margin-bottom:14px">${ic('alert', 'sm')}<span>Status Fonnte: <b>${esc(dv.status)}</b>. Pastikan perangkat WhatsApp tersambung di dashboard Fonnte.</span></div>` : ''}
        <div class="field"><label for="waTok">API Token Fonnte <span class="faint" style="font-weight:500;font-size:12px">disimpan di Script Properties, tidak pernah dikirim ke browser</span></label>
          <div class="inp">${ic('key', 'sm')}<input id="waTok" type="password" autocomplete="off" placeholder="${st.ada ? esc(st.samar) + ' (tersimpan)' : 'Tempel token dari dashboard Fonnte'}"></div></div>
        <div class="row wrap" style="margin-top:10px"><button class="btn primary" id="waTokOk"><span class="spin"></span>${ic('check', 'sm')} ${st.ada ? 'Ubah token' : 'Simpan token'}</button>${st.ada ? `<button class="btn danger" id="waTokDel">${ic('trash', 'sm')} Hapus</button>` : ''}
          <a class="btn ghost" href="https://md.fonnte.com/new/device.php" target="_blank" rel="noopener">${ic('chev-r', 'sm')} Buka dashboard Fonnte</a></div></div>
      <div class="card"><div class="card-h"><div><h2 class="h-sm">Format Templat Pesan Otomatis</h2><p>Berlaku untuk semua unit. Klik variabel untuk menyisipkan.</p></div>
        <label class="switch"><input type="checkbox" id="waOn" ${set.NOTIF_WA_AKTIF !== 'TIDAK' ? 'checked' : ''}><span class="tr"></span> Notifikasi aktif</label></div>
        <div class="vars" id="waVars">${Object.keys(CONTOH).map((k) => `<button type="button" data-v="${k}">{${k}}</button>`).join('')}<button type="button" data-v="yayasan">{yayasan}</button></div>
        <div class="field" style="margin-top:10px"><div class="inp"><textarea id="waTpl" rows="13" style="font-family:ui-monospace,Consolas,monospace;font-size:13px">${esc(set.TEMPLATE_WA || '')}</textarea></div></div>
        <div class="row end" style="margin-top:10px"><button class="btn primary" id="waTplOk"><span class="spin"></span>${ic('check', 'sm')} Simpan Format Templat</button></div></div></div>
      <div class="stack"><div class="card"><h3 class="h-sm" style="margin-bottom:10px">Pratinjau pesan</h3><div class="wa-bg"><div class="wa-prev" id="waPrev"></div></div></div>
        <div class="card"><h3 class="h-sm">Kirim pesan uji</h3><p class="muted" style="font-size:13px;margin:4px 0 12px">Pastikan gateway berfungsi sebelum dipakai.</p>
          <div class="field"><div class="inp">${ic('phone', 'sm')}<input id="waUji" inputmode="tel" placeholder="Nomor tujuan uji 08xxxx"></div></div>
          <button class="btn okay block" id="waUjiOk" style="margin-top:10px"><span class="spin"></span>${ic('send', 'sm')} Kirim Pesan Uji</button></div></div></div>`;
    const prev = () => { const t = $('#waTpl').value; $('#waPrev').textContent = t.replace(/\{(\w+)\}/g, (m, k) => (k === 'yayasan' ? set.NAMA_YAYASAN : CONTOH[k] !== undefined ? CONTOH[k] : m)); };
    prev(); $('#waTpl').addEventListener('input', prev);
    $$('#waVars button').forEach((b) => b.addEventListener('click', () => { const ta = $('#waTpl'), s = ta.selectionStart, e = ta.selectionEnd, ins = '{' + b.dataset.v + '}'; ta.value = ta.value.slice(0, s) + ins + ta.value.slice(e); ta.focus(); ta.selectionStart = ta.selectionEnd = s + ins.length; prev(); }));
    $('#waSegar').addEventListener('click', async (e) => { UI.btnLoad(e.currentTarget, true); await muatNotif(true); if (Pengaturan.tab === 'wa') tabWa(el); });
    $('#waTokOk').addEventListener('click', async (e) => {
      const v = $('#waTok').value.trim(); if (!v) return UI.toast('Tempel token Fonnte terlebih dahulu', 'warn');
      UI.btnLoad(e.currentTarget, true);
      try { const j = await API.call('rahasia.simpan', { kunci: 'FONNTE_TOKEN', nilai: v }); if (!j.success) throw new Error(j.message); $('#waTok').value = ''; A().rahasia.FONNTE_TOKEN = { ada: j.data.ada, samar: j.data.samar }; UI.toast(j.message); await muatNotif(true); tabWa(el); }
      catch (er) { UI.toast(er.message, 'bad'); UI.btnLoad(e.currentTarget, false); }
    });
    if ($('#waTokDel')) $('#waTokDel').addEventListener('click', async () => {
      if (!await UI.konfirmasi({ title: 'Hapus token Fonnte?', msg: 'Notifikasi WhatsApp akan berhenti terkirim sampai token baru disimpan.', ok: 'Hapus token', danger: true })) return;
      const j = await API.call('rahasia.simpan', { kunci: 'FONNTE_TOKEN', nilai: '__HAPUS__' }); UI.toast(j.message, j.success ? 'ok' : 'bad'); A().rahasia.FONNTE_TOKEN = { ada: false, samar: '' }; A().notif = null; await muatNotif(true); tabWa(el);
    });
    $('#waOn').addEventListener('change', (e) => simpanSet({ NOTIF_WA_AKTIF: e.target.checked ? 'YA' : 'TIDAK' }, null, e.target.checked ? 'Notifikasi WA diaktifkan' : 'Notifikasi WA dimatikan'));
    $('#waTplOk').addEventListener('click', (e) => simpanSet({ TEMPLATE_WA: $('#waTpl').value }, e.currentTarget));
    $('#waUjiOk').addEventListener('click', async (e) => {
      UI.btnLoad(e.currentTarget, true);
      try { const j = await API.call('notif.uji', { nomor: $('#waUji').value }); UI.toast(j.message, j.success ? 'ok' : 'bad'); } catch (er) { UI.toast(er.message, 'bad'); }
      UI.btnLoad(e.currentTarget, false);
    });
    if (!A().notif && st.ada) muatNotif().then(() => { if (Pengaturan.tab === 'wa' && A().notif && A().notif.perangkat) tabWa(el); });
  }
  async function simpanSet(obj, btn, pesan) {
    UI.btnLoad(btn, true);
    try {
      const j = await API.call('pengaturan.simpan', { pengaturan: obj });
      if (!j.success) throw new Error(j.message);
      const s = j.data; Object.assign(A().set, { NAMA_YAYASAN: s.NAMA_YAYASAN, APP_URL: s.APP_URL, NOTIF_WA_AKTIF: s.NOTIF_WA_AKTIF, MANDIRI_AKTIF: s.MANDIRI_AKTIF, TARGET_HARIAN: s.TARGET_HARIAN, TEMPLATE_WA: s.TEMPLATE_WA,
        DAFTAR_KEPERLUAN_TEKS: s.DAFTAR_KEPERLUAN, DAFTAR_KEPERLUAN: String(s.DAFTAR_KEPERLUAN).split(/\n+/).map((x) => x.trim()).filter(Boolean) });
      A().simpanBoot(); A().terapkanMerek();
      UI.toast(pesan || j.message); return true;
    } catch (e) { UI.toast(e.message, 'bad'); return false; } finally { UI.btnLoad(btn, false); }
  }

  /* ---------- Tab Pengguna ---------- */
  async function tabPengguna(el) {
    el.innerHTML = `<div class="card"><div class="card-h"><div><h2 class="h-sm">Akun Petugas &amp; Admin</h2><p>Petugas hanya melihat data unitnya sendiri. Admin Yayasan mengelola semua unit.</p></div><button class="btn primary sm" id="pnTambah">${ic('plus', 'sm')} Tambah Akun</button></div><div id="pnList"><div class="skel" style="height:160px"></div></div></div>
      <div class="note" style="margin-top:14px">${ic('shield', 'sm')}<span>Akun <b>darurat</b> (dari setup) tidak muncul di sini. Gunakan hanya untuk masuk pertama kali / saat semua admin terkunci.</span></div>`;
    $('#pnTambah').addEventListener('click', () => formPengguna(null, () => tabPengguna(el)));
    try {
      await API.swr('pengguna', 'pengguna.list', {}, (list) => {
        el._list = list;
        $('#pnList').innerHTML = list.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Nama</th><th>Username</th><th>Peran</th><th>Unit</th><th>Status</th><th>Terakhir masuk</th><th style="text-align:right">Aksi</th></tr></thead><tbody>
          ${list.map((u) => `<tr><td><div class="row"><span class="avatar" style="width:34px;height:34px;font-size:12px">${esc(UI.inisial(u.nama))}</span><div><b>${esc(u.nama)}</b><div class="tsub">${esc(u.noHP || '')}</div></div></div></td><td class="mono">${esc(u.username)}</td>
          <td>${u.peran === 'admin' ? '<span class="pill pri">Admin Yayasan</span>' : '<span class="pill neu">Petugas Unit</span>'}</td><td>${u.unitId ? UI.unitPill(A().unit(u.unitId)) : '<span class="muted">Semua unit</span>'}</td>
          <td>${u.aktif ? '<span class="pill ok">Aktif</span>' : '<span class="pill bad">Nonaktif</span>'}</td><td class="muted" style="font-size:12.5px">${u.terakhir ? esc(UI.relatif(u.terakhir)) : 'Belum pernah'}</td>
          <td><div class="acts"><button class="btn icon sm ghost" data-ub="${esc(u.username)}" aria-label="Ubah">${ic('edit', 'sm')}</button><button class="btn sm soft" data-rs="${esc(u.userId)}">${ic('key', 'sm')} Reset sandi</button></div></td></tr>`).join('')}</tbody></table></div>`
          : `<div class="empty">${ic('users')}<b>Belum ada akun</b><p>Buat akun petugas untuk setiap unit.</p></div>`;
        $$('[data-ub]', el).forEach((b) => b.addEventListener('click', () => formPengguna(list.find((x) => x.username === b.dataset.ub), () => tabPengguna(el))));
        $$('[data-rs]', el).forEach((b) => b.addEventListener('click', async () => {
          if (!await UI.konfirmasi({ title: 'Reset kata sandi?', msg: 'Sandi lama langsung tidak berlaku dan pemilik akun keluar dari semua perangkat.', ok: 'Reset sandi' })) return;
          const j = await API.call('pengguna.resetSandi', { userId: b.dataset.rs });
          if (!j.success) return UI.toast(j.message, 'bad');
          tampilSandi(j.data.username, j.data.sandi);
        }));
      });
    } catch (e) { $('#pnList').innerHTML = `<div class="note bad">${ic('alert-c', 'sm')}<span>${esc(e.message)}</span></div>`; }
  }
  function tampilSandi(username, sandi) {
    const m = UI.modal({ title: 'Sandi awal akun', sub: 'Catat & sampaikan ke pemilik akun. Sandi hanya tampil sekali.',
      body: `<div class="card tint stack"><div class="row between"><span class="muted">Username</span><b class="mono">${esc(username)}</b></div><div class="row between"><span class="muted">Kata sandi</span><b class="mono" style="font-size:18px">${esc(sandi)}</b></div></div>
        <p class="note warn" style="margin-top:12px">${ic('alert', 'sm')}<span>Minta pemilik akun mengganti sandi lewat menu <b>Akun</b> setelah masuk.</span></p>`,
      foot: `<button class="btn ghost" id="sdSalin">${ic('file', 'sm')} Salin</button><button class="btn primary" data-x>Selesai</button>` });
    m.$('#sdSalin').addEventListener('click', () => UI.salin(`Buku Tamu Terpusat\nAlamat: ${location.origin + location.pathname}\nUsername: ${username}\nKata sandi: ${sandi}`));
  }
  function formPengguna(u, lalu) {
    const baru = !u; u = u || { peran: 'petugas', aktif: true };
    const m = UI.modal({ title: baru ? 'Tambah Akun' : 'Ubah Akun ' + esc(u.nama), sub: baru ? 'Sandi awal dibuat otomatis bila dikosongkan.' : 'Kosongkan sandi bila tidak ingin mengganti.',
      body: `<form id="pnF" class="stack" novalidate><div class="grid2">
        <div class="field"><label>Nama lengkap</label><div class="inp"><input name="nama" value="${esc(u.nama || '')}" maxlength="80"></div></div>
        <div class="field"><label>Username</label><div class="inp"><input name="username" value="${esc(u.username || '')}" autocapitalize="none" spellcheck="false" maxlength="30" placeholder="petugas.sma"></div><span class="hint">huruf kecil, angka, titik</span></div>
        <div class="field"><label>Peran</label><div class="inp"><select name="peran"><option value="petugas" ${u.peran === 'petugas' ? 'selected' : ''}>Petugas Unit</option><option value="admin" ${u.peran === 'admin' ? 'selected' : ''}>Admin Yayasan</option></select></div></div>
        <div class="field" data-unitf><label>Unit</label><div class="inp"><select name="unitId">${A().units.map((x) => `<option value="${esc(x.unitId)}" ${x.unitId === u.unitId ? 'selected' : ''}>${esc(x.nama)}</option>`).join('')}</select></div></div>
        <div class="field"><label>No. HP (opsional)</label><div class="inp"><input name="noHP" value="${esc(u.noHP || '')}" inputmode="tel"></div></div>
        <div class="field"><label>${baru ? 'Sandi awal (opsional)' : 'Sandi baru (opsional)'}</label><div class="inp"><input name="sandi" type="text" autocomplete="off" placeholder="min. 8 karakter, huruf & angka"></div></div></div>
        ${baru ? '' : `<label class="switch"><input type="checkbox" name="aktif" ${u.aktif ? 'checked' : ''}><span class="tr"></span> Akun aktif</label>`}</form>`,
      foot: `<button class="btn ghost" data-x>Batal</button><button class="btn primary" id="pnOk"><span class="spin"></span>${ic('check', 'sm')} Simpan</button>` });
    const f = m.$('#pnF'), uf = () => { m.$('[data-unitf]').hidden = f.peran.value !== 'petugas'; };
    f.peran.addEventListener('change', uf); uf();
    m.$('#pnOk').addEventListener('click', async (e) => {
      const d = { userId: u.userId || '', nama: f.nama.value.trim(), username: f.username.value.trim().toLowerCase(), peran: f.peran.value, unitId: f.unitId.value, noHP: f.noHP.value.trim(), sandi: f.sandi.value, aktif: baru ? true : f.aktif.checked };
      UI.btnLoad(e.currentTarget, true);
      try {
        const j = await API.call('pengguna.simpan', { pengguna: d });
        if (!j.success) throw new Error(j.message);
        m.close(); UI.toast(j.message); if (j.data.sandiAwal) tampilSandi(d.username, j.data.sandiAwal); else if (baru && d.sandi) tampilSandi(d.username, d.sandi);
        lalu();
      } catch (er) { UI.toast(er.message, 'bad'); UI.btnLoad(e.currentTarget, false); }
    });
  }

  /* ---------- Tab Umum ---------- */
  function tabUmum(el) {
    const s = A().set;
    el.innerHTML = `<div class="sgrid two"><form class="card stack" id="umF" novalidate><h2 class="h-sm">Identitas &amp; perilaku aplikasi</h2>
      <div class="field"><label>Nama yayasan</label><div class="inp">${ic('building', 'sm')}<input name="NAMA_YAYASAN" value="${esc(s.NAMA_YAYASAN)}" maxlength="100"></div><span class="hint">Tampil di aplikasi, pesan WhatsApp, barcode, dan laporan.</span></div>
      <div class="field"><label>Alamat aplikasi (untuk isi barcode)</label><div class="inp">${ic('qr', 'sm')}<input name="APP_URL" value="${esc(s.APP_URL || '')}" placeholder="${esc(location.origin + location.pathname)}"></div><span class="hint">Kosongkan untuk memakai alamat yang sedang dibuka. Ubah bila pindah domain, lalu cetak ulang barcode.</span></div>
      <div class="field"><label>Target tamu per hari</label><div class="inp"><input name="TARGET_HARIAN" type="number" min="1" max="9999" value="${esc(s.TARGET_HARIAN)}"></div></div>
      <label class="switch"><input type="checkbox" name="MANDIRI_AKTIF" ${s.MANDIRI_AKTIF !== 'TIDAK' ? 'checked' : ''}><span class="tr"></span> Izinkan tamu mengisi sendiri setelah memindai barcode meja</label>
      <div class="field"><label>Daftar pilihan keperluan (satu per baris)</label><div class="inp"><textarea name="DAFTAR_KEPERLUAN" rows="8">${esc(s.DAFTAR_KEPERLUAN_TEKS || (s.DAFTAR_KEPERLUAN || []).join('\n'))}</textarea></div></div>
      <div class="row end"><button class="btn primary" type="submit"><span class="spin"></span>${ic('check', 'sm')} Simpan Pengaturan</button></div></form>
      <div class="card stack"><h3 class="h-sm">Tentang mode tamu mandiri</h3><p class="muted" style="margin:0;font-size:13.5px">Saat aktif, tamu yang memindai barcode meja dengan ponselnya sendiri dapat mengisi buku tamu dan memfoto diri tanpa login. Barcode bertanda tangan digital, sehingga tidak bisa dipalsukan untuk unit lain. Data tercatat dengan sumber <b>Mandiri</b>.</p>
        <p class="muted" style="margin:0;font-size:13.5px">Saat nonaktif, tamu yang memindai akan diarahkan ke petugas.</p></div></div>`;
    $('#umF').addEventListener('submit', (e) => {
      e.preventDefault(); const f = e.target;
      simpanSet({ NAMA_YAYASAN: f.NAMA_YAYASAN.value, APP_URL: f.APP_URL.value, TARGET_HARIAN: f.TARGET_HARIAN.value, MANDIRI_AKTIF: f.MANDIRI_AKTIF.checked ? 'YA' : 'TIDAK', DAFTAR_KEPERLUAN: f.DAFTAR_KEPERLUAN.value }, f.querySelector('[type=submit]'));
    });
  }

  /* ---------- Tab Sistem ---------- */
  function tabSistem(el) {
    el.innerHTML = `<div class="sgrid two"><div class="stack">
      <div class="card"><div class="card-h"><div><h2 class="h-sm row gap-s">${ic('upload', 'sm')} Impor data buku tamu lama</h2><p>Spreadsheet lama hanya <b>dibaca</b>. Aman diulang — data yang sama tidak akan dobel.</p></div></div>
        <div class="stack"><div class="field"><label>URL / ID spreadsheet lama</label><div class="inp">${ic('sheet', 'sm')}<input id="imSrc" placeholder="https://docs.google.com/spreadsheets/d/…"></div><span class="hint">Harus bisa dibuka oleh akun Google pemilik Apps Script.</span></div>
        <div class="grid2"><div class="field"><label>Nama sheet (opsional)</label><div class="inp"><input id="imSheet" placeholder="Otomatis: Tamu / sheet pertama"></div></div>
          <div class="field"><label>Unit bawaan bila kolom unit kosong</label><div class="inp"><select id="imUnit"><option value="">— lewati baris —</option>${A().units.map((u) => `<option value="${esc(u.unitId)}">${esc(u.nama)}</option>`).join('')}</select></div></div></div>
        <label class="check"><input type="checkbox" id="imTimpa"> Perbarui data yang sudah pernah diimpor (nama, HP, instansi, keperluan)</label>
        <div class="row wrap"><button class="btn ghost" id="imScan"><span class="spin"></span>${ic('search', 'sm')} Pindai (uji tanpa menulis)</button><button class="btn primary" id="imRun"><span class="spin"></span>${ic('upload', 'sm')} Jalankan Impor</button></div>
        <div id="imHasil"></div></div></div>
      <div class="card"><div class="card-h"><div><h2 class="h-sm">Log audit</h2><p>Jejak perubahan, penghapusan, login, dan pengaturan.</p></div><button class="btn sm ghost" id="lgMuat">${ic('refresh', 'sm')} Muat</button></div><div id="lgList" class="loglist"><div class="skel" style="height:120px"></div></div></div></div>
      <div class="stack"><div class="card stack"><h3 class="h-sm">Kesehatan sistem</h3>
        <div class="row between" style="font-size:13.5px"><span class="muted">Versi aplikasi</span><b>${esc(A().versi || '1.0.0')}</b></div>
        <div class="row between" style="font-size:13.5px"><span class="muted">Backend</span><span class="mono ell" style="max-width:60%;font-size:11.5px">${esc(API.url.replace(/^https:\/\/script\.google\.com\/macros\/s\//, '…/'))}</span></div>
        <div class="row between" style="font-size:13.5px"><span class="muted">Antrean kirim di perangkat ini</span><b>${Outbox.items.length}</b></div>
        <button class="btn soft" id="skCek"><span class="spin"></span>${ic('db', 'sm')} Periksa &amp; perbaiki skema database</button>
        <button class="btn ghost" id="skCache">${ic('refresh', 'sm')} Bersihkan cache perangkat ini</button></div>
        <div class="note">${ic('info', 'sm')}<span><b>Langkah pindah (cutover):</b> Pindai → Jalankan Impor → uji 1 tamu → tepat sebelum dipakai penuh, jalankan impor sekali lagi untuk menangkap data terbaru.</span></div></div></div>`;
    const impor = async (dry, btn) => {
      const src = $('#imSrc').value.trim(); if (!src) return UI.toast('Isi URL spreadsheet lama', 'warn');
      if (!dry && !await UI.konfirmasi({ title: 'Jalankan impor?', msg: 'Data tamu dari spreadsheet lama akan ditambahkan ke database. Data yang sudah ada tidak akan dobel.', ok: 'Jalankan' })) return;
      UI.btnLoad(btn, true);
      try {
        const j = await API.call('migrasi.impor', { sumber: src, sheet: $('#imSheet').value.trim(), unitDefault: $('#imUnit').value, timpa: $('#imTimpa').checked, dryRun: dry }, { timeout: 300000 });
        if (!j.success) throw new Error(j.message);
        const d = j.data, L = d.laporan;
        $('#imHasil').innerHTML = `<div class="card tint stack"><div class="row between"><b>${dry ? 'Hasil pindai' : 'Impor selesai'} — ${esc(d.sumber)} / ${esc(d.sheet)}</b><span class="pill ${dry ? 'warn' : 'ok'}">${dry ? 'Belum ditulis' : 'Tersimpan'}</span></div>
          ${L ? `<div class="rep"><div><b>${L.sumber}</b><span class="muted" style="font-size:12px">Di sumber</span></div><div><b style="color:#16A34A">${L.ditambah}</b><span class="muted" style="font-size:12px">Ditambah</span></div><div><b style="color:var(--primary)">${L.diperbarui}</b><span class="muted" style="font-size:12px">Diperbarui</span></div><div><b>${L.dilewati}</b><span class="muted" style="font-size:12px">Dilewati</span></div></div>` : ''}
          <div class="muted" style="font-size:12.5px">Kolom terbaca: ${esc((d.peta || []).join(', '))}</div>
          ${(d.peringatan || []).map((p) => `<div class="note warn">${ic('alert', 'sm')}<span>${esc(p)}</span></div>`).join('')}
          ${(d.contoh || []).length ? `<div style="font-size:12.5px"><b>Contoh data:</b><ul style="margin:4px 0 0;padding-left:18px">${d.contoh.map((c) => `<li>${esc(c.tanggal)} ${esc(c.jam)} · ${esc(c.unit)} · ${esc(c.nama)} — ${esc(c.keperluan)}</li>`).join('')}</ul></div>` : ''}</div>`;
        if (!dry) { Data.mem = {}; Object.keys(localStorage).filter((k) => k.indexOf('bt_c_') === 0 && k.indexOf(':tamu:') > -1).forEach((k) => localStorage.removeItem(k)); }
        UI.toast(j.message);
      } catch (e) { UI.toast(e.message, 'bad'); }
      UI.btnLoad(btn, false);
    };
    $('#imScan').addEventListener('click', (e) => impor(true, e.currentTarget));
    $('#imRun').addEventListener('click', (e) => impor(false, e.currentTarget));
    $('#skCek').addEventListener('click', async (e) => { UI.btnLoad(e.currentTarget, true); try { const j = await API.call('migrasi.skema', {}); UI.toast(j.message, j.success ? 'ok' : 'bad'); } catch (er) { UI.toast(er.message, 'bad'); } UI.btnLoad(e.currentTarget, false); });
    $('#skCache').addEventListener('click', () => { Object.keys(localStorage).filter((k) => k.indexOf('bt_c_') === 0).forEach((k) => localStorage.removeItem(k)); Data.mem = {}; UI.toast('Cache perangkat dibersihkan'); });
    const muatLog = async (btn) => {
      UI.btnLoad(btn, true);
      try {
        const j = await API.call('log.list', { limit: 200 });
        if (!j.success) throw new Error(j.message);
        $('#lgList').innerHTML = j.data.length ? j.data.map((l) => `<div class="li"><span class="pill ${/HAPUS|GAGAL|DIKUNCI/.test(l.aksi) ? 'bad' : /UBAH|GANTI|RESET/.test(l.aksi) ? 'warn' : 'neu'}" style="font-size:10.5px">${esc(l.aksi)}</span>
          <div><div><b>${esc(l.pengguna)}</b> · ${esc(l.entitas)} <span class="mono faint">${esc(l.ref)}</span> <span class="faint" style="font-size:12px">· ${esc(UI.relatif(l.waktu))}</span></div><div class="d">${esc(l.detail).slice(0, 300)}</div></div></div>`).join('') : '<div class="empty">Belum ada log</div>';
      } catch (e) { $('#lgList').innerHTML = `<div class="note bad">${esc(e.message)}</div>`; }
      UI.btnLoad(btn, false);
    };
    $('#lgMuat').addEventListener('click', (e) => muatLog(e.currentTarget));
    muatLog();
  }

  /* ================= Akun ================= */
  const Akun = {
    render() {
      const me = A().me, u = A().unit(me.unitId);
      $('#v-akun').innerHTML = `<div class="page-h"><div><h1 class="h-lg">Akun Saya</h1><p>Kelola kata sandi dan sesi masuk Anda.</p></div></div>
        <div class="sgrid two"><div class="stack"><div class="card row" style="gap:16px"><span class="avatar" style="width:64px;height:64px;font-size:22px">${esc(UI.inisial(me.nama))}</span>
          <div class="grow"><h2 class="h-md">${esc(me.nama)}</h2><div class="muted mono" style="font-size:13px">${esc(me.username)}</div><div class="row wrap" style="margin-top:8px">${me.peran === 'admin' ? '<span class="pill pri">Admin Yayasan</span>' : '<span class="pill neu">Petugas Unit</span>'} ${u ? UI.unitPill(u) : ''} ${me.darurat ? '<span class="pill bad">Akses darurat</span>' : ''}</div></div></div>
          ${me.darurat ? `<div class="note warn">${ic('alert', 'sm')}<span>Anda masuk dengan <b>akses darurat</b>. Segera buat akun Admin Yayasan di <b>Pengaturan → Pengguna</b>, lalu ganti sandi darurat di bawah (min. 12 karakter).</span></div>` : ''}
          <form class="card stack" id="akF" novalidate><h3 class="h-sm">Ganti kata sandi</h3>
            <div class="field"><label>Sandi lama</label><div class="inp">${ic('lock', 'sm')}<input type="password" name="lama" autocomplete="current-password"></div></div>
            <div class="field"><label>Sandi baru</label><div class="inp">${ic('key', 'sm')}<input type="password" name="baru" autocomplete="new-password" placeholder="min. ${me.darurat ? 12 : 8} karakter, huruf & angka"></div><span class="err"></span></div>
            <div class="field"><label>Ulangi sandi baru</label><div class="inp">${ic('key', 'sm')}<input type="password" name="ulang" autocomplete="new-password"></div><span class="err"></span></div>
            <div class="row end"><button class="btn primary" type="submit"><span class="spin"></span>${ic('check', 'sm')} Ganti Sandi</button></div></form></div>
          <div class="stack"><div class="card stack"><h3 class="h-sm">Sesi</h3><p class="muted" style="margin:0;font-size:13.5px">Keluar dari semua perangkat bila Anda lupa keluar di komputer/HP lain.</p>
            <button class="btn ghost" data-act="logout">${ic('logout', 'sm')} Keluar dari perangkat ini</button>${me.darurat ? '' : `<button class="btn danger" id="akSemua">${ic('shield', 'sm')} Keluar dari semua perangkat</button>`}</div>
            ${A().isAdmin ? '' : `<div class="card stack"><h3 class="h-sm">Barcode meja unit Anda</h3><button class="btn soft" data-go="barcode">${ic('qr', 'sm')} Lihat &amp; cetak barcode</button></div>`}
            <p class="faint" style="font-size:12px;text-align:center">Buku Tamu Terpusat v${esc(A().versi || '1.0.0')}</p></div></div>`;
      $('#akF').addEventListener('submit', async (e) => {
        e.preventDefault(); const f = e.target, min = me.darurat ? 12 : 8;
        const okB = f.baru.value.length >= min && /[A-Za-z]/.test(f.baru.value) && /\d/.test(f.baru.value);
        UI.setField(f.baru, okB ? '' : `Minimal ${min} karakter berisi huruf dan angka.`); UI.setField(f.ulang, f.baru.value === f.ulang.value ? '' : 'Tidak sama dengan sandi baru.');
        if (!okB || f.baru.value !== f.ulang.value) return;
        const btn = f.querySelector('[type=submit]'); UI.btnLoad(btn, true);
        try { const j = await API.call('auth.gantiSandi', { lama: f.lama.value, baru: f.baru.value }); if (!j.success) throw new Error(j.message); API.Sesi.simpan(j.data.token, me); f.reset(); UI.toast(j.message + ' Perangkat lain otomatis keluar.'); }
        catch (er) { UI.toast(er.message, 'bad'); }
        UI.btnLoad(btn, false);
      });
      if ($('#akSemua')) $('#akSemua').addEventListener('click', async () => {
        if (!await UI.konfirmasi({ title: 'Keluar dari semua perangkat?', msg: 'Semua sesi akun ini (termasuk perangkat ini) akan diakhiri.', ok: 'Keluar semua', danger: true })) return;
        try { await API.call('auth.keluar', { semua: true }); } catch (e) { }
        A().keluar(true);
      });
    }
  };

  window.Pengaturan = Pengaturan; window.Barcode = Barcode; window.Akun = Akun; window.PengaturanUtil = { muatNotif };
})();
