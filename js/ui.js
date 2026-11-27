/* =====================================================================
 * ui.js — Utilitas tampilan: ikon, toast, modal, konfirmasi, format
 * ===================================================================== */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n, cls) => `<svg class="ico ${cls || ''}" aria-hidden="true"><use href="#i-${n}"/></svg>`;

  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const BLN3 = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  /* Jam server (WIB) — selisih dihitung dari serverTime saat boot */
  let offset = 0;
  const now = () => new Date(Date.now() + offset);
  const setServerTime = (t) => { if (t) offset = Number(t) - Date.now(); };
  const partsWIB = (d) => {
    const p = {}; new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', weekday: 'short' })
      .formatToParts(d).forEach((x) => { p[x.type] = x.value; });
    return p;
  };
  const tglWIB = (d) => { const p = partsWIB(d || now()); return `${p.year}-${p.month}-${p.day}`; };
  const jamWIB = (d, detik) => { const p = partsWIB(d || now()); return `${p.hour}:${p.minute}${detik ? ':' + p.second : ''}`; };
  const parseTgl = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, 5)); };
  const hariDari = (s) => HARI[parseTgl(s).getUTCDay()];
  const geserTgl = (s, n) => { const d = parseTgl(s); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const geserBln = (b, n) => { let [y, m] = b.split('-').map(Number); m += n; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return `${y}-${String(m).padStart(2, '0')}`; };
  const tglPanjang = (s) => { if (!s) return '-'; const [y, m, d] = s.split('-').map(Number); return `${d} ${BULAN[m - 1]} ${y}`; };
  const tglPendek = (s) => { if (!s) return '-'; const [y, m, d] = s.split('-').map(Number); return `${d} ${BLN3[m - 1]} ${y}`; };
  const tglMini = (s) => { if (!s) return '-'; const [, m, d] = s.split('-').map(Number); return `${d} ${BLN3[m - 1]}`; };
  const bulanLabel = (b) => { const [y, m] = b.split('-').map(Number); return `${BULAN[m - 1]} ${y}`; };
  const hariDlmBulan = (b) => { const [y, m] = b.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
  const relatif = (iso) => {
    if (!iso) return '';
    const s = Math.round((now() - new Date(iso)) / 1000);
    if (s < 45) return 'baru saja'; if (s < 3600) return Math.round(s / 60) + ' menit lalu';
    if (s < 86400) return Math.round(s / 3600) + ' jam lalu'; if (s < 172800) return 'kemarin';
    return Math.round(s / 86400) + ' hari lalu';
  };
  const angka = (n) => Number(n || 0).toLocaleString('id-ID');
  const persen = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
  const hpTampil = (h) => String(h || '').replace(/^(\d{4})(\d{4})(\d+)$/, '$1-$2-$3');
  const inisial = (n) => String(n || '?').replace(/[^A-Za-z ]/g, ' ').trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase() || '?';

  const debounce = (fn, ms) => { let t; return function () { const a = arguments, th = this; clearTimeout(t); t = setTimeout(() => fn.apply(th, a), ms); }; };
  const thumb = (id, sz) => (id ? `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${sz || 160}` : '');

  /* ---------- Toast ---------- */
  function toast(msg, type, ms) {
    const host = $('#toasts'); if (!host) return;
    const t = document.createElement('div');
    t.className = 'toast ' + (type || 'ok');
    t.innerHTML = ic(type === 'bad' ? 'alert-c' : type === 'warn' ? 'alert' : type === 'info' ? 'info' : 'check-c') + `<span>${esc(msg)}</span>`;
    host.appendChild(t);
    while (host.children.length > 3) host.firstChild.remove();
    setTimeout(() => { t.style.transition = 'opacity .25s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 260); }, ms || (type === 'bad' ? 5200 : 3000));
  }

  /* ---------- Modal ---------- */
  const tumpukan = [];
  function modal(o) {
    const el = document.createElement('div');
    el.className = 'modal ' + (o.cls || '');
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<div class="sheet ${o.wide ? 'wide' : ''}">
      ${o.title ? `<div class="mh"><div><h3 class="h-md">${o.title}</h3>${o.sub ? `<p class="muted" style="margin:4px 0 0;font-size:13.5px">${o.sub}</p>` : ''}</div>
      <button class="btn icon sm ghost" data-x aria-label="Tutup">${ic('x')}</button></div>` : ''}
      <div class="mb">${o.body || ''}</div>${o.foot ? `<div class="mf">${o.foot}</div>` : ''}</div>`;
    const prevFocus = document.activeElement;
    const close = (val) => {
      if (!el.isConnected) return;
      el.remove(); tumpukan.splice(tumpukan.indexOf(api), 1);
      document.body.style.overflow = tumpukan.length ? 'hidden' : '';
      if (o.onClose) o.onClose(val);
      if (prevFocus && prevFocus.focus) try { prevFocus.focus(); } catch (e) { }
    };
    const api = { el, close, $: (s) => el.querySelector(s), $$: (s) => Array.from(el.querySelectorAll(s)) };
    el.addEventListener('mousedown', (e) => { if (e.target === el && o.dismiss !== false) close(); });
    el.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => close()));
    $('#modalRoot').appendChild(el); tumpukan.push(api);
    document.body.style.overflow = 'hidden';
    setTimeout(() => { const f = el.querySelector('[autofocus], input:not([type=hidden]), select, textarea, button.primary'); if (f) f.focus(); }, 60);
    return api;
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && tumpukan.length) tumpukan[tumpukan.length - 1].close(); });
  /* Foto Drive gagal dimuat (belum dibagikan / offline) → sembunyikan ikon gambar rusak */
  document.addEventListener('error', (e) => { const t = e.target; if (t && t.tagName === 'IMG' && t.closest('.thumb, .tcell')) t.style.visibility = 'hidden'; }, true);

  function konfirmasi(o) {
    return new Promise((res) => {
      let hasil = false;
      const m = modal({
        title: o.title || 'Konfirmasi', sub: o.sub,
        body: `<p style="margin:0">${o.msg || ''}</p>${o.input ? `<div class="field" style="margin-top:14px"><label for="kfIn">${o.input}</label><div class="inp"><input id="kfIn" placeholder="${esc(o.placeholder || '')}"></div></div>` : ''}`,
        foot: `<button class="btn ghost" data-x>Batal</button><button class="btn ${o.danger ? 'danger' : 'primary'}" data-ok>${o.ok || 'Ya, lanjutkan'}</button>`,
        onClose: () => res(hasil)
      });
      m.$('[data-ok]').addEventListener('click', () => { hasil = o.input ? { ok: true, nilai: (m.$('#kfIn') || {}).value || '' } : true; m.close(); });
    });
  }

  function lightbox(src, cap, srcBesar) {
    const el = document.createElement('div');
    el.className = 'lightbox';
    el.innerHTML = `<div><img alt="${esc(cap || 'Foto tamu')}" src="${esc(src)}"><div class="cap">${esc(cap || '')}</div></div>`;
    if (srcBesar) { const im = new Image(); im.onload = () => { const i = el.querySelector('img'); if (i) i.src = srcBesar; }; im.src = srcBesar; }
    el.addEventListener('click', () => el.remove());
    document.addEventListener('keydown', function k(e) { if (e.key === 'Escape') { el.remove(); document.removeEventListener('keydown', k); } });
    document.body.appendChild(el);
  }

  function statusPill(s) {
    const m = { Terkirim: ['ok', 'check-c'], Menunggu: ['warn', 'hourglass'], Gagal: ['bad', 'alert-c'], Nonaktif: ['neu', 'info'], Menyinkron: ['pri', 'refresh'], 'Gagal simpan': ['bad', 'alert'] };
    const [c, i] = m[s] || ['neu', 'info'];
    return `<span class="pill ${c}">${ic(i)}${esc(s || '-')}</span>`;
  }
  const unitPill = (u) => (u ? `<span class="upill" style="--uc:${esc(u.warna)}">${esc(u.nama)}</span>` : '<span class="pill neu">-</span>');

  function btnLoad(btn, on) { if (!btn) return; btn.classList.toggle('loading', !!on); btn.disabled = !!on; }

  function unduhBase64(nama, mime, b64) {
    const bin = atob(b64), arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    unduhBlob(nama, new Blob([arr], { type: mime }));
  }
  function unduhBlob(nama, blob) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nama;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  const _skrip = {};
  function muatSkrip(url) {
    if (_skrip[url]) return _skrip[url];
    _skrip[url] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = url; s.async = true; s.onload = res; s.onerror = () => { delete _skrip[url]; rej(new Error('Gagal memuat ' + url)); }; document.head.appendChild(s); });
    return _skrip[url];
  }
  function salin(teks) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(teks).then(() => toast('Tersalin'), () => toast('Gagal menyalin', 'bad'));
    const ta = document.createElement('textarea'); ta.value = teks; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast('Tersalin'); } catch (e) { } ta.remove();
  }
  function setField(el, pesan) { const f = el.closest('.field'); if (!f) return; f.classList.toggle('invalid', !!pesan); const e = f.querySelector('.err'); if (e) e.textContent = pesan || ''; }

  window.UI = { $, $$, esc, ic, HARI, BULAN, BLN3, now, setServerTime, tglWIB, jamWIB, hariDari, geserTgl, geserBln, tglPanjang, tglPendek, tglMini, bulanLabel, hariDlmBulan,
    relatif, angka, persen, hpTampil, inisial, debounce, thumb, toast, modal, konfirmasi, lightbox, statusPill, unitPill, btnLoad, unduhBase64, unduhBlob, muatSkrip, salin, setField, parseTgl };
})();
