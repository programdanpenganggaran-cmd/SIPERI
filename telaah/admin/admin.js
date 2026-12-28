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
  let pekerja = null, hasil = null, bagian = null;
  const URUTAN = ['siap', 'referensi', 'pindai', 'lampiran', 'baca', 'susun'];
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
        if (data.tahap === 'baca') {
          const p = data.total ? data.selesai / data.total : 0;
          if (!tBaca) { tBaca = performance.now(); nBaca0 = data.selesai; }
          let sisa = '';
          if (data.selesai - nBaca0 > 100) { const laju = (data.selesai - nBaca0) / ((performance.now() - tBaca) / 1000); sisa = '± ' + durasi((data.total - data.selesai) / laju) + ' lagi'; }
          setProgres(6 + p * 88, `Satker ${data.pesan} · ${nf0.format(data.selesai)}/${nf0.format(data.total)} berkas`, sisa);
        } else if (data.tahap === 'susun') setProgres(96, data.pesan, '');
        else setProgres({ siap: 1, referensi: 2, pindai: 4, lampiran: 5 }[data.tahap] || 1, data.pesan, '');
      } else if (data.jenis === 'hasil') {
        pekerja.terminate(); pekerja = null;
        hasil = data.index; bagian = data.bagian;
        setProgres(100, 'Selesai dalam ' + durasi((performance.now() - t0) / 1000), '');
        tampilHasil();
      } else if (data.jenis === 'gagal') {
        pekerja.terminate(); pekerja = null; gagal(data.pesan);
      }
    };
    pekerja.onerror = e => { gagal(e.message || 'Mesin berhenti tiba-tiba. Perangkat mungkin kehabisan memori; coba di laptop.'); };
    pekerja.postMessage({ cmd: 'olah', files, pantau: CFG.pantau || '', kawal: CFG.kawal || '', sandi });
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
  const byteBagian = () => Object.values(bagian).reduce((a, b) => a + b.size, 0);
  function tampilHasil() {
    const h = hasil, v = h.validasi, t = h.total, ef = t.pagu - t.blokir;
    $('#panelProses').hidden = true; $('#panelHasil').hidden = false; langkah(3);
    $('#ketHasil').textContent = `${h.sumber.nama} · ${nf0.format(h.sumber.berkas)} berkas CSV · ${nf0.format(h.sumber.item)} item POK · TA ${h.ta} · diolah ${nf1.format(h.sumber.detik)} detik · ${Object.keys(bagian).length} bagian, ${mb(byteBagian())}`;
    const rh = (l, b, s) => `<div class="rh"><span>${l}</span><b title="${esc(b)}">${b}</b><small>${s}</small></div>`;
    $('#ringkasHasil').innerHTML =
      rh('Pagu POK berlaku', rp(t.pagu), 'DIPA awal ' + rp(t.pagu0)) +
      rh('Blokir', rp(t.blokir), nf1.format(t.pagu ? (t.blokir / t.pagu) * 100 : 0) + '% dari pagu') +
      rh('Realisasi SP2D', t.sp2d ? rp(t.sp2d) : '—', t.sp2d ? nf1.format(ef ? (t.sp2d / ef) * 100 : 0) + '% · PANTAU ' + tglTeks(h.realisasi.sp2d) : 'PANTAU tidak tersedia') +
      rh('Satker', nf0.format(v.satker), 'Monitoring diunduh ' + esc(h.sumber.tglMonitor || '-'));
    const kotak = [];
    kotak.push(v.bedaDaftar.length
      ? `<div class="kotak-pesan"><span><b>${nf0.format(v.bedaDaftar.length)} satker</b> pagunya berbeda dengan daftar.xlsx (${nf0.format(v.cocokDaftar)} cocok).<details><summary>Lihat satker</summary><ul>${v.bedaDaftar.map(b => `<li>${esc(b.satker)} ${esc(b.kode)}: ADK ${rp(b.adk)}, daftar ${rp(b.daftar)}</li>`).join('')}</ul></details></span></div>`
      : `<div class="kotak-pesan ok"><span class="cap cap-hijau">Lolos ${nf0.format(v.cocokDaftar)}/${nf0.format(v.satker)}</span><span><b>Pagu cocok dengan daftar.xlsx</b> untuk versi terakhir setiap satker.</span></div>`);
    if (v.sp2dTotal) kotak.push(`<div class="kotak-pesan ok"><span class="cap cap-hijau">${nf1.format(v.sp2dCocok / v.sp2dTotal * 100)}%</span><span><b>Realisasi SP2D</b> PANTAU yang menemukan pasangan RO dan akun di POK: ${rp(v.sp2dCocok)} dari ${rp(v.sp2dTotal)}. Akrual KAWAL: ${rp(v.akrualCocok)} dari ${rp(v.akrualTotal)}.</span></div>`);
    if (v.peringatan.length) kotak.push(`<div class="kotak-pesan"><span><b>${nf0.format(v.peringatan.length)} catatan</b> dari mesin.<details><summary>Lihat catatan</summary><ul>${v.peringatan.slice(0, 200).map(p => `<li>${esc(p)}</li>`).join('')}</ul></details></span></div>`);
    $('#validasi').innerHTML = kotak.join('');
    $('#pesanTerbit').hidden = true; $('#bTerbit').disabled = false;
    $('#bTerbit').focus();
  }
  $('#bTerbit').addEventListener('click', async () => {
    const b = $('#bTerbit'), p = $('#pesanTerbit');
    b.disabled = true; const label = b.innerHTML;
    p.hidden = true;
    try {
      b.textContent = 'Membuka sesi…';
      const { id, token } = await panggil('/terbit/mulai', { method: 'POST', headers: { 'X-Sandi': sandi, 'Content-Type': 'application/json' }, body: '{}' });
      const nama = Object.keys(bagian).sort((x, y) => (x === 'index') - (y === 'index')); // index terakhir
      let n = 0;
      const kirimSatu = async k => {
        for (let coba = 0; ; coba++) {
          try { await panggil(`/terbit/${id}/${k}`, { method: 'PUT', headers: { 'X-Token': token, 'Content-Type': 'application/octet-stream' }, body: bagian[k] }); break; }
          catch (e) { if (coba >= 2 || e.status === 401 || e.status === 413) throw e; await new Promise(r => setTimeout(r, 1500 * (coba + 1))); }
        }
        n++; b.textContent = `Mengirim ${n}/${nama.length}…`;
      };
      const antre = nama.slice(); const jalur = Array.from({ length: 4 }, async () => { while (antre.length) await kirimSatu(antre.shift()); });
      await Promise.all(jalur);
      b.textContent = 'Mengaktifkan…';
      const t = hasil.total;
      const meta = { berkas: hasil.sumber.nama, satker: hasil.validasi.satker, pagu: t.pagu, blokir: t.blokir, sp2d: t.sp2d, akrual: t.akrual, tglAdk: hasil.sumber.tglMonitor, ta: hasil.ta, byte: byteBagian() };
      const r = await panggil(`/terbit/${id}/selesai`, { method: 'POST', headers: { 'X-Token': token, 'Content-Type': 'application/json' }, body: JSON.stringify({ bagian: nama, meta }) });
      p.className = 'kotak-pesan ok'; p.hidden = false;
      p.innerHTML = `<span><b>Terbit.</b> Versi ${esc(r.versi.versi)} aktif (${nf0.format(nama.length)} bagian). Dasbor menampilkan data baru dalam sekitar satu menit. <a href="../" data-tutup>Buka dasbor</a></span>`;
      kabari('terbit');
      b.innerHTML = label; b.disabled = true;
      langkah(4); muatVersi();
    } catch (e) {
      p.className = 'kotak-pesan galat'; p.hidden = false;
      p.textContent = e.status === 401 ? 'Sesi kedaluwarsa atau kata sandi berubah. Keluar lalu masuk kembali.' : 'Gagal menerbitkan: ' + e.message + '. Hasil olahan masih ada; coba tekan Terbitkan lagi.';
      b.innerHTML = label; b.disabled = false;
    }
  });

  // ---------- versi ----------
  async function muatVersi() {
    const k = $('#daftarVersi');
    try {
      const { versi } = await panggil('/versi');
      if (!versi.length) { k.textContent = 'Belum ada versi yang diterbitkan.'; return; }
      k.innerHTML = `<div class="bungkus-tabel" style="border:0"><table class="versi"><thead><tr><th>Diterbitkan</th><th class="sembunyi-hp">Arsip</th><th>Pagu</th><th class="sembunyi-hp">Monitoring</th><th></th></tr></thead><tbody>` +
        versi.map(v => `<tr><td>${esc(tglId(v.diterbitkan.replace('Z', '')))} UTC<br><span class="catatan">${nf0.format(v.satker)} satker</span></td><td class="sembunyi-hp">${esc(v.berkas)}</td><td>${rp(v.pagu)}</td><td class="sembunyi-hp">${esc(v.tglAdk || '-')}</td>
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
