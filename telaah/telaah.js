/* TELAAH ATR/BPN - telaah DIPA dari ADK: rencana penarikan (Hal. III), riwayat revisi, dan target output.
   Melengkapi PANTAU (realisasi); realisasi di sini hanya pembanding rencana. Skema data: mesin/adk.mjs. */
(() => {
  'use strict';
  const CFG = window.TELAAH_CONFIG || {};
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const NS = 'http://www.w3.org/2000/svg';

  // ---------- format ----------
  const nf0 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const nf2 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function ringkas(n) {
    const a = Math.abs(n);
    if (a >= 1e12) return nf2.format(n / 1e12) + ' T';
    if (a >= 1e9) return nf1.format(n / 1e9) + ' M';
    if (a >= 1e6) return nf1.format(n / 1e6) + ' jt';
    if (a >= 1e3) return nf0.format(n / 1e3) + ' rb';
    return nf0.format(n);
  }
  const rp = n => 'Rp ' + ringkas(n);
  const rpPenuh = n => 'Rp ' + nf0.format(Math.round(n));
  const persen = (a, b) => (b ? (a / b) * 100 : 0);
  const fp = v => nf1.format(v) + '%';
  const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const BLS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  function tglId(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${+m[3]} ${BLS[+m[2] - 1]} ${m[1]}` : '';
  }
  function tglTeks(t) { // "21 December 2026" -> "21 Des 2026"
    const en = { january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11 };
    const m = String(t || '').match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
    if (m && en[m[2].toLowerCase()] !== undefined) return `${+m[1]} ${BLS[en[m[2].toLowerCase()]]} ${m[3]}`;
    return t || '';
  }

  // ---------- keadaan ----------
  let D = null;
  const F0 = { prov: -1, jenis: -1, satker: -1, prog: -1, giat: -1, jb: -1, ro: -1 };
  let F = { ...F0 };
  let modeKurva = 'kum', modeTop = 'sering', ember = -1;
  let tabCap = 'satker', urutCap = { kol: 'cap', arah: 1 }, batasCap = 15, cariCap = '';
  let urutOut = { kol: 'pagu', arah: -1 }, batasOut = 15, cariOut = '', modeOut = 'teknis';
  let rowG, rowProg, rowJb, paguAwal;

  // ---------- gerak (GSAP) ----------
  // Semua animasi lewat G.*; tanpa GSAP atau dengan prefers-reduced-motion, G hanya menulis nilai akhir.
  const G = (() => {
    const gs = window.gsap;
    const tenang = matchMedia('(prefers-reduced-motion: reduce)');
    const boleh = () => !!gs && !tenang.matches;
    if (boleh()) document.documentElement.classList.add('gerak-siap');
    if (gs && window.ScrollTrigger) gs.registerPlugin(window.ScrollTrigger);
    if (gs && window.SplitText) gs.registerPlugin(window.SplitText);
    const EASE = 'power3.out';
    let sudahMulai = false;
    const tunda = []; // animasi yang menunggu pembuka selesai
    const saatTerlihat = (el, fn, start = 'top 85%') => {
      if (!boleh() || !window.ScrollTrigger) return fn();
      window.ScrollTrigger.create({ trigger: el, start, once: true, onEnter: fn });
    };
    function angka(el, nilai, fmt) {
      if (nilai === null || nilai === undefined || !isFinite(nilai)) { el.textContent = '—'; el._v = undefined; return; }
      const dari = el._v;
      el._v = nilai;
      if (!boleh() || (dari === undefined && sudahMulai === false && !el._tunggu)) {
        el.textContent = fmt(nilai);
        if (boleh() && !sudahMulai) { el._tunggu = true; el._fmt = fmt; }
        return;
      }
      if (dari === nilai) { el.textContent = fmt(nilai); return; }
      const o = { v: dari ?? 0 };
      gs.killTweensOf(el._o || {});
      el._o = o;
      gs.to(o, { v: nilai, duration: dari === undefined ? 1.4 : .7, ease: 'power2.out', onUpdate: () => { el.textContent = fmt(o.v); } });
    }
    function mulai() {
      document.documentElement.classList.remove('gerak-siap');
      if (sudahMulai) return; sudahMulai = true;
      if (!boleh()) return;
      // garis atas pembuka
      const h1 = $('#judul');
      const tl = gs.timeline({ defaults: { ease: EASE } });
      tl.from('#dateline', { autoAlpha: 0, y: 12, duration: .5 });
      if (window.SplitText) {
        const sp = new window.SplitText(h1, { type: 'lines', mask: 'lines', linesClass: 'baris-mask' });
        tl.from(sp.lines, { yPercent: 110, duration: .9, stagger: .09, ease: 'power4.out', onComplete: () => sp.revert() }, '-=.2');
      } else tl.from(h1, { autoAlpha: 0, y: 24, duration: .8 }, '-=.2');
      tl.from('#lead', { autoAlpha: 0, y: 16, duration: .6 }, '-=.55')
        .from('#serapan', { autoAlpha: 0, y: 28, duration: .8 }, '-=.6')
        .from('#sPita b', { scaleX: 0, transformOrigin: 'left center', duration: .9, stagger: .12, ease: 'power2.inOut' }, '-=.45')
        .from('#buku', { autoAlpha: 0, duration: .4 }, '-=.6')
        .from('#buku > div', { autoAlpha: 0, y: 14, duration: .55, stagger: .07 }, '<')
        .from('#saring', { autoAlpha: 0, y: 12, duration: .5 }, '-=.3');
      // hitung naik semua angka yang ditulis sebelum mulai
      document.querySelectorAll('#sPersen, #buku dd').forEach(el => {
        if (!el._tunggu || el._v === undefined) return;
        const akhir = el._v, fmt = el._fmt, o = { v: 0 };
        el._tunggu = false; el._o = o; el.textContent = fmt(0);
        tl.to(o, { v: akhir, duration: 1.3, ease: 'power2.out', onUpdate: () => { el.textContent = fmt(o.v); } }, .45);
      });
      // bagian lain saat digulir
      gs.utils.toArray('main > .bagian [data-masuk]').forEach(el => {
        gs.set(el, { autoAlpha: 0, y: 24 });
        saatTerlihat(el, () => gs.to(el, { autoAlpha: 1, y: 0, duration: .7, ease: EASE }), 'top 90%');
      });
      // angka tahun berongga: parallax halus
      if (window.ScrollTrigger) gs.to('#latarTa', { yPercent: 28, ease: 'none', scrollTrigger: { trigger: '.pembuka', start: 'top top', end: 'bottom top', scrub: true } });
      tunda.splice(0).forEach(fn => fn());
      magnet();
    }
    function kurva(s, cap) {
      if (!boleh()) return;
      const jalan = () => {
        const garis = s.querySelector('.g-rpd-garis');
        if (garis) {
          const L = garis.getTotalLength();
          gs.fromTo(garis, { strokeDasharray: L, strokeDashoffset: L }, { strokeDashoffset: 0, duration: 1.6, ease: 'power2.inOut', onComplete: () => garis.style.strokeDasharray = '' });
          gs.from(s.querySelector('.g-rpd-area'), { autoAlpha: 0, duration: 1, delay: .6 });
          gs.from(s.querySelectorAll('.g-rpd-titik'), { scale: 0, transformOrigin: '50% 50%', duration: .3, stagger: .1, ease: 'back.out(2)' });
        }
        const kolom = s.querySelectorAll('.g-rpd-kolom');
        if (kolom.length) gs.from(kolom, { scaleY: 0, transformOrigin: '50% 100%', duration: .7, stagger: .04, ease: EASE });
        const titik = s.querySelector('.g-real');
        if (titik) gs.from([titik, s.querySelector('.g-real-garis')], { autoAlpha: 0, duration: .4, delay: 1.3 });
        if (cap) gs.fromTo(cap, { autoAlpha: 0, scale: 1.5, rotate: -10 }, { autoAlpha: 1, scale: 1, rotate: -2, duration: .45, delay: 1.5, ease: 'power4.in', clearProps: 'scale,rotate' });
      };
      if (!sudahMulai) tunda.push(() => saatTerlihat(s.parentElement, jalan, 'top 75%'));
      else jalan();
    }
    function komposisi(root) {
      if (!boleh()) return;
      const jalan = () => {
        gs.fromTo(root.querySelectorAll('.komp-pita'), { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: 1, stagger: .15, ease: 'power2.inOut', clearProps: 'clipPath' });
        gs.from(root.querySelectorAll('.komp-baris'), { autoAlpha: 0, x: -8, duration: .4, stagger: .04, ease: EASE, delay: .3 });
      };
      if (!sudahMulai) tunda.push(() => saatTerlihat(root, jalan));
      else if (!root._sekali) jalan();
      root._sekali = sudahMulai;
    }
    function tabel(t) {
      if (!boleh()) return;
      const baris = [...t.querySelectorAll('tbody tr')].slice(0, 14);
      const jalan = () => {
        gs.from(baris, { autoAlpha: 0, y: 8, duration: .35, stagger: .03, ease: EASE });
        gs.from(t.querySelectorAll('tbody tr:nth-child(-n+14) .mini b'), { scaleX: 0, duration: .8, stagger: .03, ease: 'power2.out', delay: .1 });
      };
      if (!sudahMulai) tunda.push(() => saatTerlihat(t, jalan));
      else jalan();
    }
    function kolom(s) {
      if (!boleh()) return;
      const jalan = () => gs.from(s.querySelectorAll('.g-kolom'), { scaleY: 0, transformOrigin: '50% 100%', duration: .7, stagger: .03, ease: EASE });
      if (!sudahMulai) tunda.push(() => saatTerlihat(s, jalan)); else jalan();
    }
    function batang(root) {
      if (!boleh()) return;
      const jalan = () => {
        gs.from(root.querySelectorAll('.bar'), { scaleX: 0, duration: .8, stagger: .06, ease: 'power2.out' });
        gs.from(root.querySelectorAll('.cap'), { autoAlpha: 0, scale: 1.4, duration: .3, stagger: .06, delay: .3, ease: 'power4.in', clearProps: 'scale' });
      };
      if (!sudahMulai) tunda.push(() => saatTerlihat(root, jalan)); else jalan();
    }
    function daftar(li) {
      if (!boleh() || !li.length) return;
      gs.from(li, { autoAlpha: 0, y: 8, duration: .35, stagger: .05, ease: EASE });
      gs.from([...li].map(x => x.querySelector('.cap')), { scale: 1.4, autoAlpha: 0, duration: .3, stagger: .05, delay: .15, ease: 'power4.in', clearProps: 'scale' });
    }
    function magnet() {
      if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
      document.querySelectorAll('.tbl-utama, .tema').forEach(b => {
        const qx = gs.quickTo(b, 'x', { duration: .4, ease: 'power3.out' }), qy = gs.quickTo(b, 'y', { duration: .4, ease: 'power3.out' });
        b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); qx((e.clientX - r.left - r.width / 2) * .25); qy((e.clientY - r.top - r.height / 2) * .3); });
        b.addEventListener('pointerleave', () => { qx(0); qy(0); });
      });
    }
    return { angka, mulai, kurva, komposisi, tabel, kolom, batang, daftar };
  })();

  // kepala: garis tipis muncul saat halaman digulir
  const atas = $('#atas');
  const cekGulir = () => atas.classList.toggle('tergulir', scrollY > 8);
  addEventListener('scroll', cekGulir, { passive: true }); cekGulir();

  // ---------- muat ----------
  async function muat() {
    const q = new URLSearchParams(location.search);
    const url = q.get('data') || (CFG.api ? CFG.api.replace(/\/$/, '') + '/data' : 'data/telaah.json');
    try {
      const r = await fetch(url, { cache: 'no-cache' });
      if (r.status === 404) return kosong('Belum ada data yang diterbitkan', 'Admin dapat mengunggah arsip ADK DIPA dari SATU DJA lewat tombol Perbarui data.');
      if (!r.ok) throw new Error('HTTP ' + r.status);
      D = await r.json();
      if (!D || D.skema !== 1) throw new Error('format data tidak dikenal');
    } catch (e) {
      return kosong('Data belum dapat dimuat', 'Periksa koneksi lalu muat ulang halaman. (' + e.message + ')');
    }
    siapkan(); bacaHash(); isiFilter(); render();
    $('#bUnduhCap').disabled = false; $('#bUnduhOut').disabled = false;
    G.mulai();
  }
  function kosong(judul, isi) {
    $('#dateline').textContent = 'Belum ada data';
    document.querySelectorAll('main > :not(.pembuka)').forEach(n => { n.hidden = true; });
    $('#serapan').hidden = true;
    $('#judul').textContent = judul;
    $('#lead').innerHTML = `${esc(isi)}<br><br><a class="tbl tbl-utama" href="admin/" data-buka-admin>Perbarui data sekarang</a>`;
    G.mulai();
  }

  function siapkan() {
    const d = D.dim, b = D.baris, n = b.s.length;
    rowG = new Int32Array(n); rowProg = new Int32Array(n); rowJb = new Int32Array(n);
    for (let i = 0; i < n; i++) { const g = d.ro.giat[b.ro[i]]; rowG[i] = g; rowProg[i] = d.giat.prog[g]; rowJb[i] = d.akun.jb[b.a[i]]; }
    // pagu DIPA awal tiap satker (revisi 0) untuk pergeseran pagu
    paguAwal = new Float64Array(d.satker.k.length).fill(NaN);
    const RV = D.revisi;
    for (let i = 0; i < RV.s.length; i++) if (RV.rev[i] === 0) paguAwal[RV.s[i]] = RV.pagu[i];
    const tAdk = tglId(D.sumber.tglAdkTerakhir);
    $('#latarTa').textContent = D.ta;
    document.title = `TELAAH ATR/BPN | Rencana, revisi, dan target DIPA ${D.ta}`;
    $('#dateline').innerHTML = `<b>DIPA TA ${esc(D.ta)}</b> · ${nf0.format(D.sumber.satker)} satker · ADK s.d. ${esc(tAdk || '-')}` +
      (D.realisasi.ada ? ` · realisasi s.d. ${esc(tglTeks(D.realisasi.tgl))}` : '');
    $('#kakiSumber').textContent = `Sumber: ADK RKA-K/L DIPA (SATU DJA), revisi terakhir tiap satker${tAdk ? ' s.d. ' + tAdk : ''}` +
      (D.realisasi.ada ? `; realisasi pembanding dari ${D.realisasi.sumber} per ${tglTeks(D.realisasi.tgl)}` : '') + `. Diolah ${tglId(D.dibuat)}.`;
  }

  // ---------- filter ----------
  const satOk = s => (F.prov < 0 || D.dim.satker.prov[s] === F.prov) && (F.jenis < 0 || D.dim.satker.jenis[s] === F.jenis) && (F.satker < 0 || s === F.satker);
  const filterRinci = () => false; // rencana penarikan & realisasi selalu sebanding (tanpa filter sumber dana/akun)
  function barisOk(i, abaikanJb) {
    if (!satOk(D.baris.s[i])) return false;
    if (F.prog >= 0 && rowProg[i] !== F.prog) return false;
    if (F.giat >= 0 && rowG[i] !== F.giat) return false;
    if (!abaikanJb && F.jb >= 0 && rowJb[i] !== F.jb) return false;
    return true;
  }
  const urutNama = (idx, nama) => idx.sort((a, b) => nama[a].localeCompare(nama[b], 'id'));
  function opsi(sel, idx, label, nilai) {
    sel.innerHTML = '<option value="-1">Semua</option>' + idx.map(i => `<option value="${i}">${esc(label(i))}</option>`).join('');
    sel.value = String(nilai); if (sel.value !== String(nilai)) sel.value = '-1';
    sel.classList.toggle('aktif', sel.value !== '-1');
  }
  function isiFilter() {
    const d = D.dim;
    const ada = (arr) => { const s = new Set(arr); return [...s].filter(i => i >= 0); };
    opsi($('#fProv'), urutNama(ada(d.satker.prov), d.prov.n), i => d.prov.n[i], F.prov);
    opsi($('#fJenis'), ada(d.satker.jenis), i => d.jenis[i], F.jenis);
    const sat = d.satker.k.map((_, i) => i).filter(i => (F.prov < 0 || d.satker.prov[i] === F.prov) && (F.jenis < 0 || d.satker.jenis[i] === F.jenis));
    opsi($('#fSatker'), urutNama(sat, d.satker.n), i => d.satker.n[i], F.satker);
    opsi($('#fProg'), d.prog.k.map((_, i) => i).filter(i => d.prog.k[i]), i => d.prog.n[i], F.prog);
    const giat = d.giat.k.map((_, i) => i).filter(i => F.prog < 0 || d.giat.prog[i] === F.prog).sort((a, b) => d.giat.k[a].localeCompare(d.giat.k[b]));
    opsi($('#fGiat'), giat, i => d.giat.k[i] + ' ' + d.giat.n[i], F.giat);
    opsi($('#fJb'), d.jb.k.map((_, i) => i).sort((a, b) => d.jb.k[a].localeCompare(d.jb.k[b])), i => d.jb.n[i], F.jb);
  }
  function setF(kunci, nilai) {
    F[kunci] = F[kunci] === nilai ? -1 : nilai;
    if (kunci === 'prov' || kunci === 'jenis') { if (F.satker >= 0 && !satOk(F.satker)) F.satker = -1; }
    if (kunci === 'satker' && F.satker >= 0) { F.prov = -1; F.jenis = -1; }
    if (kunci === 'prog' && F.giat >= 0 && D.dim.giat.prog[F.giat] !== F.prog && F.prog >= 0) F.giat = -1;
    if (kunci === 'giat' && F.giat >= 0) F.prog = -1;
    if (kunci === 'ro') { cariOut = ''; $('#cariOut').value = ''; }
    batasCap = 15; batasOut = 15; isiFilter(); render();
  }
  document.querySelectorAll('[data-f]').forEach(sel => sel.addEventListener('change', () => { F[sel.dataset.f] = -1; setF(sel.dataset.f, +sel.value); }));
  $('#bReset').addEventListener('click', () => { F = { ...F0 }; ember = -1; batasCap = 15; batasOut = 15; isiFilter(); render(); });
  $('#bSaring').addEventListener('click', () => {
    const buka = !$('#saring').classList.contains('terbuka');
    $('#saring').classList.toggle('terbuka', buka); $('#bSaring').setAttribute('aria-expanded', String(buka));
    $('#bSaring').textContent = buka ? 'Tutup filter' : 'Atur filter';
  });
  function labelF(k, v) {
    const d = D.dim;
    return { prov: () => d.prov.n[v], jenis: () => d.jenis[v], satker: () => d.satker.n[v], prog: () => d.prog.n[v], giat: () => d.giat.k[v] + ' ' + d.giat.n[v], jb: () => d.jb.n[v], ro: () => 'RO ' + d.ro.k[v] + ' ' + d.ro.n[v] }[k]();
  }
  function renderChips() {
    const aktif = Object.keys(F).filter(k => F[k] >= 0);
    $('#bReset').disabled = !aktif.length && ember < 0;
    $('#ketSaring').textContent = aktif.length ? aktif.length + ' aktif' : '';
    const c = $('#chips'); c.hidden = !aktif.length;
    c.innerHTML = aktif.map(k => `<button type="button" class="chip" data-hapus="${k}" aria-label="Hapus filter ${esc(labelF(k, F[k]))}">${esc(labelF(k, F[k]))}<span aria-hidden="true">×</span></button>`).join('');
  }
  $('#chips').addEventListener('click', e => { const b = e.target.closest('[data-hapus]'); if (b) { F[b.dataset.hapus] = -1; isiFilter(); render(); } });

  // ---------- hash ----------
  const KODE = {
    prov: () => D.dim.prov.k, jenis: () => D.dim.jenis, satker: () => D.dim.satker.k, prog: () => D.dim.prog.k, giat: () => D.dim.giat.k,
    jb: () => D.dim.jb.k, ro: () => D.dim.ro.k
  };
  function tulisHash() {
    const p = new URLSearchParams();
    for (const k of Object.keys(F)) if (F[k] >= 0) p.set(k, KODE[k]()[F[k]]);
    if (tabCap !== 'satker') p.set('t', tabCap);
    const h = p.toString(); const baru = h ? '#' + h : location.pathname + location.search;
    if (('#' + h) !== location.hash && !(h === '' && !location.hash)) history.replaceState(null, '', baru);
  }
  function bacaHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    for (const k of Object.keys(F)) { const v = p.get(k); if (v !== null) F[k] = KODE[k]().indexOf(v); }
    const t = p.get('t'); if (t && ['satker', 'giat', 'jb'].includes(t)) tabCap = t;
    document.querySelectorAll('#tabCap button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === tabCap)));
  }

  // ---------- agregasi ----------
  function hitung() {
    const b = D.baris, d = D.dim, n = b.s.length, M = D.realisasi.bulan || 12;
    const nS = d.satker.k.length, nG = d.giat.k.length, nJ = d.jb.k.length, nR = d.ro.k.length;
    const K = { pagu: 0, real: 0 };
    const real = { satker: new Float64Array(nS), giat: new Float64Array(nG), jb: new Float64Array(nJ) };
    const renc = { satker: new Float64Array(nS), giat: new Float64Array(nG), jb: new Float64Array(nJ) };
    const roPagu = new Float64Array(nR), satRoPagu = new Float64Array(nS);
    for (let i = 0; i < n; i++) {
      if (!barisOk(i, true)) continue;
      const ro = b.ro[i];
      roPagu[ro] += b.pagu[i];
      if (F.ro >= 0 && ro === F.ro) satRoPagu[b.s[i]] += b.pagu[i];
      if (F.jb >= 0 && rowJb[i] !== F.jb) continue;
      const r = b.real[i];
      K.pagu += b.pagu[i]; K.real += r;
      real.satker[b.s[i]] += r; real.giat[rowG[i]] += r; real.jb[rowJb[i]] += r;
    }
    // rencana penarikan (Halaman III): kumulatif s.d. bulan realisasi
    const R = D.rpd, rpd = new Array(12).fill(0);
    for (let i = 0; i < R.s.length; i++) {
      if (!satOk(R.s[i])) continue;
      if (F.prog >= 0 && d.giat.prog[R.g[i]] !== F.prog) continue;
      if (F.giat >= 0 && R.g[i] !== F.giat) continue;
      if (F.jb >= 0 && R.j[i] !== F.jb) continue;
      let k = 0;
      for (let m = 0; m < 12; m++) { const v = R.m[i * 12 + m]; rpd[m] += v; if (m < M) k += v; }
      renc.satker[R.s[i]] += k; renc.giat[R.g[i]] += k; renc.jb[R.j[i]] += k;
    }
    const kumM = rpd.slice(0, M).reduce((a, v) => a + v, 0), setahun = rpd.reduce((a, v) => a + v, 0);
    // target output (volume RO)
    const V = D.vol, roVol = new Float64Array(nR), roSat = new Int32Array(nR), satRoVol = new Float64Array(nS);
    for (let i = 0; i < V.s.length; i++) {
      const s = V.s[i], ro = V.ro[i], g = d.ro.giat[ro];
      if (!satOk(s)) continue;
      if (F.prog >= 0 && d.giat.prog[g] !== F.prog) continue;
      if (F.giat >= 0 && g !== F.giat) continue;
      roVol[ro] += V.v[i]; roSat[ro]++;
      if (ro === F.ro) satRoVol[s] += V.v[i];
    }
    // revisi, pergeseran pagu, PNBP (tingkat satker)
    let nRev = 0, awal = 0, akhir = 0, pnbp = 0, nPnbp = 0, nSat = 0, nAwal = 0;
    const satRev = new Set(), RV = D.revisi;
    for (let i = 0; i < RV.s.length; i++) if (RV.rev[i] && satOk(RV.s[i])) { nRev++; satRev.add(RV.s[i]); }
    for (let s = 0; s < nS; s++) {
      if (!satOk(s)) continue;
      nSat++;
      if (!isNaN(paguAwal[s])) { awal += paguAwal[s]; akhir += d.satker.pagu[s]; nAwal++; }
      if (d.satker.pnbp[s] > 0) { pnbp += d.satker.pnbp[s]; nPnbp++; }
    }
    return { K, rpd, M, kumM, setahun, real, renc, roPagu, roVol, roSat, satRoPagu, satRoVol, nRev, satRev: satRev.size, awal, akhir, nAwal, pnbp, nPnbp, nSat };
  }

  // ---------- pembuka & buku besar ----------
  const bertanda = v => (v > 0 ? '+' : v < 0 ? '−' : '') + rp(Math.abs(v));
  function judulCakupan() {
    const d = D.dim;
    if (F.satker >= 0) return d.satker.n[F.satker];
    if (F.prov >= 0) return `DIPA ATR/BPN di ${d.prov.n[F.prov]}`;
    if (F.jenis >= 0) return `DIPA ${d.jenis[F.jenis]}`;
    return `DIPA ATR/BPN tahun ${D.ta}`;
  }
  function renderPembuka(A) {
    const ada = D.realisasi.ada, M = A.M, bln = BLN[M - 1];
    const h1 = $('#judul'), jt = judulCakupan();
    if (h1.textContent !== jt) h1.textContent = jt;
    const siapa = F.satker >= 0 ? 'Satker ini' : `${nf0.format(A.nSat)} satker`;
    const selisih = A.K.real - A.kumM;
    $('#lead').innerHTML = `${siapa} menjadwalkan penarikan <b>${rp(A.kumM)}</b> hingga ${bln} di Halaman III DIPA` +
      (ada ? `; yang terealisasi <b>${rp(A.K.real)}</b>, ${selisih < 0 ? `tertinggal <b class="nilai-blokir">${rp(-selisih)}</b> dari rencana` : `melampaui rencana <b>${rp(selisih)}</b>`}.` : '.') +
      ` DIPA direvisi <b>${nf0.format(A.nRev)} kali</b> sejak DIPA awal${A.nAwal ? `, dan pagunya ${A.akhir === A.awal ? 'tetap' : `bergeser <b>${bertanda(A.akhir - A.awal)}</b>`}` : ''}.`;
    // capaian rencana
    const cap = A.kumM ? (A.K.real / A.kumM) * 100 : null;
    G.angka($('#sPersen'), ada ? cap : null, v => fp(v));
    $('#sTgl').textContent = ada ? `realisasi s.d. ${tglTeks(D.realisasi.tgl)} terhadap rencana s.d. ${bln}` : 'realisasi belum tersedia';
    const r = A.kumM ? Math.min(100, (A.K.real / A.kumM) * 100) : 0;
    $('#sPita').innerHTML = `<b class="r" style="width:${r}%"></b><b class="s" style="flex:1"></b>`;
    $('#sRinci').innerHTML = `<div><i style="background:var(--c-rpd)"></i>Rencana s.d. ${BLS[M - 1]}<b>${rp(A.kumM)}</b></div>` +
      `<div><i style="background:var(--c-real)"></i>Realisasi<b>${ada ? rp(A.K.real) : '—'}</b></div>` +
      `<div class="${selisih < 0 ? 'blokir' : ''}"><i style="background:var(--c-sisa)"></i>Selisih<b>${ada ? bertanda(selisih) : '—'}</b></div>`;
    // buku besar: hanya yang tidak ada di PANTAU
    const isi = [
      ['renc', `Rencana penarikan s.d. ${bln}`, A.kumM, rp, `rencana setahun ${rp(A.setahun)}`, rpPenuh(A.kumM), ''],
      ['selisih', 'Selisih realisasi terhadap rencana', ada ? selisih : null, bertanda, ada && A.kumM ? `deviasi ${fp(Math.abs(selisih) / A.kumM * 100)} dari rencana` : 'realisasi belum tersedia', ada ? rpPenuh(selisih) : '', selisih < 0 ? 'minus' : 'plus'],
      ['rev', 'Revisi DIPA', A.nRev, v => nf0.format(Math.round(v)), `di ${nf0.format(A.satRev)} dari ${nf0.format(A.nSat)} satker`, '', ''],
      ['geser', 'Perubahan pagu sejak DIPA awal', A.nAwal ? A.akhir - A.awal : null, bertanda, A.nAwal ? `${rp(A.awal)} menjadi ${rp(A.akhir)}` : 'riwayat revisi tidak dihitung', A.nAwal ? rpPenuh(A.akhir - A.awal) : '', ''],
      ['pnbp', 'Target PNBP', A.pnbp, rp, `di ${nf0.format(A.nPnbp)} satker`, rpPenuh(A.pnbp), '']
    ];
    const buku = $('#buku');
    if (buku.children.length !== isi.length) buku.innerHTML = isi.map(x => `<div class="kol-${x[0]}"><dt>${x[1]}</dt><dd data-angka="${x[0]}">—</dd><small></small></div>`).join('');
    isi.forEach((x, i) => {
      const blok = buku.children[i], dd = blok.querySelector('dd');
      blok.querySelector('dt').textContent = x[1];
      blok.title = x[5] || ''; blok.querySelector('small').textContent = x[4];
      blok.classList.toggle('minus', x[6] === 'minus'); blok.classList.toggle('plus', x[6] === 'plus');
      G.angka(dd, x[2], x[3]);
    });
    $('#ketFilterSatker').hidden = !(F.prog >= 0 || F.giat >= 0 || F.jb >= 0);
  }
  // ---------- tooltip ----------
  const tip = $('#tip');
  function tampilTip(html, x, y) {
    tip.innerHTML = html; tip.classList.add('on');
    const w = tip.offsetWidth, h = tip.offsetHeight, vw = innerWidth, vh = innerHeight;
    let l = x + 14, t = y + 14;
    if (l + w > vw - 8) l = x - w - 14; if (l < 8) l = 8;
    if (t + h > vh - 8) t = y - h - 14; if (t < 8) t = 8;
    tip.style.left = l + 'px'; tip.style.top = t + 'px';
  }
  const sembunyiTip = () => tip.classList.remove('on');
  addEventListener('scroll', sembunyiTip, { passive: true });
  const br = (warna, label, nilai) => `<div class="br"><span>${warna ? `<i style="background:${warna}"></i>` : ''}${esc(label)}</span><span>${nilai}</span></div>`;

  // ---------- svg ----------
  function svg(tag, attr, induk) { const n = document.createElementNS(NS, tag); for (const k in attr) n.setAttribute(k, attr[k]); if (induk) induk.appendChild(n); return n; }
  function kolomPath(x, y, w, h, r) { // ujung data membulat 4px, dasar persegi
    if (h <= 0) return '';
    r = Math.min(r, w / 2, h);
    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  }
  function skalaBulat(max, langkah = 4) {
    if (max <= 0) return { max: 1, ticks: [0, 1] };
    const kasar = max / langkah, p = Math.pow(10, Math.floor(Math.log10(kasar)));
    const s = [1, 2, 2.5, 5, 10].map(m => m * p).find(v => v >= kasar) || 10 * p;
    const top = Math.ceil(max / s) * s; const ticks = []; for (let v = 0; v <= top + 1e-9; v += s) ticks.push(v);
    return { max: top, ticks };
  }
  function pasangHover(svgEl, bands, isi) {
    // bands: [{x, w, i}] area sentuh lebih lebar dari tanda
    const garis = svg('line', { class: 'g-silang', y1: 0, y2: 0, x1: 0, x2: 0, visibility: 'hidden' }, svgEl);
    bands.forEach(b => {
      const r = svg('rect', { class: 'g-hit', x: b.x, y: b.y0, width: b.w, height: b.h, tabindex: 0, role: 'button', 'aria-label': b.label }, svgEl);
      const on = e => {
        garis.setAttribute('x1', b.cx); garis.setAttribute('x2', b.cx); garis.setAttribute('y1', b.y0); garis.setAttribute('y2', b.y0 + b.h); garis.setAttribute('visibility', 'visible');
        const box = r.getBoundingClientRect();
        const x = e && e.clientX !== undefined ? e.clientX : box.left + box.width / 2, y = e && e.clientY !== undefined ? e.clientY : box.top + 20;
        tampilTip(isi(b.i), x, y);
      };
      r.addEventListener('pointermove', on); r.addEventListener('pointerdown', on); r.addEventListener('focus', () => on());
      r.addEventListener('pointerleave', () => { garis.setAttribute('visibility', 'hidden'); sembunyiTip(); });
      r.addEventListener('blur', () => { garis.setAttribute('visibility', 'hidden'); sembunyiTip(); });
    });
  }

  // ---------- kurva rencana penarikan ----------
  function renderKurva(A) {
    const kotak = $('#gKurva'); kotak.innerHTML = '';
    const W = Math.max(300, kotak.clientWidth || 600), H = W < 520 ? 230 : W < 700 ? 320 : 400;
    const m = { l: W < 520 ? 40 : 52, r: 16, t: 18, b: 28 };
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H }, kotak);
    const ada = D.realisasi.ada && !filterRinci(), M = D.realisasi.bulan || 0;
    const paguK = A.K.pagu, rpd = A.rpd;
    const kum = []; rpd.reduce((a, v, i) => (kum[i] = a + v), 0);
    const band = pw / 12, cx = i => m.l + band * i + band / 2;
    const pesan = $('#pesanKurva');
    pesan.hidden = !filterRinci();
    if (filterRinci()) pesan.textContent = 'Rencana penarikan di ADK dirinci per kegiatan dan jenis belanja. Filter sumber dana, RO, dan akun tidak diterapkan pada grafik ini.';
    const g = svg('g', { class: 'grid' }, s);
    for (let i = 1; i < 12; i += 2) svg('rect', { class: 'kolom-buku', x: m.l + band * i, y: m.t, width: band, height: ph }, g);
    kotak.querySelectorAll('.cap-grafik').forEach(n => n.remove());
    let capEl = null;
    if (modeKurva === 'kum') {
      const realPct = persen(A.K.real, paguK);
      const top = Math.max(100, ada ? Math.ceil(realPct / 25) * 25 : 100);
      const y = v => m.t + ph - (v / top) * ph;
      for (let v = 0; v <= top; v += 25) { svg('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v) }, g); svg('text', { x: m.l - 8, y: y(v) + 4, 'text-anchor': 'end' }, s).textContent = v + '%'; }
      const pts = kum.map((v, i) => [cx(i), y(persen(v, paguK))]);
      const area = `M${cx(0)},${y(0)}L` + pts.map(p => p.join(',')).join('L') + `L${cx(11)},${y(0)}Z`;
      svg('path', { d: area, class: 'g-rpd-area' }, s);
      svg('path', { d: 'M' + pts.map(p => p.join(',')).join('L'), class: 'g-rpd-garis' }, s);
      svg('line', { x1: m.l, x2: W - m.r, y1: y(0), y2: y(0), class: 'dasar' }, g);
      pts.forEach(p => svg('circle', { cx: p[0], cy: p[1], r: 3, class: 'g-rpd-titik' }, s));
      if (ada && M) {
        const rx = cx(M - 1), ry = y(realPct);
        svg('line', { x1: rx, x2: rx, y1: ry + 8, y2: y(0), class: 'g-real-garis' }, s);
        svg('circle', { cx: rx, cy: ry, r: 7, class: 'g-real' }, s);
        // cap stempel di bawah-kiri titik: garis rencana naik ke kanan atas, jadi sisi bawah-kiri kosong
        capEl = document.createElement('span');
        capEl.className = 'cap cap-grafik';
        capEl.textContent = 'Realisasi ' + fp(realPct);
        capEl.dataset.x = rx; capEl.dataset.y = ry; capEl.dataset.w = W;
        kotak.appendChild(capEl);
        const sk = kotak.clientWidth / W || 1;
        const lebar = capEl.offsetWidth;
        let left = rx * sk - lebar - 16; if (left < m.l * sk) left = rx * sk + 16;
        capEl.style.left = left + 'px'; capEl.style.top = (ry * sk + 14) + 'px';
      }
      BLS.forEach((b, i) => { if (W > 460 || i % 2 === 0) svg('text', { x: cx(i), y: H - 8, 'text-anchor': 'middle' }, s).textContent = b; });
      pasangHover(s, BLS.map((b, i) => ({ i, x: m.l + band * i, w: band, y0: m.t, h: ph, cx: cx(i), label: `${BLN[i]}: rencana kumulatif ${fp(persen(kum[i], paguK))}` })), i =>
        `<b>${BLN[i]} ${esc(D.ta)}</b>` + br('var(--c-rpd)', 'Rencana bulan ini', rp(rpd[i])) + br('', 'Rencana kumulatif', rp(kum[i])) + br('', '% kumulatif pagu', fp(persen(kum[i], paguK))) +
        (ada && i === M - 1 ? br('var(--c-real)', 'Realisasi s.d. ' + tglTeks(D.realisasi.tgl), rp(A.K.real)) + br('', '% realisasi pagu', fp(realPct)) : ''));
      $('#legKurva').innerHTML = `<span><i style="background:var(--c-rpd)"></i>Rencana penarikan kumulatif</span>` + (ada ? `<span><i class="titik" style="background:var(--c-real)"></i>Realisasi s.d. ${esc(tglTeks(D.realisasi.tgl))}</span>` : '');
      $('#ketKurva').textContent = `Garis menunjukkan rencana penarikan kumulatif terhadap pagu ${rp(paguK)}; titik menunjukkan realisasi terakhir.`;
    } else {
      const sk = skalaBulat(Math.max(...rpd));
      const y = v => m.t + ph - (v / sk.max) * ph;
      sk.ticks.forEach(v => { svg('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v) }, g); svg('text', { x: m.l - 8, y: y(v) + 4, 'text-anchor': 'end' }, s).textContent = ringkas(v); });
      const bw = Math.min(24, band * 0.62);
      rpd.forEach((v, i) => svg('path', { d: kolomPath(cx(i) - bw / 2, y(v), bw, y(0) - y(v), 4), class: 'g-rpd-kolom' }, s));
      svg('line', { x1: m.l, x2: W - m.r, y1: y(0), y2: y(0), class: 'dasar' }, g);
      const imax = rpd.indexOf(Math.max(...rpd));
      if (rpd[imax] > 0) svg('text', { x: cx(imax), y: y(rpd[imax]) - 7, 'text-anchor': 'middle', class: 'lbl-kuat' }, s).textContent = ringkas(rpd[imax]);
      BLS.forEach((b, i) => { if (W > 460 || i % 2 === 0) svg('text', { x: cx(i), y: H - 8, 'text-anchor': 'middle' }, s).textContent = b; });
      pasangHover(s, BLS.map((b, i) => ({ i, x: m.l + band * i, w: band, y0: m.t, h: ph, cx: cx(i), label: `${BLN[i]}: rencana ${rp(rpd[i])}` })), i =>
        `<b>${BLN[i]} ${esc(D.ta)}</b>` + br('var(--c-rpd)', 'Rencana penarikan', rp(rpd[i])) + br('', '% dari pagu', fp(persen(rpd[i], paguK))));
      $('#legKurva').innerHTML = '';
      $('#ketKurva').textContent = 'Rencana penarikan yang dijadwalkan satker untuk tiap bulan, dalam rupiah.';
    }
    kotak.setAttribute('aria-label', 'Rencana penarikan ' + BLS.map((b, i) => `${b} ${ringkas(rpd[i])}`).join(', '));
    $('#tblKurva').innerHTML = `<table class="data"><thead><tr><th>Bulan</th><th>Rencana</th><th>Kumulatif</th><th>% pagu</th></tr></thead><tbody>` +
      BLN.map((b, i) => `<tr><td>${b}</td><td>${rpPenuh(rpd[i])}</td><td>${rpPenuh(kum[i])}</td><td>${fp(persen(kum[i], paguK))}</td></tr>`).join('') + '</tbody></table>';
    G.kurva(s, capEl);
  }
  document.querySelectorAll('[data-kurva]').forEach(b => b.addEventListener('click', () => {
    modeKurva = b.dataset.kurva;
    document.querySelectorAll('[data-kurva]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    renderKurva(terakhir);
  }));

  // ---------- revisi ----------
  function renderRevisi() {
    const d = D.dim, RV = D.revisi;
    const daftar = $('#daftarRev'), kotak = $('#gRev');
    if (F.satker >= 0) {
      kotak.innerHTML = ''; kotak.hidden = true; daftar.hidden = false;
      const idx = RV.s.map((s, i) => i).filter(i => RV.s[i] === F.satker).sort((a, b) => RV.rev[b] - RV.rev[a]);
      $('#judulRev').textContent = 'Riwayat revisi satker';
      $('#ketRev').textContent = idx.length - 1 > 0 ? `${idx.length - 1} kali revisi sejak DIPA awal` : 'Belum ada revisi';
      daftar.innerHTML = idx.map((i, n) => {
        const sebelum = idx[n + 1] !== undefined ? RV.pagu[idx[n + 1]] : null;
        const dl = sebelum === null ? null : RV.pagu[i] - sebelum;
        return `<li><span><span class="cap${RV.rev[i] ? '' : ' cap-hijau'}">${RV.rev[i] ? 'Rev ' + RV.rev[i] : 'Awal'}</span></span><span><span class="angka">${rpPenuh(RV.pagu[i])}</span><br><span class="tg">${tglId(RV.tgl[i]) || 'tanggal tidak tercatat'}</span></span>
          <span class="dl ${dl > 0 ? 'naik-teks' : dl < 0 ? 'turun-teks' : ''}">${dl === null ? 'DIPA awal' : dl === 0 ? 'pagu tetap' : (dl > 0 ? '+' : '−') + ringkas(Math.abs(dl))}</span></li>`;
      }).join('');
      G.daftar(daftar.children);
      return;
    }
    kotak.hidden = false; daftar.hidden = true;
    $('#judulRev').textContent = 'Riwayat revisi DIPA';
    const hit = new Map();
    for (let i = 0; i < RV.s.length; i++) {
      if (!RV.rev[i] || !satOk(RV.s[i])) continue;
      const m = String(RV.tgl[i]).slice(0, 7); if (!m) continue;
      hit.set(m, (hit.get(m) || 0) + 1);
    }
    const bulan = [...hit.keys()].sort();
    const totalRev = [...hit.values()].reduce((a, b) => a + b, 0);
    $('#ketRev').textContent = `${nf0.format(totalRev)} revisi menurut bulan terbit ADK`;
    kotak.innerHTML = '';
    if (!bulan.length) { kotak.innerHTML = '<p class="catatan">Tidak ada revisi untuk filter ini.</p>'; return; }
    // isi bulan yang kosong di antaranya
    const semua = []; let [y, mo] = bulan[0].split('-').map(Number); const [y2, m2] = bulan[bulan.length - 1].split('-').map(Number);
    while (y < y2 || (y === y2 && mo <= m2)) { semua.push(`${y}-${String(mo).padStart(2, '0')}`); mo++; if (mo > 12) { mo = 1; y++; } }
    const nilai = semua.map(k => hit.get(k) || 0);
    const W = Math.max(300, kotak.clientWidth || 600), H = W < 520 ? 220 : 340;
    const m = { l: 40, r: 12, t: 18, b: 28 }, pw = W - m.l - m.r, ph = H - m.t - m.b;
    const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H }, kotak);
    const sk = skalaBulat(Math.max(...nilai));
    const yy = v => m.t + ph - (v / sk.max) * ph;
    const g = svg('g', { class: 'grid' }, s);
    sk.ticks.forEach(v => { svg('line', { x1: m.l, x2: W - m.r, y1: yy(v), y2: yy(v) }, g); svg('text', { x: m.l - 8, y: yy(v) + 4, 'text-anchor': 'end' }, s).textContent = nf0.format(v); });
    const band = pw / semua.length, bw = Math.min(24, band * 0.62), cx = i => m.l + band * i + band / 2;
    const imax = nilai.indexOf(Math.max(...nilai));
    nilai.forEach((v, i) => svg('path', { d: kolomPath(cx(i) - bw / 2, yy(v), bw, yy(0) - yy(v), 4), class: 'g-kolom' + (i === imax ? ' puncak' : '') }, s));
    svg('line', { x1: m.l, x2: W - m.r, y1: yy(0), y2: yy(0), class: 'dasar' }, g);
    svg('text', { x: cx(imax), y: yy(nilai[imax]) - 7, 'text-anchor': 'middle', class: 'lbl-kuat' }, s).textContent = nf0.format(nilai[imax]);
    const lbl = k => { const [a, b] = k.split('-'); return BLS[+b - 1] + ' ' + a.slice(2); };
    const lompat = Math.ceil(semua.length / Math.max(1, Math.floor(pw / 54)));
    semua.forEach((k, i) => { if (i % lompat === 0) svg('text', { x: cx(i), y: H - 8, 'text-anchor': 'middle' }, s).textContent = lbl(k); });
    pasangHover(s, semua.map((k, i) => ({ i, x: m.l + band * i, w: band, y0: m.t, h: ph, cx: cx(i), label: `${lbl(k)}: ${nilai[i]} revisi` })), i => {
      const [a, b] = semua[i].split('-'); return `<b>${BLN[+b - 1]} ${a}</b>` + br(i === imax ? 'var(--bata)' : 'var(--k0)', 'ADK revisi terbit', nf0.format(nilai[i]));
    });
    G.kolom(s);
    kotak.setAttribute('aria-label', 'Revisi per bulan: ' + semua.map((k, i) => `${lbl(k)} ${nilai[i]}`).join(', '));
  }
  // ---------- profil satker ----------
  function renderProfil(A) {
    const p = $('#profil');
    if (F.satker < 0) { p.hidden = true; return; }
    const d = D.dim, s = F.satker, sk = d.satker;
    const nRo = new Set(); for (let i = 0; i < D.baris.s.length; i++) if (D.baris.s[i] === s && D.baris.pagu[i] > 0) nRo.add(D.baris.ro[i]);
    const kew = sk.dekon[s] === '1' ? 'Kantor Pusat' : sk.dekon[s] === '2' ? 'Kantor Daerah' : sk.dekon[s] ? 'Kewenangan ' + sk.dekon[s] : '';
    p.hidden = false;
    p.innerHTML = `<div><h2>${esc(sk.n[s])}</h2><div class="meta">
      <span>Kode <b>${esc(sk.k[s])}</b></span>${sk.prov[s] >= 0 ? `<span>${esc(d.prov.n[sk.prov[s]])}</span>` : ''}${sk.jenis[s] >= 0 ? `<span>${esc(d.jenis[sk.jenis[s]])}</span>` : ''}${kew ? `<span>${kew}</span>` : ''}
      <span>DIPA <b>${sk.rev[s] ? 'revisi ke-' + sk.rev[s] : 'awal'}</b>${sk.tgl[s] ? ' · ' + tglId(sk.tgl[s]) : ''}</span><span><b>${nRo.size}</b> RO</span>
      ${sk.pnbp[s] ? `<span>Target PNBP <b>${rp(sk.pnbp[s])}</b></span>` : ''}</div></div>
      <button type="button" class="tbl" data-hapus-satker>Tutup satker</button>`;
  }
  $('#profil').addEventListener('click', e => { if (e.target.closest('[data-hapus-satker]')) setF('satker', F.satker); });

  // ---------- distribusi capaian satker ----------
  const EMBER = [
    { n: 'Sesuai atau melampaui rencana', k: '≥ 100%', min: 100, max: Infinity, w: 'var(--c-rpd)' },
    { n: 'Sedikit di bawah rencana', k: '90–100%', min: 90, max: 100, w: 'var(--k1)' },
    { n: 'Tertinggal', k: '75–90%', min: 75, max: 90, w: 'var(--k2)' },
    { n: 'Jauh tertinggal', k: '< 75%', min: -Infinity, max: 75, w: 'var(--merah)' }
  ];
  const emberDari = c => EMBER.findIndex(e => c >= e.min && c < e.max);
  function renderDistribusi(A) {
    const hit = EMBER.map(() => 0); let tot = 0;
    for (let s = 0; s < D.dim.satker.k.length; s++) {
      if (!satOk(s) || A.renc.satker[s] <= 0) continue;
      hit[emberDari((A.real.satker[s] / A.renc.satker[s]) * 100)]++; tot++;
    }
    const maks = Math.max(1, ...hit);
    $('#distribusi').innerHTML = EMBER.map((e, i) => `<li><button type="button" data-ember="${i}" aria-pressed="${ember === i}">
      <span class="nm">${e.n} <span class="catatan">${e.k}</span></span><span class="angka"><b>${nf0.format(hit[i])}</b> satker</span>
      <span class="bar" style="width:${(hit[i] / maks) * 100}%;background:${e.w}" aria-hidden="true"></span></button></li>`).join('');
    $('#ketDistribusi').textContent = D.realisasi.ada ? `${nf0.format(tot)} satker, realisasi dibanding rencana s.d. ${BLN[A.M - 1]}. Pilih untuk melihat satkernya.` : 'Realisasi belum tersedia.';
    G.batang($('#distribusi'));
  }
  $('#distribusi').addEventListener('click', e => {
    const b = e.target.closest('[data-ember]'); if (!b) return;
    const i = +b.dataset.ember; ember = ember === i ? -1 : i;
    tabCap = 'satker'; document.querySelectorAll('#tabCap button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.t === 'satker')));
    batasCap = 15; renderDistribusi(terakhir); renderCapaian(terakhir); renderChips();
    if (ember >= 0) $('#judulCap').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  });

  // ---------- tabel capaian rencana ----------
  const NAMA_CAP = { satker: 'satker', giat: 'kegiatan', jb: 'jenis belanja' };
  function barisCapaian(A) {
    const d = D.dim, out = [];
    const info = { satker: i => [d.satker.k[i], d.satker.n[i]], giat: i => [d.giat.k[i], d.giat.n[i]], jb: i => [d.jb.k[i], d.jb.n[i]] }[tabCap];
    const rc = A.renc[tabCap], rl = A.real[tabCap];
    for (let i = 0; i < rc.length; i++) {
      if (rc[i] <= 0 && rl[i] <= 0) continue;
      if (tabCap === 'satker' && !satOk(i)) continue;
      const c = rc[i] > 0 ? (rl[i] / rc[i]) * 100 : null;
      if (tabCap === 'satker' && ember >= 0 && (c === null || emberDari(c) !== ember)) continue;
      const [kode, nama] = info(i);
      out.push({ i, kode, nama, renc: rc[i], real: rl[i], sel: rl[i] - rc[i], cap: c, rev: tabCap === 'satker' ? d.satker.rev[i] : null });
    }
    return out;
  }
  function renderCapaian(A) {
    let rows = barisCapaian(A); const total = rows.length;
    if (cariCap) { const q = cariCap.toLowerCase(); rows = rows.filter(r => r.nama.toLowerCase().includes(q) || String(r.kode).toLowerCase().includes(q)); }
    const k = urutCap.kol, a = urutCap.arah;
    rows.sort((x, y) => (k === 'nama' ? x.nama.localeCompare(y.nama, 'id') : (x[k] ?? -1) - (y[k] ?? -1)) * a);
    terakhirCap = rows;
    const ada = D.realisasi.ada, bl = BLS[A.M - 1];
    const kol = [['nama', NAMA_CAP[tabCap][0].toUpperCase() + NAMA_CAP[tabCap].slice(1)], ['renc', 'Rencana s.d. ' + bl], ['real', 'Realisasi'], ['sel', 'Selisih'], ['cap', 'Capaian rencana']];
    if (tabCap === 'satker') kol.push(['rev', 'Revisi']);
    const sembunyi = { real: 'sembunyi-hp', sel: 'sembunyi-hp', rev: 'sembunyi-hp' };
    const th = kol.map(([c, l]) => `<th class="${sembunyi[c] || ''}" aria-sort="${urutCap.kol === c ? (urutCap.arah < 0 ? 'descending' : 'ascending') : 'none'}"><button type="button" data-urut="${c}">${l}</button></th>`).join('');
    const pilih = { satker: F.satker, giat: F.giat, jb: F.jb }[tabCap];
    const body = rows.slice(0, batasCap).map(r => `<tr tabindex="0" data-pilih="${r.i}" aria-selected="${pilih === r.i}">
      <td><span class="nm-utama">${esc(r.nama)}</span><span class="nm-kode">${esc(r.kode)}</span></td>
      <td title="${rpPenuh(r.renc)}">${ringkas(r.renc)}</td>
      <td class="sembunyi-hp" title="${rpPenuh(r.real)}">${ada ? ringkas(r.real) : '–'}</td>
      <td class="sembunyi-hp ${r.sel < 0 ? 'td-blokir' : 'naik-teks'}" title="${rpPenuh(r.sel)}">${ada ? (r.sel < 0 ? '−' : '+') + ringkas(Math.abs(r.sel)) : '–'}</td>
      <td>${ada && r.cap !== null ? `<span class="persen-sel">${fp(r.cap)}<span class="mini" aria-hidden="true"><b style="transform:scaleX(${Math.min(100, Math.max(0, r.cap)) / 100});background:${EMBER[emberDari(r.cap)].w}"></b></span></span>` : '–'}</td>
      ${tabCap === 'satker' ? `<td class="sembunyi-hp">${r.rev}</td>` : ''}</tr>`).join('');
    $('#tblCap').innerHTML = `<thead><tr>${th}</tr></thead><tbody>${body || `<tr><td colspan="${kol.length}" class="kosong-sel">Tidak ada baris untuk filter ini.</td></tr>`}</tbody>`;
    $('#jumlahCap').textContent = (cariCap ? `${nf0.format(rows.length)} dari ${nf0.format(total)} ${NAMA_CAP[tabCap]}` : `${nf0.format(total)} ${NAMA_CAP[tabCap]}`) + (ember >= 0 ? ` · ${EMBER[ember].n.toLowerCase()}` : '');
    $('#bEmber').hidden = ember < 0;
    $('#kakiCap').textContent = rows.length > batasCap ? `Menampilkan ${nf0.format(batasCap)} dari ${nf0.format(rows.length)}` : '';
    $('#bLagiCap').hidden = rows.length <= batasCap;
    G.tabel($('#tblCap'));
  }
  let terakhirCap = [];
  $('#tabCap').addEventListener('click', e => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    tabCap = b.dataset.t; batasCap = 15; cariCap = ''; $('#cariCap').value = ''; if (tabCap !== 'satker') ember = -1;
    document.querySelectorAll('#tabCap button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    render();
  });
  $('#bEmber').addEventListener('click', () => { ember = -1; renderDistribusi(terakhir); renderCapaian(terakhir); renderChips(); });
  $('#tblCap').addEventListener('click', e => {
    const s = e.target.closest('[data-urut]');
    if (s) { const c = s.dataset.urut; urutCap = urutCap.kol === c ? { kol: c, arah: -urutCap.arah } : { kol: c, arah: c === 'nama' || c === 'cap' ? 1 : -1 }; renderCapaian(terakhir); return; }
    const r = e.target.closest('[data-pilih]'); if (r) setF(tabCap, +r.dataset.pilih);
  });
  $('#tblCap').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-pilih]')) { e.preventDefault(); setF(tabCap, +e.target.dataset.pilih); } });
  let tCariCap; $('#cariCap').addEventListener('input', e => { clearTimeout(tCariCap); tCariCap = setTimeout(() => { cariCap = e.target.value.trim(); batasCap = 15; renderCapaian(terakhir); }, 120); });
  $('#bLagiCap').addEventListener('click', () => { batasCap += 100; renderCapaian(terakhir); });

  // ---------- target output ----------
  const median = arr => { const a = arr.filter(v => isFinite(v) && v > 0).sort((x, y) => x - y); if (!a.length) return 0; const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  const fVol = v => (Math.abs(v - Math.round(v)) < 1e-9 ? nf0.format(v) : nf2.format(v));
  function renderOutput(A) {
    const d = D.dim, ro = F.ro;
    let rows = [], kol;
    if (ro < 0) {
      for (let i = 0; i < d.ro.k.length; i++) {
        if (!A.roSat[i] && A.roPagu[i] <= 0) continue;
        const v = A.roVol[i], p = A.roPagu[i];
        // output teknis: bukan layanan dukungan manajemen (output EBA-EBD, mis. Layanan Perkantoran) dan target > 1 satuan per satker
        if (modeOut === 'teknis' && (/^\d+\.EB/.test(d.ro.k[i]) || !(A.roSat[i] && v / A.roSat[i] > 1))) continue;
        rows.push({ i, kode: d.ro.k[i], nama: d.ro.n[i], sat: d.ro.sat[i] || '-', vol: v, pagu: p, unit: v > 0 ? p / v : null, nsat: A.roSat[i] });
      }
      kol = [['nama', 'Rincian output'], ['vol', 'Target'], ['pagu', 'Pagu'], ['unit', 'Pagu per satuan'], ['nsat', 'Satker']];
      $('#judulOutKecil').textContent = (modeOut === 'teknis' ? 'Output teknis: RO di luar layanan dukungan manajemen, dengan target lebih dari satu satuan per satker. ' : 'Seluruh RO dalam cakupan, termasuk layanan dukungan. ') + 'Pilih RO untuk membandingkan pagu per satuan antar-satker.';
    } else {
      for (let s = 0; s < d.satker.k.length; s++) {
        const v = A.satRoVol[s], p = A.satRoPagu[s];
        if (!satOk(s) || (v <= 0 && p <= 0)) continue;
        rows.push({ i: s, kode: d.satker.k[s], nama: d.satker.n[s], vol: v, pagu: p, unit: v > 0 ? p / v : null });
      }
      const med = median(rows.map(r => r.unit));
      rows.forEach(r => { r.rasio = med && r.unit ? r.unit / med : null; });
      kol = [['nama', 'Satker'], ['vol', 'Target (' + (d.ro.sat[ro] || 'satuan') + ')'], ['pagu', 'Pagu'], ['unit', 'Pagu per satuan'], ['rasio', 'Terhadap median']];
      $('#judulOutKecil').innerHTML = `<b>${esc(d.ro.k[ro])} ${esc(d.ro.n[ro])}</b> · median pagu per satuan <b>${med ? rp(med) : '–'}</b> per ${esc(d.ro.sat[ro] || 'satuan')}`;
    }
    const total = rows.length;
    if (cariOut) { const q = cariOut.toLowerCase(); rows = rows.filter(r => r.nama.toLowerCase().includes(q) || String(r.kode).toLowerCase().includes(q)); }
    const k = urutOut.kol in (rows[0] || {}) ? urutOut.kol : 'pagu', a = urutOut.arah;
    rows.sort((x, y) => (k === 'nama' ? x.nama.localeCompare(y.nama, 'id') : (x[k] ?? -1) - (y[k] ?? -1)) * a);
    terakhirOut = { rows, kol, ro };
    const sembunyi = { pagu: 'sembunyi-hp', nsat: 'sembunyi-hp', vol: 'sembunyi-hp' };
    const th = kol.map(([c, l]) => `<th class="${sembunyi[c] || ''}" aria-sort="${k === c ? (a < 0 ? 'descending' : 'ascending') : 'none'}"><button type="button" data-urut="${c}">${esc(l)}</button></th>`).join('');
    const body = rows.slice(0, batasOut).map(r => ro < 0
      ? `<tr tabindex="0" data-pilih="${r.i}"><td><span class="nm-utama">${esc(r.nama)}</span><span class="nm-kode">${esc(r.kode)}</span></td>
         <td class="sembunyi-hp">${fVol(r.vol)} <span class="catatan">${esc(r.sat)}</span></td><td class="sembunyi-hp" title="${rpPenuh(r.pagu)}">${ringkas(r.pagu)}</td>
         <td>${r.unit ? rp(r.unit) : '–'}<span class="nm-kode">per ${esc(r.sat)}</span></td><td class="sembunyi-hp">${nf0.format(r.nsat)}</td></tr>`
      : `<tr tabindex="0" data-satker="${r.i}" aria-selected="${F.satker === r.i}"><td><span class="nm-utama">${esc(r.nama)}</span><span class="nm-kode">${esc(r.kode)}</span></td>
         <td class="sembunyi-hp">${fVol(r.vol)}</td><td class="sembunyi-hp" title="${rpPenuh(r.pagu)}">${ringkas(r.pagu)}</td><td>${r.unit ? rp(r.unit) : '–'}</td>
         <td>${r.rasio ? `<span class="persen-sel ${r.rasio >= 1.5 ? 'td-blokir' : ''}">${nf1.format(r.rasio)}×<span class="mini" aria-hidden="true"><b style="transform:scaleX(${Math.min(1, r.rasio / 3)});background:${r.rasio >= 1.5 ? 'var(--merah)' : r.rasio <= .67 ? 'var(--k1)' : 'var(--k0)'}"></b></span></span>` : '–'}</td></tr>`).join('');
    $('#tblOut').innerHTML = `<thead><tr>${th}</tr></thead><tbody>${body || `<tr><td colspan="${kol.length}" class="kosong-sel">Tidak ada RO untuk filter ini.</td></tr>`}</tbody>`;
    $('#jumlahOut').textContent = cariOut ? `${nf0.format(rows.length)} dari ${nf0.format(total)}` : `${nf0.format(total)} ${ro < 0 ? 'RO' : 'satker'}`;
    $('#bKembaliRo').hidden = ro < 0; $('#segOut').hidden = ro >= 0;
    $('#kakiOut').textContent = rows.length > batasOut ? `Menampilkan ${nf0.format(batasOut)} dari ${nf0.format(rows.length)}` : '';
    $('#bLagiOut').hidden = rows.length <= batasOut;
    G.tabel($('#tblOut'));
  }
  let terakhirOut = { rows: [], kol: [], ro: -1 };
  document.querySelectorAll('[data-out]').forEach(b => b.addEventListener('click', () => {
    modeOut = b.dataset.out; batasOut = 15; document.querySelectorAll('[data-out]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); renderOutput(terakhir);
  }));
  $('#tblOut').addEventListener('click', e => {
    const s = e.target.closest('[data-urut]');
    if (s) { const c = s.dataset.urut; urutOut = urutOut.kol === c ? { kol: c, arah: -urutOut.arah } : { kol: c, arah: c === 'nama' ? 1 : -1 }; renderOutput(terakhir); return; }
    const r = e.target.closest('[data-pilih]'); if (r) { urutOut = { kol: 'rasio', arah: -1 }; setF('ro', +r.dataset.pilih); $('#judulOut').scrollIntoView({ block: 'start' }); return; }
    const t = e.target.closest('[data-satker]'); if (t) setF('satker', +t.dataset.satker);
  });
  $('#tblOut').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr[tabindex]')) { e.preventDefault(); e.target.click(); } });
  $('#bKembaliRo').addEventListener('click', () => { urutOut = { kol: 'pagu', arah: -1 }; setF('ro', F.ro); });
  let tCariOut; $('#cariOut').addEventListener('input', e => { clearTimeout(tCariOut); tCariOut = setTimeout(() => { cariOut = e.target.value.trim(); batasOut = 15; renderOutput(terakhir); }, 120); });
  $('#bLagiOut').addEventListener('click', () => { batasOut += 100; renderOutput(terakhir); });

  // ---------- revisi: peringkat ----------
  function renderTop() {
    const d = D.dim.satker;
    const lingkup = d.k.map((_, i) => i).filter(i => F.satker >= 0 ? (F.prov < 0 || d.prov[i] === F.prov) : satOk(i));
    let idx, nilai, label;
    if (modeTop === 'geser') {
      idx = lingkup.filter(i => !isNaN(paguAwal[i])).sort((a, b) => Math.abs(d.pagu[b] - paguAwal[b]) - Math.abs(d.pagu[a] - paguAwal[a])).slice(0, 8);
      nilai = i => Math.abs(d.pagu[i] - paguAwal[i]);
      label = i => `<span class="cap ${d.pagu[i] >= paguAwal[i] ? 'cap-hijau' : ''}">${bertanda(d.pagu[i] - paguAwal[i])}</span>`;
      $('#ketTop').textContent = 'Selisih pagu revisi terakhir terhadap DIPA awal';
    } else {
      idx = lingkup.sort((a, b) => d.rev[b] - d.rev[a] || d.pagu[b] - d.pagu[a]).slice(0, 8);
      nilai = i => d.rev[i];
      label = i => `<span class="cap">${d.rev[i]} revisi</span>`;
      $('#ketTop').textContent = 'Satker dengan revisi DIPA paling sering';
    }
    const maks = Math.max(1, ...idx.map(nilai));
    $('#topRev').innerHTML = idx.map(i => `<li><button type="button" data-satker="${i}" aria-pressed="${F.satker === i}"><span class="nm">${esc(d.n[i])}</span>${label(i)}
      <span class="bar" style="width:${(nilai(i) / maks) * 100}%" aria-hidden="true"></span></button></li>`).join('') || '<li class="catatan">Tidak ada satker.</li>';
    G.batang($('#topRev'));
  }
  document.querySelectorAll('[data-top]').forEach(b => b.addEventListener('click', () => {
    modeTop = b.dataset.top; document.querySelectorAll('[data-top]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); renderTop();
  }));
  $('#topRev').addEventListener('click', e => { const b = e.target.closest('[data-satker]'); if (b) { setF('satker', +b.dataset.satker); $('#profil').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); } });

  // ---------- CSV ----------
  function unduhCsv(nama, kepala, isi) {
    const sel = v => { const t = String(v ?? ''); return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const filt = Object.keys(F).filter(k => F[k] >= 0).map(k => `${k}=${KODE[k]()[F[k]]}`).join(' ');
    const teks = '\ufeff' + `# TELAAH ATR/BPN - ${nama}${filt ? ' - filter ' + filt : ''}\n` + kepala.join(';') + '\n' + isi.map(r => r.map(sel).join(';')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([teks], { type: 'text/csv;charset=utf-8' }));
    a.download = `telaah-${D.ta}-${nama.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const koma = v => (v === null || v === undefined ? '' : (+v).toFixed(2).replace('.', ','));
  $('#bUnduhCap').addEventListener('click', () => unduhCsv(`capaian rencana per ${NAMA_CAP[tabCap]}`,
    ['Kode', 'Nama', 'Rencana s.d. ' + BLN[terakhir.M - 1], 'Realisasi', 'Selisih', '% Capaian'].concat(tabCap === 'satker' ? ['Revisi'] : []),
    terakhirCap.map(r => [r.kode, r.nama, r.renc, r.real, r.sel, koma(r.cap)].concat(tabCap === 'satker' ? [r.rev] : []))));
  $('#bUnduhOut').addEventListener('click', () => {
    const { rows, ro } = terakhirOut;
    if (ro < 0) unduhCsv('target output per RO', ['Kode RO', 'Rincian output', 'Satuan', 'Target', 'Pagu', 'Pagu per satuan', 'Jumlah satker'], rows.map(r => [r.kode, r.nama, r.sat, koma(r.vol), r.pagu, koma(r.unit), r.nsat]));
    else unduhCsv(`target output RO ${D.dim.ro.k[ro]} per satker`, ['Kode satker', 'Satker', 'Target', 'Pagu', 'Pagu per satuan', 'Rasio terhadap median'], rows.map(r => [r.kode, r.nama, koma(r.vol), r.pagu, koma(r.unit), koma(r.rasio)]));
  });

  // ---------- tema ----------
  $('#bTema').addEventListener('click', () => {
    const gelap = document.documentElement.dataset.theme !== 'dark';
    document.documentElement.dataset.theme = gelap ? 'dark' : 'light';
    try { localStorage.setItem('siperi-theme', gelap ? 'dark' : 'light'); } catch (e) { /* abaikan */ }
    document.querySelector('meta[name=theme-color]').content = gelap ? '#131816' : '#f3f2ec';
  });
  if (document.documentElement.dataset.theme === 'dark') document.querySelector('meta[name=theme-color]').content = '#131816';

  // ---------- laci admin ----------
  const laci = $('#laci'), bingkai = $('#laciBingkai');
  let perluMuat = false;
  function bukaAdmin(e) {
    if (e) e.preventDefault();
    if (!bingkai.src) bingkai.src = bingkai.dataset.src;
    laci.showModal();
    if (window.gsap && !matchMedia('(prefers-reduced-motion: reduce)').matches) gsap.fromTo(laci, { x: 48, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: .45, ease: 'power3.out', clearProps: 'transform' });
  }
  $('#bAdmin').addEventListener('click', bukaAdmin);
  document.addEventListener('click', e => { if (e.target.closest('[data-buka-admin]')) bukaAdmin(e); });
  $('#bTutupLaci').addEventListener('click', () => laci.close());
  laci.addEventListener('click', e => { if (e.target === laci) laci.close(); });
  laci.addEventListener('close', () => { if (perluMuat) location.reload(); });
  addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== bingkai.contentWindow || !e.data) return;
    if (e.data.telaah === 'terbit' || e.data.telaah === 'pulih') { perluMuat = true; $('#laciKaki').hidden = false; }
    if (e.data.telaah === 'tutup') laci.close();
  });
  if (/[#&]admin\b/.test(location.hash)) bukaAdmin();

  // ---------- render ----------
  let terakhir = null;
  function render() {
    const A = hitung(); terakhir = A;
    renderChips(); renderPembuka(A); renderProfil(A); renderKurva(A); renderDistribusi(A); renderCapaian(A); renderRevisi(); renderTop(); renderOutput(A); tulisHash();
  }
  let lebarLama = 0;
  new ResizeObserver(() => { const w = $('#gKurva').clientWidth; if (D && terakhir && Math.abs(w - lebarLama) > 8) { lebarLama = w; renderKurva(terakhir); renderRevisi(); } }).observe($('#gKurva'));
  addEventListener('hashchange', () => { if (!D || /admin/.test(location.hash)) return; F = { ...F0 }; bacaHash(); isiFilter(); render(); });

  muat();
})();
