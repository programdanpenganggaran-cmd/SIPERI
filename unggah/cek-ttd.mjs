// Cek keberadaan tanda tangan pada PDF, sepenuhnya di browser (pdf.js + canvas).
// Hanya menjawab "ada / belum lengkap / perlu dicek", BUKAN asli atau palsu.
// Pemakaian: cekTtd(pdfjs, Uint8Array, { butuh: 1 | 2 })

import { bacaTabelBA } from './tabel-ba.mjs';

const SKALA = 2;              // piksel per poin
const MIN_TINTA = 30;         // luas tinta minimum (pt persegi) agar dianggap coretan
const BULAN = 'Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember';
const RX_NIP = /\bNIP\b[\s.:]*\d[\d\s]{7,}/i;
const RX_TANGGAL = new RegExp('^[A-Z][A-Za-z .]{2,30},\\s*(\\d{1,2})?\\s*(' + BULAN + ')\\s+20\\d\\d', 'i');
const RX_TTE = /ditandatangani\s*secara\s*elektronik/i;

export const STATUS = { ADA: 'ADA', KURANG: 'BELUM_LENGKAP', CEK: 'PERLU_DICEK' };

export function hitungTandaTanganDigital(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  if (!/\/ByteRange\s*\[/.test(s)) return 0;
  const sub = s.match(/\/SubFilter\s*\/[A-Za-z0-9.]+/g) || [];
  const paraf = (s.match(/\/Reason\s*\(\s*Paraf/gi) || []).length; // e-Office: "Paraf Pemeriksaan" belum berarti surat ditandatangani
  return Math.max(0, sub.filter(x => !/RFC3161/.test(x)).length - paraf); // RFC3161 = cap waktu, bukan penanda tangan
}

function susunBaris(pdfjs, isi, vp) {
  const kata = isi.items.filter(i => i.str && i.str.trim()).map(i => {
    const t = pdfjs.Util.transform(vp.transform, i.transform);
    const h = Math.hypot(t[2], t[3]) || 8;
    return { s: i.str, x0: t[4], x1: t[4] + i.width * SKALA, y: t[5], h };
  }).sort((a, b) => a.y - b.y || a.x0 - b.x0);
  const baris = [];
  for (const k of kata) {
    const b = baris.find(b => Math.abs(b.y - k.y) < 0.5 * k.h && k.x0 - b.x1 < 1.5 * k.h && b.x0 - k.x1 < 1.5 * k.h);
    if (b) { b.bagian.push(k); b.x0 = Math.min(b.x0, k.x0); b.x1 = Math.max(b.x1, k.x1); b.h = Math.max(b.h, k.h); }
    else baris.push({ bagian: [k], x0: k.x0, x1: k.x1, y: k.y, h: k.h });
  }
  for (const b of baris) b.s = b.bagian.sort((a, c) => a.x0 - c.x0).map(k => k.s).join(' ').replace(/\s+/g, ' ').trim();
  return { kata, baris };
}

// Halaman hasil scan: gambarnya menutupi hampir seluruh halaman, atau teksnya lapisan OCR tak terlihat.
// Teks OCR sering salah letak dan salah baca, jadi tidak boleh dipakai mencari kolom ttd.
// Mengembalikan juga ada tidaknya gambar di halaman.
async function periksaIsi(pdfjs, page) {
  const { OPS, Util } = pdfjs, { fnArray, argsArray } = await page.getOperatorList();
  const [a, b, c, d] = page.view, halaman = Math.abs((c - a) * (d - b));
  const luas = m => Math.abs(m[0] * m[3] - m[1] * m[2]);
  let ctm = [1, 0, 0, 1, 0, 0], mode = 0, gambar = 0, tampak = 0, samar = 0;
  const tumpuk = [];
  fnArray.forEach((fn, i) => {
    const arg = argsArray[i];
    if (fn === OPS.save) tumpuk.push([ctm, mode]);
    else if (fn === OPS.restore) { if (tumpuk.length) [ctm, mode] = tumpuk.pop(); }
    else if (fn === OPS.transform) ctm = Util.transform(ctm, arg);
    else if (fn === OPS.paintFormXObjectBegin) { tumpuk.push([ctm, mode]); if (arg[0]) ctm = Util.transform(ctm, arg[0]); }
    else if (fn === OPS.paintFormXObjectEnd) { if (tumpuk.length) [ctm, mode] = tumpuk.pop(); }
    else if (fn === OPS.setTextRenderingMode) mode = arg[0];
    else if (fn === OPS.showText) { if (mode === 3) samar++; else tampak++; }
    else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintImageMaskXObject) gambar += luas(ctm);
    else if (fn === OPS.paintImageXObjectRepeat) gambar += luas(ctm) * Math.abs(arg[1] * arg[2]) * arg[3].length / 2;
    else if (fn === OPS.paintInlineImageXObjectGroup) for (const x of arg[1]) gambar += luas(ctm) * luas(x.transform);
  });
  return { scan: gambar > 0.6 * halaman || samar > tampak, adaGambar: gambar > 0 };
}

async function gambar(page, vp) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  // Mode layar pdf.js berhenti saat tab disembunyikan (requestAnimationFrame), mode cetak tidak.
  // Pengunggah sering pindah tab, jadi gambar ulang dengan mode cetak bila itu terjadi.
  for (let intent = document.hidden ? 'print' : 'display'; ; intent = 'print') {
    const kerja = page.render({ canvasContext: ctx, viewport: vp, background: '#fff', intent });
    const sembunyi = () => { if (document.hidden && intent === 'display') kerja.cancel(); };
    document.addEventListener('visibilitychange', sembunyi);
    try { await kerja.promise; break; }
    catch (e) { if (intent === 'print' || e.name !== 'RenderingCancelledException') throw e; }
    finally { document.removeEventListener('visibilitychange', sembunyi); }
  }
  return { ctx, w: c.width, h: c.height };
}

// Luas tinta (pt persegi) di dalam kotak, tanpa teks ketikan dan garis tabel.
function luasTinta(g, kata, kotak) {
  const x0 = Math.max(0, Math.floor(kotak.x0)), y0 = Math.max(0, Math.floor(kotak.y0));
  const w = Math.min(g.w, Math.ceil(kotak.x1)) - x0, h = Math.min(g.h, Math.ceil(kotak.y1)) - y0;
  if (w < 8 || h < 8) return 0;
  const d = g.ctx.getImageData(x0, y0, w, h).data, m = new Uint8Array(w * h);
  for (let i = 0; i < m.length; i++) {
    const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2];
    if (Math.min(r, gg, b) < 190) m[i] = 1;
  }
  for (const k of kata) {
    const a = Math.max(0, Math.floor(k.x0 - x0 - 2)), z = Math.min(w, Math.ceil(k.x1 - x0 + 2));
    const p = Math.max(0, Math.floor(k.y - k.h - y0)), q = Math.min(h, Math.ceil(k.y + 0.3 * k.h - y0));
    for (let y = p; y < q; y++) for (let x = a; x < z; x++) m[y * w + x] = 0;
  }
  const hapus = [];
  const telusur = (n, len, at) => {
    for (let i = 0; i < n; i++) for (let j = 0, s = 0; j <= len; j++) {
      if (j < len && m[at(i, j)]) continue;
      if (j - s > 0.4 * len) for (let k = s; k < j; k++) hapus.push(at(i, k));
      s = j + 1;
    }
  };
  telusur(h, w, (y, x) => y * w + x);
  telusur(w, h, (x, y) => y * w + x);
  for (const i of hapus) m[i] = 0;
  let n = 0; for (const v of m) n += v;
  return Math.round(n / (SKALA * SKALA));
}

// Hasil scan tidak punya teks yang bisa dipercaya, tetapi cap dan ttd basah hampir selalu biru/ungu.
// Mengembalikan luas (pt persegi) gumpalan tinta biru/ungu terbesar yang bentuknya seperti cap/ttd, 0 bila tidak ada.
// Kop surat (atas), slogan (bawah), dan sel tabel berwarna (padat) tidak dihitung.
export function tintaBiru({ d, w, h }, skala = SKALA) {
  const P = 4, W = Math.floor(w / P), H = Math.floor(h / P), isi = new Uint8Array(W * H);
  for (let y = Math.floor(0.2 * H); y < Math.floor(0.92 * H); y++) for (let x = 0; x < W; x++) {
    let n = 0;
    for (let q = 0; q < P; q++) for (let p = 0; p < P; p++) {
      const i = ((y * P + q) * w + x * P + p) * 4, r = d[i], gg = d[i + 1], b = d[i + 2];
      if (b - Math.min(r, gg) > 35 && b >= r && b > gg + 12 && gg - r < 0.6 * (b - r) && Math.min(r, gg) < 190) n++; // biru muda (slogan kop) tidak ikut
    }
    isi[y * W + x] = n;
  }
  const r = Math.max(1, Math.round(4 * skala / P)), sudah = new Uint8Array(W * H);
  let terbesar = 0;
  for (let i = 0; i < isi.length; i++) {
    if (!isi[i] || sudah[i]) continue;
    const antre = [i]; sudah[i] = 1;
    let n = 0, sel = 0, x0 = W, x1 = 0, y0 = H, y1 = 0;
    while (antre.length) {
      const j = antre.pop(), x = j % W, y = (j - x) / W;
      n += isi[j]; sel++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (let q = Math.max(0, y - r); q <= Math.min(H - 1, y + r); q++) for (let p = Math.max(0, x - r); p <= Math.min(W - 1, x + r); p++) {
        const k = q * W + p; if (isi[k] && !sudah[k]) { sudah[k] = 1; antre.push(k); }
      }
    }
    const lebar = (x1 - x0 + 1) * P / skala, tinggi = (y1 - y0 + 1) * P / skala, luas = n / (skala * skala);
    if (lebar < 25 || tinggi < 18 || lebar > 260 || tinggi > 150 || luas < 60) continue;
    if (luas / (lebar * tinggi) > 0.5) continue;       // bidang berwarna, bukan goresan
    terbesar = Math.max(terbesar, luas);
  }
  return Math.round(terbesar);
}

// BA Penelitian: baca tabel penanda tangannya dari gambar, berlaku untuk scan maupun PDF biasa.
// null = tabelnya tidak dikenali, serahkan ke cara umum.
async function cekBA(pdfjs, doc, butuh) {
  const sel = [], rinci = [];
  let scan = false;
  for (let n = doc.numPages; n >= 1 && sel.length < butuh; n--) {
    const page = await doc.getPage(n), vp = page.getViewport({ scale: SKALA });
    const g = await gambar(page, vp);
    const { d, w, h } = { d: g.ctx.getImageData(0, 0, g.w, g.h).data, w: g.w, h: g.h };
    const t = bacaTabelBA({ d, w, h }, SKALA);
    if (t.sel.length) scan = scan || (await periksaIsi(pdfjs, page)).scan;
    g.ctx.canvas.width = 0; page.cleanup();
    sel.unshift(...t.sel.map(s => ({ ...s, hal: n })));
    if (t.badan && sel.length) break; // sudah sampai isi formulir
  }
  if (!sel.length) return null;
  let ada = 0, ragu = 0;
  for (const s of sel) {
    const status = s.sisa >= 25 && !s.ragu ? 'ada' : s.sisa > 12 ? 'ragu' : 'kosong';
    if (status === 'ada') ada++; else if (status === 'ragu') ragu++;
    rinci.push(`hal ${s.hal} kolom ttd: ${status} (${s.sisa})`);
  }
  const status = ada >= butuh ? STATUS.ADA : ada + ragu >= butuh || (scan && sel.length < butuh) ? STATUS.CEK : STATUS.KURANG;
  if (sel.length < butuh) rinci.push(`hanya ${sel.length} kolom ttd ditemukan`);
  return { status, jenis: ada ? 'GAMBAR' : '', jumlah: Math.min(ada, butuh), butuh, rinci };
}

export async function cekTtd(pdfjs, bytes, { butuh = 1 } = {}) {
  const rinci = [];
  const digital = hitungTandaTanganDigital(bytes);
  if (digital >= butuh) return { status: STATUS.ADA, jenis: 'TTE', jumlah: digital, butuh, rinci: ['tanda tangan digital'] };

  let doc;
  try { doc = await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise; }
  catch (e) { return { status: STATUS.CEK, jenis: '', jumlah: 0, butuh, rinci: ['PDF tidak dapat dibaca: ' + e.name] }; }

  if (butuh > 1 && !digital) {
    let ba = null;
    try { ba = await cekBA(pdfjs, doc, butuh); } catch (e) { console.warn('Tabel BA tidak terbaca:', e); }
    if (ba) { await doc.destroy(); return ba; }
  }

  let jumlah = digital, jenis = digital ? 'TTE' : '', scan = 0, kolom = 0, bergambar = 0;
  try {
    for (let n = doc.numPages; n >= 1 && jumlah < butuh; n--) {
      const page = await doc.getPage(n), vp = page.getViewport({ scale: SKALA });
      const { kata, baris } = susunBaris(pdfjs, await page.getTextContent(), vp);
      const isi = await periksaIsi(pdfjs, page);
      // Cap/ttd biru di halaman tanpa teks andal. Halaman sampul dilewati karena biasanya memuat logo.
      const cariBiru = async () => {
        if (butuh > 1 || (n === 1 && doc.numPages > 1)) return;
        const g = await gambar(page, vp), luas = tintaBiru({ d: g.ctx.getImageData(0, 0, g.w, g.h).data, w: g.w, h: g.h });
        g.ctx.canvas.width = 0;
        if (luas) { jumlah++; jenis = 'GAMBAR'; rinci.push(`hal ${n}: tinta biru ${luas}`); }
      };
      if (isi.scan || kata.reduce((a, k) => a + k.s.trim().length, 0) < 30) { scan++; await cariBiru(); page.cleanup(); continue; }
      if (isi.adaGambar) bergambar++;

      const tte = (baris.slice().sort((a, b) => a.y - b.y).map(b => b.s).join(' ').match(new RegExp(RX_TTE, 'gi')) || []).length;
      const kepala = baris.filter(b => /^Tanda\s*Tangan$/i.test(b.s)).sort((a, b) => a.y - b.y);
      const kotak = [];
      if (kepala.length) {
        kepala.forEach((b, i) => {
          const bawah = Math.min(b.y + 70 * SKALA, kepala[i + 1] ? kepala[i + 1].y - 1.8 * b.h : Infinity);
          const tengah = (b.x0 + b.x1) / 2;
          kotak.push({ x0: tengah - 45 * SKALA, x1: tengah + 45 * SKALA, y0: b.y + 0.9 * b.h, y1: bawah, hal: n });
        });
      } else {
        const pembuka = baris.filter(b => /bertanda\s*tangan\s*di\s*bawah/i.test(b.s));
        const nip = baris.filter(b => RX_NIP.test(b.s) && !pembuka.some(p => b.y > p.y && b.y - p.y < 90 * SKALA));
        const jangkar = nip.map(b => {
          const k = { x0: b.x0 - 60 * SKALA, x1: b.x1 + 60 * SKALA, y0: b.y - b.h - 90 * SKALA, y1: b.y - b.h, hal: n };
          // Ttd ada di bawah baris "Kota, tanggal"; di atasnya bisa berupa tepi tabel (mis. matriks SAKTI).
          for (const t of baris) if (RX_TANGGAL.test(t.s) && t.x1 > k.x0 && t.x0 < k.x1 && t.y > k.y0 && t.y < k.y1 - 15 * SKALA) k.y0 = t.y;
          return k;
        });
        const tanggal = nip.length ? [] : baris.filter(b => RX_TANGGAL.test(b.s) && b.s.length < 60);
        tanggal.forEach(b => jangkar.push({ x0: b.x0 - 60 * SKALA, x1: b.x1 + 60 * SKALA, y0: b.y, y1: b.y + 130 * SKALA, hal: n }));
        kotak.push(...jangkar);
      }
      if (kotak.length) {
        kolom += kotak.length;
        const g = await gambar(page, vp);
        for (const k of kotak) {
          const luas = luasTinta(g, kata, k);
          rinci.push(`hal ${n}: tinta ${luas}`);
          if (luas >= MIN_TINTA) { jumlah++; jenis = jenis || 'GAMBAR'; }
        }
        g.ctx.canvas.width = 0;
      } else if (isi.adaGambar) await cariBiru();
      if (tte && jumlah < butuh) { jumlah += tte; jenis = 'TTE_TANPA_SERTIFIKAT'; rinci.push(`hal ${n}: tulisan TTE`); }
      page.cleanup();
    }
  } finally { await doc.destroy(); }

  if (jumlah >= butuh) return { status: STATUS.ADA, jenis, jumlah, butuh, rinci };
  if (scan) return { status: STATUS.CEK, jenis, jumlah, butuh, rinci: [...rinci, `${scan} halaman hasil scan`] };
  if (!kolom) {
    rinci.push('kolom tanda tangan tidak ditemukan');
    // Ada gambar yang bisa jadi ttd tetapi tempatnya tidak dikenali: jangan menuduh kosong.
    if (bergambar) return { status: STATUS.CEK, jenis, jumlah, butuh, rinci };
  }
  return { status: STATUS.KURANG, jenis, jumlah, butuh, rinci };
}
