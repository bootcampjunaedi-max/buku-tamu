/* =====================================================================
 * admin.js — Dashboard, Data Tamu (cari/filter/ubah/hapus), Laporan
 * Semua agregasi dihitung di browser dari cache bulanan → ganti filter instan.
 * ===================================================================== */
(function () {
  'use strict';
  const { $, $$, esc, ic } = UI;
  const A = () => window.App;

  /* ---------- Agregasi ---------- */
  function hitung(rows, key) { const m = {}; rows.forEach((r) => { const k = key(r); if (k) m[k] = (m[k] || 0) + 1; }); return m; }
  const urut = (m) => Object.keys(m).map((k) => ({ label: k, jumlah: m[k] })).sort((a, b) => b.jumlah - a.jumlah);
  function perUnit(rows, unitId) {
    return A().units.filter((u) => (unitId ? u.unitId === unitId : u.aktif || rows.some((r) => r.unitId === u.unitId)))
      .map((u) => ({ unitId: u.unitId, label: u.nama, warna: u.warna, jumlah: rows.filter((r) => r.unitId === u.unitId).length }));
  }
  function trendTag(a, b, lbl) {
    if (!b && !a) return `<span class="trend flat">— ${lbl}</span>`;
    if (!b) return `<span class="trend up">${ic('up', 'sm')} baru ${lbl}</span>`;
    const p = Math.round(((a - b) / b) * 100);
    return `<span class="trend ${p > 0 ? 'up' : p < 0 ? 'down' : 'flat'}">${ic(p >= 0 ? 'up' : 'down', 'sm')} ${p > 0 ? '+' : ''}${p}% <span class="muted" style="font-weight:500">${lbl} (${b})</span></span>`;
  }
  const ambilBulan = (bs, cb) => Promise.all([...new Set(bs)].map((b) => Data.ambil(b, '', cb)));
  const baris = (bs) => [].concat(...[...new Set(bs)].map((b) => Data.lokal(b, '') || []));

  /* ================= DASHBOARD ================= */
  const Dashboard = {
    dibuat: false, mode: 'harian', tgl: '', bln: '', unit: '',
    render() {
      const v = $('#v-dashboard');
      if (!this.tgl) { this.tgl = UI.tglWIB(); this.bln = this.tgl.slice(0, 7); }
      if (!this.dibuat) {
        v.innerHTML = `<div class="page-h"><div><span class="row gap-s" style="font-size:12px;margin-bottom:6px"><span class="pill ok" style="height:22px"><i class="dot live"></i> Sistem online</span><span class="faint" id="dbSegar"></span></span>
            <h1 class="h-lg">Dashboard Ringkasan Tamu Yayasan</h1><p>Pemantauan lalu lintas kunjungan tamu digital di seluruh unit pendidikan secara real-time.</p></div>
          <div class="row wrap"><div class="seg" id="dbMode"><button data-m="harian">Harian</button><button data-m="bulanan">Bulanan</button></div>
            <div class="inp" style="min-height:44px">${ic('building', 'sm')}<select id="dbUnit" aria-label="Filter unit"></select></div>
            <div class="inp" style="min-height:44px">${ic('cal', 'sm')}<input type="date" id="dbTgl" aria-label="Tanggal"><input type="month" id="dbBln" aria-label="Bulan" hidden></div>
            <button class="btn icon ghost" id="dbRefresh" aria-label="Muat ulang">${ic('refresh')}</button>
            <button class="btn soft" data-go="laporan">${ic('download', 'sm')} Unduh Rekap</button></div></div>
          <div class="kpis" id="dbKpi"></div>
          <div class="dgrid">
            <div class="card"><div class="card-h"><div><h2 class="h-sm row gap-s"><i class="dot" style="color:var(--primary)"></i> <span id="dbTrJ">Tren Kunjungan Harian</span></h2><p id="dbTrS"></p></div>
              <div class="legend"><span><i style="background:#4F46E5"></i>Kunjungan</span><span><i style="background:#10B981"></i>WA terkirim</span></div></div>
              <div id="dbTrend"></div><div class="note" style="margin-top:12px" id="dbTrN"></div></div>
            <div class="card"><div class="card-h"><div><h2 class="h-sm">Distribusi per Unit</h2><p id="dbDuS"></p></div><span class="pill pri" id="dbDuN"></span></div><div id="dbUnitBars"></div>
              <div class="row between" style="margin-top:18px;padding-top:12px;border-top:1px solid var(--border);font-size:13px"><span class="muted">Total terkonsolidasi</span><b id="dbDuT"></b></div></div>
          </div>
          <div class="insights" id="dbIns"></div>
          <div class="card" style="margin-top:16px"><div class="card-h"><div><h2 class="h-sm row gap-s"><i class="dot live"></i> Kunjungan Terbaru Masuk</h2><p>Aktivitas tamu yang baru saja tercatat di meja resepsionis unit.</p></div>
            <button class="btn sm soft" data-go="data">Lihat semua data ${ic('chev-r', 'sm')}</button></div><div id="dbRecent"></div></div>`;
        this.dibuat = true;
        $('#dbUnit').innerHTML = `<option value="">Semua Unit (${A().units.length})</option>` + A().units.map((u) => `<option value="${esc(u.unitId)}">${esc(u.nama)}</option>`).join('');
        $$('#dbMode button').forEach((b) => b.addEventListener('click', () => { this.mode = b.dataset.m; this.muat(); }));
        $('#dbUnit').addEventListener('change', (e) => { this.unit = e.target.value; this.tampil(); });
        $('#dbTgl').addEventListener('change', (e) => { if (e.target.value) { this.tgl = e.target.value; this.muat(); } });
        $('#dbBln').addEventListener('change', (e) => { if (e.target.value) { this.bln = e.target.value; this.muat(); } });
        $('#dbRefresh').addEventListener('click', (e) => this.muat(e.currentTarget));
        $('#dbRecent').addEventListener('click', (e) => { const f = e.target.closest('[data-foto]'); if (f) { const r = this.terbaru.find((x) => x.id === f.dataset.foto); if (r) KartuTamu.lihatFoto(r); } });
        document.addEventListener('data:tamu', () => { if ($('#v-dashboard').classList.contains('on')) this.tampil(); });
      }
      this.muat();
    },
    bulanPerlu() {
      if (this.mode === 'harian') return [this.tgl.slice(0, 7), UI.geserTgl(this.tgl, -6).slice(0, 7), UI.geserBln(this.tgl.slice(0, 7), -1)];
      return [this.bln, UI.geserBln(this.bln, -1)];
    },
    async muat(btn) {
      $$('#dbMode button').forEach((b) => b.classList.toggle('on', b.dataset.m === this.mode));
      $('#dbTgl').hidden = this.mode !== 'harian'; $('#dbBln').hidden = this.mode === 'harian';
      $('#dbTgl').value = this.tgl; $('#dbBln').value = this.bln;
      const bs = this.bulanPerlu();
      if (!bs.some((b) => Data.lokal(b, ''))) this.kerangka(); else this.tampil();
      UI.btnLoad(btn, true);
      try { await ambilBulan(bs, UI.debounce(() => this.tampil(), 30)); }
      catch (e) { UI.toast('Gagal memuat data: ' + e.message, 'bad'); }
      UI.btnLoad(btn, false);
      this.tampil();
    },
    kerangka() {
      $('#dbKpi').innerHTML = Array(4).fill('<div class="card skel" style="height:150px"></div>').join('');
      $('#dbTrend').innerHTML = '<div class="skel" style="height:230px"></div>';
      $('#dbUnitBars').innerHTML = '<div class="skel" style="height:230px"></div>';
    },
    tampil() {
      const U = this.unit, f = (rows) => (U ? rows.filter((r) => r.unitId === U) : rows);
      const semua = f(baris(this.bulanPerlu())), target = Number(A().set.TARGET_HARIAN) || 30;
      let P, Pprev, labelP, labelPrev, trenL = [], trenT = [], trenK = [], trenW = [];
      if (this.mode === 'harian') {
        const k = UI.geserTgl(this.tgl, -1);
        P = semua.filter((r) => r.tanggal === this.tgl); Pprev = semua.filter((r) => r.tanggal === k);
        labelP = this.tgl === UI.tglWIB() ? 'hari ini' : UI.tglPendek(this.tgl); labelPrev = 'dari kemarin';
        for (let i = 6; i >= 0; i--) { const d = UI.geserTgl(this.tgl, -i); const rr = semua.filter((r) => r.tanggal === d); trenL.push(UI.hariDari(d).slice(0, 3) + ', ' + UI.tglMini(d)); trenT.push(UI.hariDari(d) + ', ' + UI.tglPanjang(d)); trenK.push(rr.length); trenW.push(rr.filter((r) => r.statusWA === 'Terkirim').length); }
      } else {
        P = semua.filter((r) => r.tanggal.slice(0, 7) === this.bln); Pprev = semua.filter((r) => r.tanggal.slice(0, 7) === UI.geserBln(this.bln, -1));
        labelP = UI.bulanLabel(this.bln); labelPrev = 'vs bulan lalu';
        const n = UI.hariDlmBulan(this.bln), akhir = this.bln === UI.tglWIB().slice(0, 7) ? Number(UI.tglWIB().slice(8)) : n;
        for (let i = 1; i <= akhir; i++) { const d = this.bln + '-' + String(i).padStart(2, '0'); const rr = P.filter((r) => r.tanggal === d); trenL.push(String(i)); trenT.push(UI.hariDari(d) + ', ' + UI.tglPanjang(d)); trenK.push(rr.length); trenW.push(rr.filter((r) => r.statusWA === 'Terkirim').length); }
      }
      const bln = this.mode === 'harian' ? this.tgl.slice(0, 7) : this.bln;
      const B = semua.filter((r) => r.tanggal.slice(0, 7) === bln), Bprev = semua.filter((r) => r.tanggal.slice(0, 7) === UI.geserBln(bln, -1));
      const pu = perUnit(P, U), top = pu.slice().sort((a, b) => b.jumlah - a.jumlah)[0];
      const kep = urut(hitung(P, (r) => r.keperluan)), kTop = kep[0];
      const hariAktif = new Set(B.map((r) => r.tanggal)).size, rata = hariAktif ? Math.round((B.length / hariAktif) * 10) / 10 : 0;
      const prog = this.mode === 'harian' ? P.length / target : rata / target;
      const kartu = (kc, ikon, lbl, val, isi) => `<div class="card kpi" style="--kc:${kc}"><span class="ic">${ic(ikon)}</span><div class="eyebrow lb">${lbl}</div><div class="val">${val}</div>${isi}</div>`;
      $('#dbKpi').innerHTML =
        kartu('#4F46E5', 'users', 'Total tamu ' + labelP, `${UI.angka(P.length)} <small>tamu</small>`, `${trendTag(P.length, Pprev.length, labelPrev)}
          <div class="meter" style="margin-top:6px"><i style="width:${Math.min(100, Math.round(prog * 100))}%"></i></div><div class="row between muted" style="font-size:11.5px"><span>Target ${this.mode === 'harian' ? 'harian' : 'rata-rata'} (${target})</span><b style="color:var(--primary)">${Math.round(prog * 100)}%</b></div>`) +
        kartu('#F43F5E', 'cal', this.mode === 'harian' ? 'Tamu bulan ' + UI.BULAN[Number(bln.slice(5)) - 1] : 'Rata-rata harian', this.mode === 'harian' ? `${UI.angka(B.length)} <small>tamu</small>` : `${rata} <small>/hari</small>`,
          this.mode === 'harian' ? `${trendTag(B.length, Bprev.length, 'vs bulan lalu')}<span class="pill ok" style="justify-self:start;margin-top:4px">${hariAktif} hari aktif</span>` : `<span class="muted" style="font-size:12.5px">${hariAktif} hari operasional aktif</span>`) +
        kartu(top && top.jumlah ? top.warna : '#0EA5E9', 'cap', 'Unit paling ramai', top && top.jumlah ? 'Unit ' + esc(top.label) : '—',
          top && top.jumlah ? `<div style="font-size:13px"><b>${top.jumlah}</b> kunjungan <b style="color:var(--primary)">${UI.persen(top.jumlah, P.length)}%</b> total</div><span class="pill pri" style="justify-self:start">${esc((A().unit(top.unitId) || {}).jenjang || '')}</span>` : '<span class="muted" style="font-size:13px">Belum ada kunjungan</span>') +
        kartu('#F59E0B', 'brief', 'Keperluan terbanyak', kTop ? `<span style="font-size:21px;display:block;line-height:1.25">${esc(kTop.label)}</span>` : '—',
          kTop ? `<div style="font-size:13px"><b>${kTop.jumlah}</b> kunjungan · ${UI.persen(kTop.jumlah, P.length)}%</div>${kep[1] ? `<span class="pill warn" style="justify-self:start">Berikutnya: ${esc(kep[1].label)}</span>` : ''}` : '<span class="muted" style="font-size:13px">Belum ada data</span>');

      $('#dbTrJ').textContent = this.mode === 'harian' ? 'Tren Kunjungan 7 Hari' : 'Tren Kunjungan ' + UI.bulanLabel(this.bln);
      $('#dbTrS').textContent = (U ? 'Unit ' + A().unit(U).nama : 'Lintas seluruh unit sekolah') + (this.mode === 'harian' ? ' · berakhir ' + UI.tglPendek(this.tgl) : '');
      Chart.garis($('#dbTrend'), { labels: trenL, tips: trenT, series: [{ nama: 'kunjungan', warna: '#4F46E5', data: trenK }, { nama: 'WA terkirim', warna: '#10B981', data: trenW, area: false, tebal: 2, putus: true }], aria: 'Grafik tren kunjungan' });
      const tot = trenK.reduce((a, b) => a + b, 0), aktif = trenK.filter((x) => x).length;
      const jam = urut(hitung(this.mode === 'harian' ? semua.filter((r) => trenT.length && r.tanggal >= UI.geserTgl(this.tgl, -6) && r.tanggal <= this.tgl) : P, (r) => (r.jam || '').slice(0, 2)));
      $('#dbTrN').innerHTML = `${ic('up', 'sm')}<span>Rata-rata kedatangan: <b>${aktif ? Math.round((tot / aktif) * 10) / 10 : 0} tamu/hari aktif</b>.${jam[0] ? ` Waktu paling padat pukul <b>${jam[0].label}.00–${String(Number(jam[0].label) + 1).padStart(2, '0')}.00 WIB</b>.` : ''}</span>`;

      $('#dbDuS').textContent = 'Proporsi ' + UI.angka(P.length) + ' tamu ' + labelP;
      $('#dbDuN').textContent = pu.length + ' unit';
      $('#dbDuT').textContent = UI.angka(P.length) + ' tamu';
      const puSort = pu.slice().sort((a, b) => b.jumlah - a.jumlah);
      Chart.hbatang($('#dbUnitBars'), puSort.map((x, i) => Object.assign({}, x, { tag: i === 0 && x.jumlah ? 'TERBANYAK' : '' })), P.length);

      const wa = P.filter((r) => r.statusWA === 'Terkirim').length, gagal = P.filter((r) => r.statusWA === 'Gagal').length;
      const hm = {}; B.forEach((r) => { hm[r.hari] = hm[r.hari] || { n: 0, d: new Set() }; hm[r.hari].n++; hm[r.hari].d.add(r.tanggal); });
      const hTop = Object.keys(hm).map((h) => ({ h, avg: hm[h].n / hm[h].d.size })).sort((a, b) => b.avg - a.avg)[0];
      const jamP = urut(hitung(P, (r) => (r.jam || '').slice(0, 2)))[0];
      const ins = (kc, ikon, lb, val, ket) => `<div class="card insight" style="--kc:${kc}"><span class="ic">${ic(ikon)}</span><div><div class="lb">${lb}</div><div class="v">${val}</div><div class="muted" style="font-size:12.5px">${ket}</div></div></div>`;
      $('#dbIns').innerHTML =
        ins('#F43F5E', 'clock', 'Jam sibuk kunjungan', jamP ? `${jamP.label}.00 – ${String(Number(jamP.label) + 1).padStart(2, '0')}.00 WIB` : '—', jamP ? `${UI.persen(jamP.jumlah, P.length)}% tamu ${labelP} tiba pada jam ini.` : 'Belum ada data pada periode ini.') +
        ins('#10B981', 'wa', 'Notifikasi WhatsApp', `${UI.persen(wa, P.length)}% terkirim`, `${wa} terkirim${gagal ? `, <b style="color:var(--bad)">${gagal} gagal</b> perlu dikirim ulang` : ', tanpa kegagalan'}.`) +
        ins('#4F46E5', 'cal', 'Hari tersibuk', hTop ? hTop.h : '—', hTop ? `Rata-rata ${Math.round(hTop.avg * 10) / 10} tamu/hari pada ${UI.bulanLabel(bln)}.` : 'Belum ada data bulan ini.');

      this.terbaru = P.slice().sort((a, b) => (a.waktu < b.waktu ? 1 : -1)).slice(0, 6);
      if (!this.terbaru.length) this.terbaru = B.slice().sort((a, b) => (a.waktu < b.waktu ? 1 : -1)).slice(0, 6);
      $('#dbRecent').innerHTML = this.terbaru.length ? `<div class="tbl-wrap only-d"><table class="tbl"><thead><tr><th>Tamu &amp; identitas</th><th>Instansi / asal</th><th>Unit tujuan</th><th>Keperluan &amp; menemui</th><th>Waktu masuk</th><th>Status WhatsApp</th></tr></thead><tbody>
        ${this.terbaru.map((r) => `<tr class="${r.statusWA === 'Gagal' ? 'fail' : ''}"><td><div class="tcell"><button class="thumb" data-foto="${esc(r.id)}" aria-label="Foto">${r.fotoId ? `<img loading="lazy" src="${UI.thumb(r.fotoId, 100)}" alt="">` : ic('user')}</button><div><b>${esc(r.nama)}</b><div class="tsub">${ic('phone', 'sm')} ${esc(UI.hpTampil(r.hp))}</div></div></div></td>
        <td>${esc(r.instansi || '-')}</td><td>${UI.unitPill(A().unit(r.unitId))}</td><td>${esc(r.keperluan)}<div class="tsub">Menemui: ${esc(r.ditemui)}</div></td><td class="tnum"><b>${esc(r.jam)} WIB</b><div class="tsub">${esc(UI.relatif(r.waktu))}</div></td><td>${UI.statusPill(r.statusWA)}</td></tr>`).join('')}</tbody></table></div>
        <div class="cards-m only-m">${this.terbaru.map((r) => KartuTamu.html(r, { unit: true })).join('')}</div>` : `<div class="empty">${ic('users')}<b>Belum ada kunjungan</b><p style="margin:4px 0 0">Data akan muncul otomatis begitu petugas mencatat tamu.</p></div>`;
      const t = Data.umur(bln, '');
      $('#dbSegar').textContent = t ? 'Pembaruan: ' + UI.relatif(new Date(t).toISOString()) : '';
    }
  };

  /* ================= DATA TAMU ================= */
  const DataTamu = {
    dibuat: false, f: { q: '', unit: '', bln: '', status: '', kep: '' }, hal: 1, per: 10,
    render(opt) {
      const v = $('#v-data');
      if (!this.f.bln) this.f.bln = UI.tglWIB().slice(0, 7);
      if (opt && opt.q !== undefined) this.f.q = opt.q;
      if (!this.dibuat) {
        v.innerHTML = `<div class="page-h"><div><div class="crumb">Beranda › Yayasan Pusat › <b>Data Tamu</b></div><h1 class="h-lg">Kelola Data Tamu Terpusat</h1>
            <p>Database seluruh riwayat kunjungan tamu di semua unit, lengkap dengan verifikasi foto, jejak audit, dan status WhatsApp Fonnte.</p></div>
          <div class="row wrap"><button class="btn ghost" id="dtCsv">${ic('download', 'sm')} Ekspor CSV</button><button class="btn primary" id="dtTambah">${ic('plus', 'sm')} Tambah Tamu Manual</button></div></div>
          <div class="kpis" id="dtKpi"></div>
          <div class="card" style="margin-top:16px"><div class="filters">
            <div class="inp">${ic('search')}<input id="dtQ" placeholder="Cari nama, HP, instansi, keperluan…" aria-label="Cari"></div>
            <div class="inp"><select id="dtUnit" aria-label="Unit"></select></div>
            <div class="inp"><input type="month" id="dtBln" aria-label="Bulan"></div>
            <div class="inp"><select id="dtSt" aria-label="Status WA"><option value="">Semua status WA</option><option>Terkirim</option><option>Menunggu</option><option>Gagal</option><option>Nonaktif</option></select></div>
            <div class="inp"><select id="dtKep" aria-label="Keperluan"><option value="">Semua keperluan</option></select></div></div>
            <div class="fchips" id="dtChips"></div></div>
          <div class="card" style="margin-top:16px;padding:0;overflow:hidden"><div id="dtTbl"></div><div style="padding:0 16px 16px" id="dtPager"></div></div>`;
        this.dibuat = true;
        $('#dtUnit').innerHTML = `<option value="">Semua unit (${A().units.length})</option>` + A().units.map((u) => `<option value="${esc(u.unitId)}">${esc(u.nama)}</option>`).join('');
        $('#dtQ').addEventListener('input', UI.debounce((e) => { this.f.q = e.target.value.trim(); this.hal = 1; this.tampil(); }, 160));
        $('#dtUnit').addEventListener('change', (e) => { this.f.unit = e.target.value; this.hal = 1; this.tampil(); });
        $('#dtSt').addEventListener('change', (e) => { this.f.status = e.target.value; this.hal = 1; this.tampil(); });
        $('#dtKep').addEventListener('change', (e) => { this.f.kep = e.target.value; this.hal = 1; this.tampil(); });
        $('#dtBln').addEventListener('change', (e) => { if (e.target.value) { this.f.bln = e.target.value; this.hal = 1; this.muat(); } });
        $('#dtCsv').addEventListener('click', () => this.csv());
        $('#dtTambah').addEventListener('click', () => tambahManual());
        v.addEventListener('click', (e) => this.klik(e));
        document.addEventListener('data:tamu', () => { if ($('#v-data').classList.contains('on')) this.tampil(); });
        document.addEventListener('outbox', () => { if ($('#v-data').classList.contains('on')) this.tampil(); });
      }
      $('#dtQ').value = this.f.q; $('#dtBln').value = this.f.bln;
      this.muat();
    },
    async muat(btn) {
      if (!Data.lokal(this.f.bln, '')) $('#dtTbl').innerHTML = '<div style="padding:16px" class="stack">' + Array(6).fill('<div class="skel" style="height:56px"></div>').join('') + '</div>';
      else this.tampil();
      UI.btnLoad(btn, true);
      try { await Data.ambil(this.f.bln, '', () => this.tampil()); } catch (e) { UI.toast(e.message, 'bad'); }
      UI.btnLoad(btn, false);
    },
    saring() {
      const f = this.f, q = f.q.toLowerCase();
      let rows = (Data.lokal(f.bln, '') || []);
      const lokal = Outbox.items.map(Outbox.sebagaiRec).filter((r) => r.tanggal.slice(0, 7) === f.bln);
      rows = lokal.concat(rows);
      if (f.unit) rows = rows.filter((r) => r.unitId === f.unit);
      if (f.status) rows = rows.filter((r) => r.statusWA === f.status);
      if (f.kep) rows = rows.filter((r) => r.keperluan === f.kep);
      if (q) rows = rows.filter((r) => (r.id + ' ' + r.nama + ' ' + r.hp + ' ' + r.instansi + ' ' + r.keperluan + ' ' + r.ditemui + ' ' + r.petugas).toLowerCase().indexOf(q) > -1);
      return rows;
    },
    tampil() {
      const f = this.f, semua = (Data.lokal(f.bln, '') || []).filter((r) => !f.unit || r.unitId === f.unit);
      const hari = semua.filter((r) => r.tanggal === UI.tglWIB()), wa = semua.filter((r) => r.statusWA === 'Terkirim').length, gagal = semua.filter((r) => r.statusWA === 'Gagal').length;
      const kartu = (kc, ikon, lbl, val, isi) => `<div class="card kpi" style="--kc:${kc}"><span class="ic">${ic(ikon)}</span><div class="eyebrow lb">${lbl}</div><div class="val">${val}</div>${isi}</div>`;
      $('#dtKpi').innerHTML = kartu('#4F46E5', 'db', 'Total tamu tercatat', `${UI.angka(semua.length)} <small>kunjungan</small>`, `<span class="muted" style="font-size:12.5px">${UI.bulanLabel(f.bln)}</span>`) +
        kartu('#F59E0B', 'cal', 'Tamu hari ini', `${hari.length} <small>kunjungan</small>`, `<span class="muted" style="font-size:12.5px">${UI.hariDari(UI.tglWIB())}, ${UI.tglPendek(UI.tglWIB())}</span>`) +
        kartu('#10B981', 'wa', 'Notifikasi WA terkirim', `${UI.angka(wa)} <small>(${UI.persen(wa, semua.length)}%)</small>`, `<div class="meter"><i style="width:${UI.persen(wa, semua.length)}%;background:#10B981"></i></div>`) +
        kartu('#F43F5E', 'alert-c', 'Butuh tindak lanjut', `<span style="color:${gagal ? 'var(--bad)' : 'inherit'}">${gagal}</span> <small>gagal WA</small>`, gagal ? `<button class="link" style="justify-self:start;font-size:12.5px" data-st-gagal>Periksa semua ${ic('chev-r', 'sm')}</button>` : '<span class="muted" style="font-size:12.5px">Semua notifikasi aman</span>');
      const kepSel = $('#dtKep'), kepAda = [...new Set(semua.map((r) => r.keperluan))].sort();
      kepSel.innerHTML = '<option value="">Semua keperluan</option>' + kepAda.map((k) => `<option ${k === f.kep ? 'selected' : ''}>${esc(k)}</option>`).join('');
      $('#dtUnit').value = f.unit; $('#dtSt').value = f.status;

      const chips = [];
      if (f.q) chips.push(['q', 'Cari: ' + f.q]); if (f.unit) chips.push(['unit', 'Unit: ' + A().unit(f.unit).nama]);
      if (f.status) chips.push(['status', 'Status: ' + f.status]); if (f.kep) chips.push(['kep', 'Keperluan: ' + f.kep]);
      const rows = this.saring();
      $('#dtChips').innerHTML = `<span class="pill pri">${ic('filter', 'sm')} ${chips.length} filter aktif</span><span class="fchip">Periode: ${esc(UI.bulanLabel(f.bln))}</span>` +
        chips.map(([k, l]) => `<span class="fchip">${esc(l)}<button data-hapus-f="${k}" aria-label="Hapus filter">${ic('x', 'sm')}</button></span>`).join('') +
        (chips.length ? '<button class="link" data-reset-f style="font-size:12.5px">Reset filter</button>' : '') + `<span class="muted" style="margin-left:auto">${UI.angka(rows.length)} data cocok</span>`;

      const maxHal = Math.max(1, Math.ceil(rows.length / this.per)); if (this.hal > maxHal) this.hal = maxHal;
      const hal = rows.slice((this.hal - 1) * this.per, this.hal * this.per);
      this.terlihat = hal;
      const aksi = (r) => r.lokal ? '<span class="muted" style="font-size:12px">menyinkron…</span>' : `<div class="acts">${r.statusWA !== 'Terkirim' ? `<button class="btn icon sm soft" data-ulang="${esc(r.id)}" title="Kirim ulang WA" aria-label="Kirim ulang WA">${ic('send', 'sm')}</button>` : ''}
        <button class="btn icon sm ghost" data-detail="${esc(r.id)}" title="Detail" aria-label="Detail">${ic('eye', 'sm')}</button><button class="btn icon sm ghost" data-ubah="${esc(r.id)}" title="Ubah" aria-label="Ubah">${ic('edit', 'sm')}</button>
        <button class="btn icon sm danger" data-hapus="${esc(r.id)}" title="Hapus" aria-label="Hapus">${ic('trash', 'sm')}</button></div>`;
      $('#dtTbl').innerHTML = !rows.length ? `<div class="empty">${ic('search')}<b>Tidak ada data</b><p style="margin:4px 0 0">Coba ubah filter atau pilih bulan lain.</p></div>` :
        `<div class="tbl-wrap only-d" style="padding:8px 12px 0"><table class="tbl"><thead><tr><th>ID &amp; foto</th><th>Nama &amp; kontak</th><th>Unit</th><th>Instansi / asal</th><th>Keperluan &amp; ditemui</th><th>Waktu</th><th>Status WA</th><th style="text-align:right">Aksi</th></tr></thead><tbody>
        ${hal.map((r) => `<tr class="${r.statusWA === 'Gagal' ? 'fail' : ''}"><td><div class="tcell" style="min-width:150px"><button class="thumb" data-foto="${esc(r.id)}" aria-label="Lihat foto">${r.fotoLokal || r.fotoId ? `<img loading="lazy" src="${esc(r.fotoLokal || UI.thumb(r.fotoId, 100))}" alt="">` : ic('user')}</button>
          <div><span class="mono tsub">#${esc(r.lokal ? 'antrean' : r.id)}</span><div style="font-size:11px;font-weight:800;color:${r.sumber === 'Mandiri' ? '#16A34A' : 'var(--primary)'}">${esc((r.sumber || 'Petugas').toUpperCase())}</div></div></div></td>
          <td><b>${esc(r.nama)}</b><div class="tsub">${ic('phone', 'sm')} ${esc(UI.hpTampil(r.hp))}</div></td><td>${UI.unitPill(A().unit(r.unitId))}</td><td>${esc(r.instansi || '-')}</td>
          <td>${esc(r.keperluan)}<div class="tsub">${ic('user', 'sm')} ${esc(r.ditemui)}</div></td><td class="tnum" style="white-space:nowrap"><b>${esc(UI.tglPendek(r.tanggal))}</b><div class="tsub">${esc(r.jam)} WIB</div></td>
          <td>${UI.statusPill(r.statusWA)}${r.statusWA === 'Gagal' ? `<div class="tsub" style="max-width:160px;color:var(--bad)" title="${esc(r.waRespon)}">${esc((r.waRespon || '').slice(0, 60))}</div>` : ''}</td><td>${aksi(r)}</td></tr>`).join('')}</tbody></table></div>
        <div class="cards-m only-m" style="padding:12px">${hal.map((r) => KartuTamu.html(r, { unit: true }).replace('</article>', r.lokal ? '</article>' : `<div class="row end" style="margin-top:-2px">${aksi(r)}</div></article>`)).join('')}</div>`;
      $('#dtPager').innerHTML = rows.length ? `<div class="pager"><span class="muted">Menampilkan <b>${(this.hal - 1) * this.per + 1}–${Math.min(this.hal * this.per, rows.length)}</b> dari <b>${UI.angka(rows.length)}</b> data tamu
          <select id="dtPer" style="margin-left:8px;border:1.5px solid var(--border);border-radius:8px;padding:4px 6px;background:#fff">${[10, 25, 50, 100].map((n) => `<option ${n === this.per ? 'selected' : ''} value="${n}">${n} per halaman</option>`).join('')}</select></span>
        <div class="pg"><button data-hal="${this.hal - 1}" ${this.hal <= 1 ? 'disabled' : ''} aria-label="Sebelumnya">${ic('chev-l', 'sm')}</button>${this.nomorHal(maxHal)}<button data-hal="${this.hal + 1}" ${this.hal >= maxHal ? 'disabled' : ''} aria-label="Berikutnya">${ic('chev-r', 'sm')}</button></div></div>` : '';
      const per = $('#dtPer'); if (per) per.addEventListener('change', (e) => { this.per = Number(e.target.value); this.hal = 1; this.tampil(); });
    },
    nomorHal(maks) {
      const h = this.hal, s = new Set([1, maks, h - 1, h, h + 1].filter((x) => x >= 1 && x <= maks));
      let out = '', prev = 0;
      [...s].sort((a, b) => a - b).forEach((n) => { if (n - prev > 1) out += '<span class="muted">…</span>'; out += `<button data-hal="${n}" class="${n === h ? 'on' : ''}">${n}</button>`; prev = n; });
      return out;
    },
    cari(id) { return (Data.lokal(this.f.bln, '') || []).find((r) => r.id === id) || Outbox.items.map(Outbox.sebagaiRec).find((r) => r.id === id); },
    klik(e) {
      const t = e.target.closest('button'); if (!t) return;
      const d = t.dataset;
      if (d.hal) { this.hal = Number(d.hal); this.tampil(); $('#dtTbl').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      else if (d.hapusF) { this.f[d.hapusF] = ''; if (d.hapusF === 'q') $('#dtQ').value = ''; this.tampil(); }
      else if (d.resetF !== undefined) { Object.assign(this.f, { q: '', unit: '', status: '', kep: '' }); $('#dtQ').value = ''; this.tampil(); }
      else if (d.stGagal !== undefined) { this.f.status = 'Gagal'; this.hal = 1; this.tampil(); }
      else if (d.foto) { const r = this.cari(d.foto); if (r) KartuTamu.lihatFoto(r); }
      else if (d.ulang) KartuTamu.kirimUlang(d.ulang, t);
      else if (d.detail) detail(this.cari(d.detail));
      else if (d.ubah) ubah(this.cari(d.ubah));
      else if (d.hapus) hapus(this.cari(d.hapus));
    },
    csv() {
      const rows = this.saring().filter((r) => !r.lokal);
      if (!rows.length) return UI.toast('Tidak ada data untuk diekspor', 'warn');
      const kol = ['ID', 'Tanggal', 'Hari', 'Jam', 'Unit', 'Nama', 'No HP', 'Instansi', 'Keperluan', 'Bertemu', 'Petugas', 'Sumber', 'Status WA', 'Link Foto'];
      const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
      const isi = [kol.join(',')].concat(rows.map((r) => [r.id, r.tanggal, r.hari, r.jam, (A().unit(r.unitId) || {}).nama || r.unitId, r.nama, "'" + r.hp, r.instansi, r.keperluan, r.ditemui, r.petugas, r.sumber, r.statusWA, r.fotoUrl].map(q).join(','))).join('\r\n');
      UI.unduhBlob(`Data_Tamu_${this.f.bln}${this.f.unit ? '_' + this.f.unit : ''}.csv`, new Blob(['﻿' + isi], { type: 'text/csv;charset=utf-8' }));
      UI.toast(rows.length + ' baris diekspor ke CSV (bisa dibuka di Excel)');
    }
  };

  function detail(r) {
    if (!r) return;
    const u = A().unit(r.unitId);
    const m = UI.modal({ title: esc(r.nama), sub: `#${esc(r.id)} · ${esc(r.hari || UI.hariDari(r.tanggal))}, ${esc(UI.tglPanjang(r.tanggal))} pukul ${esc(r.jam)} WIB`, wide: true,
      body: `<div class="grid2" style="align-items:start"><div><button class="thumb" style="width:100%;height:auto;aspect-ratio:1;border-radius:18px" data-zoom>${r.fotoLokal || r.fotoId ? `<img src="${esc(r.fotoLokal || UI.thumb(r.fotoId, 600))}" alt="Foto ${esc(r.nama)}">` : ic('user', 'xl')}</button>
        ${r.fotoUrl ? `<a class="btn sm ghost block" style="margin-top:10px" href="${esc(r.fotoUrl)}" target="_blank" rel="noopener">${ic('image', 'sm')} Buka foto di Google Drive</a>` : ''}</div>
        <dl class="inner" style="display:grid;grid-template-columns:110px minmax(0,1fr);gap:10px 12px;margin:0;font-size:14px">
          <dt class="muted">Unit</dt><dd style="margin:0">${UI.unitPill(u)}</dd><dt class="muted">No. HP</dt><dd style="margin:0"><a href="https://wa.me/${esc(('62' + r.hp.slice(1)))}" target="_blank" rel="noopener">${esc(UI.hpTampil(r.hp))}</a></dd>
          <dt class="muted">Instansi</dt><dd style="margin:0">${esc(r.instansi || '-')}</dd><dt class="muted">Keperluan</dt><dd style="margin:0">${esc(r.keperluan)}</dd>
          <dt class="muted">Bertemu</dt><dd style="margin:0">${esc(r.ditemui)}</dd><dt class="muted">Dicatat oleh</dt><dd style="margin:0">${esc(r.petugas || '-')} <span class="pill neu" style="height:20px">${esc(r.sumber || '')}</span></dd>
          <dt class="muted">Status WA</dt><dd style="margin:0">${UI.statusPill(r.statusWA)}<div class="tsub" style="margin-top:4px">${esc(r.waRespon || '')}${r.waWaktu ? ' · ' + esc(UI.relatif(r.waWaktu)) : ''}${r.waCoba ? ' · percobaan ' + r.waCoba : ''}</div></dd></dl></div>`,
      foot: r.lokal ? '' : `${r.statusWA !== 'Terkirim' ? `<button class="btn soft" data-ul>${ic('send', 'sm')} Kirim ulang WA</button>` : ''}<button class="btn ghost" data-ub>${ic('edit', 'sm')} Ubah</button><button class="btn danger" data-hp>${ic('trash', 'sm')} Hapus</button>` });
    const z = m.$('[data-zoom]'); if (z) z.addEventListener('click', () => KartuTamu.lihatFoto(r));
    if (m.$('[data-ul]')) m.$('[data-ul]').addEventListener('click', (e) => KartuTamu.kirimUlang(r.id, e.currentTarget).then(() => m.close()));
    if (m.$('[data-ub]')) m.$('[data-ub]').addEventListener('click', () => { m.close(); ubah(r); });
    if (m.$('[data-hp]')) m.$('[data-hp]').addEventListener('click', () => { m.close(); hapus(r); });
  }

  function ubah(r) {
    if (!r || r.lokal) return;
    const kep = A().set.DAFTAR_KEPERLUAN || [];
    const m = UI.modal({ title: 'Ubah Data Tamu', sub: '#' + esc(r.id) + ' · perubahan tercatat di log audit', wide: true,
      body: `<form class="stack" id="ubF" novalidate><div class="grid2">
        <div class="field"><label>Nama tamu</label><div class="inp"><input name="nama" value="${esc(r.nama)}" maxlength="80"></div><span class="err"></span></div>
        <div class="field"><label>No. HP</label><div class="inp"><input name="hp" value="${esc(r.hp)}" inputmode="tel" maxlength="18"></div><span class="err"></span></div>
        <div class="field"><label>Asal instansi</label><div class="inp"><input name="instansi" value="${esc(r.instansi)}" maxlength="120"></div></div>
        <div class="field"><label>Unit tujuan</label><div class="inp"><select name="unitId">${A().units.map((u) => `<option value="${esc(u.unitId)}" ${u.unitId === r.unitId ? 'selected' : ''}>${esc(u.nama)}</option>`).join('')}</select></div></div>
        <div class="field"><label>Keperluan</label><div class="inp"><input name="keperluan" list="ubKep" value="${esc(r.keperluan)}" maxlength="160"></div><datalist id="ubKep">${kep.map((k) => `<option value="${esc(k)}">`).join('')}</datalist><span class="err"></span></div>
        <div class="field"><label>Bertemu dengan</label><div class="inp"><input name="ditemui" value="${esc(r.ditemui)}" maxlength="120"></div><span class="err"></span></div>
        <div class="field"><label>Tanggal</label><div class="inp"><input type="date" name="tanggal" value="${esc(r.tanggal)}"></div></div>
        <div class="field"><label>Jam</label><div class="inp"><input type="time" name="jam" value="${esc(r.jam)}"></div></div></div></form>`,
      foot: `<button class="btn ghost" data-x>Batal</button><button class="btn primary" id="ubSimpan"><span class="spin"></span>${ic('check', 'sm')} Simpan Perubahan</button>` });
    m.$('#ubSimpan').addEventListener('click', async (e) => {
      const f = m.$('#ubF').elements, d = {}; ['nama', 'hp', 'instansi', 'unitId', 'keperluan', 'ditemui', 'tanggal', 'jam'].forEach((k) => { d[k] = f[k].value.trim(); });
      let ok = true;
      UI.setField(f.nama, d.nama.length < 2 ? 'Nama wajib diisi.' : ''); if (d.nama.length < 2) ok = false;
      const hp = d.hp.replace(/[\s\-]/g, ''); const hpOk = /^(\+?62|0)8\d{7,12}$/.test(hp); UI.setField(f.hp, hpOk ? '' : 'Nomor HP hanya angka, contoh 0812xxxx.'); if (!hpOk) ok = false;
      UI.setField(f.keperluan, d.keperluan ? '' : 'Wajib diisi.'); UI.setField(f.ditemui, d.ditemui ? '' : 'Wajib diisi.'); if (!d.keperluan || !d.ditemui) ok = false;
      if (!ok) return;
      d.hp = hp;
      UI.btnLoad(e.currentTarget, true);
      try {
        const j = await API.call('tamu.ubah', { id: r.id, tamu: d });
        if (!j.success) throw new Error(j.message);
        if (d.tanggal.slice(0, 7) !== r.tanggal.slice(0, 7)) { Data.terapkan(r, true); Data.ambil(d.tanggal.slice(0, 7), '').catch(() => { }); }
        Data.terapkan(j.data); UI.toast(j.message); m.close();
      } catch (er) { UI.toast(er.message, 'bad'); UI.btnLoad(e.currentTarget, false); }
    });
  }

  async function hapus(r) {
    if (!r || r.lokal) return;
    const k = await UI.konfirmasi({ title: 'Hapus data tamu?', msg: `Data <b>${esc(r.nama)}</b> (${esc(UI.tglPendek(r.tanggal))} ${esc(r.jam)}) akan dihapus permanen dari database. Foto dipindah ke Sampah Drive. Tindakan ini tercatat di log audit.`,
      input: 'Alasan penghapusan (opsional)', placeholder: 'Contoh: data ganda', ok: 'Hapus data', danger: true });
    if (!k) return;
    Data.terapkan(r, true);  // optimistic
    try {
      const j = await API.call('tamu.hapus', { id: r.id, alasan: k.nilai });
      if (!j.success) throw new Error(j.message);
      UI.toast(j.message);
    } catch (e) { Data.terapkan(r); UI.toast('Gagal menghapus: ' + e.message, 'bad'); }
  }

  function tambahManual() {
    const set = A().set;
    const m = UI.modal({ title: 'Tambah Tamu Manual', sub: 'Untuk tamu yang belum tercatat di meja. Foto tetap wajib.', wide: true,
      body: FormTamu.html({ p: 'tm', keperluan: set.DAFTAR_KEPERLUAN,
        unitSelect: `<div class="field"><label for="tmUnit">Unit tujuan <span class="req">*</span></label><div class="inp">${ic('building')}<select id="tmUnit">${A().units.filter((u) => u.aktif).map((u) => `<option value="${esc(u.unitId)}">${esc(u.nama)} — ${esc(u.jenjang)}</option>`).join('')}</select></div></div>`,
        tombol: `<div class="row end wrap"><button type="button" class="btn ghost" data-x>Batal</button><button class="btn coral" type="submit">${ic('send', 'sm')} Simpan &amp; Kirim WA</button></div>` }) });
    const form = FormTamu.pasang(m.el, {});
    form.form.addEventListener('submit', (e) => {
      e.preventDefault();
      const d = form.ambil(); if (!d) return;
      Outbox.tambah({ clientId: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), unitId: m.$('#tmUnit').value, meja: '', tamu: d.tamu, foto: d.foto, waktuKlien: UI.now().getTime(), status: 'antre', dibuat: Date.now() });
      m.close(); UI.toast(d.tamu.nama + ' ditambahkan — mengirim ke server…');
    });
  }

  /* ================= LAPORAN ================= */
  const Laporan = {
    dibuat: false, tipe: 'bulanan', unit: '', tgl: '', bln: '',
    render() {
      const v = $('#v-laporan');
      if (!this.tgl) { this.tgl = UI.tglWIB(); this.bln = this.tgl.slice(0, 7); }
      if (!this.dibuat) {
        v.innerHTML = `<div class="page-h"><div><div class="crumb">Beranda › Yayasan Pusat › <b>Laporan &amp; Unduh</b></div><h1 class="h-lg">Laporan &amp; Rekapitulasi Tamu</h1>
            <p>Pratinjau laporan harian dan bulanan dari seluruh unit, siap diunduh dalam format Excel dan PDF.</p></div>
          <div class="row wrap"><button class="btn ghost" id="lpXlsx" style="color:#15803D"><span class="spin"></span>${ic('sheet', 'sm')} Unduh Excel (.xlsx)</button><button class="btn primary" id="lpPdf"><span class="spin"></span>${ic('file', 'sm')} Unduh PDF</button></div></div>
          <div class="card" style="margin-bottom:16px"><div class="row wrap"><span class="muted" style="font-size:13.5px;font-weight:600">Tipe laporan:</span><div class="seg" id="lpTipe"><button data-t="harian">Harian</button><button data-t="bulanan">Bulanan</button></div>
            <div class="inp">${ic('building', 'sm')}<select id="lpUnit" aria-label="Unit"></select></div>
            <div class="inp">${ic('cal', 'sm')}<input type="date" id="lpTgl" aria-label="Tanggal"><input type="month" id="lpBln" aria-label="Bulan"></div></div></div>
          <div class="card tint" style="padding:clamp(10px,3vw,28px)"><div class="doc" id="lpDoc"></div></div>`;
        this.dibuat = true;
        $('#lpUnit').innerHTML = `<option value="">Semua Unit (${A().units.length} unit)</option>` + A().units.map((u) => `<option value="${esc(u.unitId)}">${esc(u.nama)}</option>`).join('');
        $$('#lpTipe button').forEach((b) => b.addEventListener('click', () => { this.tipe = b.dataset.t; this.muat(); }));
        $('#lpUnit').addEventListener('change', (e) => { this.unit = e.target.value; this.tampil(); });
        $('#lpTgl').addEventListener('change', (e) => { if (e.target.value) { this.tgl = e.target.value; this.muat(); } });
        $('#lpBln').addEventListener('change', (e) => { if (e.target.value) { this.bln = e.target.value; this.muat(); } });
        $('#lpXlsx').addEventListener('click', (e) => this.unduh('xlsx', e.currentTarget));
        $('#lpPdf').addEventListener('click', (e) => this.unduh('pdf', e.currentTarget));
        $('#lpDoc').addEventListener('click', (e) => { const f = e.target.closest('[data-foto]'); if (f) { const r = (this.rows || []).find((x) => x.id === f.dataset.foto); if (r) KartuTamu.lihatFoto(r); } });
      }
      this.muat();
    },
    bulan() { return this.tipe === 'harian' ? this.tgl.slice(0, 7) : this.bln; },
    async muat() {
      $$('#lpTipe button').forEach((b) => b.classList.toggle('on', b.dataset.t === this.tipe));
      $('#lpTgl').hidden = this.tipe !== 'harian'; $('#lpBln').hidden = this.tipe === 'harian'; $('#lpTgl').value = this.tgl; $('#lpBln').value = this.bln;
      if (!Data.lokal(this.bulan(), '')) $('#lpDoc').innerHTML = '<div class="stack"><div class="skel" style="height:90px"></div><div class="skel" style="height:120px"></div><div class="skel" style="height:260px"></div></div>';
      else this.tampil();
      try { await Data.ambil(this.bulan(), '', () => this.tampil()); } catch (e) { UI.toast(e.message, 'bad'); }
    },
    tampil() {
      let rows = Data.lokal(this.bulan(), '') || [];
      if (this.tipe === 'harian') rows = rows.filter((r) => r.tanggal === this.tgl);
      if (this.unit) rows = rows.filter((r) => r.unitId === this.unit);
      rows = rows.slice().sort((a, b) => (a.waktu < b.waktu ? 1 : -1));
      this.rows = rows;
      const hariAktif = new Set(rows.map((r) => r.tanggal)).size, pu = perUnit(rows, this.unit), top = pu.slice().sort((a, b) => b.jumlah - a.jumlah)[0];
      const wa = rows.filter((r) => r.statusWA === 'Terkirim').length, kep = urut(hitung(rows, (r) => r.keperluan));
      const periode = this.tipe === 'harian' ? UI.hariDari(this.tgl) + ', ' + UI.tglPanjang(this.tgl) : UI.bulanLabel(this.bln);
      const yay = A().set.NAMA_YAYASAN, me = A().me;
      const prev = this.tipe === 'bulanan' ? (Data.lokal(UI.geserBln(this.bln, -1), '') || []).filter((r) => !this.unit || r.unitId === this.unit).length : null;
      $('#lpDoc').innerHTML = `<div class="doc-head"><div><span class="pill pri"><i class="dot"></i>${esc(yay.toUpperCase())}</span>
          <h2 class="h-md" style="margin-top:10px">Laporan Kunjungan Tamu ${this.tipe === 'harian' ? 'Harian' : 'Bulanan'} — ${esc(periode)}</h2>
          <div class="muted row wrap" style="font-size:12.5px;margin-top:6px;gap:12px"><span class="row gap-s">${ic('user', 'sm')} Dicetak oleh: <b style="color:var(--text)">${esc(me.nama)}</b></span><span class="row gap-s">${ic('clock', 'sm')} Zona waktu: <b style="color:var(--text)">Asia/Jakarta (WIB)</b></span><span class="row gap-s">${ic('building', 'sm')} ${esc(this.unit ? 'Unit ' + A().unit(this.unit).nama : 'Semua unit')}</span></div></div>
          <div style="text-align:right"><div class="eyebrow">ID dokumen</div><span class="pill pri mono" style="margin-top:6px">RPT-${esc((this.tipe === 'harian' ? this.tgl : this.bln).replace(/-/g, ''))}${this.unit ? '-' + esc(this.unit) : ''}</span></div></div>
        <div class="doc-kpis">
          <div><div class="eyebrow">Total kunjungan</div><b>${UI.angka(rows.length)} Tamu</b>${prev !== null ? trendTag(rows.length, prev, 'vs bulan lalu') : `<span class="muted" style="font-size:12px">${esc(periode)}</span>`}</div>
          <div><div class="eyebrow">Rata-rata harian</div><b>${hariAktif ? Math.round((rows.length / hariAktif) * 10) / 10 : 0} <small class="muted" style="font-size:13px">tamu/hari</small></b><span class="muted" style="font-size:12px">${hariAktif} hari operasional aktif</span></div>
          <div><div class="eyebrow">Unit paling ramai</div><b style="color:${top && top.jumlah ? top.warna : 'inherit'}">${top && top.jumlah ? 'Unit ' + esc(top.label) : '—'}</b><span class="muted" style="font-size:12px">${top && top.jumlah ? top.jumlah + ' kunjungan (' + UI.persen(top.jumlah, rows.length) + '%)' : ''}</span></div>
          <div><div class="eyebrow">Notifikasi WA sukses</div><b style="color:#16A34A">${UI.persen(wa, rows.length)}% <small class="muted" style="font-size:13px">(${wa})</small></b><span class="muted" style="font-size:12px">Via Fonnte WA Gateway</span></div></div>
        <div class="grid2" style="gap:16px;align-items:start">
          <div class="card flat"><div class="card-h"><div><h3 class="h-sm">Distribusi Kunjungan per Unit</h3><p>Perbandingan volume tamu ${esc(periode)}</p></div><span class="pill neu">Total: ${rows.length}</span></div><div id="lpBars"></div></div>
          <div class="card flat"><div class="card-h"><div><h3 class="h-sm">Infografis Keperluan</h3><p>Keperluan kunjungan terbanyak</p></div></div><div id="lpKep"></div></div></div>
        <div class="row between" style="margin:22px 0 10px"><h3 class="h-sm">Rincian Data Kunjungan</h3><span class="muted" style="font-size:12.5px">Urutan terbaru berdasarkan waktu masuk</span></div>
        ${rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>No</th><th>Tanggal &amp; jam</th><th>Nama tamu</th><th>Unit</th><th>Instansi / asal</th><th>Keperluan &amp; ditemui</th><th>Status WA</th></tr></thead><tbody>
          ${rows.slice(0, 15).map((r, i) => `<tr><td>${i + 1}</td><td style="white-space:nowrap"><b>${esc(UI.tglPendek(r.tanggal))}</b><div class="tsub">${esc(r.jam)} WIB</div></td><td><b>${esc(r.nama)}</b></td><td>${UI.unitPill(A().unit(r.unitId))}</td><td class="muted">${esc(r.instansi || '-')}</td><td>${esc(r.keperluan)}<div class="tsub">${esc(r.ditemui)}</div></td><td>${UI.statusPill(r.statusWA)}</td></tr>`).join('')}</tbody></table></div>
          <div class="note" style="margin-top:12px">${ic('info', 'sm')}<span>Menampilkan <b>${Math.min(15, rows.length)}</b> dari <b>${rows.length}</b> data dalam pratinjau. Unduh Excel atau PDF untuk melihat seluruh data lengkap.</span></div>`
          : `<div class="empty">${ic('file')}<b>Tidak ada kunjungan pada periode ini</b></div>`}`;
      Chart.vbatang($('#lpBars'), pu, top && top.jumlah ? top.label : '');
      Chart.hbatang($('#lpKep'), kep.slice(0, 6).map((k, i) => ({ label: k.label, jumlah: k.jumlah, warna: ['#4F46E5', '#FB7185', '#0EA5E9', '#F59E0B', '#10B981', '#94A3B8'][i] })), rows.length);
    },
    async unduh(format, btn) {
      UI.btnLoad(btn, true);
      UI.toast('Menyiapkan berkas ' + format.toUpperCase() + '… (±5–10 detik)', 'info');
      try {
        const j = await API.call('laporan.ekspor', { format, tipe: this.tipe, tanggal: this.tgl, bulan: this.bln, unitId: this.unit }, { timeout: 120000 });
        if (!j.success) throw new Error(j.message);
        UI.unduhBase64(j.data.nama, j.data.mime, j.data.base64);
        UI.toast(j.data.nama + ' berhasil diunduh');
      } catch (e) { UI.toast(e.message, 'bad'); }
      UI.btnLoad(btn, false);
    }
  };

  window.Dashboard = Dashboard; window.DataTamu = DataTamu; window.Laporan = Laporan;
})();
