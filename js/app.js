/* =====================================================================
 * app.js — Boot, login, router SPA (navigasi instan tanpa reload),
 *          polling adaptif, status online/offline
 * ===================================================================== */
(function () {
  'use strict';
  const { $, $$, esc, ic } = UI;

  const MENU = {
    admin: [['dashboard', 'dash', 'Dashboard', 'Dashboard'], ['data', 'users', 'Data Tamu', 'Data Tamu'], ['scan', 'scan', 'Scan Tamu', 'Scan'], ['laporan', 'file', 'Laporan & Unduh', 'Laporan'], ['pengaturan', 'gear', 'Pengaturan Unit', 'Pengaturan'], ['barcode', 'qr', 'Barcode Meja', null]],
    petugas: [['scan', 'scan', 'Scan Tamu', 'Scan Tamu'], ['riwayat', 'history', 'Riwayat', 'Riwayat'], ['barcode', 'qr', 'Barcode Meja', 'Barcode'], ['akun', 'user', 'Akun Saya', 'Akun']]
  };
  const VIEW = { scan: () => Scan, riwayat: () => Riwayat, dashboard: () => Dashboard, data: () => DataTamu, laporan: () => Laporan, pengaturan: () => Pengaturan, barcode: () => Barcode, akun: () => Akun };

  const App = {
    me: null, units: [], set: {}, rahasia: { FONNTE_TOKEN: { ada: false, samar: '' } }, versi: '', notif: null, paramMeja: null, view: '', aktifTerakhir: Date.now(),
    get isAdmin() { return !!this.me && this.me.peran === 'admin'; },
    unit(id) { return this.units.find((u) => u.unitId === id) || null; },
    gantiUnit(u) { if (!u) return; const i = this.units.findIndex((x) => x.unitId === u.unitId); const o = Object.assign({}, this.units[i] || {}, u); if (i > -1) this.units[i] = o; else this.units.push(o); this.simpanBoot(); },
    simpanBoot() { API.cacheSet('boot', { me: this.me, units: this.units, pengaturan: this.set, rahasia: this.rahasia, versi: this.versi, serverTime: Date.now() }); },

    terapkan(d) {
      this.me = Object.assign({}, this.me || {}, d.me); this.units = d.units || []; this.set = d.pengaturan || {}; this.versi = d.versi || '';
      if (d.rahasia) this.rahasia = d.rahasia;
      if (d.serverTime) UI.setServerTime(d.serverTime);
      API.Sesi.simpan(API.Sesi.token, this.me);
    },
    terapkanMerek() {
      const y = this.set.NAMA_YAYASAN || 'Yayasan Pendidikan';
      $('#sideOrg').textContent = y; $('#loginOrg').textContent = 'Sistem Pencatatan Tamu Digital ' + y;
      document.title = 'Buku Tamu Terpusat · ' + y;
    },

    /* ---------- Mulai ---------- */
    async mulai() {
      const q = new URLSearchParams(location.search);
      if (q.get('meja')) { this.paramMeja = q.get('meja'); history.replaceState(null, '', location.pathname + location.hash); }
      window.addEventListener('online', () => { $('#offBar').hidden = true; });
      window.addEventListener('offline', () => { $('#offBar').hidden = false; });
      $('#offBar').hidden = navigator.onLine;
      API.saatAuthGagal = (m) => this.keluar(false, m || 'Sesi berakhir. Silakan masuk kembali.');
      this.pasangLogin();
      ['pointerdown', 'keydown', 'scroll'].forEach((ev) => document.addEventListener(ev, () => { this.aktifTerakhir = Date.now(); }, { passive: true }));

      if (API.Sesi.token && API.Sesi.me) {
        this.me = API.Sesi.me;
        const c = API.cacheGet('boot');
        if (c) { this.terapkan(c.d); this.tampilShell(); this.segarkanBoot(); }
        else {
          try { await this.segarkanBoot(true); } catch (e) { if (!this.me || !this.units.length) return this.tampilLogin(e.message); }
        }
        return;
      }
      if (this.paramMeja) { this.tampil('guest'); return Mandiri.render(this.paramMeja); }
      let info = null; try { info = JSON.parse(sessionStorage.getItem('bt_pesan') || 'null'); sessionStorage.removeItem('bt_pesan'); } catch (e) { }
      this.tampilLogin(info && info.galat ? info.pesan : '');
      if (info && !info.galat && info.pesan) UI.toast(info.pesan, 'info', 5000);
    },
    async segarkanBoot(pertama) {
      try {
        const j = await API.call('boot', {});
        if (!j.success) { if (j.code !== 'AUTH') throw new Error(j.message); return; }
        const unitLama = JSON.stringify(this.units);
        this.terapkan(j.data); this.simpanBoot();
        if (pertama || $('#shell').hidden) this.tampilShell();
        else if (unitLama !== JSON.stringify(this.units)) { this.terapkanMerek(); }
        this.terapkanMerek();
        if (this.isAdmin) PengaturanUtil.muatNotif().then(() => this.perbaruiGw());
      } catch (e) {
        if (pertama) throw e;
        if (!e.jaringan) UI.toast(e.message, 'bad');
      }
    },
    tampil(apa) {
      $('#splash').hidden = true;
      $('#vLogin').hidden = apa !== 'login'; $('#vGuest').hidden = apa !== 'guest'; $('#shell').hidden = apa !== 'shell';
    },

    /* ---------- Login ---------- */
    pasangLogin() {
      const f = $('#fLogin');
      $$('.mode-box [data-mode]').forEach((b) => b.addEventListener('click', () => {
        $$('.mode-box [data-mode]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
        const adm = b.dataset.mode === 'admin';
        $('#lgUser').placeholder = adm ? 'contoh: admin.yayasan' : 'contoh: petugas.sma';
        $('#lgBadge').textContent = adm ? 'Yayasan Pusat' : 'Unit Sekolah'; $('#lgBadge').className = 'pill ' + (adm ? 'pri' : 'ok');
        $('#lgUser').focus();
      }));
      $('#lgEye').addEventListener('click', () => { const p = $('#lgPass'), lihat = p.type === 'password'; p.type = lihat ? 'text' : 'password'; $('#lgEye').innerHTML = ic(lihat ? 'eye-off' : 'eye'); $('#lgEye').setAttribute('aria-label', lihat ? 'Sembunyikan sandi' : 'Tampilkan sandi'); });
      $('#lgLupa').addEventListener('click', () => UI.modal({ title: 'Lupa kata sandi?', body: `<div class="stack"><div class="note">${ic('info', 'sm')}<span><b>Petugas unit:</b> hubungi Admin Yayasan. Admin dapat membuat sandi baru di <b>Pengaturan → Pengguna → Reset sandi</b>.</span></div>
        <div class="note">${ic('key', 'sm')}<span><b>Admin Yayasan:</b> minta pengelola proyek Apps Script menjalankan fungsi <code>resetAksesDarurat</code> untuk mendapatkan akses darurat baru.</span></div></div>`, foot: '<button class="btn primary" data-x>Mengerti</button>' }));
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const u = $('#lgUser').value.trim(), p = $('#lgPass').value, err = $('#lgErr'), btn = $('#lgBtn');
        err.hidden = true;
        if (!u || !p) { err.hidden = false; err.querySelector('span').textContent = 'Isi nama pengguna dan kata sandi.'; return; }
        UI.btnLoad(btn, true);
        try {
          const j = await API.call('auth.login', { username: u, password: p, ingat: $('#lgIngat').checked });
          if (!j.success) throw new Error(j.message);
          API.Sesi.simpan(j.data.token, j.data.me); this.me = j.data.me;
          $('#lgPass').value = '';
          await this.segarkanBoot(true);
          UI.toast(j.message, 'ok');
        } catch (er) { err.hidden = false; err.querySelector('span').textContent = er.message; }
        UI.btnLoad(btn, false);
      });
    },
    tampilLogin(pesan) {
      this.tampil('login'); this.terapkanMerek();
      if (!API.siap) { $('#loginStatus').innerHTML = `<i class="dot" style="color:#B45309"></i> KONFIGURASI BELUM LENGKAP`; $('#loginStatus').style.color = '#B45309'; pesan = 'Isi alamat server (GAS_URL) di berkas js/config.js lalu unggah ulang frontend.'; }
      if (pesan) { $('#lgErr').hidden = false; $('#lgErr').querySelector('span').textContent = pesan; }
      setTimeout(() => $('#lgUser').focus(), 50);
    },
    keluar(semua, pesan) {
      if (Scan.keluar) Scan.keluar();
      const sisa = Outbox.items.length;
      API.Sesi.hapus();
      const info = pesan || (sisa ? `Anda keluar. ${sisa} data tamu masih di antrean perangkat ini dan akan terkirim saat akun yang sama masuk kembali.` : (semua ? 'Anda keluar dari semua perangkat.' : ''));
      try { sessionStorage.setItem('bt_pesan', JSON.stringify({ pesan: info, galat: !!pesan })); } catch (e) { }
      location.replace(location.pathname);   // muat ulang bersih: state & listener lama dibuang
    },
    /* ---------- Shell & navigasi ---------- */
    tampilShell() {
      this.tampil('shell'); this.terapkanMerek();
      const menu = MENU[this.isAdmin ? 'admin' : 'petugas'];
      $('#sideNav').innerHTML = menu.map(([k, i, l]) => `<a href="#/${k}" data-nav="${k}">${ic(i)}<span>${esc(l)}</span>${k === 'riwayat' ? '<span class="badge" data-badge="riwayat" hidden style="position:static;margin-left:auto"></span>' : ''}</a>`).join('') + (this.isAdmin ? '' : '');
      $('#botNav').innerHTML = menu.filter((m) => m[3]).map(([k, i, , s]) => `<a href="#/${k}" data-nav="${k}">${ic(i)}<span>${esc(s)}</span>${k === 'riwayat' ? '<span class="badge" data-badge="riwayat" hidden></span>' : ''}</a>`).join('');
      $('#whoName').textContent = this.me.nama; $('#whoRole').textContent = this.isAdmin ? 'Admin Yayasan' : 'Petugas ' + ((this.unit(this.me.unitId) || {}).nama || '');
      $('#whoAv').textContent = UI.inisial(this.me.nama);
      const u = this.unit(this.me.unitId);
      $('#topUnit').hidden = this.isAdmin || !u; if (u) { $('#topUnit').textContent = 'UNIT ' + u.nama.toUpperCase(); }
      this.perbaruiGw();
      if (!this._nav) {
        this._nav = true;
        window.addEventListener('hashchange', () => this.rute());
        document.addEventListener('click', (e) => {
          const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); this.ke(g.dataset.go); }
          const a = e.target.closest('[data-act="logout"]'); if (a) { e.preventDefault(); this.konfirmasiKeluar(); }
        });
        $('#btnSync').addEventListener('click', () => this.sinkron());
        $('#gSearch').addEventListener('keydown', (e) => { if (e.key === 'Enter') this.cariGlobal(e.target.value); });
        $('#gSearch').addEventListener('input', UI.debounce((e) => { if (e.target.value.length >= 3 || !e.target.value) this.cariGlobal(e.target.value, true); }, 450));
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { this.segarkanDiam(); Outbox.proses(); } });
        setInterval(() => this.segarkanDiam(true), 30000);
        document.addEventListener('outbox', () => { const n = Outbox.items.length; $$('[data-badge="riwayat"]').forEach((b) => { b.hidden = !n; b.textContent = n; }); });
      }
      if (this.paramMeja) { history.replaceState(null, '', location.pathname + '#/scan'); }
      this.rute();
      Outbox.proses(); Outbox.ubah();
    },
    perbaruiGw() {
      const g = $('#sideGw'); if (!g) return;
      if (!this.isAdmin) { g.hidden = true; return; }
      const n = this.notif || {}, dv = n.perangkat || {};
      g.hidden = false;
      g.innerHTML = `<b><i class="dot ${dv.terhubung ? 'live' : ''}" style="color:${dv.terhubung ? '#22C55E' : '#F59E0B'}"></i> Fonnte WA Gateway</b><span class="muted">${dv.terhubung ? 'Terhubung' + (dv.kuota ? ` (<b style="color:var(--ok)">${esc(dv.kuota)} pesan</b>)` : '') : n.ada ? 'Periksa perangkat Fonnte' : 'Token belum diatur'}</span>`;
    },
    ke(v, opt) {
      if (location.hash !== '#/' + v) { this._opt = opt; location.hash = '#/' + v; }
      else this.buka(v, opt);
    },
    rute() {
      const menu = MENU[this.isAdmin ? 'admin' : 'petugas'].map((m) => m[0]).concat(['akun']);
      let v = (location.hash.match(/^#\/(\w+)/) || [])[1];
      if (!v || menu.indexOf(v) === -1) v = this.isAdmin ? 'dashboard' : 'scan';
      if (this.paramMeja) v = 'scan';
      const opt = this._opt; this._opt = null;
      this.buka(v, opt);
    },
    buka(v, opt) {
      if (this.view === 'scan' && v !== 'scan') Scan.keluar();
      this.view = v;
      $$('.view').forEach((s) => s.classList.toggle('on', s.id === 'v-' + v));
      $$('[data-nav]').forEach((a) => { a.classList.toggle('on', a.dataset.nav === v); if (a.dataset.nav === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
      const m = MENU[this.isAdmin ? 'admin' : 'petugas'].find((x) => x[0] === v);
      $('#topSub').textContent = m ? m[2] : 'Akun Saya';
      $('#topTitle').textContent = 'Buku Tamu';
      try { VIEW[v]().render(opt); } catch (e) { console.error(e); UI.toast('Gagal membuka halaman: ' + e.message, 'bad'); }
      window.scrollTo({ top: 0 });
    },
    cariGlobal(q, diam) {
      q = (q || '').trim();
      if (this.isAdmin) { if (this.view !== 'data' && diam && !q) return; this.ke('data', { q }); if (this.view === 'data') DataTamu.render({ q }); }
      else { this.ke('riwayat'); setTimeout(() => { const i = $('#rwCari'); if (i) { i.value = q; i.dispatchEvent(new Event('input')); } }, 30); }
    },
    async konfirmasiKeluar() {
      const sisa = Outbox.items.length;
      if (!await UI.konfirmasi({ title: 'Keluar dari aplikasi?', msg: sisa ? `<b>${sisa} data tamu</b> belum terkirim ke server. Data tetap tersimpan di perangkat ini dan terkirim saat Anda masuk lagi.` : 'Anda perlu masuk kembali untuk mencatat tamu.', ok: 'Keluar', danger: true })) return;
      API.call('auth.keluar', {}).catch(() => { });
      this.keluar(false);
    },
    sinkron() {
      const b = $('#btnSync'); b.classList.add('loading');
      Outbox.proses();
      const v = this.view, mod = VIEW[v] && VIEW[v]();
      const p = mod && mod.muat ? mod.muat() : (this.segarkanBoot(), Promise.resolve());
      Promise.resolve(p).finally(() => { b.classList.remove('loading'); UI.toast('Data disinkronkan', 'info', 1500); });
    },
    /* Polling adaptif: hanya saat tab terlihat & pengguna aktif ≤ 3 menit */
    segarkanDiam(dariTimer) {
      if (!this.me || document.visibilityState !== 'visible' || !navigator.onLine) return;
      if (dariTimer && Date.now() - this.aktifTerakhir > 180000) return;
      const b = UI.tglWIB().slice(0, 7), u = this.isAdmin ? '' : this.me.unitId;
      if (['dashboard', 'data', 'riwayat', 'scan', 'laporan'].indexOf(this.view) > -1 && Date.now() - Data.umur(b, u) > 25000) Data.ambil(b, u).then(() => document.dispatchEvent(new CustomEvent('data:tamu', { detail: {} }))).catch(() => { });
    }
  };

  window.App = App;
  document.addEventListener('DOMContentLoaded', () => App.mulai().catch((e) => { console.error(e); App.tampilLogin(e.message); }));
})();
