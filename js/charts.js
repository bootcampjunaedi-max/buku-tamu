/* =====================================================================
 * charts.js — Grafik SVG ringan tanpa pustaka (tren garis, batang)
 * ===================================================================== */
(function () {
  'use strict';
  const esc = (s) => UI.esc(s);

  function kurva(pts) {
    if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : '';
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2, t = 0.18;
      const c1x = p1[0] + (p2[0] - p0[0]) * t, c1y = p1[1] + (p2[1] - p0[1]) * t;
      const c2x = p2[0] - (p3[0] - p1[0]) * t, c2y = p2[1] - (p3[1] - p1[1]) * t;
      d += ` C${c1x.toFixed(1)},${Math.min(c1y, Math.max(p1[1], p2[1])).toFixed(1)} ${c2x.toFixed(1)},${Math.min(c2y, Math.max(p1[1], p2[1])).toFixed(1)} ${p2[0]},${p2[1]}`;
    }
    return d;
  }
  const langkah = (maks) => { if (maks <= 4) return 1; const kasar = maks / 4, p = Math.pow(10, Math.floor(Math.log10(kasar))); return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= kasar); };

  /* o = { labels:[], tips:[], series:[{nama,warna,data:[],area:bool}], tinggi } */
  function garis(el, o) {
    const W = 640, H = o.tinggi || 250, L = 34, R = 12, T = 16, B = 30;
    const n = o.labels.length, semua = [].concat.apply([], o.series.map((s) => s.data));
    const st = langkah(Math.max(1, ...semua)), maks = Math.max(st * 4, Math.ceil(Math.max(1, ...semua) / st) * st);
    const x = (i) => (n <= 1 ? L + (W - L - R) / 2 : L + (i * (W - L - R)) / (n - 1));
    const y = (v) => T + (H - T - B) * (1 - v / maks);
    const gid = 'g' + Math.random().toString(36).slice(2, 7);
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.aria || 'Grafik tren')}"><defs>`;
    o.series.forEach((se, k) => { s += `<linearGradient id="${gid}${k}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${se.warna}" stop-opacity=".22"/><stop offset="1" stop-color="${se.warna}" stop-opacity="0"/></linearGradient>`; });
    s += '</defs>';
    for (let v = 0; v <= maks; v += st) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#E2E8F0" stroke-dasharray="${v ? '4 5' : ''}"/><text x="${L - 8}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#94A3B8">${v}</text>`;
    const loncat = Math.ceil(n / 8);
    o.labels.forEach((lb, i) => { if (i % loncat === 0 || i === n - 1) s += `<text x="${x(i)}" y="${H - 8}" font-size="11" text-anchor="middle" fill="${i === n - 1 ? '#4F46E5' : '#94A3B8'}" font-weight="${i === n - 1 ? 700 : 500}">${esc(lb)}</text>`; });
    o.series.forEach((se, k) => {
      const pts = se.data.map((v, i) => [Number(x(i).toFixed(1)), Number(y(v).toFixed(1))]);
      const d = kurva(pts);
      if (se.area !== false && pts.length > 1) s += `<path d="${d} L${pts[pts.length - 1][0]},${y(0)} L${pts[0][0]},${y(0)} Z" fill="url(#${gid}${k})"/>`;
      s += `<path d="${d}" fill="none" stroke="${se.warna}" stroke-width="${se.tebal || 3}" stroke-linecap="round" ${se.putus ? 'stroke-dasharray="2 6"' : ''}/>`;
      if (pts.length) s += `<circle cx="${pts[pts.length - 1][0]}" cy="${pts[pts.length - 1][1]}" r="5" fill="${se.warna}" stroke="#fff" stroke-width="2.5"/>`;
    });
    s += `<line class="hv" x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="#C7D2FE" stroke-width="1.5" opacity="0"/>`;
    o.series.forEach((se, k) => { s += `<circle class="hd hd${k}" r="5" fill="#fff" stroke="${se.warna}" stroke-width="3" opacity="0"/>`; });
    s += `<rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent" class="hit"/></svg><div class="tip"></div>`;
    el.innerHTML = s;
    el.classList.add('chart');
    const svg = el.querySelector('svg'), tip = el.querySelector('.tip'), hv = el.querySelector('.hv');
    const tunjuk = (cx) => {
      const r = svg.getBoundingClientRect(), vx = ((cx - r.left) / r.width) * W;
      const i = Math.max(0, Math.min(n - 1, Math.round(((vx - L) / (W - L - R)) * (n - 1))));
      hv.setAttribute('x1', x(i)); hv.setAttribute('x2', x(i)); hv.setAttribute('opacity', 1);
      o.series.forEach((se, k) => { const c = el.querySelector('.hd' + k); c.setAttribute('cx', x(i)); c.setAttribute('cy', y(se.data[i])); c.setAttribute('opacity', 1); });
      tip.innerHTML = `<b>${esc((o.tips || o.labels)[i])}</b>` + o.series.map((se) => `<div><span style="color:${se.warna}">●</span> ${se.data[i]} ${esc(se.nama)}</div>`).join('');
      tip.style.left = (x(i) / W) * r.width + 'px'; tip.style.top = (y(Math.max(...o.series.map((se) => se.data[i]))) / H) * r.height + 'px';
      tip.classList.add('on');
    };
    const lepas = () => { tip.classList.remove('on'); hv.setAttribute('opacity', 0); el.querySelectorAll('.hd').forEach((c) => c.setAttribute('opacity', 0)); };
    svg.addEventListener('pointermove', (e) => tunjuk(e.clientX));
    svg.addEventListener('pointerleave', lepas);
  }

  /* Batang horizontal: items = [{label, warna, jumlah, tag}] */
  function hbatang(el, items, total) {
    const maks = Math.max(1, ...items.map((i) => i.jumlah));
    total = total || items.reduce((a, b) => a + b.jumlah, 0);
    el.className = 'hbars';
    el.innerHTML = items.map((it) => `<div class="hbar"><div class="t"><b><i style="background:${esc(it.warna)}"></i>${esc(it.label)}${it.tag ? ` <span class="pill pri" style="height:20px;font-size:10px">${esc(it.tag)}</span>` : ''}</b>
      <span class="muted tnum">${UI.angka(it.jumlah)} tamu <span class="faint">(${total ? Math.round((it.jumlah / total) * 100) : 0}%)</span></span></div>
      <div class="bar"><i style="width:0;background:${esc(it.warna)}" data-w="${Math.round((it.jumlah / maks) * 100)}"></i></div></div>`).join('') || '<div class="empty">Belum ada data</div>';
    requestAnimationFrame(() => requestAnimationFrame(() => el.querySelectorAll('[data-w]').forEach((i) => { i.style.width = i.dataset.w + '%'; })));
  }

  /* Batang vertikal per unit */
  function vbatang(el, items, sorot) {
    const maks = Math.max(1, ...items.map((i) => i.jumlah));
    el.className = 'vbars';
    el.innerHTML = items.map((it) => `<div class="c"><b style="color:${it.label === sorot ? it.warna : 'inherit'}">${UI.angka(it.jumlah)}</b>
      <i style="height:0;background:${esc(it.warna)}" data-h="${Math.max(2, Math.round((it.jumlah / maks) * 100))}"></i><span style="${it.label === sorot ? 'color:' + it.warna + ';font-weight:800' : ''}">${esc(it.label)}</span></div>`).join('');
    const ruang = Math.max(60, el.clientHeight - 80);
    requestAnimationFrame(() => requestAnimationFrame(() => el.querySelectorAll('[data-h]').forEach((i) => { i.style.height = Math.round((ruang * i.dataset.h) / 100) + 'px'; })));
  }

  window.Chart = { garis, hbatang, vbatang };
})();
