/* =====================================================================
 * scan.js — Data tamu per bulan, antrean simpan offline (outbox),
 *           form tamu, halaman Scan Tamu, Riwayat Unit, Tamu Mandiri
 * ===================================================================== */
(function () {
  'use strict';
  const { $, $$, esc, ic } = UI;
  const A = () => window.App;

  /* ================= Data tamu per bulan (SWR + memori) ================= */
  const Data = {
    mem: {},
    k(b, u) { return 'tamu:' + b + ':' + (u || 'all'); },
    lokal(b, u) { const k = this.k(b, u); if (this.mem[k]) return this.mem[k].rows; const c = API.cacheGet(k); return c ? c.d.rows : null; },
    umur(b, u) { const k = this.k(b, u); return this.mem[k] ? this.mem[k].t : (API.cacheGet(k) || {}).t || 0; },
    /* onData(rows, meta) bisa terpanggil 2× (cache lalu segar). Mengembalikan promise. */
    ambil(b, u, onData) {
      const k = this.k(b, u);
      return API.swr(k, 'tamu.list', { bulan: b, unitId: u || '' }, (d, meta) => { this.mem[k] = { rows: d.rows, t: meta.t || Date.now() }; if (onData) onData(d.rows, meta); });
    },
    /* Gabungkan 1 catatan ke semua cache bulan yang relevan (optimistic / hasil server) */
    terapkan(rec, hapus) {
      const b = (rec.tanggal || '').slice(0, 7);
      [this.k(b, ''), this.k(b, rec.unitId)].forEach((k) => {
        const m = this.mem[k] || (API.cacheGet(k) ? { rows: API.cacheGet(k).d.rows, t: API.cacheGet(k).t } : null);
        if (!m) return;
        let rows = m.rows.filter((x) => x.id !== rec.id);
        if (!hapus) rows = [rec].concat(rows).sort((a, c) => (a.waktu < c.waktu ? 1 : -1));
        this.mem[k] = { rows, t: m.t };
        API.cacheSet(k, { bulan: b, rows, total: rows.length });
      });
      document.dispatchEvent(new CustomEvent('data:tamu', { detail: rec }));
    }
  };

  /* ================= Outbox: simpan dulu di perangkat, kirim di latar ================= */
  const Outbox = {
    kunci() { return 'bt_outbox_' + ((API.Sesi.me && API.Sesi.me.username) || 'anon'); },
    get items() { return API.LS.get(this.kunci(), []); },
    set items(v) { API.LS.set(this.kunci(), v); this.ubah(); },
    jalan: false, jeda: 0,
    ubah() { document.dispatchEvent(new CustomEvent('outbox')); },
    tambah(it) { const a = this.items; a.push(it); this.items = a; this.proses(); },
    hapus(cid) { this.items = this.items.filter((x) => x.clientId !== cid); },
    perbarui(cid, patch) { this.items = this.items.map((x) => (x.clientId === cid ? Object.assign({}, x, patch) : x)); },
    async proses() {
      if (this.jalan) return;
      this.jalan = true;
      try {
        for (;;) {
          const it = this.items.find((x) => x.status !== 'gagal');
          if (!it) break;
          this.perbarui(it.clientId, { status: 'kirim' });
          let j;
          try {
            j = await API.call('tamu.simpan', { clientId: it.clientId, meja: it.meja || '', unitId: it.unitId, foto: it.foto, waktuKlien: it.waktuKlien, tamu: it.tamu }, { timeout: 60000 });
          } catch (e) {
            this.perbarui(it.clientId, { status: 'antre', pesan: e.message, coba: (it.coba || 0) + 1 });
            this.jeda = Math.min(30000, 3000 * Math.pow(2, Math.min(4, it.coba || 0)));
            setTimeout(() => this.proses(), this.jeda);
            break;
          }
          if (j && j.success) {
            this.hapus(it.clientId);
            Data.terapkan(j.data);
            UI.toast(`Data ${j.data.nama} tersimpan · notifikasi WA diproses`, 'ok');
            API.call('notif.proses', {}).catch(() => { }).then(() => setTimeout(() => segarkanStatus(j.data), 600));
          } else {
            if (j && j.code === 'AUTH') { this.perbarui(it.clientId, { status: 'antre' }); break; }
            this.perbarui(it.clientId, { status: 'gagal', pesan: (j && j.message) || 'Ditolak server' });
            UI.toast('Gagal menyimpan ' + it.tamu.nama + ': ' + ((j && j.message) || ''), 'bad');
          }
        }
      } finally { this.jalan = false; }
    },
    sebagaiRec(it) {
      return { id: 'lokal-' + it.clientId, cid: it.clientId, unitId: it.unitId, tanggal: UI.tglWIB(new Date(it.waktuKlien)), jam: UI.jamWIB(new Date(it.waktuKlien)),
        waktu: new Date(it.waktuKlien).toISOString(), nama: it.tamu.nama, hp: it.tamu.hp.replace(/\D/g, ''), instansi: it.tamu.instansi, keperluan: it.tamu.keperluan,
        ditemui: it.tamu.ditemui, fotoLokal: it.foto, statusWA: it.status === 'gagal' ? 'Gagal simpan' : 'Menyinkron', waRespon: it.pesan || '', lokal: true };
    }
  };
  async function segarkanStatus(rec) {
    const b = rec.tanggal.slice(0, 7), u = A().isAdmin ? '' : A().me.unitId;
    for (const tunggu of [0, 6000]) {
      await new Promise((r) => setTimeout(r, tunggu));
      try { await Data.ambil(b, u); } catch (e) { }
      const baru = (Data.lokal(b, u) || []).find((x) => x.id === rec.id);
      if (baru && baru.statusWA !== 'Menunggu') { document.dispatchEvent(new CustomEvent('data:tamu', { detail: baru })); break; }
    }
  }
  window.addEventListener('online', () => Outbox.proses());

  /* ================= Komponen form tamu ================= */
  const Form = {
    html(o) {
      o = o || {};
      const kep = (o.keperluan || []).map((k) => `<option>${esc(k)}</option>`).join('');
      return `<form class="stack" novalidate data-form-tamu>
        <div class="field"><label for="${o.p}Nama">Nama lengkap tamu <span class="req">*</span></label>
          <div class="inp">${ic('user')}<input id="${o.p}Nama" name="nama" autocomplete="name" maxlength="80" placeholder="Contoh: Hendra Gunawan" required></div><span class="err"></span></div>
        <div class="field"><label for="${o.p}Hp"><span>Nomor WhatsApp / HP <span class="req">*</span></span>${o.badgeHp || ''}</label>
          <div class="inp">${ic('msg')}<input id="${o.p}Hp" name="hp" inputmode="tel" autocomplete="tel" maxlength="18" placeholder="0812xxxxxxxx" required></div><span class="err"></span></div>
        <div class="field"><label for="${o.p}Ins">Asal instansi / lembaga <span class="faint" style="font-weight:600;font-size:12px">Opsional</span></label>
          <div class="inp">${ic('building')}<input id="${o.p}Ins" name="instansi" maxlength="120" placeholder="Contoh: Dinas Pendidikan / Wali murid kelas 8B"></div></div>
        <div class="field"><label for="${o.p}Kep">Keperluan kunjungan <span class="req">*</span></label>
          <div class="inp">${ic('clip')}<select id="${o.p}Kep" name="keperluanPilih" required><option value="">Pilih keperluan…</option>${kep}${(o.keperluan || []).some((k) => /^lainnya$/i.test(k)) ? '' : '<option>Lainnya</option>'}</select></div>
          <div class="inp" data-lain hidden style="margin-top:6px"><input name="keperluanLain" maxlength="160" placeholder="Tuliskan keperluan…"></div><span class="err"></span></div>
        <div class="field"><label for="${o.p}Temu">Bertemu dengan (pejabat/guru) <span class="req">*</span></label>
          <div class="inp">${ic('user-check')}<input id="${o.p}Temu" name="ditemui" maxlength="120" list="${o.p}TemuL" placeholder="Contoh: Kepala Sekolah / Bu Nurul (BK)" required></div>
          <datalist id="${o.p}TemuL"></datalist><span class="err"></span></div>
        ${o.unitSelect || ''}
        <div class="field"><label>Foto tamu <span class="req">*</span> ${o.badgeFoto || ''}</label>
          <div class="photo-box" data-foto>
            <div class="pv">${ic('camera', 'xl')}</div>
            <div class="stack gap-s" style="gap:6px"><b data-fst style="font-size:14px;color:var(--primary-700)">Belum ada foto</b><span class="muted" style="font-size:12.5px" data-fsub>Ambil foto wajah tamu sebagai bukti kunjungan.</span>
            <button type="button" class="btn sm ghost" data-ambil style="justify-self:start">${ic('camera', 'sm')} Ambil Foto</button></div></div>
          <span class="err"></span></div>
        <p class="note warn" style="margin:0">${ic('alert', 'sm')}<span>Foto wajah wajib diambil agar data dapat diverifikasi dan notifikasi WhatsApp dikirim langsung ke penerima.</span></p>
        ${o.tombol || ''}
      </form>`;
    },
    pasang(root, o) {
      o = o || {};
      const f = root.querySelector('[data-form-tamu]');
      let foto = null;
      const el = (n) => f.elements[n];
      const lain = f.querySelector('[data-lain]');
      el('keperluanPilih').addEventListener('change', () => { lain.hidden = !/^lainnya$/i.test(el('keperluanPilih').value); if (!lain.hidden) el('keperluanLain').focus(); UI.setField(el('keperluanPilih'), ''); });
      el('hp').addEventListener('input', () => {
        const v = el('hp').value, bersih = v.replace(/[^\d+\-\s]/g, '');
        if (v !== bersih) { el('hp').value = bersih; UI.setField(el('hp'), 'Nomor HP hanya boleh berisi angka.'); } else UI.setField(el('hp'), '');
      });
      ['nama', 'ditemui'].forEach((n) => el(n).addEventListener('input', () => UI.setField(el(n), '')));
      const boxF = f.querySelector('[data-foto]');
      const setFoto = (url) => {
        foto = url;
        boxF.classList.toggle('has', !!url); boxF.classList.remove('invalid'); UI.setField(boxF, '');
        boxF.querySelector('.pv').innerHTML = url ? `<img src="${url}" alt="Foto tamu"><span class="okb">${ic('check', 'sm')}</span>` : ic('camera', 'xl');
        boxF.querySelector('[data-fst]').innerHTML = url ? `${ic('check-c', 'sm')} Foto terambil (1/1)` : 'Belum ada foto';
        boxF.querySelector('[data-fsub]').textContent = url ? (o.subFoto || 'Akan diunggah ke Google Drive yayasan saat disimpan.') : 'Ambil foto wajah tamu sebagai bukti kunjungan.';
        boxF.querySelector('[data-ambil]').innerHTML = url ? ic('camera', 'sm') + ' Ambil Ulang Foto' : ic('camera', 'sm') + ' Ambil Foto';
      };
      boxF.querySelector('[data-ambil]').addEventListener('click', async () => { const u = await Kamera.foto({ judul: 'Foto Tamu' }); if (u) setFoto(u); });
      boxF.querySelector('.pv').addEventListener('click', () => { if (foto) UI.lightbox(foto, 'Pratinjau foto'); else boxF.querySelector('[data-ambil]').click(); });

      // draft (tanpa foto) agar tidak hilang saat halaman dimuat ulang
      const dk = o.draftKey;
      if (dk) {
        try { const d = JSON.parse(sessionStorage.getItem(dk) || 'null'); if (d) Object.keys(d).forEach((k) => { if (el(k)) el(k).value = d[k]; }); lain.hidden = !/^lainnya$/i.test(el('keperluanPilih').value); } catch (e) { }
        f.addEventListener('input', UI.debounce(() => { const d = {}; ['nama', 'hp', 'instansi', 'keperluanPilih', 'keperluanLain', 'ditemui'].forEach((k) => { d[k] = el(k).value; }); try { sessionStorage.setItem(dk, JSON.stringify(d)); } catch (e) { } }, 300));
      }
      const api = {
        form: f,
        ambil() {
          let ok = true, pertama = null;
          const salah = (n, m) => { UI.setField(n, m); if (m) { ok = false; pertama = pertama || n; } };
          const nama = el('nama').value.trim(), hp = el('hp').value.trim(), hpB = hp.replace(/[\s\-]/g, '');
          salah(el('nama'), nama.length < 2 ? 'Nama tamu wajib diisi.' : '');
          salah(el('hp'), !hp ? 'Nomor HP wajib diisi.' : /[^\d+]/.test(hpB) ? 'Nomor HP hanya boleh berisi angka.' : !/^(\+?62|0)8\d{7,12}$/.test(hpB) ? 'Nomor HP tidak valid. Contoh: 081234567890' : '');
          const kp = el('keperluanPilih').value, kep = /^lainnya$/i.test(kp) ? el('keperluanLain').value.trim() : kp;
          salah(el('keperluanPilih'), !kep ? (kp ? 'Tuliskan keperluannya.' : 'Pilih keperluan kunjungan.') : '');
          salah(el('ditemui'), !el('ditemui').value.trim() ? 'Isi nama orang yang ditemui.' : '');
          if (!foto) { boxF.classList.add('invalid'); UI.setField(boxF, 'Foto belum diambil — data tidak bisa disimpan tanpa foto.'); ok = false; pertama = pertama || boxF.querySelector('[data-ambil]'); }
          if (!ok) { if (pertama && pertama.focus) pertama.focus(); if (pertama && pertama.scrollIntoView) pertama.scrollIntoView({ block: 'center', behavior: 'smooth' }); return null; }
          return { tamu: { nama, hp: hpB, instansi: el('instansi').value.trim(), keperluan: kep, ditemui: el('ditemui').value.trim() }, foto };
        },
        reset() { f.reset(); lain.hidden = true; setFoto(null); $$('.field.invalid', f).forEach((x) => x.classList.remove('invalid')); if (dk) sessionStorage.removeItem(dk); },
        isi(d) { Object.keys(d).forEach((k) => { if (el(k)) el(k).value = d[k]; }); },
        setFoto,
        saran(list) { const dl = f.querySelector('datalist'); if (dl) dl.innerHTML = list.map((x) => `<option value="${esc(x)}">`).join(''); }
      };
      return api;
    }
  };
  function saranDitemui(unitId) {
    const u = A().unit(unitId), b = UI.tglWIB().slice(0, 7), rows = Data.lokal(b, A().isAdmin ? '' : unitId) || [];
    const hit = {}; rows.filter((r) => r.unitId === unitId).forEach((r) => { hit[r.ditemui] = (hit[r.ditemui] || 0) + 1; });
    const s = Object.keys(hit).sort((a, c) => hit[c] - hit[a]).slice(0, 10);
    if (u && u.penerima && s.indexOf(u.penerima) === -1) s.unshift(u.penerima);
    return s;
  }
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

  /* ================= Halaman Scan Tamu ================= */
  const Scan = {
    dibuat: false, pemindai: null, form: null,
    meja() { const m = API.LS.get('bt_meja_' + A().me.username, null); return m && A().unit(m.unitId) ? m : null; },
    setMeja(m) { if (m) API.LS.set('bt_meja_' + A().me.username, m); else API.LS.del('bt_meja_' + A().me.username); },
    render() {
      const v = $('#v-scan'), me = A().me, set = A().set;
      if (!this.dibuat) {
        v.innerHTML = `<div class="page-h only-d"><div><div class="crumb">Beranda › <b>Scan Tamu</b></div><h1 class="h-lg">Pencatatan Tamu</h1><p>Pindai barcode meja, lengkapi data, ambil foto — notifikasi WhatsApp terkirim otomatis.</p></div></div>
        <div class="scan-grid">
          <div class="stack sticky">
            <div class="loc"><span class="loc-pill ell" id="scLoc">${ic('pin', 'sm')} <span class="ell">-</span></span><span class="pill ok"><i class="dot live"></i> Aktif</span></div>
            <div class="card clock" style="padding:14px 16px"><div class="ic">${ic('cal')}</div>
              <div style="min-width:0"><div class="eyebrow">Tanggal &amp; Jam</div><b id="scTgl" style="font-size:15px">-</b><div class="muted" style="font-size:12.5px">Petugas: <b style="color:var(--text)">${esc(me.nama)}</b></div></div>
              <div style="text-align:right"><div class="big" id="scJam">--:--</div><small class="muted" style="font-weight:700">WIB</small></div></div>
            <div class="card" style="padding:12px"><div class="viewer" id="scView">
                <div class="idle" id="scIdle"></div></div>
              <div id="scMeja" style="margin-top:10px"></div></div>
            <div id="scOutbox"></div>
          </div>
          <div class="card form-sheet" id="scFormCard"><div class="grab"></div>
            <div class="card-h"><div><h2 class="h-md">Data Kunjungan Tamu</h2><p>Lengkapi data tamu dan verifikasi foto wajah.</p></div><span class="avatar" style="border-radius:12px">${ic('idcard')}</span></div>
            <div id="scForm"></div></div>
        </div>`;
        this.dibuat = true;
        const adminSel = A().isAdmin ? `<div class="field"><label for="scUnit">Unit tujuan <span class="req">*</span></label><div class="inp">${ic('building')}<select id="scUnit">${A().units.filter((u) => u.aktif).map((u) => `<option value="${esc(u.unitId)}">${esc(u.nama)} — ${esc(u.jenjang)}</option>`).join('')}</select></div><span class="hint">Terisi otomatis saat barcode meja dipindai.</span></div>` : '';
        $('#scForm').innerHTML = Form.html({ p: 'sc', keperluan: set.DAFTAR_KEPERLUAN, unitSelect: adminSel,
          badgeHp: `<span class="row gap-s" style="color:#16A34A;font-size:12px;font-weight:700">${ic('zap', 'sm')} WA otomatis</span>`, badgeFoto: '<span class="pill pri" id="scDrive" style="height:22px;margin-left:auto">Drive</span>',
          tombol: `<div class="stack" style="gap:10px;margin-top:4px"><button class="btn coral lg block" type="submit" id="scKirim">${ic('send')} Simpan &amp; Kirim Notifikasi WhatsApp</button>
            <button class="btn soft block" type="button" id="scReset">${ic('rotate')} Reset Form Tamu</button></div>` });
        this.form = Form.pasang($('#scForm'), { draftKey: 'bt_draft_scan' });
        this.form.form.addEventListener('submit', (e) => { e.preventDefault(); this.simpan(); });
        $('#scReset').addEventListener('click', () => { this.form.reset(); UI.toast('Form dikosongkan', 'info'); });
        if (A().isAdmin) $('#scUnit').addEventListener('change', () => { this.setMeja({ unitId: $('#scUnit').value, manual: true, nama: A().unit($('#scUnit').value).nama }); this.perbarui(); });
        document.addEventListener('outbox', () => this.renderOutbox());
        this.jam();
        setInterval(() => { if ($('#v-scan').classList.contains('on')) this.jam(); }, 1000);
      }
      this.perbarui(); this.renderOutbox();
      Outbox.proses();
      if (A().paramMeja) { const t = A().paramMeja; A().paramMeja = null; this.verifikasi(t); }
    },
    jam() { const d = UI.now(); const t = $('#scTgl'); if (!t) return; t.textContent = `${UI.hariDari(UI.tglWIB(d))}, ${UI.tglPendek(UI.tglWIB(d))}`; $('#scJam').textContent = UI.jamWIB(d); },
    unitAktif() { const m = this.meja(); if (m) return m.unitId; return A().isAdmin ? ($('#scUnit') ? $('#scUnit').value : '') : A().me.unitId; },
    perbarui() {
      const m = this.meja(), unitId = this.unitAktif(), u = A().unit(unitId) || {};
      $('#scLoc').innerHTML = `${ic('pin', 'sm')} <span class="ell">Unit ${esc(u.nama || '-')} – ${esc(u.lokasi || 'Meja Tamu')}</span>`;
      if ($('#scUnit') && unitId) $('#scUnit').value = unitId;
      $('#scDrive').textContent = 'Drive ' + (u.nama || '');
      this.form.saran(saranDitemui(unitId));
      const box = $('#scMeja'), idle = $('#scIdle');
      const siap = !!m || A().isAdmin;
      if (m) {
        box.innerHTML = `<div class="verified"><span class="ok-ic">${ic('check', 'sm')}</span><span class="grow ell">${m.manual ? 'Mode manual:' : 'Barcode terverifikasi:'} <b>${esc(m.manual ? (u.nama || '') : m.kode)}</b></span>
          <button class="btn icon sm ghost" id="scUlang" aria-label="Pindai ulang barcode" title="Pindai ulang">${ic('rotate')}</button></div>`;
        $('#scUlang').addEventListener('click', () => this.mulaiPindai());
        idle.innerHTML = `<div class="ring" style="border-style:solid;border-color:#4ADE80;background:rgba(34,197,94,.15)">${ic('check-c', 'lg')}</div><b>Meja ${esc(u.nama || '')} siap</b><span style="font-size:13px;opacity:.8">Isi data tamu di form. Jam &amp; tanggal tercatat otomatis.</span>`;
      } else {
        box.innerHTML = A().isAdmin ? `<p class="hint muted" style="margin:0;font-size:12.5px">Admin dapat memilih unit di form, atau memindai barcode meja.</p>`
          : `<div class="row between wrap"><span class="muted" style="font-size:12.5px">Barcode rusak / kamera bermasalah?</span><button class="link" id="scManual" style="font-size:13px">Lanjut tanpa pindai</button></div>`;
        if ($('#scManual')) $('#scManual').addEventListener('click', () => { this.setMeja({ unitId: A().me.unitId, manual: true }); this.perbarui(); UI.toast('Mode manual untuk unit Anda', 'info'); });
        idle.innerHTML = `<div class="ring">${ic('qr', 'lg')}</div><b>Arahkan kamera ke Barcode Meja Tamu</b><span style="font-size:13px;opacity:.8">Barcode memastikan tamu tercatat di unit &amp; meja yang benar.</span>
          <button class="btn primary" id="scMulai">${ic('scan')} Pindai Barcode Meja</button>`;
        $('#scMulai').addEventListener('click', () => this.mulaiPindai());
      }
      $('#scKirim').disabled = !siap;
      $('#scKirim').title = siap ? '' : 'Pindai barcode meja terlebih dahulu';
    },
    mulaiPindai() {
      const view = $('#scView'), idle = $('#scIdle');
      this.hentiPindai();
      idle.innerHTML = '';
      const ov = document.createElement('div'); ov.className = 'scan-ov'; ov.innerHTML = `<div class="frame"><i></i><i></i><i></i><i></i></div><div class="laser"></div><div class="cap-hint">${ic('qr', 'sm')} Arahkan kamera ke Barcode Meja Tamu</div>
        <button class="btn icon sm" style="position:absolute;top:10px;right:10px;background:rgba(15,23,42,.6);color:#fff" aria-label="Tutup pemindai">${ic('x')}</button>`;
      view.appendChild(ov);
      ov.querySelector('button').addEventListener('click', () => { this.hentiPindai(); this.perbarui(); });
      this.pemindai = Kamera.pindai(view, (teks) => {
        const t = Kamera.tokenMeja(teks);
        this.hentiPindai();
        if (!t) { UI.toast('QR ini bukan barcode meja Buku Tamu.', 'bad'); this.perbarui(); return; }
        this.verifikasi(t);
      }, (pesan) => { this.hentiPindai(); this.perbarui(); $('#scIdle').insertAdjacentHTML('beforeend', `<span class="note bad" style="font-size:12.5px">${esc(pesan)}</span>`); });
    },
    hentiPindai() { if (this.pemindai) { this.pemindai.stop(); this.pemindai = null; } $$('#scView .scan-ov').forEach((x) => x.remove()); },
    async verifikasi(token) {
      $('#scIdle').innerHTML = '<div class="spin"></div><span>Memverifikasi barcode…</span>';
      try {
        const j = await API.call('meja.cek', { meja: token });
        if (!j.success) { UI.toast(j.message, 'bad'); this.perbarui(); return; }
        UI.setServerTime(j.data.serverTime);
        this.setMeja({ token, unitId: j.data.unitId, kode: j.data.kodeMeja, nama: j.data.nama });
        UI.toast(`Barcode ${j.data.nama} terverifikasi`, 'ok');
        this.perbarui();
        setTimeout(() => { const n = $('#scNama'); if (n && !n.value) n.focus(); }, 200);
      } catch (e) { UI.toast(e.message, 'bad'); this.perbarui(); }
    },
    simpan() {
      const m = this.meja();
      if (!m && !A().isAdmin) { UI.toast('Pindai barcode meja dulu.', 'warn'); this.mulaiPindai(); return; }
      const d = this.form.ambil();
      if (!d) { UI.toast('Lengkapi data yang ditandai merah.', 'warn'); return; }
      const unitId = this.unitAktif();
      const it = { clientId: uid(), unitId, meja: m && !m.manual ? m.token : '', tamu: d.tamu, foto: d.foto, waktuKlien: UI.now().getTime(), status: 'antre', dibuat: Date.now() };
      Outbox.tambah(it);
      this.form.reset();
      UI.toast(`${d.tamu.nama} dicatat pukul ${UI.jamWIB()} — mengirim ke server…`, 'ok');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setTimeout(() => { const n = $('#scNama'); if (n) n.focus({ preventScroll: true }); }, 350);
    },
    renderOutbox() {
      const el = $('#scOutbox'); if (!el) return;
      const items = Outbox.items;
      const badge = $$('[data-badge="riwayat"]'); badge.forEach((b) => { b.hidden = !items.length; b.textContent = items.length; });
      if (!items.length) {
        const st = A().notif || {};
        el.innerHTML = `<div class="card row" style="padding:14px"><span class="avatar" style="background:var(--ok-bg);color:var(--ok);border-radius:12px">${ic('wa')}</span>
          <div class="grow"><b style="font-size:14px">Notifikasi WhatsApp ${A().set.NOTIF_WA_AKTIF === 'TIDAK' ? 'nonaktif' : 'siap'}</b><div class="muted" style="font-size:12.5px">${A().set.NOTIF_WA_AKTIF === 'TIDAK' ? 'Admin menonaktifkan notifikasi WA.' : 'Pesan otomatis terkirim ke penerima unit via Fonnte.'}${st.kuota ? ' Kuota: ' + esc(st.kuota) : ''}</div></div>${ic('check-c')}</div>`;
        return;
      }
      el.innerHTML = `<div class="card" style="padding:14px"><div class="row between"><b style="font-size:14px">${ic('refresh', 'sm')} Antrean kirim (${items.length})</b><span class="muted" style="font-size:12px">${navigator.onLine ? 'mengirim otomatis' : 'menunggu online'}</span></div>
        <div class="stack" style="gap:8px;margin-top:10px">${items.map((x) => `<div class="row" style="font-size:13px"><img src="${x.foto}" alt="" style="width:34px;height:34px;border-radius:10px;object-fit:cover">
        <div class="grow"><b class="ell" style="display:block">${esc(x.tamu.nama)}</b><span class="${x.status === 'gagal' ? '' : 'muted'}" style="font-size:12px;${x.status === 'gagal' ? 'color:var(--bad)' : ''}">${x.status === 'gagal' ? esc(x.pesan) : x.status === 'kirim' ? 'Mengunggah foto & data…' : esc(x.pesan ? 'Menunggu koneksi — ' + x.pesan : 'Dalam antrean')}</span></div>
        ${x.status === 'gagal' ? `<button class="btn sm soft" data-ob-edit="${esc(x.clientId)}">Perbaiki</button><button class="btn icon sm danger" data-ob-del="${esc(x.clientId)}" aria-label="Hapus">${ic('trash', 'sm')}</button>` : x.status === 'kirim' ? '<span class="spin" style="color:var(--primary)"></span>' : `<button class="btn sm ghost" data-ob-retry>Coba</button>`}</div>`).join('')}</div></div>`;
      $$('[data-ob-del]', el).forEach((b) => b.addEventListener('click', async () => { if (await UI.konfirmasi({ title: 'Hapus dari antrean?', msg: 'Data tamu ini belum tersimpan di server dan akan dibuang.', ok: 'Hapus', danger: true })) Outbox.hapus(b.dataset.obDel); }));
      $$('[data-ob-edit]', el).forEach((b) => b.addEventListener('click', () => {
        const it = Outbox.items.find((x) => x.clientId === b.dataset.obEdit); if (!it) return;
        this.form.isi({ nama: it.tamu.nama, hp: it.tamu.hp, instansi: it.tamu.instansi, ditemui: it.tamu.ditemui });
        const sel = this.form.form.elements.keperluanPilih; sel.value = it.tamu.keperluan; if (sel.value !== it.tamu.keperluan) { sel.value = 'Lainnya'; this.form.form.elements.keperluanLain.value = it.tamu.keperluan; this.form.form.querySelector('[data-lain]').hidden = false; }
        this.form.setFoto(it.foto); Outbox.hapus(it.clientId); UI.toast('Data dikembalikan ke form. Perbaiki lalu simpan lagi.', 'info');
      }));
      $$('[data-ob-retry]', el).forEach((b) => b.addEventListener('click', () => Outbox.proses()));
    },
    keluar() { this.hentiPindai(); }
  };

  /* ================= Kartu tamu (riwayat & data mobile) ================= */
  function kartuTamu(r, o) {
    o = o || {};
    const u = A().unit(r.unitId);
    const src = r.fotoLokal || UI.thumb(r.fotoId, 160);
    const gagal = r.statusWA === 'Gagal' || r.statusWA === 'Gagal simpan';
    return `<article class="vcard ${r.lokal ? 'sync' : ''}" data-id="${esc(r.id)}">
      <div class="top"><button class="thumb" data-foto="${esc(r.id)}" aria-label="Lihat foto ${esc(r.nama)}">${src ? `<img loading="lazy" src="${esc(src)}" alt="" onerror="this.style.visibility='hidden'">` : ic('user')}</button>
        <div style="min-width:0"><div class="nm ell">${esc(r.nama)}</div><div class="sub ell">${ic('building', 'sm')}<span class="ell">${esc(r.instansi || 'Perorangan')}</span></div>
        ${o.unit && u ? `<div style="margin-top:6px">${UI.unitPill(u)}</div>` : ''}</div>
        <div class="side">${UI.statusPill(r.statusWA)}<span class="tm">${ic('clock', 'sm')}${r.tanggal === UI.tglWIB() ? '' : esc(UI.tglMini(r.tanggal)) + ', '}${esc(r.jam)} WIB</span></div></div>
      <dl class="inner"><dt>Bertemu</dt><dd>${esc(r.ditemui)}</dd><dt>Keperluan</dt><dd>${esc(r.keperluan)}</dd></dl>
      ${gagal && !r.lokal ? `<div class="failbar">${ic('alert-c', 'sm')}<span class="grow ell" title="${esc(r.waRespon)}">${esc(r.waRespon || 'Notifikasi gagal')}</span><button class="btn sm" style="background:#fff;color:var(--bad)" data-ulang="${esc(r.id)}">${ic('send', 'sm')} Kirim Ulang</button></div>` : ''}
      ${r.lokal && r.statusWA === 'Gagal simpan' ? `<div class="failbar">${ic('alert', 'sm')}<span class="grow">${esc(r.waRespon)}</span></div>` : ''}
    </article>`;
  }
  async function kirimUlang(id, btn) {
    UI.btnLoad(btn, true);
    try {
      const j = await API.call('notif.kirimUlang', { id });
      if (j.data) Data.terapkan(j.data);
      UI.toast(j.message, j.success ? 'ok' : 'bad');
    } catch (e) { UI.toast(e.message, 'bad'); }
    UI.btnLoad(btn, false);
  }
  function lihatFoto(r) {
    if (r.fotoLokal) return UI.lightbox(r.fotoLokal, r.nama);
    if (r.fotoId) UI.lightbox(UI.thumb(r.fotoId, 160), r.nama + ' · ' + UI.tglPendek(r.tanggal) + ' ' + r.jam, UI.thumb(r.fotoId, 900));
  }

  /* ================= Halaman Riwayat (petugas) ================= */
  const Riwayat = {
    dibuat: false, mode: 'hari', tgl: '', cari: '',
    render() {
      const v = $('#v-riwayat'), u = A().unit(A().me.unitId) || {};
      if (!this.dibuat) {
        v.innerHTML = `<div class="card" style="margin-bottom:14px;background:linear-gradient(120deg,#fff 60%,#F5F3FF)"><div class="row between" style="align-items:flex-start">
            <div><span class="row gap-s eyebrow" style="color:var(--primary)">${ic('file', 'sm')} Buku log petugas</span><h1 class="h-lg" style="margin-top:6px">Riwayat Tamu Unit ${esc(u.nama || '')}</h1>
            <p class="muted row gap-s" style="margin:6px 0 0;font-size:13.5px"><i class="dot" style="color:#16A34A"></i><span id="rwTotal">Memuat…</span></p></div>
            <button class="btn soft" id="rwSync">${ic('refresh', 'sm')} Sinkron</button></div></div>
          <div class="stack" style="gap:12px;margin-bottom:14px">
            <div class="inp">${ic('search')}<input id="rwCari" placeholder="Cari nama tamu, instansi, keperluan…" aria-label="Cari riwayat"></div>
            <div class="chips" id="rwChips"><button class="chip" data-m="hari">Hari ini</button><button class="chip" data-m="kemarin">Kemarin</button><button class="chip" data-m="7">7 hari</button><button class="chip" data-m="bulan">Bulan ini</button>
              <label class="chip" style="position:relative">${ic('cal', 'sm')}<span id="rwTglL">Pilih tanggal</span><input type="date" id="rwTgl" style="position:absolute;inset:0;opacity:0;cursor:pointer" aria-label="Pilih tanggal"></label></div></div>
          <div class="vlist cols" id="rwList"></div>`;
        this.dibuat = true;
        $('#rwCari').addEventListener('input', UI.debounce((e) => { this.cari = e.target.value.trim().toLowerCase(); this.tampil(); }, 150));
        $$('#rwChips [data-m]').forEach((b) => b.addEventListener('click', () => { this.mode = b.dataset.m; this.muat(); }));
        $('#rwTgl').addEventListener('change', (e) => { if (e.target.value) { this.mode = 'tgl'; this.tgl = e.target.value; this.muat(); } });
        $('#rwSync').addEventListener('click', (e) => this.muat(e.currentTarget));
        $('#rwList').addEventListener('click', (e) => {
          const f = e.target.closest('[data-foto]'), k = e.target.closest('[data-ulang]');
          if (k) return kirimUlang(k.dataset.ulang, k);
          if (f) { const r = this.baris.find((x) => x.id === f.dataset.foto); if (r) lihatFoto(r); }
        });
        document.addEventListener('data:tamu', () => { if ($('#v-riwayat').classList.contains('on')) this.tampil(); });
        document.addEventListener('outbox', () => { if ($('#v-riwayat').classList.contains('on')) this.tampil(); });
      }
      this.muat();
    },
    rentang() {
      const t = UI.tglWIB();
      if (this.mode === 'kemarin') { const k = UI.geserTgl(t, -1); return [k, k]; }
      if (this.mode === '7') return [UI.geserTgl(t, -6), t];
      if (this.mode === 'bulan') return [t.slice(0, 8) + '01', t];
      if (this.mode === 'tgl') return [this.tgl, this.tgl];
      return [t, t];
    },
    async muat(btn) {
      $$('#rwChips [data-m]').forEach((b) => b.classList.toggle('on', b.dataset.m === this.mode));
      $('#rwTglL').parentElement.classList.toggle('on', this.mode === 'tgl');
      $('#rwTglL').textContent = this.mode === 'tgl' ? UI.tglPendek(this.tgl) : 'Pilih tanggal';
      const [a, z] = this.rentang(), bln = [...new Set([a.slice(0, 7), z.slice(0, 7)])], u = A().me.unitId;
      if (!bln.some((b) => Data.lokal(b, u))) $('#rwList').innerHTML = Array(4).fill('<div class="skel" style="height:150px;border-radius:18px"></div>').join('');
      else this.tampil();
      UI.btnLoad(btn, true);
      try { await Promise.all(bln.map((b) => Data.ambil(b, u, () => this.tampil()))); }
      catch (e) { UI.toast(e.message, 'bad'); if (!bln.some((b) => Data.lokal(b, u))) $('#rwList').innerHTML = `<div class="empty card">${ic('wifi-off')}<b>Gagal memuat riwayat</b><p>${esc(e.message)}</p></div>`; }
      UI.btnLoad(btn, false);
    },
    tampil() {
      const [a, z] = this.rentang(), u = A().me.unitId;
      const bln = [...new Set([a.slice(0, 7), z.slice(0, 7)])];
      let rows = [].concat(...bln.map((b) => Data.lokal(b, u) || [])).filter((r) => r.tanggal >= a && r.tanggal <= z);
      const lokal = Outbox.items.map(Outbox.sebagaiRec).filter((r) => r.unitId === u);
      rows = lokal.concat(rows);
      if (this.cari) rows = rows.filter((r) => (r.nama + ' ' + r.instansi + ' ' + r.keperluan + ' ' + r.ditemui + ' ' + r.hp).toLowerCase().indexOf(this.cari) > -1);
      this.baris = rows;
      const t = UI.tglWIB(), minggu = [].concat(...[UI.geserTgl(t, -6).slice(0, 7), t.slice(0, 7)].filter((v, i, s) => s.indexOf(v) === i).map((b) => Data.lokal(b, u) || [])).filter((r) => r.tanggal >= UI.geserTgl(t, -6)).length;
      $('#rwTotal').textContent = `${rows.length} kunjungan pada periode ini · ${minggu} dalam 7 hari terakhir`;
      $('#rwList').innerHTML = rows.length ? rows.map((r) => kartuTamu(r)).join('') : `<div class="empty card" style="grid-column:1/-1">${ic('users')}<b>Belum ada tamu</b><p style="margin:4px 0 0">Tidak ada kunjungan pada periode ini${this.cari ? ' yang cocok dengan pencarian' : ''}.</p></div>`;
    }
  };

  /* ================= Halaman Tamu Mandiri (publik, dari QR) ================= */
  const Mandiri = {
    async render(token) {
      const w = $('#guestWrap');
      w.innerHTML = `<div class="card" style="text-align:center;padding:40px"><div class="spin" style="margin:0 auto;color:var(--primary)"></div><p class="muted">Memeriksa barcode meja…</p></div>`;
      let info;
      try { const j = await API.call('meja.info', { meja: token }); if (!j.success) throw new Error(j.message); info = j.data; UI.setServerTime(info.serverTime); }
      catch (e) {
        w.innerHTML = `<div class="card stack" style="text-align:center;padding:32px 20px"><div class="success-ic" style="background:var(--bad-bg);color:var(--bad)">${ic('alert', 'xl')}</div><h1 class="h-md">Barcode tidak dapat dipakai</h1><p class="muted" style="margin:0">${esc(e.message)}</p>
          <a class="btn primary" href="${esc(location.pathname)}">${ic('login')} Masuk sebagai petugas</a></div>`;
        return;
      }
      const kepala = `<div class="card" style="padding:0;overflow:hidden"><div class="unitbar"><i style="background:${esc(info.warna)}"></i></div><div style="padding:18px" class="row">
        <div class="logo-box" style="background:${esc(info.warna)}">${ic('logo')}</div><div class="grow"><div class="eyebrow">${esc(info.yayasan)}</div><h1 class="h-md">Selamat datang di ${esc(info.nama)}</h1>
        <div class="muted row gap-s" style="font-size:13px">${ic('pin', 'sm')} ${esc(info.lokasi || 'Meja Tamu')}</div></div></div></div>`;
      if (!info.mandiri) {
        w.innerHTML = kepala + `<div class="card stack" style="text-align:center"><div class="success-ic" style="background:var(--surface-2);color:var(--primary)">${ic('user-check', 'xl')}</div><h2 class="h-md">Silakan menuju petugas</h2><p class="muted" style="margin:0">Pengisian buku tamu di meja ini dibantu oleh petugas kami. Terima kasih.</p>
          <a class="btn ghost" href="${esc(location.pathname)}">${ic('login')} Saya petugas</a></div>`;
        return;
      }
      const tgl = UI.tglWIB();
      w.innerHTML = kepala + `<div class="card clock" style="padding:14px 16px"><div class="ic">${ic('cal')}</div><div><div class="eyebrow">Tanggal kunjungan</div><b>${UI.hariDari(tgl)}, ${UI.tglPanjang(tgl)}</b></div><div style="text-align:right"><div class="big" id="gJam">${UI.jamWIB()}</div><small class="muted" style="font-weight:700">WIB</small></div></div>
        <div class="card form-sheet" id="gCard"><div class="card-h"><div><h2 class="h-md">Isi Buku Tamu</h2><p>Mohon lengkapi data berikut. Tanda <span style="color:var(--coral-600)">*</span> wajib diisi.</p></div></div><div id="gForm"></div></div>
        <p class="muted row gap-s" style="justify-content:center;font-size:12.5px">${ic('shield', 'sm')} Data Anda hanya dipakai untuk keperluan buku tamu ${esc(info.yayasan)}.</p>`;
      $('#gForm').innerHTML = Form.html({ p: 'g', keperluan: info.keperluan, tombol: `<button class="btn coral lg block" type="submit" id="gKirim"><span class="spin"></span>${ic('send')} Kirim Data Kunjungan</button>` });
      const form = Form.pasang($('#gForm'), { subFoto: 'Foto dipakai sebagai bukti kunjungan.' });
      const jt = setInterval(() => { const j = $('#gJam'); if (!j) return clearInterval(jt); j.textContent = UI.jamWIB(); }, 1000);
      let cid = uid();
      form.form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const d = form.ambil(); if (!d) return;
        const btn = $('#gKirim'); UI.btnLoad(btn, true);
        try {
          const j = await API.call('tamu.mandiri', { meja: token, clientId: cid, foto: d.foto, tamu: d.tamu, waktuKlien: UI.now().getTime() }, { timeout: 60000 });
          if (!j.success) throw new Error(j.message);
          API.call('notif.proses', {}).catch(() => { });
          clearInterval(jt);
          w.innerHTML = kepala + `<div class="card stack" style="text-align:center;padding:32px 20px"><div class="success-ic">${ic('check', 'xl')}</div><h2 class="h-lg">Terima kasih, ${esc(j.data.nama)}!</h2>
            <p class="muted" style="margin:0">Kunjungan Anda tercatat pada <b>${esc(j.data.hari)}, ${esc(UI.tglPanjang(j.data.tanggal))} pukul ${esc(j.data.jam)} WIB</b>. Pihak yang Anda temui sudah kami kabari lewat WhatsApp. Silakan menunggu sebentar.</p>
            <span class="pill pri" style="justify-self:center">No. kunjungan ${esc(j.data.id)}</span>
            <button class="btn ghost" id="gLagi">${ic('plus')} Isi untuk tamu lain</button></div>`;
          $('#gLagi').addEventListener('click', () => Mandiri.render(token));
        } catch (er) { UI.toast(er.message, 'bad'); UI.btnLoad(btn, false); if (!er.jaringan) cid = uid(); }
      });
    }
  };

  window.Data = Data; window.Outbox = Outbox; window.FormTamu = Form; window.Scan = Scan; window.Riwayat = Riwayat; window.Mandiri = Mandiri;
  window.KartuTamu = { html: kartuTamu, kirimUlang, lihatFoto };
})();
