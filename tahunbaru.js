'use strict';
/* Tema Tahun Baru beranda SiPERI.
   Roket naik dari balik siluet kota lalu mekar; secara berkala percikannya membentuk angka tahun.
   Posisi percikan dihitung langsung dari umurnya, jadi tidak ada jejak yang tertinggal di kanvas.
   Aktif otomatis 26 Desember sampai 10 Januari, di luar itu beranda tampil biasa;
   ?tahunbaru memaksa aktif, ?tahunbaru=0 mematikan.
   Mengikuti tombol jeda animasi situs (kelas motion-ok) dan berhenti saat hero tidak terlihat. */
(() => {
  const hero = document.querySelector('.intro');
  if (!hero) return;
  const q = new URLSearchParams(location.search);
  const kini = new Date(), bl = kini.getMonth() + 1, tgl = kini.getDate();
  const musim = (bl === 12 && tgl >= 26) || (bl === 1 && tgl <= 10);
  if (q.get('tahunbaru') === '0' || (!musim && !q.has('tahunbaru'))) return;
  const root = document.documentElement;
  const TAHUN = String(kini.getFullYear() + (bl > 6 ? 1 : 0));
  root.classList.add('tahunbaru-aktif');

  const lapis = document.createElement('div');
  lapis.className = 'tahunbaru';
  lapis.setAttribute('aria-hidden', 'true');
  const kanvas = document.createElement('canvas');
  const ctx = kanvas.getContext('2d');
  const kota = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  kota.classList.add('tahunbaru__kota');
  lapis.append(kanvas, kota);
  hero.prepend(lapis);

  const judul = hero.querySelector('h1');
  const ucapan = document.createElement('div');
  ucapan.className = 'tahunbaru-ucapan';
  ucapan.textContent = 'Selamat Tahun Baru ' + TAHUN;
  hero.insertBefore(ucapan, judul);

  const acak = (a, b) => a + Math.random() * (b - a);
  const pilih = a => a[Math.floor(Math.random() * a.length)];
  const EMAS = '255,214,122', KREM = '255,241,214', BIRU = '142,197,255', MERAH = '255,128,128', HIJAU = '140,232,196', UNGU = '196,170,255';
  const PADUAN = [[EMAS, KREM], [EMAS, MERAH], [BIRU, KREM], [MERAH, EMAS], [HIJAU, EMAS], [UNGU, BIRU], [EMAS, EMAS]];

  let W = 0, H = 0, ponsel = false, redup = null, angka = { x: 0, y: 0, l: 0, t: 0, titik: [] };

  function ukur() {
    const r = hero.getBoundingClientRect();
    if (!r.width) return;
    W = r.width; H = r.height; ponsel = W <= 700;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    kanvas.width = Math.round(W * dpr); kanvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Kembang api diredupkan di belakang teks supaya judul dan tautan tetap mudah dibaca.
    const kotak = [ucapan, judul, ...hero.querySelectorAll(':scope > p, .populer')].map(e => e.getBoundingClientRect()).filter(k => k.width);
    redup = { x1: Math.min(...kotak.map(k => k.left)) - r.left, x2: Math.max(...kotak.map(k => k.right)) - r.left,
      y1: Math.min(...kotak.map(k => k.top)) - r.top, y2: Math.max(...kotak.map(k => k.bottom)) - r.top };
    aturAngka(r);
    gambarKota();
  }

  // Tempat angka tahun: di atas kartu "Bulan ini" (desktop) atau di atas ucapan (ponsel).
  function aturAngka(r) {
    const kartu = document.getElementById('now-card');
    const k = kartu && kartu.offsetParent ? kartu.getBoundingClientRect() : null;
    const atas = ponsel ? 78 : 48;
    let x = W * .77, lebar = Math.min(400, W * .3), bawah = H * .3;
    if (ponsel) { x = W / 2; lebar = Math.min(W * .74, 300); bawah = 166; }
    else if (k) { x = k.left - r.left + k.width / 2; lebar = Math.min(400, k.width * .94); bawah = k.top - r.top - 22; }
    const ukuran = Math.min(lebar / 2.3, Math.max(60, (bawah - atas) / .74));
    const c = document.createElement('canvas'), L = Math.ceil(ukuran * 2.8), T = Math.ceil(ukuran * 1.2);
    c.width = L; c.height = T;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.font = `700 ${ukuran}px Gantari, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(TAHUN, L / 2, T / 2);
    const d = g.getImageData(0, 0, L, T).data, jarak = Math.max(3.6, ukuran / 30), titik = [];
    for (let py = 0; py < T; py += jarak) for (let px = 0; px < L; px += jarak) {
      if (d[(Math.floor(py) * L + Math.floor(px)) * 4 + 3] > 120) titik.push({ dx: px - L / 2, dy: py - T / 2, f: acak(0, 6.28), s: acak(0, .35), w: Math.random() < .78 ? EMAS : KREM });
    }
    angka = { x, y: (atas + bawah) / 2, l: ukuran * 2.3, t: ukuran * .74, titik };
  }

  // Siluet kota: acak dengan benih tetap supaya bentuknya sama di setiap kunjungan.
  function gambarKota() {
    let b = 2027; const rnd = () => (b = (b * 16807) % 2147483647) / 2147483647;
    const T = ponsel ? 150 : 185, monasX = W * (ponsel ? .74 : .615);
    const gedung = (min, max, lMin, lMax, jendela) => {
      let d = '', w = '';
      for (let x = -10; x < W + 10;) {
        const l = lMin + rnd() * (lMax - lMin), t = min + rnd() * (max - min), y = T - t, gaya = rnd();
        const dekatMonas = jendela && Math.abs(x + l / 2 - monasX) < (ponsel ? 44 : 84);
        if (!dekatMonas) {
          d += `M${x.toFixed(1)} ${T}V${y.toFixed(1)}`;
          if (gaya < .2) d += `h${(l * .25).toFixed(1)}v-9h${(l * .5).toFixed(1)}v9H${(x + l).toFixed(1)}`;
          else if (gaya < .35) d += `L${(x + l).toFixed(1)} ${(y - 12).toFixed(1)}`;
          else if (gaya < .5) d += `h${(l / 2 - 1).toFixed(1)}v-20h2v20H${(x + l).toFixed(1)}`;
          else d += `H${(x + l).toFixed(1)}`;
          d += `V${T}Z`;
          if (jendela) for (let wy = y + 9; wy < T - 8; wy += 10) for (let wx = x + 6; wx < x + l - 7; wx += 8) {
            const n = rnd();
            const diPetunjuk = Math.abs(wx - W / 2) < 100; // Tanpa jendela di belakang petunjuk gulir.
            if (n < .2 && !diPetunjuk) w += `<rect class="jendela${n < .012 ? ' kedip' : ''}" x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="3" height="4.5" opacity="${(.3 + rnd() * .5).toFixed(2)}"/>`;
          }
        }
        x += l + (jendela ? rnd() * 7 : 0);
      }
      return [d, w];
    };
    const [jauh] = gedung(T * .3, T * .62, 26, 62, false);
    const [dekat, jendela] = gedung(T * .12, T * .42, 30, 74, true);
    const s = T / 210;
    // Monas: pelataran, cawan, tugu meruncing, dan lidah api emas.
    const monas = `<g transform="translate(${monasX.toFixed(1)} ${T}) scale(${s})"><path class="dekat" d="M-70 0V-10H-46V-18H-14L-9 -34H-34L-42 -46H42L34 -34H9L14 -18H46V-10H70V0ZM-8 -46L-4 -168H4L8 -46ZM-10 -168H10L7 -175H-7Z"/>`
      + `<path fill="#ffd67a" d="M0 -204C7 -194 9 -186 5 -175H-5C-10 -184 -4 -192 0 -204Z"/></g>`;
    kota.setAttribute('viewBox', `0 0 ${W} ${T}`);
    kota.style.height = T + 'px';
    kota.innerHTML = `<path class="jauh" d="${jauh}"/><path class="dekat" d="${dekat}"/><path class="dekat" d="M0 ${T}V${T - 8}H${W}V${T}Z"/>${jendela}${monas}`;
  }

  // Faktor terang di posisi (x, y): 1 di langit kosong, turun halus di belakang teks dan di tepi atas (batas header).
  function terang(x, y) {
    const tepi = Math.max(0, Math.min(1, y / 60));
    if (!redup) return tepi;
    const jx = Math.max(redup.x1 - x, 0, x - redup.x2), jy = Math.max(redup.y1 - y, 0, y - redup.y2);
    return tepi * (.3 + .7 * Math.min(1, Math.hypot(jx, jy) / 60));
  }

  let waktu = 0, berikut = .2, antre = [], tahunMulai = 1.1;
  const roket = [], mekar = [];

  // Titik mekar dipilih di langit kosong: sela judul dan kartu, tepi kiri, serta sisi kanan.
  function sasaran() {
    if (ponsel) return [acak(.08, .92) * W, acak(80, 330)];
    const zona = pilih([[.5, .62, .14, .4], [.54, .61, .2, .62], [.54, .61, .5, .74], [.03, .4, .12, .2], [.9, .97, .16, .6], [.64, .74, .13, .24], [.66, .9, .72, .78]]);
    return [acak(zona[0], zona[1]) * W, Math.max(105, acak(zona[2], zona[3]) * H)];
  }

  function luncur(x, y, besar) {
    const dari = ponsel ? Math.min(H - 60, 760) : H - 70;
    roket.push({ x0: x + acak(-60, 60), y0: dari, x, y, mulai: waktu, lama: acak(.95, 1.25), besar });
  }

  function ledak(x, y, besar, umurAwal = 0) {
    const [w1, w2] = pilih(PADUAN), jenis = Math.random();
    const skala = (ponsel ? .66 : 1.12) * (besar || acak(.75, 1.2));
    const p = [];
    const tambah = (n, v, k, lama, warna, sebar, ekor, g) => {
      for (let i = 0; i < n; i++) {
        const a = i / n * 6.283 + acak(-.05, .05), c = v * skala * acak(1 - sebar, 1);
        p.push({ vx: Math.cos(a) * c, vy: Math.sin(a) * c, k, lama: lama * acak(.75, 1), w: warna, ekor, g, r: acak(1, 1.9) * (ponsel ? 1 : 1.35), f: acak(0, 6.28) });
      }
    };
    if (jenis < .3) { // Willow emas: menjuntai lama.
      tambah(80, 300, 1.7, 3.1, EMAS, .55, .34, 62); tambah(24, 130, 1.7, 2.4, KREM, .5, .25, 55);
    } else if (jenis < .55) { // Cincin dengan inti.
      tambah(52, 310, 2.1, 1.9, w1, .05, .16, 34); tambah(40, 150, 2.1, 1.7, w2, .5, .14, 34);
    } else { // Krisan penuh dua warna.
      tambah(74, 350, 2.2, 2.2, w1, .3, .2, 40); tambah(50, 220, 2.2, 1.9, w2, .6, .16, 40);
    }
    mekar.push({ x, y, mulai: waktu - umurAwal, p, w: w1, r: 190 * skala, lama: 3.2 });
  }

  function langkah(dt) {
    waktu += dt;
    if (waktu >= berikut) {
      luncur(...sasaran());
      if (Math.random() < .4) antre.push(waktu + .28);
      // Sesekali rentetan meriah, lalu jeda sejenak.
      if (Math.random() < .14) { for (let i = 1; i <= 5; i++) antre.push(waktu + i * .36); berikut = waktu + 2.4; }
      else berikut = waktu + acak(.4, .75);
    }
    antre = antre.filter(t => t > waktu || (luncur(...sasaran()), false));
    for (let i = roket.length; i--;) if (waktu - roket[i].mulai >= roket[i].lama) { const r = roket.splice(i, 1)[0]; ledak(r.x, r.y, r.besar); }
    for (let i = mekar.length; i--;) if (waktu - mekar[i].mulai > mekar[i].lama) mekar.splice(i, 1);
    if (waktu - tahunMulai > 15) tahunMulai = waktu;
  }

  function cahaya(x, y, r, w, a) {
    if (a <= .004) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${w},${a})`); g.addColorStop(1, `rgba(${w},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Garis percikan dikumpulkan per warna, tingkat terang, dan tebal, lalu digambar sekaligus: jauh lebih ringan.
  let ember = new Map();
  function garis(x1, y1, x2, y2, w, a, tebal) {
    const n = Math.round(a * 10);
    if (n < 1) return;
    const kunci = w + '|' + n + '|' + Math.round(tebal * 2);
    let e = ember.get(kunci);
    if (!e) ember.set(kunci, e = { w, a: n / 10, tebal: Math.max(1, Math.round(tebal * 2)) / 2, d: new Path2D() });
    e.d.moveTo(x1, y1); e.d.lineTo(x2, y2);
  }
  function tuangkan() {
    for (const e of ember.values()) { ctx.strokeStyle = `rgba(${e.w},${e.a})`; ctx.lineWidth = e.tebal; ctx.stroke(e.d); }
    ember = new Map();
  }

  // Titik cahaya angka tahun digambar sekali, lalu dicap berulang.
  const cap = {};
  for (const w of [EMAS, KREM]) {
    const c = cap[w] = document.createElement('canvas'); c.width = c.height = 24;
    const g = c.getContext('2d'), gr = g.createRadialGradient(12, 12, 0, 12, 12, 12);
    gr.addColorStop(0, `rgba(${w},1)`); gr.addColorStop(.36, `rgba(${w},1)`); gr.addColorStop(.46, `rgba(${w},.28)`); gr.addColorStop(1, `rgba(${w},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 24, 24);
  }

  function gambarMekar(m) {
    const t = waktu - m.mulai;
    const sinar = terang(m.x, m.y);
    if (t < 1.2) cahaya(m.x, m.y, m.r * 1.2, m.w, .24 * Math.exp(-t * 2.4) * (1 - t / 1.2) * sinar);
    if (t < .3) cahaya(m.x, m.y, 34, KREM, .9 * (1 - t / .3) * sinar);
    for (const q of m.p) {
      const sisa = 1 - t / q.lama;
      if (sisa <= 0) continue;
      const tempat = u => { const e = (1 - Math.exp(-q.k * u)) / q.k; return [m.x + q.vx * e, m.y + q.vy * e + q.g / q.k * (u - e) * 1.6]; };
      const [x, y] = tempat(t), [xa, ya] = tempat(Math.max(0, t - q.ekor * .45)), [xb, yb] = tempat(Math.max(0, t - q.ekor));
      let a = Math.min(1, sisa * 1.7) * terang(x, y);
      if (sisa < .45) a *= .65 + .35 * Math.sin(waktu * 19 + q.f);
      garis(xb, yb, xa, ya, q.w, a * .3, q.r);
      garis(xa, ya, x, y, q.w, a * .9, q.r);
      garis(x, y, x + .1, y + .1, '255,250,236', a, q.r * 1.3);
    }
  }

  // Angka tahun: mekar dari tengah, bertahan sambil berkelip, lalu luruh.
  function gambarAngka(t) {
    if (t < 0 || t > 12.6) return;
    if (t < 1.6) cahaya(angka.x, angka.y, angka.l * .8, EMAS, .26 * Math.exp(-t * 2));
    const redupAkhir = Math.max(0, t - 10.4);
    cahaya(angka.x, angka.y, angka.l * .75, EMAS, .07 * Math.min(1, t) * Math.max(0, 1 - redupAkhir));
    const r = ponsel ? 1.15 : 1.5;
    for (const q of angka.titik) {
      const u = Math.min(1, Math.max(0, (t - q.s) / 1.1)), e = 1 - Math.pow(1 - u, 4);
      const jatuh = Math.max(0, redupAkhir - q.s);
      const x = angka.x + q.dx * e + Math.sin(q.f) * jatuh * 12;
      const y = angka.y + q.dy * e + jatuh * jatuh * 34;
      const a = Math.min(1, u * 3) * Math.max(0, 1 - jatuh / 1.7) * (.72 + .28 * Math.sin(waktu * 4.2 + q.f));
      if (a <= 0) continue;
      ctx.globalAlpha = a;
      ctx.drawImage(cap[q.w], x - r * 2.5, y - r * 2.5, r * 5, r * 5);
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    for (const r of roket) {
      const di = u => { const e = 1 - Math.pow(1 - u, 2); return [r.x0 + (r.x - r.x0) * e, r.y0 + (r.y - r.y0) * e]; };
      const u = Math.min(1, (waktu - r.mulai) / r.lama);
      for (let i = 0; i < 6; i++) {
        const [x1, y1] = di(Math.max(0, u - i * .022)), [x2, y2] = di(Math.max(0, u - (i + 1) * .022));
        ctx.strokeStyle = `rgba(${EMAS},${((1 - i / 6) * .8 * (1 - u * .5) * terang(x1, y1)).toFixed(3)})`;
        ctx.lineWidth = 2 - i * .25; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
    }
    for (const m of mekar) gambarMekar(m);
    tuangkan();
    gambarAngka(waktu - tahunMulai);
    ctx.globalCompositeOperation = 'source-over';
  }

  // Animasi dijeda: satu pemandangan diam yang utuh, bukan langit kosong.
  function diam() {
    roket.length = mekar.length = 0; antre = [];
    waktu += 20; tahunMulai = waktu - 4; berikut = waktu + .4;
    const titik = ponsel ? [[.14, 120], [.88, 250]] : [[.5, H * .22], [.6, H * .42], [.95, H * .5], [.05, H * .16]];
    for (const [x, y] of titik) ledak(x * W, y, .85, .8);
    render();
  }

  let terakhir = 0, rafId = 0, terlihat = true;
  const boleh = () => root.classList.contains('motion-ok') && !document.hidden && terlihat;
  function putar(t) {
    if (!boleh()) { rafId = 0; if (!root.classList.contains('motion-ok')) diam(); return; }
    const dt = terakhir ? Math.min(.05, (t - terakhir) / 1000) : 0;
    terakhir = t;
    langkah(dt); render();
    rafId = requestAnimationFrame(putar);
  }
  function mulai() {
    if (rafId) return;
    if (boleh()) { terakhir = 0; rafId = requestAnimationFrame(putar); }
    else if (!root.classList.contains('motion-ok')) diam();
  }

  ukur();
  // Ukuran teks baru pasti setelah font termuat.
  if (document.fonts && document.fonts.ready) document.fonts.load('700 100px Gantari', TAHUN).catch(() => {}).then(() => document.fonts.ready).then(() => { ukur(); if (!rafId) mulai(); });
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { ukur(); if (!rafId) mulai(); }).observe(hero);
  else addEventListener('resize', ukur);
  if (typeof IntersectionObserver === 'function') new IntersectionObserver(e => { terlihat = e[e.length - 1].isIntersecting; mulai(); }).observe(hero);
  document.addEventListener('visibilitychange', mulai);
  addEventListener('siperi-motion', () => setTimeout(mulai, 0));
  mulai();
})();
