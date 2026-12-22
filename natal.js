'use strict';
/* Tema Natal beranda SiPERI.
   Salju turun dari atas dengan arah acak (bergoyang dan terbawa angin), lalu mendarat dan menumpuk
   sebentar di garis timbunan salju sebelum mencair. Mengikuti tombol jeda animasi situs (kelas motion-ok). */
(() => {
  const hero = document.querySelector('.intro');
  if (!hero) return;
  const AKAR = 'natal/';
  const root = document.documentElement;
  root.classList.add('natal-aktif');

  const muat = src => { const img = new Image(); img.src = AKAR + src; return img; };
  const gambar = (src, kelas) => { const img = document.createElement('img'); img.src = AKAR + src; img.alt = ''; img.className = kelas; img.decoding = 'async'; return img; };

  const lapis = document.createElement('div');
  lapis.className = 'natal';
  lapis.setAttribute('aria-hidden', 'true');
  const kanvas = document.createElement('canvas');
  const ctx = kanvas.getContext('2d');
  const svgNS = 'http://www.w3.org/2000/svg';
  const tanah = document.createElementNS(svgNS, 'svg');
  tanah.classList.add('natal__tanah');
  tanah.innerHTML = '<defs><linearGradient id="natal-salju" x1="0" y1="0" x2="0" y2="1">'
    + '<stop offset="0" stop-color="#ffffff"/><stop offset=".35" stop-color="#f1f6fd"/><stop offset="1" stop-color="#dce8f7"/></linearGradient></defs>'
    + '<path class="isi" fill="url(#natal-salju)"/><path class="kilau" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".9"/>'
    + '<path class="bayang" fill="none" stroke="#b9cde6" stroke-width="2" opacity=".55"/>';
  // Kereta rusa dipecah jadi kereta Santa dan tiga rusa supaya tiap rusa bisa berlari bergantian.
  const kereta = document.createElement('div');
  kereta.className = 'natal__kereta';
  [['kereta-santa', 0, 35.385], ['rusa-1', 35.385, 55.192], ['rusa-2', 55.192, 76.731], ['rusa-3', 76.731, 100]].forEach(([src, dari, sampai]) => {
    const img = gambar(src + '.png', src === 'kereta-santa' ? 'natal__santa' : 'natal__rusa ' + src);
    img.style.left = dari + '%'; img.style.width = (sampai - dari) + '%';
    kereta.append(img);
  });
  const permen = [gambar('permen-1.png', 'natal__permen natal__permen--kiri'), gambar('permen-2.png', 'natal__permen')];
  lapis.append(kanvas, kereta, tanah, ...permen);
  hero.prepend(lapis);

  const kartu = document.getElementById('now-card');
  if (kartu) kartu.append(gambar('lonceng.png', 'natal__lonceng'));

  // Ikon salju untuk butiran besar; butiran kecil digambar sebagai titik lembut.
  const ikon = [
    { img: muat('salju-putih.png'), bobot: 6 },
    { img: muat('salju-biru-1.png'), bobot: 2 },
    { img: muat('salju-biru-2.png'), bobot: 2 },
    { img: muat('salju-biru-3.png'), bobot: 2 },
    { img: muat('salju-merah.png'), bobot: 1 }
  ];
  const totalBobot = ikon.reduce((s, i) => s + i.bobot, 0);
  const pilihIkon = () => { let r = Math.random() * totalBobot; for (const i of ikon) { if ((r -= i.bobot) < 0) return i.img; } return ikon[0].img; };
  const acak = (a, b) => a + Math.random() * (b - a);

  let W = 0, H = 0, dpr = 1, dasar = 0;
  const fase = [acak(0, 6.3), acak(0, 6.3), acak(0, 6.3)];
  // Garis timbunan salju: gelombang halus yang berbeda tiap kunjungan.
  const garis = x => dasar + Math.sin(x / W * 6.2 + fase[0]) * 11 + Math.sin(x / W * 13.5 + fase[1]) * 6 + Math.sin(x / W * 29 + fase[2]) * 3;

  function ukur() {
    const r = hero.getBoundingClientRect();
    W = r.width; H = r.height;
    dpr = Math.min(devicePixelRatio || 1, 2);
    kanvas.width = Math.round(W * dpr); kanvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cari = document.getElementById('hero-cari');
    const bawahCari = cari && cari.offsetParent ? cari.getBoundingClientRect().bottom - r.top : H * .7;
    dasar = Math.min(bawahCari + 22, H - 60);
    gambarTanah();
    taruhKereta(r);
  }

  function gambarTanah() {
    const langkah = 12, atas = [];
    for (let x = -langkah; x <= W + langkah; x += langkah) atas.push([x, garis(x)]);
    const jalur = atas.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)).join(' ');
    tanah.setAttribute('viewBox', `0 0 ${W} ${H}`);
    tanah.style.top = '0'; tanah.style.height = H + 'px';
    tanah.querySelector('.isi').setAttribute('d', jalur + ` L ${W + langkah} ${H} L ${-langkah} ${H} Z`);
    tanah.querySelector('.kilau').setAttribute('d', jalur);
    const bayang = atas.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + (y + 7).toFixed(1)).join(' ');
    tanah.querySelector('.bayang').setAttribute('d', bayang);
    // Permen ditancapkan di salju: satu di kiri, satu di antara kolom pencarian dan kartu.
    [[.035, -9, 1.05], [.545, 7, .9]].forEach(([fx, putar, skala], i) => {
      const x = W * fx, el = permen[i];
      const lebar = el.getBoundingClientRect().width || 50;
      el.style.left = (x - lebar / 2) + 'px';
      el.style.top = (garis(x) - lebar * 1.75 * skala + 16) + 'px';
      el.style.transform = `rotate(${putar}deg) scale(${skala})`;
    });
  }

  // Kereta rusa diam di kanan kata pertama judul ("Anggaran"), di ruang kosong baris pertama.
  function taruhKereta(r) {
    const kata = hero.querySelectorAll('h1 .kata');
    const pertama = kata[0];
    if (!pertama) { kereta.classList.remove('siap'); return; }
    const k = pertama.getBoundingClientRect();
    // Kartu "Bulan ini" hanya membatasi bila berada sejajar dengan judul (desktop), bukan di bawahnya (HP).
    const kr = kartu && kartu.offsetParent ? kartu.getBoundingClientRect() : null;
    const kartuKiri = kr && kr.top < k.bottom + 40 ? kr.left : r.right;
    const kedua = kata[1] && kata[1].getBoundingClientRect();
    const sebaris = kedua && Math.abs(kedua.top - k.top) < k.height / 2;
    let lebar = Math.min(k.height * 2.6, 250);
    let kiri, bawah;
    if (sebaris) { // Baris pertama tidak kosong: taruh di atas judul.
      kiri = k.left + k.width * .5; bawah = k.top - 8;
    } else {
      kiri = k.right + k.height * .35; bawah = k.top + k.height * .8;
    }
    lebar = Math.max(0, Math.min(lebar, kartuKiri - 24 - kiri, r.right - 12 - kiri));
    if (lebar < 70) { kereta.classList.remove('siap'); return; }
    Object.assign(kereta.style, { width: lebar + 'px', left: (kiri - r.left) + 'px', top: (bawah - r.top - lebar * .66) + 'px' });
    kereta.classList.add('siap');
  }

  // Tiga lapisan kedalaman: jauh (kecil, lambat, pudar) sampai dekat (besar, cepat).
  const butir = [];
  function buatButir(awal) {
    const dalam = Math.random();
    const besar = Math.random() < .1;
    return {
      x: acak(-40, W + 40),
      y: awal ? acak(-H * .2, dasar) : acak(-80, -10),
      r: besar ? acak(9, 17) * (.6 + dalam * .6) : acak(.9, 2.6) * (.6 + dalam * .8),
      vy: acak(18, 30) + dalam * 42,
      ayun: acak(10, 34) * (.5 + dalam),
      frek: acak(.35, 1.1),
      fase: acak(0, Math.PI * 2),
      putar: acak(0, Math.PI * 2),
      vputar: acak(-.9, .9),
      alfa: acak(.45, .95) * (.55 + dalam * .45),
      dalam,
      img: besar ? pilihIkon() : null,
      mendarat: 0,
      x0: 0
    };
  }

  function jumlahIdeal() { return Math.round(Math.min(250, Math.max(70, W * H / 6000))); }

  let terakhir = 0, waktu = 0, rafId = 0;
  function angin(t) { return Math.sin(t * .13) * 22 + Math.sin(t * .37 + 1.7) * 10; }

  function langkah(dt) {
    waktu += dt;
    const target = jumlahIdeal();
    while (butir.length < target) butir.push(buatButir(true));
    if (butir.length > target) butir.length = target;
    for (let i = 0; i < butir.length; i++) {
      const b = butir[i];
      if (b.mendarat) {
        b.mendarat += dt;
        if (b.mendarat > 4.5) butir[i] = buatButir(false);
        continue;
      }
      b.y += b.vy * dt;
      b.x0 += (angin(waktu) * (.4 + b.dalam)) * dt;
      b.putar += b.vputar * dt;
      const x = b.x + b.x0 + Math.sin(waktu * b.frek + b.fase) * b.ayun;
      if (x < -60) b.x += W + 100; else if (x > W + 60) b.x -= W + 100;
      if (b.y + b.r * .4 >= garis(x)) { b.mendarat = .001; b.xDarat = x; b.y = garis(x) - b.r * .35; }
    }
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    for (const b of butir) {
      const x = b.mendarat ? b.xDarat : b.x + b.x0 + Math.sin(waktu * b.frek + b.fase) * b.ayun;
      // Butiran yang mendarat diam sebentar lalu mencair perlahan.
      const a = b.mendarat ? b.alfa * Math.max(0, 1 - Math.max(0, b.mendarat - 1.5) / 3) : b.alfa;
      if (a <= 0) continue;
      ctx.globalAlpha = a;
      if (b.img && b.img.complete && b.img.naturalWidth) {
        const s = b.r * 2;
        ctx.save(); ctx.translate(x, b.y); ctx.rotate(b.putar);
        ctx.drawImage(b.img, -s / 2, -s / 2, s, s * b.img.naturalHeight / b.img.naturalWidth);
        ctx.restore();
      } else {
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  const gerakBoleh = () => root.classList.contains('motion-ok') && !document.hidden;
  function putar(t) {
    const dt = terakhir ? Math.min(.05, (t - terakhir) / 1000) : 0;
    terakhir = t;
    langkah(dt); render();
    rafId = gerakBoleh() ? requestAnimationFrame(putar) : 0;
  }
  function mulai() {
    if (rafId || !gerakBoleh()) { if (!rafId) { langkah(0); render(); } return; }
    terakhir = 0; rafId = requestAnimationFrame(putar);
  }

  ukur();
  // Lebar kata judul baru pasti setelah font Literata termuat.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(ukur);
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { ukur(); if (!rafId) render(); }).observe(hero);
  else addEventListener('resize', ukur);
  document.addEventListener('visibilitychange', mulai);
  addEventListener('siperi-motion', () => setTimeout(mulai, 0));
  for (const i of ikon) i.img.addEventListener('load', () => { if (!rafId) render(); }, { once: true });
  mulai();
})();
