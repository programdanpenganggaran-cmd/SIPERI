/* Admin TELAAH: masuk, pilih arsip, jalankan mesin (Web Worker), periksa, terbitkan. */
(() => {
  'use strict';
  const CFG = window.TELAAH_CONFIG || {};
  const API = String(CFG.api || '').replace(/\/$/, '');
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf0 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const nf2 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const ringkas = n => { const a = Math.abs(n); return a >= 1e12 ? nf2.format(n / 1e12) + ' T' : a >= 1e9 ? nf1.format(n / 1e9) + ' M' : a >= 1e6 ? nf1.format(n / 1e6) + ' jt' : nf0.format(n); };
  const rp = n => 'Rp ' + ringkas(n);
  const mb = n => nf1.format(n / 1048576) + ' MB';
  const durasi = s => s < 60 ? Math.round(s) + ' detik' : Math.floor(s / 60) + ' menit ' + Math.round(s % 60) + ' detik';
  const tglTeks = t => { const en = ['january','february','march','april','may','june','july','august','september','october','november','december']; const m = String(t || '').match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/); const i = m ? en.indexOf(m[2].toLowerCase()) : -1; return i >= 0 ? `${+m[1]} ${['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'][i]} ${m[3]}` : (t || ''); };
  const tglId = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/); if (!m) return ''; const b = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][+m[2] - 1]; return `${+m[3]} ${b} ${m[1]}${m[4] ? ` ${m[4]}.${m[5]}` : ''}`; };

  // mode sisip: halaman ini dibuka di panel dasbor; kabari dasbor bila data berubah
  const SISIP = document.documentElement.classList.contains('sisip');
  const kabari = jenis => { if (SISIP) try { parent.postMessage({ telaah: jenis }, location.origin); } catch (e) { /* abaikan */ } };
  if (SISIP) document.addEventListener('click', e => { if (e.target.closest('[data-tutup]')) { e.preventDefault(); kabari('tutup'); } });

  let sandi = '';
  try { sandi = sessionStorage.getItem('telaah-sandi') || ''; } catch (e) { /* abaikan */ }

  async function panggil(jalur, opsi = {}) {
    if (!API) throw new Error('Alamat API belum diatur di config.js.');
    const r = await fetch(API + jalur, opsi);
    let isi = {}; try { isi = await r.json(); } catch (e) { /* bukan json */ }
    if (!r.ok) { const e = new Error(isi.galat || 'Gagal (' + r.status + ')'); e.status = r.status; throw e; }
    return isi;
  }

  // ---------- masuk ----------
  function bukaRuang() {
    $('#panelMasuk').hidden = true; $('#ruangKerja').hidden = false; $('#bKeluar').hidden = false;
    muatVersi();
  }
  $('#bLihat').addEventListener('click', () => {
    const i = $('#sandi'), on = i.type === 'password'; i.type = on ? 'text' : 'password';
    $('#bLihat').setAttribute('aria-pressed', String(on)); $('#bLihat').setAttribute('aria-label', on ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
  });
  $('#fMasuk').addEventListener('submit', async e => {
    e.preventDefault();
    const s = $('#sandi').value; const g = $('#galatMasuk');
    if (!s) { g.hidden = false; g.textContent = 'Isi kata sandi terlebih dahulu.'; $('#sandi').focus(); return; }
    $('#bMasuk').disabled = true; $('#bMasuk').textContent = 'Memeriksa…'; g.hidden = true;
    try {
      await panggil('/masuk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sandi: s }) });
      sandi = s; try { sessionStorage.setItem('telaah-sandi', s); } catch (err) { /* abaikan */ }
      $('#sandi').value = ''; bukaRuang();
    } catch (err) {
      g.hidden = false;
      g.textContent = err.status === 401 ? 'Kata sandi salah.' : err.status === 429 ? err.message : 'Tidak dapat menghubungi server: ' + err.message;
      $('#sandi').select();
    } finally { $('#bMasuk').disabled = false; $('#bMasuk').textContent = 'Masuk'; }
  });
  $('#bKeluar').addEventListener('click', () => { sandi = ''; try { sessionStorage.removeItem('telaah-sandi'); } catch (e) { /* abaikan */ } location.reload(); });
  if (sandi) bukaRuang();

  // ---------- alur ----------
  function langkah(n) {
    document.querySelectorAll('.alur li').forEach(li => { const l = +li.dataset.l; li.classList.toggle('aktif', l === n); li.classList.toggle('selesai', l < n); });
  }

  // ---------- pilih arsip ----------
  const zona = $('#zona');
  ['dragenter', 'dragover'].forEach(t => zona.addEventListener(t, e => { e.preventDefault(); zona.classList.add('seret'); }));
  ['dragleave', 'drop'].forEach(t => zona.addEventListener(t, () => zona.classList.remove('seret')));
  zona.addEventListener('drop', async e => {
    e.preventDefault();
    const items = [...(e.dataTransfer.items || [])];
    const entri = items.map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
    if (entri.some(x => x.isDirectory)) { mulai(await bacaFolder(entri), entri[0].name); return; }
    const files = [...e.dataTransfer.files]; if (files.length) mulai(files);
  });
  async function bacaFolder(entri) {
    const out = [];
    async function jelajah(x, jalur) {
      if (x.isFile) { const f = await new Promise((ok, no) => x.file(ok, no)); try { Object.defineProperty(f, 'relativePath', { value: jalur + f.name }); } catch (e) { /* abaikan */ } out.push(f); return; }
      const rd = x.createReader();
      for (;;) { const batch = await new Promise((ok, no) => rd.readEntries(ok, no)); if (!batch.length) break; for (const y of batch) await jelajah(y, jalur + x.name + '/'); }
    }
    for (const x of entri) await jelajah(x, '');
    return out;
  }
  $('#inArsip').addEventListener('change', e => { if (e.target.files.length) mulai([...e.target.files]); e.target.value = ''; });
  $('#inFolder').addEventListener('change', e => { if (e.target.files.length) mulai([...e.target.files]); e.target.value = ''; });

  // ---------- proses ----------
  let pekerja = null, hasil = null, gz = null, urlPratinjau = '';
  const URUTAN = ['siap', 'referensi', 'pindai', 'baca', 'susun'];
  function tandaiTahap(t) {
    const i = URUTAN.indexOf(t); if (i < 0) return;
    document.querySelectorAll('#tahap li').forEach(li => { const j = URUTAN.indexOf(li.dataset.t); li.classList.toggle('beres', j < i); li.classList.toggle('jalan', j === i); });
  }
  function mulai(files, namaFolder) {
    if (pekerja) pekerja.terminate();
    const total = files.reduce((a, f) => a + f.size, 0);
    const nama = files.length === 1 ? files[0].name : (namaFolder || files[0].webkitRelativePath?.split('/')[0] || 'folder') + ` (${nf0.format(files.length)} berkas)`;
    $('#namaArsip').textContent = nama; $('#ketProses').textContent = `${mb(total)} · biarkan tab ini terbuka. Arsip dibaca di perangkat ini.`;
    $('#panelPilih').hidden = true; $('#panelHasil').hidden = true; $('#panelProses').hidden = false; langkah(2);
    setProgres(0, 'Menyiapkan…', ''); tandaiTahap('siap');
    const t0 = performance.now(); let tBaca = 0, nBaca0 = 0;
    pekerja = new Worker('mesin.js');
    pekerja.onmessage = ({ data }) => {
      if (data.jenis === 'lapor') {
        tandaiTahap(data.tahap);
        if (data.tahap === 'baca' || data.tahap === 'pindai') {
          const p = data.total ? data.selesai / data.total : 0;
          if (!tBaca && data.tahap === 'baca') { tBaca = performance.now(); nBaca0 = data.selesai; }
          let sisa = '';
          if (tBaca && data.selesai - nBaca0 > 20) { const laju = (data.selesai - nBaca0) / ((performance.now() - tBaca) / 1000); sisa = '± ' + durasi((data.total - data.selesai) / laju) + ' lagi'; }
          setProgres(5 + p * 90, data.pesan + (data.total ? ` · ${nf0.format(data.selesai)}/${nf0.format(data.total)} berkas` : ''), sisa);
        } else if (data.tahap === 'susun') setProgres(97, data.pesan, '');
        else setProgres(data.tahap === 'referensi' ? 2 : 1, data.pesan, '');
      } else if (data.jenis === 'hasil') {
        pekerja.terminate(); pekerja = null;
        hasil = data.hasil; gz = data.gz;
        setProgres(100, 'Selesai dalam ' + durasi((performance.now() - t0) / 1000), '');
        tampilHasil(data.ukuranJson);
      } else if (data.jenis === 'gagal') {
        pekerja.terminate(); pekerja = null; gagal(data.pesan);
      }
    };
    pekerja.onerror = e => { gagal(e.message || 'Mesin berhenti tiba-tiba. Perangkat mungkin kehabisan memori; coba di laptop atau pakai berkas ZIP/folder.'); };
    pekerja.postMessage({ cmd: 'olah', files, refUrl: CFG.ref || '', riwayat: $('#cRiwayat').checked });
  }
  function setProgres(p, pesan, waktu) {
    const v = Math.max(0, Math.min(100, p));
    $('#pBar b').style.width = v + '%'; $('#pBar').setAttribute('aria-valuenow', String(Math.round(v)));
    $('#pPersen').textContent = Math.round(v) + '%'; $('#pPesan').textContent = pesan; $('#pWaktu').textContent = waktu;
  }
  function gagal(pesan) {
    if (pekerja) { pekerja.terminate(); pekerja = null; }
    $('#panelProses').hidden = true; $('#panelPilih').hidden = false; langkah(1);
    let k = $('#galatPilih');
    if (!k) { k = document.createElement('p'); k.id = 'galatPilih'; k.className = 'kotak-pesan galat'; k.setAttribute('role', 'alert'); $('#panelPilih .kartu-isi').prepend(k); k.style.marginBottom = '14px'; }
    k.hidden = false; k.textContent = 'Arsip tidak dapat diolah: ' + pesan;
  }
  $('#bBatal').addEventListener('click', () => { if (pekerja) pekerja.terminate(); pekerja = null; $('#panelProses').hidden = true; $('#panelPilih').hidden = false; langkah(1); });
  $('#bUlang').addEventListener('click', () => { $('#panelHasil').hidden = true; $('#panelPilih').hidden = false; langkah(1); const k = $('#galatPilih'); if (k) k.hidden = true; });

  // ---------- hasil ----------
  function tampilHasil(ukuranJson) {
    const h = hasil, v = h.validasi, t = h.total, ef = t.pagu - t.blokir;
    $('#panelProses').hidden = true; $('#panelHasil').hidden = false; langkah(3);
    $('#ketHasil').textContent = `${h.sumber.berkas} · ${nf0.format(h.sumber.entriAdk)} berkas ADK · TA ${h.ta} · diolah ${nf1.format(h.sumber.detik)} detik · data ${mb(gz.size)} (gzip dari ${mb(ukuranJson)})`;
    const rh = (l, b, s) => `<div class="rh"><span>${l}</span><b title="${esc(b)}">${b}</b><small>${s}</small></div>`;
    $('#ringkasHasil').innerHTML =
      rh('Pagu DIPA', rp(t.pagu), 'Rp ' + nf0.format(t.pagu)) +
      rh('Blokir', rp(t.blokir), nf1.format(t.pagu ? (t.blokir / t.pagu) * 100 : 0) + '% dari pagu') +
      rh('Realisasi', h.realisasi.ada ? rp(t.real) : '—', h.realisasi.ada ? nf1.format(ef ? (t.real / ef) * 100 : 0) + '% · s.d. ' + tglTeks(h.realisasi.tgl) : 'PANTAU tidak tersedia') +
      rh('Satker', nf0.format(h.sumber.satker), 'ADK terakhir ' + tglId(h.sumber.tglAdkTerakhir));
    const kotak = [];
    if (h.realisasi.ada) {
      const cocok = v.cocokPantau, n = v.satker - v.tanpaReferensi;
      kotak.push(v.bedaPantau.length
        ? `<div class="kotak-pesan"><span><b>${nf0.format(v.bedaPantau.length)} satker</b> pagunya berbeda dengan PANTAU (${nf0.format(cocok)} dari ${nf0.format(n)} cocok). Biasanya karena revisi DIPA lebih baru dari salah satu sumber.
           <details><summary>Lihat satker</summary><ul>${v.bedaPantau.slice(0, 100).map(b => `<li>${esc(b.satker)} ${esc(b.nama)}: ADK ${rp(b.adk)}, PANTAU ${rp(b.pantau)}</li>`).join('')}</ul></details></span></div>`
        : `<div class="kotak-pesan ok"><span class="cap cap-hijau">Lolos ${nf0.format(cocok)}/${nf0.format(n)}</span><span><b>Validasi silang dengan PANTAU.</b> Pagu ${nf0.format(cocok)} dari ${nf0.format(n)} satker sama persis dengan PANTAU sampai rupiah terakhir.</span></div>`);
      if (v.tanpaReferensi) kotak.push(`<div class="kotak-pesan"><span>${nf0.format(v.tanpaReferensi)} satker belum ada di PANTAU, sehingga nama dan realisasinya kosong.</span></div>`);
    }
    if (v.peringatan.length) kotak.push(`<div class="kotak-pesan"><span><b>${nf0.format(v.peringatan.length)} catatan</b> dari mesin.<details><summary>Lihat catatan</summary><ul>${v.peringatan.slice(0, 200).map(p => `<li>${esc(p)}</li>`).join('')}</ul></details></span></div>`);
    if (h.sumber.entriLain) kotak.push(`<div class="kotak-pesan"><span>${nf0.format(h.sumber.entriLain)} berkas di arsip bukan ADK DIPA dan dilewati.</span></div>`);
    $('#validasi').innerHTML = kotak.join('');
    if (urlPratinjau) URL.revokeObjectURL(urlPratinjau);
    urlPratinjau = URL.createObjectURL(new Blob([JSON.stringify(h)], { type: 'application/json' }));
    $('#bPratinjau').href = '../?data=' + encodeURIComponent(urlPratinjau);
    $('#pesanTerbit').hidden = true; $('#bTerbit').disabled = false;
    $('#bTerbit').focus();
  }
  $('#bUnduhJson').addEventListener('click', () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(hasil)], { type: 'application/json' }));
    a.download = `telaah-${hasil.ta}-${hasil.dibuat.slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  $('#bTerbit').addEventListener('click', async () => {
    const b = $('#bTerbit'), p = $('#pesanTerbit');
    b.disabled = true; const label = b.innerHTML; b.textContent = 'Menerbitkan…';
    p.hidden = true;
    try {
      const t = hasil.total;
      const meta = { berkas: hasil.sumber.berkas, satker: hasil.sumber.satker, pagu: t.pagu, blokir: t.blokir, real: t.real, tglAdk: hasil.sumber.tglAdkTerakhir, tglReal: hasil.realisasi.tgl || '', ta: hasil.ta };
      const r = await panggil('/terbit', { method: 'POST', headers: { 'X-Sandi': sandi, 'X-Meta': encodeURIComponent(JSON.stringify(meta)), 'Content-Type': 'application/octet-stream' }, body: gz });
      p.className = 'kotak-pesan ok'; p.hidden = false;
      p.innerHTML = `<span><b>Terbit.</b> Versi ${esc(r.versi.versi)} aktif. Dasbor menampilkan data baru dalam sekitar satu menit. <a href="../" data-tutup>Buka dasbor</a></span>`;
      kabari('terbit');
      b.innerHTML = label; b.disabled = true;
      langkah(4); muatVersi();
    } catch (e) {
      p.className = 'kotak-pesan galat'; p.hidden = false;
      p.textContent = e.status === 401 ? 'Sesi kedaluwarsa atau kata sandi berubah. Keluar lalu masuk kembali.' : 'Gagal menerbitkan: ' + e.message + '. Data hasil olahan masih ada; coba lagi atau unduh JSON cadangan.';
      b.innerHTML = label; b.disabled = false;
    }
  });

  // ---------- versi ----------
  async function muatVersi() {
    const k = $('#daftarVersi');
    try {
      const { versi } = await panggil('/versi');
      if (!versi.length) { k.textContent = 'Belum ada versi yang diterbitkan.'; return; }
      k.innerHTML = `<div class="bungkus-tabel" style="border:0"><table class="versi"><thead><tr><th>Diterbitkan</th><th class="sembunyi-hp">Arsip</th><th>Pagu</th><th class="sembunyi-hp">ADK s.d.</th><th></th></tr></thead><tbody>` +
        versi.map(v => `<tr><td>${esc(tglId(v.diterbitkan.replace('Z', '')))} UTC<br><span class="catatan">${nf0.format(v.satker)} satker</span></td><td class="sembunyi-hp">${esc(v.berkas)}</td><td>${rp(v.pagu)}</td><td class="sembunyi-hp">${esc(tglId(v.tglAdk))}</td>
          <td>${v.aktif ? '<span class="aktif-tag">Aktif</span>' : `<button type="button" class="tbl" data-pulih="${esc(v.versi)}">Aktifkan</button>`}</td></tr>`).join('') + '</tbody></table></div>';
    } catch (e) { k.textContent = 'Daftar versi tidak dapat dimuat: ' + e.message; }
  }
  $('#bMuatVersi').addEventListener('click', muatVersi);
  $('#daftarVersi').addEventListener('click', async e => {
    const b = e.target.closest('[data-pulih]'); if (!b) return;
    if (!confirm('Aktifkan kembali versi ini? Dasbor akan menampilkan data versi tersebut.')) return;
    b.disabled = true;
    try { await panggil('/pulihkan', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Sandi': sandi }, body: JSON.stringify({ versi: b.dataset.pulih }) }); muatVersi(); kabari('pulih'); }
    catch (err) { alert('Gagal: ' + err.message); b.disabled = false; }
  });
})();
