/* =====================================================================
 * api.js — Klien REST ke Google Apps Script
 * - POST text/plain (tanpa preflight CORS), token sesi di body
 * - Deduplikasi request baca yang sama + batcher otomatis (1 eksekusi GAS)
 * - SWR: tampilkan cache lokal seketika, segarkan di latar belakang
 * ===================================================================== */
(function () {
  'use strict';
  const URL_GAS = (window.APP_CONFIG && window.APP_CONFIG.GAS_URL) || '';
  const siap = /^https:\/\/script\.google\.com\/(macros|a\/macros\/[^\/]+)\/s\/[\w-]+\/exec$/.test(URL_GAS) && !/GANTI|XXXX/.test(URL_GAS);

  /* ---------- localStorage aman ---------- */
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) {
      try { localStorage.setItem(k, JSON.stringify(v)); }
      catch (e) { // penuh → buang cache data (bukan outbox/sesi), coba sekali lagi
        Object.keys(localStorage).filter((x) => x.indexOf('bt_c_') === 0).forEach((x) => localStorage.removeItem(x));
        try { localStorage.setItem(k, JSON.stringify(v)); } catch (e2) { }
      }
    },
    del(k) { try { localStorage.removeItem(k); } catch (e) { } }
  };

  const Sesi = {
    token: LS.get('bt_token', ''), me: LS.get('bt_me', null),
    simpan(token, me) { this.token = token; this.me = me; LS.set('bt_token', token); LS.set('bt_me', me); },
    hapus() {
      this.token = ''; this.me = null; LS.del('bt_token'); LS.del('bt_me');
      Object.keys(localStorage).filter((x) => x.indexOf('bt_c_') === 0).forEach((x) => localStorage.removeItem(x));
    }
  };

  let saatAuthGagal = null;
  const galatJaringan = (m) => { const e = new Error(m); e.jaringan = true; return e; };

  async function kirim(action, data, opt) {
    opt = opt || {};
    if (!siap) { const e = new Error('Konfigurasi belum lengkap: isi GAS_URL di js/config.js.'); e.konfig = true; throw e; }
    if (!navigator.onLine) throw galatJaringan('Perangkat sedang offline.');
    const ctrl = new AbortController(), to = setTimeout(() => ctrl.abort(), opt.timeout || 45000);
    try {
      const res = await fetch(URL_GAS, {
        method: 'POST', redirect: 'follow', signal: ctrl.signal,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, token: Sesi.token, data: data || {} })
      });
      const teks = await res.text();
      let j;
      try { j = JSON.parse(teks); } catch (e) { throw new Error('Server membalas tidak valid. Pastikan URL /exec benar & akses deployment "Siapa saja".'); }
      if (j && !j.success && j.code === 'AUTH' && saatAuthGagal) saatAuthGagal(j.message);
      return j;
    } catch (e) {
      if (e.name === 'AbortError') throw galatJaringan('Server terlalu lama merespons. Coba lagi.');
      if (e instanceof TypeError) throw galatJaringan('Tidak dapat terhubung ke server. Periksa koneksi internet.');
      throw e;
    } finally { clearTimeout(to); }
  }

  /* ---------- Dedup + batch untuk aksi baca ---------- */
  const BACA = /^(boot|tamu\.list|notif\.status|pengguna\.list|log\.list)$/;
  const terbang = {};
  let antre = [], pewaktu = null, epoch = 0;

  async function kuras() {
    const b = antre; antre = []; pewaktu = null;
    if (b.length === 1) { try { b[0].res(await kirim(b[0].action, b[0].data)); } catch (e) { b[0].rej(e); } return; }
    try {
      const j = await kirim('batch', { calls: b.map((x) => ({ action: x.action, data: x.data })) });
      if (!j.success) { b.forEach((x) => x.res(j)); return; }
      b.forEach((x, i) => {
        const r = j.data[i];
        if (r && !r.success && r.code === 'AUTH' && saatAuthGagal) saatAuthGagal(r.message);
        x.res(r);
      });
    } catch (e) { b.forEach((x) => x.rej(e)); }
  }

  function call(action, data, opt) {
    opt = opt || {};
    if (BACA.test(action) && !opt.sendiri) {
      const k = epoch + '|' + action + '|' + JSON.stringify(data || {});
      if (terbang[k]) return terbang[k];
      const p = new Promise((res, rej) => { antre.push({ action, data, res, rej }); if (!pewaktu) pewaktu = setTimeout(kuras, 0); });
      terbang[k] = p;
      p.then(() => delete terbang[k], () => delete terbang[k]);
      return p;
    }
    epoch++;
    return kirim(action, data, opt);
  }

  /* ---------- Cache data + SWR ---------- */
  const kunci = (k) => 'bt_c_' + ((Sesi.me && Sesi.me.username) || 'anon') + ':' + k;
  const cacheGet = (k) => LS.get(kunci(k), null);
  const cacheSet = (k, d) => LS.set(kunci(k), { t: Date.now(), d });
  /* onData dipanggil 1–2×: (data cache, {cache:true}) lalu (data segar, {cache:false}) */
  function swr(k, action, data, onData) {
    const c = cacheGet(k);
    if (c) onData(c.d, { cache: true, t: c.t });
    return call(action, data).then((j) => {
      if (j && j.success) { cacheSet(k, j.data); onData(j.data, { cache: false, t: Date.now() }); }
      else if (!c && j) throw new Error(j.message);
      return j;
    });
  }

  window.API = { siap, url: URL_GAS, call, kirim, swr, cacheGet, cacheSet, LS, Sesi, set saatAuthGagal(fn) { saatAuthGagal = fn; } };
})();
