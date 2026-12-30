// Membaca tabel penanda tangan pada Form/BA Penelitian langsung dari gambar halaman,
// jadi berlaku juga untuk hasil scan. Ciri formulir: baris judul berwarna, garis tegak
// antarkolom, dan kolom "Tanda Tangan" paling kanan.
// masukan: { d: piksel RGBA, w, h }, skala piksel per poin, kotak teks yang diabaikan.
// keluaran: { sel: [{ y0, y1, x0, x1, luas, sisa }], badan } diurutkan dari atas.
export function bacaTabelBA({ d, w, h }, skala, abaikan = []) {
  const at = (x, y) => (y * w + x) * 4;
  const warna = (x, y) => { const i = at(x, y), a = Math.max(d[i], d[i + 1], d[i + 2]), b = Math.min(d[i], d[i + 1], d[i + 2]); return a - b > 45 && a > 70; };
  const min = (x, y) => { const i = at(x, y); return Math.min(d[i], d[i + 1], d[i + 2]); };

  // 1. Pita judul: baris piksel yang sebagian besar berwarna dari ujung ke ujung.
  const baris = [];
  for (let y = 0; y < h; y++) {
    // Rentang terpanjang yang padat warna; celah kecil (teks, garis kolom) dimaafkan.
    let mulai = -1, akhir = -1, isi = 0, terbaik = null;
    const tutup = () => { if (mulai >= 0 && (!terbaik || akhir - mulai > terbaik.x1 - terbaik.x0)) terbaik = { x0: mulai, x1: akhir, isi }; };
    for (let x = 0; x < w; x++) {
      if (!warna(x, y)) continue;
      if (mulai < 0 || x - akhir > 22 * skala) { tutup(); mulai = x; isi = 0; }
      akhir = x; isi++;
    }
    tutup();
    baris.push(terbaik && terbaik.x1 - terbaik.x0 > 0.45 * w && terbaik.isi > 0.55 * (terbaik.x1 - terbaik.x0) ? terbaik : null);
  }
  const pita = [];
  for (let y = 0; y < h; y++) {
    if (!baris[y]) continue;
    const p = pita[pita.length - 1];
    if (p && y - p.y1 <= 2 * skala) { p.y1 = y; p.xs0.push(baris[y].x0); p.xs1.push(baris[y].x1); }
    else pita.push({ y0: y, y1: y, xs0: [baris[y].x0], xs1: [baris[y].x1] });
  }
  const tengah = a => a.sort((p, q) => p - q)[a.length >> 1];
  const judul = pita.filter(p => p.y1 - p.y0 > 4 * skala).map(p => ({ y0: p.y0, y1: p.y1, x0: tengah(p.xs0), x1: tengah(p.xs1) }));

  // 2. Garis tegak: berapa jauh garis menerus dari y, ke arah tertentu, boleh sedikit miring.
  const contoh = []; for (let y = 0; y < h; y += 9) for (let x = 0; x < w; x += 9) contoh.push(min(x, y));
  const kertas = contoh.sort((a, b) => a - b)[Math.floor(contoh.length * 0.7)];
  const gelap = (x, y) => x >= 0 && x < w && y >= 0 && y < h && min(x, y) < kertas - 40;
  const telusur = (x, y, arah) => {
    let celah = 0, akhir = y, n = 0;
    for (; y >= 0 && y < h && celah <= 2 * skala; y += arah) {
      let ada = false;
      for (const dx of [0, -1, 1, -2, 2]) if (gelap(x + dx, y)) { x += Math.sign(dx); ada = true; break; }
      if (ada) { akhir = y; celah = 0; n++; } else celah++;
    }
    return { akhir, panjang: Math.abs(akhir - (y - arah * celah)) || n, n };
  };
  const garis = (p, y, arah) => {
    const minimum = 9 * skala, ada = [];
    for (let x = p.x0 - 3 * skala | 0; x <= p.x1 + 3 * skala; x++) {
      if (!gelap(x, y) && !gelap(x, y + arah * skala)) continue;
      const t = telusur(x, y, arah);
      if (t.n < minimum) continue;
      const s = ada[ada.length - 1];
      if (s && x - s.x <= 4 * skala) { if (t.n > s.n) Object.assign(s, { akhir: t.akhir, n: t.n }); s.x = x; }
      else ada.push({ x, akhir: t.akhir, n: t.n });
    }
    return ada;
  };

  const sel = [];
  let badan = false;
  const buatSel = (p, arah, batas) => {
    const y = arah > 0 ? p.y1 + 2 * skala : p.y0 - 2 * skala;
    const g = garis(p, y, arah), lebar = p.x1 - p.x0;
    const kanan = g.filter(k => k.x > p.x1 - 0.03 * lebar);
    const kiri = g.filter(k => k.x < p.x0 + 0.62 * lebar);
    const panjang = [...kiri, ...kanan].map(k => k.akhir).sort((a, b) => a - b), ujung = panjang[panjang.length >> 1];
    const bawah = arah > 0 ? Math.min(ujung, batas) : p.y0, atas = arah > 0 ? p.y1 : Math.max(ujung, batas);
    if (bawah - atas < 9 * skala) return null;
    // Batas kiri kolom ttd harus setinggi baris; goresan ttd jarang begitu.
    const pisah = g.filter(k => k.x > p.x0 + 0.62 * lebar && k.x < p.x1 - 0.09 * lebar && k.n > 0.9 * (bawah - atas - 4 * skala));
    if (kiri.length < 3 || !(kanan.length + pisah.length)) return null;
    const x0 = pisah.length ? pisah[pisah.length - 1].x : p.x1 - 0.18 * lebar;
    return { x0, x1: p.x1, y0: atas, y1: bawah };
  };
  judul.forEach((p, i) => {
    const berikut = judul[i + 1];
    if (!sel.length && i === 0) { // baris pertama yang judulnya tertinggal di halaman sebelumnya
      const s = buatSel(p, -1, 0);
      if (s && buatSel(p, 1, berikut ? berikut.y0 : h)) sel.push(s);
    }
    const s = buatSel(p, 1, berikut ? berikut.y0 : h);
    // Pita bukan tabel (mis. "Catatan Penelitian"): yang di atasnya isi formulir, bukan penanda tangan.
    if (s) sel.push(s); else { badan = true; sel.length = 0; }
  });
  const kiriTtd = Math.min(...sel.map(s => s.x0));
  for (const s of sel) if (s.x0 - kiriTtd < 0.5 * (s.x1 - kiriTtd)) s.x0 = kiriTtd;

  // 3. Tinta di kolom ttd, tanpa cap/coretan yang meluber dari sel tetangga.
  sel.forEach((s, i) => Object.assign(s, tinta(s, i > 0, i < sel.length - 1)));
  return { sel, badan };

  function tinta(s, adaAtas, adaBawah) {
    const tepi = 2.5 * skala, x0 = Math.round(s.x0 + tepi), x1 = Math.round(Math.min(w, s.x1 - tepi)), y0 = Math.round(s.y0 + tepi), y1 = Math.round(s.y1 - tepi);
    const W = x1 - x0, H = y1 - y0;
    if (W < 8 || H < 8) return { luas: 0, sisa: 0, ragu: false };
    const nilai = []; for (let y = y0; y < y1; y += 3) for (let x = x0; x < x1; x += 3) nilai.push(min(x, y));
    const batas = nilai.sort((a, b) => a - b)[Math.floor(nilai.length * 0.7)] - 45; // relatif terhadap warna kertas
    const m = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (min(x0 + x, y0 + y) < batas) m[y * W + x] = 1;
    for (const k of abaikan) for (let y = Math.max(0, Math.floor(k.y - k.h - y0)); y < Math.min(H, k.y + 0.3 * k.h - y0); y++)
      for (let x = Math.max(0, Math.floor(k.x0 - x0 - 2)); x < Math.min(W, k.x1 - x0 + 2); x++) m[y * W + x] = 0;
    // Komponen terhubung dengan jangkauan ~1,5 poin, supaya cap yang putus-putus tetap satu kesatuan.
    const r = Math.max(1, Math.round(1.5 * skala)), sudah = new Uint8Array(W * H);
    let luas = 0, sisa = 0, dasar = 0, puncak = H;
    for (let i = 0; i < m.length; i++) {
      if (!m[i] || sudah[i]) continue;
      const antre = [i]; sudah[i] = 1;
      let n = 0, a = H, b = 0, kiri = W, kanan = 0;
      while (antre.length) {
        const j = antre.pop(), x = j % W, y = (j - x) / W;
        n++; if (y < a) a = y; if (y > b) b = y; if (x < kiri) kiri = x; if (x > kanan) kanan = x;
        for (let q = Math.max(0, y - r); q <= Math.min(H - 1, y + r); q++) for (let p = Math.max(0, x - r); p <= Math.min(W - 1, x + r); p++) {
          const k = q * W + p; if (m[k] && !sudah[k]) { sudah[k] = 1; antre.push(k); }
        }
      }
      const pt = n / (skala * skala);
      if (pt < 0.8) continue; // bintik
      if (b - a > 0.85 * H && kanan - kiri < 2 * skala) continue; // garis kolom
      if (kanan - kiri > 0.85 * W && b - a < 2 * skala) continue; // garis baris
      luas += pt;
      const luberAtas = adaAtas && a <= r && b < 0.62 * H, luberBawah = adaBawah && b >= H - 1 - r && a > 0.62 * H;
      if (!luberAtas && !luberBawah) { sisa += pt; dasar = Math.max(dasar, b); puncak = Math.min(puncak, a); }
    }
    // Ragu: sisa tinta menempel di bagian atas saja, bisa jadi potongan cap dari sel di atasnya.
    return { luas: Math.round(luas), sisa: Math.round(sisa), ragu: adaAtas && puncak < 0.25 * H && dasar < 0.62 * H };
  }
}
