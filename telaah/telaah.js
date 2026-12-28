/* TELAAH ATR/BPN - penampil ADK MyIntress: ringkasan, rincian POK berjenjang, dan perjalanan pagu antarversi.
   Skema data: mesin/myintress.mjs (index + berkas per provinsi). Realisasi SP2D dari PANTAU, akrual dari KAWAL. */
(() => {
  'use strict';
  const CFG = window.TELAAH_CONFIG || {};
  const API = String(CFG.api || '').replace(/\/$/, '');
  const $ = s => document.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- format ----------
  const nf0 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const nf2 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const ringkas = n => { const a = Math.abs(n), s = n < 0 ? '−' : ''; if (a >= 1e12) return s + nf2.format(a / 1e12) + ' T'; if (a >= 1e9) return s + nf1.format(a / 1e9) + ' M'; if (a >= 1e6) return s + nf1.format(a / 1e6) + ' jt'; if (a >= 1e3) return s + nf0.format(a / 1e3) + ' rb'; return s + nf0.format(a); };
  const rp = n => (n < 0 ? '−Rp ' + ringkas(-n) : 'Rp ' + ringkas(n));
  const rpBeda = n => (n > 0 ? '+' : '') + rp(n);
  const penuh = n => (n < 0 ? '−' : '') + nf0.format(Math.abs(Math.round(n)));
  const persen = (a, b) => (b ? (a / b) * 100 : 0);
  const fp = v => nf1.format(v) + '%';
  const BLS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const tglId = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${+m[3]} ${BLS[+m[2] - 1]} ${m[1]}` : ''; };
  const tglTeks = t => { const en = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']; const m = String(t || '').match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/); if (m && en.includes(m[2].toLowerCase())) return `${+m[1]} ${BLS[en.indexOf(m[2].toLowerCase())]} ${m[3]}`; return tglId(t) || t || ''; };
  const IKON = {
    cari: '<svg class="ikon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>',
    unduh: '<svg class="ikon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14"/></svg>',
    tutup: '<svg class="ikon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    panah: '<svg class="ikon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5"/></svg>'
  };

  // jenis versi: warna mengikuti entitas (tervalidasi di telaah.css)
  const JENIS = { AWAL: ['DIPA awal', 'k0'], DJA: ['Revisi DJA', 'k1'], KWL: ['Revisi Kanwil', 'k3'], AUTO: ['Revisi otomatis SAKTI', 'k4'], POK: ['Revisi POK', 'k2'], '?': ['Revisi DIPA', 'k0'] };
  const URUT_JENIS = ['DJA', 'POK', 'KWL', 'AUTO']; // urutan tumpukan lolos validator dataviz (terang & gelap)
  const JB = { 51: 'Belanja pegawai', 52: 'Belanja barang', 53: 'Belanja modal', 54: 'Bunga', 55: 'Subsidi', 56: 'Hibah', 57: 'Bantuan sosial', 58: 'Belanja lain-lain' };
  const SDN = { A: 'Rupiah Murni', B: 'Pinjaman Luar Negeri', C: 'RM Pendamping', D: 'PNBP', E: 'Pinjaman Dalam Negeri', F: 'BLU', G: 'SBSN', H: 'Hibah Dalam Negeri', I: 'Hibah Luar Negeri', J: 'Hibah Langsung', K: 'Hibah Langsung LN' };
  const SDK = { A: 'RM', B: 'PLN', C: 'RMP', D: 'PNBP', E: 'PDN', F: 'BLU', G: 'SBSN', H: 'HDN', I: 'HLN', J: 'HL', K: 'HLLN' };

  // ---------- keadaan ----------
  let D = null;
  const ST = { hal: 'ringkasan', s: -1, prov: '', prog: '', jb: '', sd: '', real: 'sp2d', geser: 'akun', per: 'satker', urut: { kol: 'pagu', arah: -1 }, batas: 20, cari: '' };
  const POK = { v: -1, cari: '', dalam: 4, tutup: new Set(), buka: new Set(), rinci: false };
  const JLN = { mode: 'matriks', dalam: 7, ubah: true, nilai: 'p', dari: -1, ke: -1, tutup: new Set() };
  let A2 = null; // kolom turunan agregat
  const provCache = new Map();
  const nama = {
    prog: k => D.nama.prog[k] || 'Program ' + k,
    keg: k => D.nama.keg[k] || 'Kegiatan ' + k,
    kro: k => D.nama.kro[k] || 'KRO ' + k.split('.')[1],
    ro: k => (D.nama.ro[k] || [])[0] || 'RO ' + k.split('.')[2],
    akun: k => D.nama.akun[k] || (JB[String(k).slice(0, 2)] || 'Belanja') + ' lainnya'
  };
  const verLabel = (S, i) => { const [j, ke] = S.m[i]; return j === 'AWAL' ? 'DIPA awal' : `${JENIS[j]?.[0] || 'Revisi'} ke-${ke}`; };

  // ---------- gerak (GSAP); tanpa GSAP / reduced-motion hanya menulis nilai akhir ----------
  const G = (() => {
    const gs = window.gsap; const tenang = matchMedia('(prefers-reduced-motion: reduce)');
    const boleh = () => !!gs && !tenang.matches;
    if (gs && window.ScrollTrigger) gs.registerPlugin(window.ScrollTrigger);
    if (gs && window.SplitText) gs.registerPlugin(window.SplitText);
    const E = 'power3.out';
    const terlihat = (el, fn) => { if (!boleh() || !window.ScrollTrigger) return fn(); window.ScrollTrigger.create({ trigger: el, start: 'top 88%', once: true, onEnter: fn }); };
    return {
      boleh,
      pembuka(root) {
        if (!boleh()) return;
        const h1 = root.querySelector('h1'); const tl = gs.timeline({ defaults: { ease: E } });
        tl.from(root.querySelector('.dateline'), { autoAlpha: 0, y: 10, duration: .45 });
        if (h1 && window.SplitText) { const sp = new window.SplitText(h1, { type: 'lines', mask: 'lines', linesClass: 'baris-mask' }); tl.from(sp.lines, { yPercent: 110, duration: .85, stagger: .08, ease: 'power4.out', onComplete: () => sp.revert() }, '-=.2'); }
        tl.from(root.querySelectorAll('.lead, .serapan'), { autoAlpha: 0, y: 18, duration: .6, stagger: .12 }, '-=.5');
        tl.from(root.querySelectorAll('.pita b'), { scaleX: 0, transformOrigin: 'left center', duration: .8, stagger: .1, ease: 'power2.inOut' }, '-=.35');
      },
      angka(el, nilai, fmt) {
        if (!boleh()) { el.textContent = fmt(nilai); return; }
        const o = { v: el._v ?? 0 }; el._v = nilai; gs.killTweensOf(el._o || {}); el._o = o;
        gs.to(o, { v: nilai, duration: 1.1, ease: 'power2.out', onUpdate: () => { el.textContent = fmt(o.v); } });
      },
      masuk(root) {
        if (!boleh()) return;
        $$('[data-masuk]', root).forEach(el => { gs.set(el, { autoAlpha: 0, y: 20 }); terlihat(el, () => gs.to(el, { autoAlpha: 1, y: 0, duration: .65, ease: E })); });
      },
      grafik(svg) {
        if (!boleh() || !svg) return;
        terlihat(svg, () => {
          svg.querySelectorAll('.anim-garis').forEach(p => { const L = p.getTotalLength(); gs.fromTo(p, { strokeDasharray: L, strokeDashoffset: L }, { strokeDashoffset: 0, duration: 1.4, ease: 'power2.inOut', onComplete: () => { p.style.strokeDasharray = ''; } }); });
          const k = svg.querySelectorAll('.anim-kolom'); if (k.length) gs.from(k, { scaleY: 0, transformOrigin: '50% 100%', duration: .6, stagger: Math.min(.04, .8 / k.length), ease: E });
          const b = svg.querySelectorAll('.anim-batang'); if (b.length) gs.from(b, { scaleX: 0, transformOrigin: b[0].dataset.asal || '0% 50%', duration: .7, stagger: .035, ease: E });
          const t = svg.querySelectorAll('.anim-titik'); if (t.length) gs.from(t, { scale: 0, transformOrigin: '50% 50%', duration: .35, delay: .9, stagger: .08, ease: 'back.out(2)' });
          const a = svg.querySelectorAll('.anim-pudar'); if (a.length) gs.from(a, { autoAlpha: 0, duration: .6, delay: .5 });
        });
      },
      baris(trs) { if (boleh() && trs.length) gs.from(trs.slice(0, 18), { autoAlpha: 0, y: 6, duration: .3, stagger: .02, ease: E }); },
      cap(els) { if (boleh() && els.length) gs.from(els, { autoAlpha: 0, scale: 1.5, rotate: -8, duration: .35, stagger: .03, ease: 'power4.in', clearProps: 'scale,rotate' }); }
    };
  })();

  // ---------- tooltip ----------
  const tip = $('#tip');
  function tampilTip(html, x, y) {
    tip.innerHTML = html; tip.classList.add('on');
    const r = tip.getBoundingClientRect(); let l = x + 16, t = y + 16;
    if (l + r.width > innerWidth - 8) l = x - r.width - 16; if (t + r.height > innerHeight - 8) t = y - r.height - 16;
    tip.style.left = Math.max(8, l) + 'px'; tip.style.top = Math.max(8, t) + 'px';
  }
  const sembunyiTip = () => tip.classList.remove('on');
  const brTip = (warna, label, nilai) => `<div class="br"><span>${warna ? `<i style="background:var(--${warna})"></i>` : ''}${esc(label)}</span><span>${nilai}</span></div>`;

  // kepala: garis halus saat digulir
  const atas = $('#atas'); const cekGulir = () => atas.classList.toggle('tergulir', scrollY > 8);
  addEventListener('scroll', cekGulir, { passive: true }); cekGulir();

  // ---------- muat ----------
  async function ambilJson(url) {
    const r = await fetch(url, { cache: 'no-cache' });
    if (r.status === 404) { const e = new Error('404'); e.status = 404; throw e; }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }
  async function muat() {
    const hal = $('#hal');
    hal.innerHTML = '<div class="memuat"><span></span>Memuat ringkasan ADK…</div>';
    try {
      D = await ambilJson(API ? API + '/data' : 'data/index.json');
      if (!D || D.skema !== 2) throw new Error('format data tidak dikenal');
    } catch (e) {
      if (e.status === 404) return kosong('Belum ada data yang diterbitkan', 'Admin dapat mengunggah ADK_MyIntress.rar lewat tombol Perbarui data.');
      return kosong('Data belum dapat dimuat', 'Periksa koneksi lalu muat ulang halaman. (' + e.message + ')');
    }
    siapkan(); isiFilter(); bacaAlamat(); $('#pemilih').hidden = false; render();
    addEventListener('hashchange', () => { bacaAlamat(); render(); window.scrollTo({ top: 0 }); });
  }
  function kosong(judul, isi) {
    $('#pemilih').hidden = true;
    $('#hal').innerHTML = `<section class="kosong"><h2>${esc(judul)}</h2><p>${esc(isi)}</p><button type="button" class="tbl tbl-utama tbl-besar" data-buka-admin>Perbarui data</button></section>`;
  }
  function provUrl(sl) { return API ? API + '/data/prov/' + sl : 'data/prov/' + sl + '.json'; }
  function muatProv(sl) { if (!provCache.has(sl)) { const p = ambilJson(provUrl(sl)); provCache.set(sl, p); p.catch(() => provCache.delete(sl)); } return provCache.get(sl); }

  // kolom turunan dari agregat (sekali)
  function siapkan() {
    const A = D.A, n = A.s.length, K = D.kamus;
    const roKeg = K.ro.map(r => r.split('.')[0]);
    A2 = { keg: new Array(n), jb: new Array(n), prog: new Array(n), sd: new Array(n), roK: new Array(n), akun: new Array(n) };
    for (let i = 0; i < n; i++) {
      const g = roKeg[A.ro[i]]; const ak = K.akun[A.a[i]];
      A2.keg[i] = g; A2.jb[i] = String(ak).slice(0, 2); A2.prog[i] = D.nama.kegProg[g] || ''; A2.sd[i] = K.sd[A.d[i]]; A2.roK[i] = K.ro[A.ro[i]]; A2.akun[i] = ak;
    }
    D.sat.forEach((s, i) => { s.i = i; s.nRev = s.m.length - 1; s.cari = (s.n + ' ' + s.k + ' ' + s.p).toLowerCase(); });
    D.provList = [...new Set(D.sat.map(s => s.p))].sort();
  }

  // ---------- filter ----------
  function isiFilter() {
    const opsi = (sel, daftar, semua) => { sel.innerHTML = `<option value="">${semua}</option>` + daftar.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join(''); };
    opsi($('#fProv'), D.provList.map(p => [p, p]), 'Semua provinsi');
    opsi($('#fProg'), [...new Set(A2.prog)].filter(Boolean).sort().map(k => [k, k + ' · ' + nama.prog(k)]), 'Semua program');
    opsi($('#fJb'), [...new Set(A2.jb)].sort().map(k => [k, k + ' · ' + (JB[k] || 'Lainnya')]), 'Semua jenis');
    opsi($('#fSd'), [...new Set(A2.sd)].sort().map(k => [k, SDN[k] || k]), 'Semua sumber');
    const set = (id, k) => $(id).addEventListener('change', e => { ST[k] = e.target.value; if (k === 'prov' && ST.s >= 0 && D.sat[ST.s].p !== ST.prov && ST.prov) pilihSatker(-1, false); simpanAlamat(); render(); });
    set('#fProv', 'prov'); set('#fProg', 'prog'); set('#fJb', 'jb'); set('#fSd', 'sd');
    $('#chips').addEventListener('click', e => {
      const b = e.target.closest('[data-hapus]'); if (!b) return;
      const k = b.dataset.hapus;
      if (k === 's') pilihSatker(-1); else if (k === 'semua') { ST.prov = ST.prog = ST.jb = ST.sd = ''; pilihSatker(-1); } else { ST[k] = ''; simpanAlamat(); render(); }
    });
    pasangCariSatker();
  }
  function sinkronFilter() {
    $('#fProv').value = ST.prov; $('#fProg').value = ST.prog; $('#fJb').value = ST.jb; $('#fSd').value = ST.sd;
    ['#fProv', '#fProg', '#fJb', '#fSd'].forEach(id => $(id).classList.toggle('aktif', !!$(id).value));
    const S = ST.s >= 0 ? D.sat[ST.s] : null;
    $('#cariSatker').value = S ? S.n : ''; $('#pilihSatker').classList.toggle('ada', !!S);
    const c = [];
    if (S) c.push(`<button type="button" class="chip chip-satker" data-hapus="s">${esc(S.n)} <small>${esc(S.k)}</small><span>${IKON.tutup}</span></button>`);
    if (ST.prov) c.push(`<button type="button" class="chip" data-hapus="prov">${esc(ST.prov)}<span>${IKON.tutup}</span></button>`);
    if (ST.prog) c.push(`<button type="button" class="chip" data-hapus="prog">Program ${esc(ST.prog)}<span>${IKON.tutup}</span></button>`);
    if (ST.jb) c.push(`<button type="button" class="chip" data-hapus="jb">${esc(JB[ST.jb] || ST.jb)}<span>${IKON.tutup}</span></button>`);
    if (ST.sd) c.push(`<button type="button" class="chip" data-hapus="sd">${esc(SDN[ST.sd] || ST.sd)}<span>${IKON.tutup}</span></button>`);
    if (c.length > 1) c.push('<button type="button" class="tbl tbl-teks" data-hapus="semua">Atur ulang</button>');
    $('#chips').innerHTML = c.join('');
  }
  // baris agregat yang lolos filter (lewati satu kunci bila diminta)
  function lolos(i, abaikan) {
    const S = D.sat[D.A.s[i]];
    if (ST.s >= 0 && abaikan !== 's' && D.A.s[i] !== ST.s) return false;
    if (ST.prov && abaikan !== 'prov' && S.p !== ST.prov) return false;
    if (ST.prog && A2.prog[i] !== ST.prog) return false;
    if (ST.jb && A2.jb[i] !== ST.jb) return false;
    if (ST.sd && A2.sd[i] !== ST.sd) return false;
    return true;
  }
  const satLolos = S => (ST.s < 0 || S.i === ST.s) && (!ST.prov || S.p === ST.prov);
  const filterBaris = () => !!(ST.prog || ST.jb || ST.sd);

  // ---------- cari satker (combobox) ----------
  function pasangCariSatker() {
    const inp = $('#cariSatker'), ul = $('#daftarSatker'); let aktif = -1, hasil = [];
    const tulis = () => {
      const q = inp.value.trim().toLowerCase();
      const dasar = D.sat.filter(s => !ST.prov || s.p === ST.prov);
      hasil = (q ? dasar.filter(s => q.split(/\s+/).every(w => s.cari.includes(w))) : dasar).slice(0, 60);
      aktif = hasil.length ? 0 : -1;
      ul.innerHTML = hasil.length ? hasil.map((s, i) => `<li role="option" id="opsi${i}" data-i="${s.i}" aria-selected="${i === aktif}"><b>${esc(s.n)}</b><small>${esc(s.k)} · ${esc(s.p)} · ${nf0.format(s.nRev)} revisi</small></li>`).join('') : '<li class="tiada">Tidak ada satker yang cocok</li>';
      ul.hidden = false; inp.setAttribute('aria-expanded', 'true'); inp.setAttribute('aria-activedescendant', aktif >= 0 ? 'opsi0' : '');
    };
    const geser = d => { if (!hasil.length) return; aktif = (aktif + d + hasil.length) % hasil.length; $$('li', ul).forEach((li, i) => li.setAttribute('aria-selected', String(i === aktif))); ul.children[aktif]?.scrollIntoView({ block: 'nearest' }); inp.setAttribute('aria-activedescendant', 'opsi' + aktif); };
    const tutup = () => { ul.hidden = true; inp.setAttribute('aria-expanded', 'false'); };
    inp.addEventListener('focus', () => { inp.select(); tulis(); });
    inp.addEventListener('input', tulis);
    inp.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (ul.hidden) tulis(); else geser(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); geser(-1); }
      else if (e.key === 'Enter') { e.preventDefault(); if (aktif >= 0 && hasil[aktif]) { pilihSatker(hasil[aktif].i); tutup(); inp.blur(); } }
      else if (e.key === 'Escape') { tutup(); sinkronFilter(); inp.blur(); }
    });
    ul.addEventListener('pointerdown', e => { const li = e.target.closest('[data-i]'); if (!li) return; e.preventDefault(); pilihSatker(+li.dataset.i); tutup(); inp.blur(); });
    inp.addEventListener('blur', () => setTimeout(() => { tutup(); sinkronFilter(); }, 120));
  }
  function pilihSatker(i, gambar = true) {
    ST.s = i; POK.v = -1; POK.tutup.clear(); POK.buka.clear(); POK.cari = ''; JLN.dari = JLN.ke = -1; JLN.tutup.clear();
    if (i >= 0 && ST.prov && D.sat[i].p !== ST.prov) ST.prov = '';
    try { localStorage.setItem('telaah-satker', i >= 0 ? D.sat[i].k : ''); } catch (e) { /* abaikan */ }
    simpanAlamat(); if (gambar) render();
  }

  // ---------- alamat (hash + query) ----------
  function bacaAlamat() {
    const h = location.hash.slice(1); ST.hal = ['pok', 'perjalanan'].includes(h) ? h : 'ringkasan';
    const q = new URLSearchParams(location.search);
    let k = q.get('satker'); if (k === null) { try { k = localStorage.getItem('telaah-satker'); } catch (e) { k = ''; } }
    const S = k ? D.sat.find(s => s.k === k) : null; ST.s = S ? S.i : -1;
    ST.prov = q.get('prov') || ''; ST.prog = q.get('prog') || ''; ST.jb = q.get('jb') || ''; ST.sd = q.get('sd') || '';
    if (ST.prov && !D.provList.includes(ST.prov)) ST.prov = '';
  }
  function simpanAlamat() {
    const q = new URLSearchParams();
    if (ST.s >= 0) q.set('satker', D.sat[ST.s].k);
    for (const k of ['prov', 'prog', 'jb', 'sd']) if (ST[k]) q.set(k, ST[k]);
    const s = q.toString(); history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash);
  }

  // ---------- render ----------
  function render() {
    sinkronFilter();
    $$('.tab-utama a').forEach(a => { const on = a.dataset.hal === ST.hal; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    $('#saringGrid').classList.toggle('redup', ST.hal !== 'ringkasan');
    sembunyiTip();
    if (ST.hal === 'ringkasan') return halRingkasan();
    if (ST.s < 0) return halPilih();
    return halSatker();
  }

  // ================= RINGKASAN =================
  function hitung() {
    const A = D.A, n = A.s.length, o = { p0: 0, p1: 0, bl: 0, sp: 0, ak: 0, sat: new Set() };
    for (let i = 0; i < n; i++) { if (!lolos(i)) continue; o.p0 += A.p0[i]; o.p1 += A.p1[i]; o.bl += A.bl[i]; o.sp += A.sp[i]; o.ak += A.ak[i]; o.sat.add(A.s[i]); }
    o.ef = o.p1 - o.bl; o.real = ST.real === 'sp2d' ? o.sp : o.ak;
    // satker dalam cakupan (untuk grafik tingkat satker)
    o.satList = D.sat.filter(S => satLolos(S) && (!filterBaris() || o.sat.has(S.i)));
    // RPD bulanan
    o.rpd = new Array(12).fill(0);
    const R = D.R, kegK = D.kamus.keg, jbK = D.kamus.jb;
    for (let i = 0; i < R.s.length; i++) {
      const S = D.sat[R.s[i]]; if (!satLolos(S)) continue;
      const g = kegK[R.g[i]]; if (ST.prog && D.nama.kegProg[g] !== ST.prog) continue;
      if (ST.jb && jbK[R.j[i]] !== ST.jb) continue;
      const m = R.m[i]; for (let b = 0; b < 12; b++) o.rpd[b] += m[b];
    }
    return o;
  }
  function judulCakupan(o) {
    if (ST.s >= 0) return D.sat[ST.s].n;
    if (ST.prov) return `${nf0.format(o.satList.length)} satker di ${ST.prov}`;
    return `${nf0.format(o.satList.length)} satker ATR/BPN`;
  }
  function halRingkasan() {
    const o = hitung(); const S = ST.s >= 0 ? D.sat[ST.s] : null;
    const nRev = o.satList.reduce((a, s) => a + s.nRev, 0);
    const nPok = o.satList.reduce((a, s) => a + s.m.filter(m => m[0] === 'POK').length, 0);
    const d = o.p1 - o.p0; const tglReal = ST.real === 'sp2d' ? tglTeks(D.realisasi.sp2d) : tglTeks(D.realisasi.akrual);
    const sumberReal = ST.real === 'sp2d' ? 'SP2D · PANTAU' : 'akrual (komitmen + SPM) · KAWAL';
    const pk = persen(o.real, o.ef);
    const ta = D.ta || '';
    $('#hal').innerHTML = `
    <section class="pembuka" id="pembuka">
     <div aria-hidden="true" class="pembuka__latar">${ta}</div>
     <div>
      <p class="dateline">ADK MyIntress · data revisi s.d. <b>${esc(String(D.sumber.tglMonitor || '').slice(0, 10).split('-').map(Number).join(' ').replace(/^(\d+) (\d+) (\d+)$/, (m, a, b, c) => `${a} ${BLS[b - 1]} ${c}`))}</b> · TA ${ta}</p>
      <h1>${S ? esc(S.n) : `Pagu ${esc(judulCakupan(o))} kini ${rp(o.p1)}`}</h1>
      <p class="lead">${S ? `Pagu POK berlaku <b>${rp(o.p1)}</b>, ` : ''}${d === 0 ? 'Sama dengan' : d > 0 ? `Naik <b class="naik-teks">${rp(d)}</b> dari` : `Turun <b class="turun-teks">${rp(-d)}</b> dari`} DIPA awal ${rp(o.p0)} lewat <b>${nf0.format(nRev - nPok)}</b> revisi DIPA dan <b>${nf0.format(nPok)}</b> revisi POK. Blokir <b class="nilai-blokir">${rp(o.bl)}</b>.${filterBaris() ? ' <span class="catatan">Angka mengikuti filter program, jenis belanja, atau sumber dana.</span>' : ''}</p>
      ${S ? profil(S) : ''}
     </div>
     <div class="serapan" id="serapan">
      <div class="serapan__kepala"><span class="serapan__label">Realisasi terhadap pagu efektif</span>
       <div class="segmen" role="group" aria-label="Jenis realisasi"><button type="button" data-real="sp2d" aria-pressed="${ST.real === 'sp2d'}">SP2D</button><button type="button" data-real="akrual" aria-pressed="${ST.real === 'akrual'}">Akrual</button></div></div>
      <div class="serapan__angka"><b id="sPersen">${fp(pk)}</b><span>${esc(sumberReal)}<br>posisi ${esc(tglReal)}</span></div>
      <div class="pita" aria-hidden="true"><b class="r" style="flex:${Math.max(0, o.real)}"></b><b class="s" style="flex:${Math.max(0, o.ef - o.real)}"></b><b class="k" style="flex:${Math.max(0, o.bl)}"></b></div>
      <div class="serapan__rinci"><div><i class="r"></i>Realisasi<b>${rp(o.real)}</b></div><div><i class="s"></i>Sisa<b>${rp(o.ef - o.real)}</b></div><div class="blokir"><i class="k k-arsir"></i>Blokir<b>${rp(o.bl)}</b></div></div>
     </div>
    </section>
    <dl class="buku" id="buku">
     <div><dt>DIPA awal</dt><dd>${rp(o.p0)}</dd><small>versi B00</small></div>
     <div class="${d < 0 ? 'minus' : d > 0 ? 'plus' : ''}"><dt>Pagu POK berlaku</dt><dd>${rp(o.p1)}</dd><small>${d ? rpBeda(d) + ' dari awal' : 'tidak berubah'}</small></div>
     <div class="kol-blokir"><dt><i></i>Blokir</dt><dd>${rp(o.bl)}</dd><small>${fp(persen(o.bl, o.p1))} dari pagu</small></div>
     <div><dt><i class="r" style="background:var(--c-real)"></i>Realisasi SP2D</dt><dd>${rp(o.sp)}</dd><small>${fp(persen(o.sp, o.ef))} · PANTAU ${esc(tglTeks(D.realisasi.sp2d))}</small></div>
     <div><dt><i style="background:var(--k4)"></i>Akrual</dt><dd>${rp(o.ak)}</dd><small>${fp(persen(o.ak, o.ef))} · KAWAL ${esc(tglTeks(D.realisasi.akrual))}</small></div>
    </dl>

    <section class="bagian" id="bRpd">
     <div class="kepala-bagian" data-masuk><div><span class="label-kecil">Rencana penarikan</span><h2>Rencana penarikan dana dan realisasinya</h2></div>
      <p>Garis menunjukkan rencana penarikan kumulatif dari POK berlaku (POK_NILAI bulan 1–12). Titik menunjukkan posisi realisasi terakhir. Kolom tipis menunjukkan rencana tiap bulan.</p></div>
     <div class="dua-kolom">
      <div class="lembar" data-masuk><div class="lembar-kepala"><h3>Rencana penarikan kumulatif</h3><span class="catatan kanan">${ST.sd ? 'Filter sumber dana tidak berlaku pada rencana penarikan' : ''}</span></div>
       <div class="legenda"><span><i style="background:var(--c-rpd)"></i>Rencana kumulatif</span><span><i class="kotak" style="background:var(--c-rpd);opacity:.35"></i>Rencana per bulan</span><span><i class="titik" style="background:var(--c-real)"></i>Realisasi SP2D</span><span><i class="titik" style="background:var(--k4)"></i>Akrual</span></div>
       <div class="grafik" id="gRpd"></div></div>
      <div class="lembar" data-masuk><div class="lembar-kepala"><h3>Komposisi jenis belanja</h3></div><div id="komposisi"></div></div>
     </div>
    </section>

    <section class="bagian" id="bWaktu">
     <div class="kepala-bagian" data-masuk><div><span class="label-kecil">Revisi</span><h2>${S ? 'Tangga pagu dari versi ke versi' : 'Pagu dari waktu ke waktu'}</h2></div>
      <p>${S ? 'Setiap kolom satu versi POK, diwarnai menurut jenis revisinya. Arsiran merah di puncak kolom adalah blokir.' : 'Garis menunjukkan jumlah pagu satker pada akhir setiap bulan, mengikuti tanggal revisi. Kolom di bawahnya menghitung revisi yang terbit tiap bulan.'}</p></div>
     <div class="lembar" data-masuk>
      <div class="legenda">${(S ? ['AWAL', ...URUT_JENIS] : URUT_JENIS).map(j => `<span><i class="kotak" style="background:var(--${JENIS[j][1]})"></i>${JENIS[j][0]}</span>`).join('')}${S ? '<span><i class="kotak k-arsir"></i>Blokir</span>' : ''}</div>
      ${S ? '<div class="grafik" id="gTangga"></div>' : '<div class="grafik" id="gWaktu"></div><div class="grafik" id="gKalender"></div>'}
      ${filterBaris() ? '<p class="catatan">Grafik ini memakai pagu satker utuh; filter program, jenis belanja, dan sumber dana tidak berlaku di sini.</p>' : ''}
      ${S ? `<p class="aksi-bawah"><a class="tbl" href="#perjalanan">Buka perjalanan pagu per baris POK ${IKON.panah}</a></p>` : ''}
     </div>
    </section>

    <section class="bagian" id="bGeser">
     <div class="kepala-bagian" data-masuk><div><span class="label-kecil">Pergeseran</span><h2>Ke mana anggaran bergeser sejak DIPA awal</h2></div>
      <div class="kanan"><div class="segmen" role="group" aria-label="Kelompokkan pergeseran">${[['akun', 'Akun'], ['keg', 'Kegiatan'], ['ro', 'RO'], ...(S ? [] : [['satker', 'Satker']])].map(([k, l]) => `<button type="button" data-geser="${k}" aria-pressed="${ST.geser === k}">${l}</button>`).join('')}</div></div></div>
     <div class="lembar" data-masuk><div class="legenda"><span><i class="kotak" style="background:var(--c-rpd)"></i>Bertambah</span><span><i class="kotak" style="background:var(--bata)"></i>Berkurang</span></div><div class="grafik" id="gGeser"></div></div>
    </section>

    ${S ? '' : `<section class="bagian" id="bPeringkat">
     <div class="kepala-bagian" data-masuk><div><span class="label-kecil">Daftar</span><h2>Bandingkan ${ST.per === 'satker' ? 'satker' : 'provinsi'}</h2></div>
      <div class="kanan"><div class="segmen" role="group" aria-label="Tampilkan per">${ST.prov ? '' : `<button type="button" data-per="prov" aria-pressed="${ST.per === 'prov'}">Provinsi</button>`}<button type="button" data-per="satker" aria-pressed="${ST.per === 'satker' || ST.prov !== ''}">Satker</button></div></div></div>
     <div data-masuk><div class="alat-tabel"><div class="cari">${IKON.cari}<label class="sr" for="cariPer">Cari</label><input id="cariPer" type="search" placeholder="Cari nama atau kode" value="${esc(ST.cari)}" autocomplete="off"></div><span class="catatan" id="jumlahPer"></span>
      <button type="button" class="tbl" id="bUnduhPer" style="margin-left:auto">${IKON.unduh}Unduh CSV</button></div>
      <div class="bungkus-tabel"><table class="data" id="tPer"></table></div>
      <div class="kaki-tabel"><span>Klik baris satker untuk membuka rincian satker itu.</span><button type="button" class="tbl" id="bLagiPer" hidden>Tampilkan lebih banyak</button></div></div>
    </section>`}`;

    grafikRpd($('#gRpd'), o);
    komposisi($('#komposisi'));
    if (S) grafikTangga($('#gTangga'), S); else { grafikWaktu($('#gWaktu'), o.satList); grafikKalender($('#gKalender'), o.satList); }
    grafikGeser($('#gGeser'));
    if (!S) tabelPeringkat();
    $$('[data-real]').forEach(b => b.addEventListener('click', () => { ST.real = b.dataset.real; halRingkasan(); }));
    $$('[data-geser]').forEach(b => b.addEventListener('click', () => { ST.geser = b.dataset.geser; $$('[data-geser]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); grafikGeser($('#gGeser')); }));
    $$('[data-per]').forEach(b => b.addEventListener('click', () => { ST.per = b.dataset.per; ST.batas = 20; halRingkasan(); $('#bPeringkat').scrollIntoView({ block: 'start' }); }));
    G.pembuka($('#pembuka')); G.angka($('#sPersen'), pk, fp); G.masuk($('#hal'));
  }

  function profil(S) {
    const akhir = S.m.length - 1; const [j, ke, tg] = S.m[akhir];
    return `<div class="profil-mini"><span class="cap">${esc(S.v[akhir])}</span><span>${esc(S.k)} · ${esc(S.p)}${S.j ? ' · ' + esc(S.j) : ''}</span><span>${nf0.format(S.v.length)} versi · terakhir ${esc(verLabel(S, akhir))}${tg ? ', ' + esc(tglId(tg)) : ''}</span>${S.x ? '<span class="cap">revisi dalam proses</span>' : ''}
     <span class="tautan-profil"><a class="tbl" href="#pok">Rincian POK</a><a class="tbl" href="#perjalanan">Perjalanan pagu</a></span></div>`;
  }

  // ---------- grafik: kanvas SVG responsif ----------
  function kanvas(el, tinggi, gambar) {
    if (!el) return;
    const jalan = () => { const W = Math.max(280, el.clientWidth || 600); const H = typeof tinggi === 'function' ? tinggi(W) : tinggi; el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img">${gambar(W, H)}</svg>`; pasangTip(el); return el.querySelector('svg'); };
    const svg = jalan(); G.grafik(svg);
    if (!el._ro) { let w = el.clientWidth; el._ro = new ResizeObserver(() => { if (Math.abs(el.clientWidth - w) > 4) { w = el.clientWidth; el._gambar(); } }); el._ro.observe(el); }
    el._gambar = jalan;
  }
  function pasangTip(el) {
    $$('[data-tip]', el).forEach(t => {
      const tampil = e => { const r = e.clientX !== undefined && e.clientX ? e : (() => { const b = t.getBoundingClientRect(); return { clientX: b.left + b.width / 2, clientY: b.top }; })(); tampilTip(t.dataset.tip, r.clientX, r.clientY); t.classList.add('on'); };
      t.addEventListener('pointermove', tampil); t.addEventListener('focus', tampil);
      t.addEventListener('pointerleave', () => { sembunyiTip(); t.classList.remove('on'); }); t.addEventListener('blur', () => { sembunyiTip(); t.classList.remove('on'); });
    });
  }
  function skala(maks, n = 4) { const kasar = maks / n; const p = 10 ** Math.floor(Math.log10(kasar || 1)); const l = [1, 2, 2.5, 5, 10].find(x => x * p >= kasar) * p; return { langkah: l, atas: Math.max(l, Math.ceil(maks / l) * l) }; }
  const sumbuY = (W, pl, pr, Y, sk) => { let s = '<g class="grid">'; for (let v = 0; v <= sk.atas + 1e-6; v += sk.langkah) s += `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" class="${v === 0 ? 'dasar' : ''}"/><text x="${pl - 8}" y="${Y(v) + 4}" text-anchor="end">${ringkas(v)}</text>`; return s + '</g>'; };

  function grafikRpd(el, o) {
    const kum = []; o.rpd.reduce((a, x, i) => (kum[i] = a + x), 0);
    const total = kum[11] || 0;
    const bTgl = s => { const m = String(s || '').match(/(\d{4})-(\d{2})/) || []; if (m[2]) return +m[2] - 1; const t = tglTeks(s).split(' '); return BLS.indexOf(t[1]); };
    const bSp = bTgl(D.realisasi.sp2d), bAk = bTgl(D.realisasi.akrual);
    kanvas(el, W => (W < 560 ? 260 : 320), (W, H) => {
      const pl = 64, pr = 16, pt = 16, pb = 28, maks = Math.max(total, o.sp, o.ak, 1) * 1.04, sk = skala(maks);
      const X = i => pl + (i + .5) * (W - pl - pr) / 12, Y = v => pt + (H - pt - pb) * (1 - v / sk.atas), bw = (W - pl - pr) / 12;
      let s = sumbuY(W, pl, pr, Y, sk);
      s += BLS.map((m, i) => `<text x="${X(i)}" y="${H - 8}" text-anchor="middle">${W < 560 ? m[0] : m}</text>`).join('');
      s += o.rpd.map((v, i) => `<rect class="g-rpd-kolom anim-kolom" x="${X(i) - bw * .28}" y="${Y(v)}" width="${bw * .56}" height="${Math.max(0, Y(0) - Y(v))}" rx="3" opacity=".3"/>`).join('');
      s += `<path class="g-rpd-area anim-pudar" d="M${X(0)},${Y(0)} ${kum.map((v, i) => `L${X(i)},${Y(v)}`).join(' ')} L${X(11)},${Y(0)}Z"/>`;
      s += `<path class="g-rpd-garis anim-garis" d="${kum.map((v, i) => (i ? 'L' : 'M') + X(i) + ',' + Y(v)).join(' ')}"/>`;
      const titik = (b, v, kelas, label) => b >= 0 && v ? `<line class="g-real-garis anim-pudar" x1="${pl}" x2="${X(b)}" y1="${Y(v)}" y2="${Y(v)}" style="stroke:var(--${kelas})"/><circle class="anim-titik" cx="${X(b)}" cy="${Y(v)}" r="7" style="fill:var(--${kelas});stroke:var(--lembar);stroke-width:3"/><text class="lbl-kuat lbl-halo anim-pudar" x="${pl + 12}" y="${pt + (label === 'a' ? 36 : 14)}"><tspan style="fill:var(--${kelas})">●</tspan> ${label === 'a' ? 'Akrual' : 'SP2D'} ${rp(v)} · ${fp(persen(v, kum[b] || total))}${W < 560 ? '' : ' dari rencana s.d. ' + BLS[b]}</text>` : '';
      // label ditumpuk di pojok kiri atas (area kosong kurva kumulatif) agar tak bertabrakan di titik Desember
      s += titik(bSp, o.sp, 'c-real', 's') + titik(bAk, o.ak, 'k4', 'a');
      s += o.rpd.map((v, i) => `<rect class="g-hit" x="${X(i) - bw / 2}" y="${pt}" width="${bw}" height="${H - pt - pb}" tabindex="0" data-tip="${esc(`<b>${BLS[i]} ${D.ta || ''}</b>` + brTip('', 'Rencana bulan ini', rp(v)) + brTip('c-rpd', 'Rencana kumulatif', rp(kum[i])) + brTip('', 'Terhadap pagu', fp(persen(kum[i], total))))}"/>`).join('');
      return s;
    });
  }

  function komposisi(el) {
    const A = D.A, m = new Map();
    for (let i = 0; i < A.s.length; i++) { if (!lolos(i)) continue; const k = A2.jb[i]; const x = m.get(k) || { k, p: 0, bl: 0, sp: 0, ak: 0 }; x.p += A.p1[i]; x.bl += A.bl[i]; x.sp += A.sp[i]; x.ak += A.ak[i]; m.set(k, x); }
    const arr = [...m.values()].filter(x => x.p > 0).sort((a, b) => a.k.localeCompare(b.k));
    const tot = arr.reduce((a, x) => a + x.p, 0); const warna = { 51: 'k1', 52: 'k2', 53: 'k3' };
    el.innerHTML = `<div class="komp-pita">${arr.map(x => `<b class="${warna[x.k] || 'k0'}" style="flex:${x.p}" title="${esc(JB[x.k] || x.k)}"></b>`).join('')}</div>
     <ul class="komp-daftar">${arr.map(x => { const r = ST.real === 'sp2d' ? x.sp : x.ak; const p = persen(r, x.p - x.bl); return `<li class="komp-baris2"><i class="${warna[x.k] || 'k0'}"></i><span class="nm">${esc(JB[x.k] || 'Jenis ' + x.k)}</span><span class="nl">${rp(x.p)}</span>
      <span class="ket">${fp(persen(x.p, tot))} dari pagu · realisasi ${fp(p)}${x.bl ? ` · <span class="nilai-blokir">blokir ${rp(x.bl)}</span>` : ''}</span><span class="mini"><b style="width:${Math.min(100, p)}%"></b></span></li>`; }).join('')}</ul>`;
    if (G.boleh()) gsap.from(el.querySelectorAll('.komp-pita b'), { scaleX: 0, transformOrigin: 'left', duration: .8, stagger: .1, ease: 'power2.inOut' });
  }

  // pagu tiap satker pada akhir bulan (mengikuti tanggal versi)
  function seriBulanan(list) {
    const ta = D.ta || 2026; const akhir = BLS.map((_, b) => new Date(Date.UTC(ta, b + 1, 0)).toISOString().slice(0, 10));
    const p = new Array(13).fill(0), bl = new Array(13).fill(0);
    for (const S of list) {
      p[0] += S.t[0][0]; bl[0] += S.t[0][1];
      for (let b = 0; b < 12; b++) {
        let j = 0; for (let i = 0; i < S.m.length; i++) { const t = S.m[i][2]; if (!t || t <= akhir[b]) j = i; }
        p[b + 1] += S.t[j][0]; bl[b + 1] += S.t[j][1];
      }
    }
    return { p, bl };
  }
  function grafikWaktu(el, list) {
    const { p, bl } = seriBulanan(list); const lbl = ['Awal', ...BLS];
    kanvas(el, W => (W < 560 ? 220 : 260), (W, H) => {
      const pl = 64, pr = 16, pt = 24, pb = 28; const mn = Math.min(...p) * .96, mx = Math.max(...p) * 1.02;
      const X = i => pl + (i + .5) * (W - pl - pr) / 13, Y = v => pt + (H - pt - pb) * (1 - (v - mn) / (mx - mn || 1));
      let s = '<g class="grid">'; for (let t = 0; t <= 3; t++) { const v = mn + (mx - mn) * t / 3; s += `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${pl - 8}" y="${Y(v) + 4}" text-anchor="end">${ringkas(v)}</text>`; } s += '</g>';
      s += lbl.map((m, i) => `<text x="${X(i)}" y="${H - 8}" text-anchor="middle">${W < 560 && i ? m[0] : m}</text>`).join('');
      const d = p.map((v, i) => (i ? `H${X(i)}V${Y(v)}` : `M${X(0)},${Y(v)}`)).join('') + `H${W - pr}`;
      // sumbu y tidak dari nol: tanpa isian area (isian ke dasar menyiratkan nol) dan diberi keterangan
      s += `<path class="g-waktu-garis anim-garis" d="${d}"/><text class="lbl-redup" x="${W - pr}" y="${pt - 10}" text-anchor="end">Sumbu tidak dimulai dari nol</text>`;
      s += p.map((v, i) => `<circle class="g-waktu-titik anim-titik" cx="${X(i)}" cy="${Y(v)}" r="3.5"/>`).join('');
      const ujung = (i, a) => `<text class="lbl-kuat anim-pudar" x="${X(i) + (a === 'end' ? -6 : 6)}" y="${Y(p[i]) - 10}" text-anchor="${a}">${rp(p[i])}</text>`;
      s += ujung(0, 'start') + ujung(12, 'end');
      const iMax = p.indexOf(Math.max(...p)); if (iMax > 0 && iMax < 12) s += ujung(iMax, 'middle');
      s += p.map((v, i) => `<rect class="g-hit" x="${X(i) - (W - pl - pr) / 26}" y="${pt}" width="${(W - pl - pr) / 13}" height="${H - pt - pb}" tabindex="0" data-tip="${esc(`<b>${i ? 'Akhir ' + BLS[i - 1] : 'DIPA awal'}</b>` + brTip('k1', 'Pagu', rp(v)) + brTip('merah', 'Blokir', rp(bl[i])) + (i ? brTip('', 'Perubahan bulan ini', rpBeda(v - p[i - 1])) : ''))}"/>`).join('');
      return s;
    });
  }
  function grafikKalender(el, list) {
    const ta = String(D.ta || 2026); const per = BLS.map(() => ({ DJA: 0, KWL: 0, AUTO: 0, POK: 0 })); let luar = 0;
    for (const S of list) for (const [j, , t] of S.m) { if (j === 'AWAL') continue; if (!t || t.slice(0, 4) !== ta) { luar++; continue; } const b = +t.slice(5, 7) - 1; per[b][URUT_JENIS.includes(j) ? j : 'DJA']++; }
    kanvas(el, W => (W < 560 ? 170 : 190), (W, H) => {
      const pl = 64, pr = 16, pt = 18, pb = 26; const tot = per.map(x => URUT_JENIS.reduce((a, j) => a + x[j], 0)); const sk = skala(Math.max(...tot, 1), 3);
      const X = i => pl + (i + 1.5) * (W - pl - pr) / 13, Y = v => pt + (H - pt - pb) * (1 - v / sk.atas), bw = (W - pl - pr) / 13 * .56;
      let s = '<g class="grid">'; for (let v = 0; v <= sk.atas; v += sk.langkah) s += `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" class="${v ? '' : 'dasar'}"/><text x="${pl - 8}" y="${Y(v) + 4}" text-anchor="end">${nf0.format(v)}</text>`; s += '</g>';
      s += `<text x="${pl}" y="10" class="judul-sumbu">Jumlah revisi terbit per bulan</text>`;
      per.forEach((x, i) => {
        let y0 = 0; s += `<g class="anim-kolom">`;
        for (const j of URUT_JENIS) { if (!x[j]) continue; const y1 = y0 + x[j]; s += `<rect x="${X(i) - bw / 2}" y="${Y(y1) + 1}" width="${bw}" height="${Math.max(0, Y(y0) - Y(y1) - 2)}" rx="2" style="fill:var(--${JENIS[j][1]})"/>`; y0 = y1; }
        s += '</g>';
        s += `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${W < 560 ? BLS[i][0] : BLS[i]}</text>`;
        s += `<rect class="g-hit" x="${X(i) - (W - pl - pr) / 26}" y="${pt}" width="${(W - pl - pr) / 13}" height="${H - pt - pb}" tabindex="0" data-tip="${esc(`<b>${BLS[i]} ${ta}: ${nf0.format(tot[i])} revisi</b>` + URUT_JENIS.map(j => brTip(JENIS[j][1], JENIS[j][0], nf0.format(x[j]))).join(''))}"/>`;
      });
      return s;
    });
    if (luar) el.insertAdjacentHTML('beforeend', `<p class="catatan">${nf0.format(luar)} revisi bertanggal di luar ${ta} (mis. revisi Desember tahun sebelumnya) tidak masuk kalender.</p>`);
  }
  function grafikTangga(el, S, opsi = {}) {
    const n = S.v.length; const ef = S.t.map(x => x[0] - x[1]);
    kanvas(el, W => (W < 560 ? 260 : 320), (W, H) => {
      const pl = 64, pr = 16, pt = 20, pb = 44; const sk = skala(Math.max(...S.t.map(x => x[0])) * 1.04);
      const bw = (W - pl - pr) / n; const X = i => pl + i * bw, Y = v => pt + (H - pt - pb) * (1 - v / sk.atas);
      let s = sumbuY(W, pl, pr, Y, sk);
      const tampilKode = Math.max(1, Math.ceil(n / Math.floor((W - pl) / 38)));
      s += `<path class="g-tangga-garis anim-garis" d="${S.t.map((x, i) => `${i ? 'L' : 'M'}${X(i) + bw * .12},${Y(x[0])}H${X(i) + bw * .88}`).join('')}"/>`;
      S.v.forEach((c, i) => {
        const [j] = S.m[i]; const w = bw * .76, x = X(i) + bw * .12; const d = i ? S.t[i][0] - S.t[i - 1][0] : 0;
        const pilih = opsi.sorot && opsi.sorot.includes(i);
        s += `<g class="anim-kolom${pilih ? ' sorot' : ''}"><rect x="${x}" y="${Y(ef[i])}" width="${w}" height="${Math.max(0, Y(0) - Y(ef[i]))}" rx="3" style="fill:var(--${JENIS[j]?.[1] || 'k0'})"/>${S.t[i][1] ? `<rect x="${x}" y="${Y(S.t[i][0])}" width="${w}" height="${Math.max(0, Y(ef[i]) - Y(S.t[i][0]))}" class="k-arsir-svg"/>` : ''}</g>`;
        if ((i % tampilKode === 0 && (n - 1 - i >= tampilKode * .6 || i === 0)) || i === n - 1) s += `<text x="${x + w / 2}" y="${H - 26}" text-anchor="middle" class="${pilih ? 'lbl-kuat' : ''}">${esc(c)}</text>${S.m[i][2] && (W > 700 || i === n - 1 || i === 0) ? `<text x="${x + w / 2}" y="${H - 10}" text-anchor="middle" class="kecil">${esc(tglId(S.m[i][2]).replace(/ \d{4}$/, ''))}</text>` : ''}`;
        s += `<rect class="g-hit" x="${X(i)}" y="${pt}" width="${bw}" height="${H - pt - pb}" tabindex="0" data-v="${i}" data-tip="${esc(`<b>${esc(c)} · ${esc(verLabel(S, i))}</b>${S.m[i][2] ? `<div class="catatan-tip">${esc(tglId(S.m[i][2]))}</div>` : ''}` + brTip(JENIS[j]?.[1], 'Pagu', rp(S.t[i][0])) + brTip('merah', 'Blokir', rp(S.t[i][1])) + brTip('', 'Pagu efektif', rp(ef[i])) + (i ? brTip('', 'Perubahan pagu', rpBeda(d)) : ''))}"/>`;
      });
      const a = S.t[0][0], z = S.t[n - 1][0];
      s += `<text class="lbl-kuat anim-pudar" x="${X(n - 1) + bw * .88}" y="${Y(z) - 8}" text-anchor="end">${rp(z)} (${rpBeda(z - a)})</text>`;
      return s;
    });
  }
  function grafikGeser(el) {
    const A = D.A, m = new Map(), kunci = { akun: i => A2.akun[i], keg: i => A2.keg[i], ro: i => A2.roK[i], satker: i => A.s[i] }[ST.geser];
    for (let i = 0; i < A.s.length; i++) { if (!lolos(i)) continue; const k = kunci(i); m.set(k, (m.get(k) || 0) + A.p1[i] - A.p0[i]); }
    const lbl = k => ST.geser === 'akun' ? k + ' · ' + nama.akun(k) : ST.geser === 'keg' ? k + ' · ' + nama.keg(k) : ST.geser === 'ro' ? k + ' · ' + nama.ro(k) : D.sat[k].n;
    const arr = [...m].filter(([, v]) => Math.round(v) !== 0);
    const naik = arr.filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 8), turun = arr.filter(x => x[1] < 0).sort((a, b) => a[1] - b[1]).slice(0, 8);
    const baris = [...naik, ...turun];
    if (!baris.length) { el.innerHTML = '<p class="catatan kosong-kecil">Tidak ada pergeseran sejak DIPA awal untuk pilihan ini.</p>'; return; }
    const mx = Math.max(...baris.map(x => Math.abs(x[1])));
    kanvas(el, W => baris.length * (W < 560 ? 52 : 34) + 24 + (naik.length && turun.length ? 16 : 0), (W, H) => {
      const hp = W < 560; const lebarLbl = hp ? 0 : Math.min(360, W * .38); const tengah = hp ? W / 2 : lebarLbl + (W - lebarLbl) / 2; const sisi = (hp ? W / 2 : (W - lebarLbl) / 2) - 70;
      const tinggi = hp ? 52 : 34; let y = 8; let s = `<line x1="${tengah}" x2="${tengah}" y1="0" y2="${H}" class="sumbu-nol"/>`;
      baris.forEach(([k, v], i) => {
        if (i === naik.length && naik.length) y += 16;
        const w = Math.max(2, Math.abs(v) / mx * sisi), atasY = y + (hp ? 22 : 6);
        const teks = lbl(k); const pendek = teks.length > (hp ? 44 : 52) ? teks.slice(0, hp ? 42 : 50) + '…' : teks;
        s += `<text x="${hp ? 4 : 0}" y="${hp ? y + 14 : y + 21}" class="lbl-geser">${esc(pendek)}</text>`;
        s += `<rect class="anim-batang" data-asal="${v > 0 ? '0% 50%' : '100% 50%'}" x="${v > 0 ? tengah : tengah - w}" y="${atasY}" width="${w}" height="20" rx="3" style="fill:var(--${v > 0 ? 'c-rpd' : 'bata'})"/>`;
        s += `<text x="${v > 0 ? tengah + w + 6 : tengah - w - 6}" y="${atasY + 15}" text-anchor="${v > 0 ? 'start' : 'end'}" class="lbl-nilai">${rpBeda(v)}</text>`;
        s += `<rect class="g-hit" x="0" y="${y}" width="${W}" height="${tinggi}" tabindex="0" data-tip="${esc(`<b>${esc(teks)}</b>` + brTip(v > 0 ? 'c-rpd' : 'bata', 'Perubahan sejak DIPA awal', rpBeda(v)))}"/>`;
        y += tinggi;
      });
      return s;
    });
  }

  // ---------- tabel peringkat ----------
  function dataPeringkat() {
    const A = D.A, m = new Map(), perProv = ST.per === 'prov' && !ST.prov;
    for (let i = 0; i < A.s.length; i++) {
      if (!lolos(i)) continue; const S = D.sat[A.s[i]]; const k = perProv ? S.p : S.i;
      let x = m.get(k); if (!x) m.set(k, x = { k, nm: perProv ? S.p : S.n, kode: perProv ? '' : S.k, ket: perProv ? '' : S.p, p0: 0, p1: 0, bl: 0, sp: 0, ak: 0, rev: 0, sat: new Set() });
      x.p0 += A.p0[i]; x.p1 += A.p1[i]; x.bl += A.bl[i]; x.sp += A.sp[i]; x.ak += A.ak[i]; x.sat.add(S.i);
    }
    const out = [...m.values()];
    out.forEach(x => { x.rev = [...x.sat].reduce((a, i) => a + D.sat[i].nRev, 0); x.d = x.p1 - x.p0; x.ef = x.p1 - x.bl; x.re = ST.real === 'sp2d' ? x.sp : x.ak; x.pr = persen(x.re, x.ef); x.n = x.sat.size; });
    return { out, perProv };
  }
  function tabelPeringkat() {
    const { out, perProv } = dataPeringkat(); const q = ST.cari.trim().toLowerCase();
    let rows = q ? out.filter(x => (x.nm + ' ' + x.kode + ' ' + x.ket).toLowerCase().includes(q)) : out;
    const { kol, arah } = ST.urut; rows.sort((a, b) => kol === 'nm' ? arah * a.nm.localeCompare(b.nm) : arah * ((a[kol] ?? 0) - (b[kol] ?? 0)));
    const kolom = [['nm', perProv ? 'Provinsi' : 'Satker'], ['p1', 'Pagu kini'], ['d', 'Sejak awal'], ['rev', 'Revisi'], ['bl', 'Blokir'], ['pr', 'Realisasi ' + (ST.real === 'sp2d' ? 'SP2D' : 'akrual')]];
    const t = $('#tPer');
    t.innerHTML = `<thead><tr>${kolom.map(([k, l], i) => `<th scope="col" aria-sort="${kol === k ? (arah > 0 ? 'ascending' : 'descending') : 'none'}" class="${i >= 3 && i < 5 ? 'sembunyi-hp' : ''}"><button type="button" data-urut="${k}">${l}</button></th>`).join('')}</tr></thead>
    <tbody>${rows.slice(0, ST.batas).map(x => `<tr tabindex="0" data-k="${esc(x.k)}"><td><span class="nm-utama">${esc(x.nm)}</span><span class="nm-kode">${perProv ? nf0.format(x.n) + ' satker' : esc(x.kode + ' · ' + x.ket)}</span></td>
      <td>${rp(x.p1)}</td><td class="${x.d < 0 ? 'turun-teks' : x.d > 0 ? 'naik-teks' : ''}">${x.d ? rpBeda(x.d) : '—'}</td><td class="sembunyi-hp">${nf0.format(x.rev)}</td><td class="sembunyi-hp ${x.bl ? 'td-blokir' : ''}">${x.bl ? rp(x.bl) : '—'}</td>
      <td><span class="persen-sel">${fp(x.pr)}<span class="mini"><b style="transform:scaleX(${Math.min(1, x.pr / 100)})"></b></span></span></td></tr>`).join('') || '<tr><td colspan="6" class="kosong-sel">Tidak ada yang cocok</td></tr>'}</tbody>`;
    $('#jumlahPer').textContent = `${nf0.format(rows.length)} ${perProv ? 'provinsi' : 'satker'}`;
    const lagi = $('#bLagiPer'); lagi.hidden = rows.length <= ST.batas; lagi.textContent = `Tampilkan ${nf0.format(Math.min(40, rows.length - ST.batas))} lagi`;
    lagi.onclick = () => { ST.batas += 40; tabelPeringkat(); };
    $$('[data-urut]', t).forEach(b => b.onclick = () => { const k = b.dataset.urut; ST.urut = { kol: k, arah: ST.urut.kol === k ? -ST.urut.arah : (k === 'nm' ? 1 : -1) }; tabelPeringkat(); });
    const pilih = tr => { if (perProv) { ST.prov = tr.dataset.k; ST.per = 'satker'; simpanAlamat(); render(); } else pilihSatker(+tr.dataset.k); window.scrollTo({ top: 0, behavior: G.boleh() ? 'smooth' : 'auto' }); };
    $$('tbody tr[data-k]', t).forEach(tr => { tr.onclick = () => pilih(tr); tr.onkeydown = e => { if (e.key === 'Enter') pilih(tr); }; });
    const ci = $('#cariPer'); ci.oninput = () => { ST.cari = ci.value; ST.batas = 20; tabelPeringkat(); };
    $('#bUnduhPer').onclick = () => unduhCsv(`telaah-${perProv ? 'provinsi' : 'satker'}.csv`, [kolom.map(k => k[1]).concat(['Kode', 'DIPA awal', 'Pagu efektif', 'Realisasi'])].concat(rows.map(x => [x.nm, x.p1, x.d, x.rev, x.bl, x.pr.toFixed(2), x.kode, x.p0, x.ef, x.re])));
  }

  // ================= HALAMAN SATKER (POK & PERJALANAN) =================
  function halPilih() {
    const daftar = D.sat.filter(s => !ST.prov || s.p === ST.prov);
    $('#hal').innerHTML = `<section class="pilih-dulu"><span class="label-kecil">${ST.hal === 'pok' ? 'Rincian POK' : 'Perjalanan pagu'}</span><h1>Pilih satu satker dulu</h1>
     <p class="lead">Halaman ini menampilkan POK satu satker sampai level item, di setiap versi revisinya. Ketik nama satker di kotak pencarian di atas, atau pilih dari daftar ini.</p>
     <div class="kisi-satker">${daftar.slice(0, 600).map(s => `<button type="button" data-i="${s.i}"><b>${esc(s.n)}</b><small>${esc(s.k)} · ${esc(s.p)} · ${nf0.format(s.v.length)} versi</small></button>`).join('')}</div></section>`;
    $('.kisi-satker').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) pilihSatker(+b.dataset.i); });
    $('#cariSatker').focus({ preventScroll: true });
  }

  async function halSatker() {
    const S = D.sat[ST.s]; const hal = ST.hal;
    $('#hal').innerHTML = `<div class="memuat"><span></span>Memuat POK ${esc(S.n)}…</div>`;
    let X;
    try { X = await siapkanSatker(S); } catch (e) { $('#hal').innerHTML = `<section class="kosong"><h2>Rincian satker belum dapat dimuat</h2><p>${esc(e.message)}</p></section>`; return; }
    if (ST.hal !== hal || D.sat[ST.s] !== S) return; // pengguna sudah berpindah
    if (hal === 'pok') halPok(S, X); else halJalan(S, X);
  }
  async function siapkanSatker(S) {
    if (S._X) return S._X;
    const P = await muatProv(S.f); const R = P[S.k]; if (!R) throw new Error('Satker ' + S.k + ' tidak ada di berkas provinsi ' + S.p + '.');
    const nv = S.v.length;
    const un = rl => { const o = new Float64Array(nv); for (let j = 0; j < rl.length; j += 2) { const st = rl[j], en = j + 2 < rl.length ? rl[j + 2] : nv; for (let v = st; v < en; v++) o[v] = rl[j + 1]; } return o; };
    const items = R.I.map(r => ({ st: R.S[r[0]], akun: r[1], cons: r[2], u: r[3], sd: r[4], p: un(r[5]), b: un(r[6]), vol: r[7], sat: r[8], hs: r[9], rv: r[10], h1: r[11], h2: r[12] }));
    // realisasi per RO (agregat)
    const real = new Map(); const A = D.A;
    for (let i = 0; i < A.s.length; i++) { if (A.s[i] !== S.i) continue; const k = A2.roK[i]; const x = real.get(k) || { sp: 0, ak: 0 }; x.sp += A.sp[i]; x.ak += A.ak[i]; real.set(k, x); }
    S._X = { items, RV: R.RV || {}, K: R.K || {}, real, nv };
    return S._X;
  }
  // pohon POK: Satker > Program > Kegiatan > KRO > RO > Komponen > Sub komponen > Akun > (> header) > Item
  const LV = ['Satker', 'Program', 'Kegiatan', 'KRO', 'RO', 'Komponen', 'Sub komponen', 'Akun', 'Header', 'Header', 'Item'];
  function bangunPohon(S, X, saring) {
    const nv = X.nv; const mk = (id, lv, kode, nm, it) => ({ id, lv, kode, nm, it, ch: new Map(), p: new Float64Array(nv), b: new Float64Array(nv) });
    const root = mk('r', 0, S.k, S.n);
    for (const it of X.items) {
      if (saring && !saring(it)) continue;
      const [prog, keg, kro, ro, kp, sk, sub] = it.st; const roK = keg + '.' + kro + '.' + ro;
      const jalur = [[prog, 1, prog, () => nama.prog(prog)], [keg, 2, keg, () => nama.keg(keg)], [kro, 3, kro, () => nama.kro(keg + '.' + kro)], [ro, 4, roK, () => nama.ro(roK)],
        [kp, 5, kp, () => X.K[roK + '.' + kp] || 'Komponen ' + kp], [sk, 6, sk, () => sub || 'Sub komponen ' + sk], [it.akun, 7, it.akun, () => nama.akun(it.akun)]];
      if (it.h1) jalur.push(['>' + it.h1, 8, '>', () => it.h1]);
      if (it.h2) jalur.push(['>>' + it.h2, 9, '>>', () => it.h2]);
      jalur.push(['i' + it.cons, 10, '', () => it.u]);
      let n = root; let id = 'r';
      const tambah = x => { for (let v = 0; v < nv; v++) { x.p[v] += it.p[v]; x.b[v] += it.b[v]; } };
      tambah(root);
      for (const [k, lv, kode, nm] of jalur) { id += '/' + k; let c = n.ch.get(k); if (!c) { c = mk(id, lv, kode, nm(), lv === 10 ? it : null); if (lv === 4) c.roK = roK; n.ch.set(k, c); } tambah(c); n = c; }
    }
    // realisasi sampai level RO
    const isiReal = n => { if (n.lv === 4) { const r = X.real.get(n.roK) || { sp: 0, ak: 0 }; n.sp = r.sp; n.ak = r.ak; return; } if (n.lv > 4) return; n.sp = 0; n.ak = 0; for (const c of n.ch.values()) { isiReal(c); n.sp += c.sp || 0; n.ak += c.ak || 0; } };
    isiReal(root);
    if (X.real.size) { let sp = 0, ak = 0; for (const r of X.real.values()) { sp += r.sp; ak += r.ak; } root.sp = sp; root.ak = ak; }
    return root;
  }
  function ratakan(root, dalam, tutup, buka, saringNode) {
    const out = [];
    const jalan = (n, d) => {
      if (saringNode && !saringNode(n)) return;
      out.push([n, d]);
      const anak = [...n.ch.values()].filter(c => c.lv <= dalam || buka.has(n.id));
      const terbuka = n.lv === 0 || (!tutup.has(n.id) && (n.lv < dalam || buka.has(n.id)));
      n._punyaAnak = n.ch.size > 0; n._terbuka = terbuka && n.ch.size > 0;
      if (!terbuka) return;
      for (const c of (n.lv < dalam ? anak : n.ch.values())) jalan(c, d + 1);
    };
    jalan(root, 0); return out;
  }
  const kelasRef = n => n.lv === 8 || n.lv === 9 ? 'lvh' : 'lv' + n.lv;

  function kepalaSatker(S, judul, ket) {
    return `<section class="kepala-satker" id="kepalaSatker"><div><span class="label-kecil">${esc(judul)}</span><h1>${esc(S.n)}</h1>
      <p class="meta"><span>${esc(S.k)}</span><span>${esc(S.p)}</span>${S.j ? `<span>${esc(S.j)}</span>` : ''}${S.e ? `<span>${esc(S.e)}</span>` : ''}<span>${nf0.format(S.v.length)} versi POK</span>${S.x ? '<span class="cap">revisi dalam proses</span>' : ''}</p>${ket ? `<p class="lead">${ket}</p>` : ''}</div></section>`;
  }

  // ---------- Rincian POK ----------
  function halPok(S, X) {
    const nv = X.nv; if (POK.v < 0 || POK.v >= nv) POK.v = nv - 1;
    const v = POK.v, berlaku = v === nv - 1;
    $('#hal').innerHTML = kepalaSatker(S, 'Rincian POK', '') + `
     <div class="alat-pok" id="alatPok">
      <div class="medan medan-lebar"><label for="pVer">Versi POK</label><select id="pVer">${S.v.map((c, i) => `<option value="${i}" ${i === v ? 'selected' : ''}>${esc(c)} · ${esc(verLabel(S, i))}${S.m[i][2] ? ' · ' + esc(tglId(S.m[i][2])) : ''}${i === nv - 1 ? ' (berlaku)' : ''}</option>`).join('')}</select></div>
      <div class="medan"><label for="pDalam">Tampilkan sampai</label><select id="pDalam">${[[2, 'Kegiatan'], [4, 'RO'], [5, 'Komponen'], [6, 'Sub komponen'], [7, 'Akun'], [10, 'Item']].map(([k, l]) => `<option value="${k}" ${k === POK.dalam ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="cari">${IKON.cari}<label class="sr" for="pCari">Cari di POK</label><input id="pCari" type="search" placeholder="Cari uraian atau kode" value="${esc(POK.cari)}" autocomplete="off"></div>
      <label class="cek"><input type="checkbox" id="pRinci" ${POK.rinci ? 'checked' : ''}> Volume &amp; harga</label>
      <button type="button" class="tbl" id="pUnduh">${IKON.unduh}Unduh CSV</button>
     </div>
     <dl class="buku buku-pok" id="bukuPok"></dl>
     <div class="bungkus-tabel bungkus-pok"><table class="pok" id="tPok"></table></div>
     <p class="kaki-tabel" id="kakiPok"></p>`;
    const gambar = () => {
      const q = POK.cari.trim().toLowerCase();
      const cocok = it => { if (!(it.p[v] || it.b[v])) return false; if (!q) return true; const [prog, keg, kro, ro, kp, sk, sub] = it.st; return (it.u + ' ' + it.akun + ' ' + nama.akun(it.akun) + ' ' + sub + ' ' + keg + '.' + kro + '.' + ro + ' ' + nama.ro(keg + '.' + kro + '.' + ro) + ' ' + (X.K[keg + '.' + kro + '.' + ro + '.' + kp] || '') + ' ' + it.h1 + ' ' + it.h2).toLowerCase().includes(q); };
      const root = bangunPohon(S, X, cocok);
      const dalam = q ? 10 : POK.dalam;
      const baris = ratakan(root, dalam, POK.tutup, POK.buka);
      const ef = root.p[v] - root.b[v];
      $('#bukuPok').innerHTML = `<div><dt>Pagu ${esc(S.v[v])}</dt><dd>${rp(root.p[v])}</dd><small>${esc(verLabel(S, v))}</small></div>
        <div class="kol-blokir"><dt><i></i>Blokir</dt><dd>${rp(root.b[v])}</dd><small>${fp(persen(root.b[v], root.p[v]))} dari pagu</small></div>
        <div><dt>Pagu efektif</dt><dd>${rp(ef)}</dd><small>pagu dikurangi blokir</small></div>
        <div><dt><i style="background:var(--c-real)"></i>SP2D</dt><dd>${berlaku ? rp(root.sp || 0) : '—'}</dd><small>${berlaku ? fp(persen(root.sp || 0, ef)) + ' · ' + esc(tglTeks(D.realisasi.sp2d)) : 'hanya untuk versi berlaku'}</small></div>
        <div><dt><i style="background:var(--k4)"></i>Akrual</dt><dd>${berlaku ? rp(root.ak || 0) : '—'}</dd><small>${berlaku ? fp(persen(root.ak || 0, ef)) + ' · ' + esc(tglTeks(D.realisasi.akrual)) : 'hanya untuk versi berlaku'}</small></div>`;
      const BATAS = 4000; const tampil = baris.slice(0, BATAS);
      const rinci = POK.rinci;
      const sel = n => { const it = n.it; return rinci ? `<td class="kiri">${it ? esc(it.rv || '') : ''}</td><td>${it ? esc(nf0.format(it.vol) + ' ' + it.sat) : n.lv === 4 && X.RV[n.roK] ? esc(nf0.format(X.RV[n.roK]) + ' ' + ((D.nama.ro[n.roK] || [])[1] || '')) : ''}</td><td>${it ? nf0.format(it.hs) : ''}</td>` : ''; };
      $('#tPok').innerHTML = `<thead><tr><th class="kiri">Kode</th><th class="kiri">Uraian</th>${rinci ? '<th class="kiri">Rincian volume</th><th>Volume</th><th>Harga satuan</th>' : ''}<th>Jumlah</th><th>Blokir</th><th>Pagu efektif</th><th>SP2D</th><th>Akrual</th><th>%</th></tr></thead><tbody>${tampil.map(([n, d]) => {
        const p = n.p[v], b = n.b[v], e = p - b, ada = n.lv <= 4 && berlaku && n.sp !== undefined; const re = ST.real === 'sp2d' ? n.sp : n.ak;
        const it = n.it; const tag = it ? `${it.sd ? `<span class="sd">${esc(SDK[it.sd] || it.sd)}</span>` : ''}${it.b[v] ? '<span class="tag-blokir">blokir</span>' : ''}` : (n.lv === 4 && !rinci && X.RV[n.roK] ? `<span class="tag-vol">${esc(nf0.format(X.RV[n.roK]) + ' ' + ((D.nama.ro[n.roK] || [])[1] || ''))}</span>` : '');
        return `<tr class="${kelasRef(n)}" ${n._punyaAnak && n.lv > 0 ? `data-id="${esc(n.id)}" aria-expanded="${n._terbuka}"` : ''}><td class="kiri kode">${esc(n.kode)}</td><td class="kiri uraian" style="--d:${d}"><span class="tw"><i aria-hidden="true">${n._punyaAnak && n.lv > 0 ? (n._terbuka ? '▾' : '▸') : ''}</i><span>${esc(n.nm)}${tag}</span></span></td>${sel(n)}
          <td>${penuh(p)}</td><td class="${b ? 'td-blokir' : 'nol'}">${b ? penuh(b) : '–'}</td><td>${penuh(e)}</td><td>${ada ? penuh(n.sp) : ''}</td><td>${ada ? penuh(n.ak) : ''}</td><td>${ada ? fp(persen(re, e)) : ''}</td></tr>`; }).join('')}</tbody>`;
      $('#kakiPok').innerHTML = `${nf0.format(tampil.length)} baris${baris.length > BATAS ? ` dari ${nf0.format(baris.length)}; persempit pencarian atau tutup beberapa cabang` : ''}. Klik baris berpanah untuk membuka atau menutup. Realisasi tersedia sampai level RO (grain PANTAU dan KAWAL: RO × akun × sumber dana) dan hanya untuk versi berlaku. % memakai ${ST.real === 'sp2d' ? 'SP2D' : 'akrual'}.`;
      window._baris = tampil.map(([n]) => [LV[n.lv], n.kode, n.nm, n.it ? n.it.rv : '', n.it ? n.it.vol + ' ' + n.it.sat : '', n.it ? n.it.hs : '', Math.round(n.p[v]), Math.round(n.b[v]), Math.round(n.p[v] - n.b[v]), n.lv <= 4 && berlaku ? Math.round(n.sp || 0) : '', n.lv <= 4 && berlaku ? Math.round(n.ak || 0) : '']);
    };
    gambar();
    $('#pVer').onchange = e => { POK.v = +e.target.value; gambar(); };
    $('#pDalam').onchange = e => { POK.dalam = +e.target.value; POK.tutup.clear(); POK.buka.clear(); gambar(); };
    let t; $('#pCari').oninput = e => { clearTimeout(t); t = setTimeout(() => { POK.cari = e.target.value; gambar(); }, 250); };
    $('#pRinci').onchange = e => { POK.rinci = e.target.checked; gambar(); };
    $('#tPok').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (!tr) return; const id = tr.dataset.id; if (tr.getAttribute('aria-expanded') === 'true') { POK.tutup.add(id); POK.buka.delete(id); } else { POK.tutup.delete(id); POK.buka.add(id); } gambar(); });
    $('#pUnduh').onclick = () => unduhCsv(`pok-${S.k}-${S.v[POK.v]}.csv`, [['Level', 'Kode', 'Uraian', 'Rincian volume', 'Volume', 'Harga satuan', 'Jumlah', 'Blokir', 'Pagu efektif', 'SP2D', 'Akrual']].concat(window._baris));
    G.baris($$('#tPok tbody tr'));
  }

  // ---------- Perjalanan pagu ----------
  function halJalan(S, X) {
    const nv = X.nv;
    if (JLN.ke < 0 || JLN.ke >= nv) JLN.ke = nv - 1; if (JLN.dari < 0 || JLN.dari >= nv) JLN.dari = 0;
    const opsiVer = sel => S.v.map((c, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${esc(c)} · ${esc(verLabel(S, i))}${S.m[i][2] ? ' · ' + esc(tglId(S.m[i][2])) : ''}</option>`).join('');
    const d = S.t[nv - 1][0] - S.t[0][0];
    $('#hal').innerHTML = kepalaSatker(S, 'Perjalanan pagu', `Dari ${rp(S.t[0][0])} di DIPA awal menjadi <b>${rp(S.t[nv - 1][0])}</b> di ${esc(S.v[nv - 1])} (<b class="${d < 0 ? 'turun-teks' : 'naik-teks'}">${rpBeda(d)}</b>) lewat ${nf0.format(nv - 1)} revisi.`) + `
     <div class="lembar" data-masuk><div class="lembar-kepala"><h3>Tangga pagu per versi</h3><span class="catatan kanan">Klik kolom untuk membandingkan versi itu dengan versi sebelumnya</span></div>
      <div class="legenda">${['AWAL', ...URUT_JENIS].filter(j => S.m.some(m => m[0] === j)).map(j => `<span><i class="kotak" style="background:var(--${JENIS[j][1]})"></i>${JENIS[j][0]}</span>`).join('')}<span><i class="kotak k-arsir"></i>Blokir</span></div>
      <div class="grafik" id="gTangga"></div></div>
     <div class="alat-pok" id="alatJalan">
      <div class="segmen" role="group" aria-label="Mode">${[['banding', 'Bandingkan dua versi'], ['matriks', 'Semua versi']].map(([k, l]) => `<button type="button" data-mode="${k}" aria-pressed="${JLN.mode === k}">${l}</button>`).join('')}</div>
      <div class="medan" ${JLN.mode === 'banding' ? '' : 'hidden'}><label for="jDari">Dari</label><select id="jDari">${opsiVer(JLN.dari)}</select></div>
      <div class="medan" ${JLN.mode === 'banding' ? '' : 'hidden'}><label for="jKe">Ke</label><select id="jKe">${opsiVer(JLN.ke)}</select></div>
      <div class="medan"><label for="jDalam">Tampilkan sampai</label><select id="jDalam">${[[4, 'RO'], [5, 'Komponen'], [7, 'Akun'], [10, 'Item']].map(([k, l]) => `<option value="${k}" ${k === JLN.dalam ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="segmen" role="group" aria-label="Nilai">${[['p', 'Pagu'], ['pe', 'Pagu efektif']].map(([k, l]) => `<button type="button" data-nilai="${k}" aria-pressed="${JLN.nilai === k}">${l}</button>`).join('')}</div>
      <label class="cek"><input type="checkbox" id="jUbah" ${JLN.ubah ? 'checked' : ''}> Hanya yang berubah</label>
      <button type="button" class="tbl" id="jUnduh">${IKON.unduh}Unduh CSV</button>
     </div>
     <div id="ringkasBanding"></div>
     <div class="bungkus-tabel bungkus-pok"><table class="pok ${JLN.mode === 'matriks' ? 'matriks' : ''}" id="tJalan"></table></div>
     <p class="kaki-tabel" id="kakiJalan"></p>`;
    grafikTangga($('#gTangga'), S, { sorot: JLN.mode === 'banding' ? [JLN.dari, JLN.ke] : [] });
    $('#gTangga').addEventListener('click', e => { const r = e.target.closest('[data-v]'); if (!r) return; const i = +r.dataset.v; JLN.mode = 'banding'; JLN.ke = i; JLN.dari = Math.max(0, i - 1); halJalan(S, X); $('#alatJalan').scrollIntoView({ block: 'start', behavior: G.boleh() ? 'smooth' : 'auto' }); });
    const nilai = (n, i) => JLN.nilai === 'pe' ? n.p[i] - n.b[i] : n.p[i];
    const gambar = () => {
      const root = bangunPohon(S, X, null);
      if (JLN.mode === 'banding') {
        const a = JLN.dari, b = JLN.ke;
        const berubah = n => n.lv === 0 || Math.round(nilai(n, a)) !== Math.round(nilai(n, b));
        const baris = ratakan(root, JLN.dalam, JLN.tutup, new Set(), JLN.ubah ? berubah : null).filter(([n]) => n.lv === 0 || nilai(n, a) || nilai(n, b) || !JLN.ubah);
        // ringkasan perubahan item
        let baru = 0, hapus = 0, ubah = 0, naik = 0, turun = 0;
        for (const it of X.items) { const x = JLN.nilai === 'pe' ? it.p[a] - it.b[a] : it.p[a], y = JLN.nilai === 'pe' ? it.p[b] - it.b[b] : it.p[b]; const ada0 = it.p[a] || it.b[a], ada1 = it.p[b] || it.b[b]; if (!ada0 && ada1) baru++; else if (ada0 && !ada1) hapus++; else if (Math.round(x) !== Math.round(y)) ubah++; if (y > x) naik += y - x; else turun += x - y; }
        $('#ringkasBanding').innerHTML = `<dl class="buku buku-pok"><div><dt>${esc(S.v[a])} → ${esc(S.v[b])}</dt><dd class="${nilai(root, b) - nilai(root, a) < 0 ? 'turun-teks' : nilai(root, b) - nilai(root, a) > 0 ? 'naik-teks' : ''}">${rpBeda(nilai(root, b) - nilai(root, a))}</dd><small>${JLN.nilai === 'pe' ? 'pagu efektif' : 'pagu'} total</small></div>
          <div><dt>Bertambah</dt><dd class="naik-teks">${rp(naik)}</dd><small>jumlah kenaikan item</small></div><div><dt>Berkurang</dt><dd class="turun-teks">${rp(turun)}</dd><small>jumlah penurunan item</small></div>
          <div><dt>Item baru / dihapus</dt><dd>${nf0.format(baru)} / ${nf0.format(hapus)}</dd><small>${nf0.format(ubah)} item berubah nilai</small></div></dl>`;
        $('#tJalan').innerHTML = `<thead><tr><th class="kiri">Kode</th><th class="kiri">Uraian</th><th>${esc(S.v[a])}</th><th>${esc(S.v[b])}</th><th>Selisih</th></tr></thead><tbody>${baris.map(([n, d]) => {
          const x = nilai(n, a), y = nilai(n, b), dd = y - x; const it = n.it; let tag = '';
          if (it) { const ada0 = it.p[a] || it.b[a], ada1 = it.p[b] || it.b[b]; if (!ada0 && ada1) tag = '<span class="tag-baru">baru</span>'; else if (ada0 && !ada1) tag = '<span class="tag-hapus">dihapus</span>'; }
          return `<tr class="${kelasRef(n)} ${tag.includes('hapus') ? 'dihapus' : ''}" ${n._punyaAnak && n.lv > 0 ? `data-id="${esc(n.id)}" aria-expanded="${n._terbuka}"` : ''}><td class="kiri kode">${esc(n.kode)}</td><td class="kiri uraian" style="--d:${d}"><span class="tw"><i aria-hidden="true">${n._punyaAnak && n.lv > 0 ? (n._terbuka ? '▾' : '▸') : ''}</i><span>${esc(n.nm)}${tag}</span></span></td>
            <td>${penuh(x)}</td><td>${penuh(y)}</td><td class="${dd > 0 ? 'naik-teks' : dd < 0 ? 'turun-teks' : 'nol'}">${dd ? (dd > 0 ? '+' : '') + penuh(dd) : '–'}</td></tr>`; }).join('')}</tbody>`;
        $('#kakiJalan').textContent = `${nf0.format(baris.length)} baris. ${JLN.ubah ? 'Hanya baris yang nilainya berubah.' : ''} Kunci item: struktur POK, akun, dan CONS_ITEM.`;
        window._baris = [['Level', 'Kode', 'Uraian', S.v[a], S.v[b], 'Selisih']].concat(baris.map(([n]) => [LV[n.lv], n.kode, n.nm, Math.round(nilai(n, a)), Math.round(nilai(n, b)), Math.round(nilai(n, b) - nilai(n, a))]));
      } else {
        const berubah = n => { if (n.lv === 0) return true; for (let i = 1; i < nv; i++) if (Math.round(nilai(n, i)) !== Math.round(nilai(n, i - 1))) return true; return false; };
        const baris = ratakan(root, JLN.dalam, JLN.tutup, new Set(), JLN.ubah ? berubah : null);
        $('#ringkasBanding').innerHTML = '';
        $('#tJalan').innerHTML = `<thead><tr><th class="kiri lekat">Kode</th><th class="kiri lekat2">Uraian</th>${S.v.map((c, i) => `<th class="ver ver-${JENIS[S.m[i][0]]?.[1] || 'k0'}" title="${esc(verLabel(S, i))}${S.m[i][2] ? ' · ' + esc(tglId(S.m[i][2])) : ''}">${esc(c)}<small>${esc(S.m[i][2] ? tglId(S.m[i][2]).replace(/ \d{4}$/, '') : '')}</small></th>`).join('')}</tr></thead><tbody>${baris.map(([n, d]) => {
          const it = n.it;
          return `<tr class="${kelasRef(n)}" ${n._punyaAnak && n.lv > 0 ? `data-id="${esc(n.id)}" aria-expanded="${n._terbuka}"` : ''}><td class="kiri kode lekat">${esc(n.kode)}</td><td class="kiri uraian lekat2" style="--d:${d}"><span class="tw"><i aria-hidden="true">${n._punyaAnak && n.lv > 0 ? (n._terbuka ? '▾' : '▸') : ''}</i><span>${esc(n.nm)}</span></span></td>${S.v.map((c, i) => {
            const x = nilai(n, i), pr = i ? nilai(n, i - 1) : x; const ada = !it || it.p[i] || it.b[i];
            return `<td class="${!ada ? 'arsir' : Math.round(x) !== Math.round(pr) ? (x > pr ? 'naik-sel' : 'turun-sel') : ''}">${ada ? penuh(x) : ''}</td>`; }).join('')}</tr>`; }).join('')}</tbody>`;
        $('#kakiJalan').textContent = `${nf0.format(baris.length)} baris. Sel hijau naik dan sel bata turun dibanding versi sebelumnya; sel berarsir berarti item belum ada atau sudah dihapus.`;
        window._baris = [['Level', 'Kode', 'Uraian', ...S.v]].concat(baris.map(([n]) => [LV[n.lv], n.kode, n.nm, ...S.v.map((c, i) => Math.round(nilai(n, i)))]));
      }
    };
    gambar();
    $$('[data-mode]').forEach(b => b.onclick = () => { JLN.mode = b.dataset.mode; halJalan(S, X); });
    $$('[data-nilai]').forEach(b => b.onclick = () => { JLN.nilai = b.dataset.nilai; $$('[data-nilai]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); gambar(); });
    const jd = $('#jDari'), jk = $('#jKe');
    jd.onchange = () => { JLN.dari = +jd.value; halJalan(S, X); }; jk.onchange = () => { JLN.ke = +jk.value; halJalan(S, X); };
    $('#jDalam').onchange = e => { JLN.dalam = +e.target.value; JLN.tutup.clear(); gambar(); };
    $('#jUbah').onchange = e => { JLN.ubah = e.target.checked; gambar(); };
    $('#tJalan').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (!tr) return; const id = tr.dataset.id; if (JLN.tutup.has(id)) JLN.tutup.delete(id); else JLN.tutup.add(id); gambar(); });
    $('#jUnduh').onclick = () => unduhCsv(`perjalanan-${S.k}.csv`, window._baris);
    G.masuk($('#hal'));
  }

  // ---------- CSV ----------
  function unduhCsv(nm, rows) {
    const sel = v => { const s = String(v ?? ''); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const teks = '\ufeff' + rows.map(r => r.map(sel).join(';')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([teks], { type: 'text/csv;charset=utf-8' })); a.download = nm; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ---------- tema ----------
  $('#bTema').addEventListener('click', () => {
    const gelap = document.documentElement.dataset.theme !== 'dark';
    document.documentElement.dataset.theme = gelap ? 'dark' : 'light';
    try { localStorage.setItem('siperi-theme', gelap ? 'dark' : 'light'); } catch (e) { /* abaikan */ }
    document.querySelector('meta[name=theme-color]').content = gelap ? '#131816' : '#f3f2ec';
  });

  // ---------- laci admin ----------
  const laci = $('#laci'), bingkai = $('#laciBingkai'); let perluMuat = false;
  function bukaLaci() {
    if (!bingkai.src) bingkai.src = bingkai.dataset.src;
    laci.showModal();
    if (G.boleh()) gsap.fromTo(laci, { x: 48, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: .45, ease: 'power3.out', clearProps: 'transform' });
  }
  $('#bAdmin').addEventListener('click', bukaLaci);
  document.addEventListener('click', e => { if (e.target.closest('[data-buka-admin]')) bukaLaci(); });
  $('#bTutupLaci').addEventListener('click', () => laci.close());
  laci.addEventListener('click', e => { if (e.target === laci) laci.close(); });
  laci.addEventListener('close', () => { if (perluMuat) location.reload(); });
  addEventListener('message', e => {
    if (e.origin !== location.origin || !e.data || !e.data.telaah) return;
    if (e.data.telaah === 'terbit' || e.data.telaah === 'pulih') { perluMuat = true; $('#laciKaki').hidden = false; }
    if (e.data.telaah === 'tutup') laci.close();
  });

  muat();
})();
