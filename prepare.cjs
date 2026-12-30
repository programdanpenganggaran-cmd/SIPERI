const fs = require('node:fs');
const path = require('node:path');
const directory = path.join(__dirname,'public');
fs.mkdirSync(directory,{recursive:true});
for(const file of ['index.html','styles.css','app.js','portal-motion.js','catalog-sources.json','services.json','atr-bpn.png','buku-saku.js','buku-saku.json','buku-saku-revisi-2026.pdf','kartu-dipa.js','kartu-dipa.json','kartu.css','mengenal-dipa-2027.pdf','book-cover.webp','bot.js','bot-config.js','peri-asn.webp','.nojekyll']) fs.copyFileSync(path.join(__dirname,file),path.join(directory,file));
console.log('Static website prepared in public/');
// Kartu Pengetahuan Mengenal DIPA: gambar per kartu.
fs.mkdirSync(path.join(directory, 'kartu-dipa'), { recursive: true });
for (const file of fs.readdirSync(path.join(__dirname, 'kartu-dipa'))) if (file.endsWith('.webp')) fs.copyFileSync(path.join(__dirname, 'kartu-dipa', file), path.join(directory, 'kartu-dipa', file));
fs.mkdirSync(path.join(directory, 'fonts'), { recursive: true });
// Tema Tahun Baru beranda. Tema Natal (natal.css, natal.js, natal/) disimpan di repo tetapi tidak diterbitkan.
for (const file of ['tahunbaru.css', 'tahunbaru.js']) fs.copyFileSync(path.join(__dirname, file), path.join(directory, file));
for (const file of ['robots.txt', 'sitemap.xml', 'pantau-preview.webp', 'kawal-preview.webp', 'telaah-preview.webp', 'light.css', 'themes.css', 'themes.js', 'clarity.css', 'mobile-nav.css', 'mobile-nav.js', 'siklus.css', 'siklus.js', 'fonts/gantari-latin.woff2', 'fonts/literata-latin.woff2', 'fonts/gantari-latin-ext.woff2']) {
  fs.copyFileSync(path.join(__dirname, file), path.join(directory, file));
}
// Halaman lama yang tidak ditautkan portal tetapi masih bisa dibuka lewat URL langsung.
// Ikut disalin agar build GitHub Actions memuat semua yang dulu tayang dari branch main.
for (const file of ['arsip-data.html', 'dashboard.html', 'style.css', 'hero-home.png', 'hero-arsip.png', 'CNAME']) {
  if (fs.existsSync(path.join(__dirname, file))) fs.copyFileSync(path.join(__dirname, file), path.join(directory, file));
}
const crypto = require('node:crypto');
const indexPath = path.join(directory,'index.html');
let html = fs.readFileSync(indexPath,'utf8');
for(const file of ['styles.css','app.js','portal-motion.js','buku-saku.js','bot-config.js','bot.js','light.css','themes.css','themes.js','clarity.css','mobile-nav.css','mobile-nav.js','siklus.css','siklus.js','tahunbaru.css','tahunbaru.js','kartu-dipa.js','kartu.css']) {
  const version = crypto.createHash('sha256').update(fs.readFileSync(path.join(directory,file))).digest('hex').slice(0,12);
  html = html.replace(new RegExp('(["\\\'])'+file.replaceAll('.','\\.')+'(?:\\?[^"\\\']*)?(["\\\'])','g'), '$1'+file+'?v='+version+'$2');
}
fs.writeFileSync(indexPath,html);

// BIDIK ATR/BPN (siperi.id/bidik/): halaman penerus ke aplikasi Apps Script.
fs.mkdirSync(path.join(directory, 'bidik'), { recursive: true });
fs.copyFileSync(path.join(__dirname, 'bidik', 'index.html'), path.join(directory, 'bidik', 'index.html'));

// Input Dokumen Kelengkapan (siperi.id/unggah/). Dibangun dari Index.html repo Apps Script
// dengan tools/akses-luar/bangun.cjs; jangan disunting langsung di sini.
fs.mkdirSync(path.join(directory, 'unggah'), { recursive: true });
// pdf.js + cek-ttd.mjs memeriksa ttd di browser pengunggah; halaman di script.google.com juga memuatnya dari sini.
for (const file of ['index.html', 'cek-ttd.mjs', 'tabel-ba.mjs', 'pdf.min.mjs', 'pdf.worker.min.mjs', 'pdfjs-LICENSE.txt']) fs.copyFileSync(path.join(__dirname, 'unggah', file), path.join(directory, 'unggah', file));
// Halaman demo (siperi.id/unggah/demo/): simulasi, berkas tidak pernah dikirim. Dibangun dengan tools/akses-luar/bangun-demo.cjs.
fs.mkdirSync(path.join(directory, 'unggah', 'demo'), { recursive: true });
fs.copyFileSync(path.join(__dirname, 'unggah', 'demo', 'index.html'), path.join(directory, 'unggah', 'demo', 'index.html'));

// KAWAL ATR/BPN (siperi.id/kawal/). Halaman dibangun dari kawal-src/build-static.cjs;
// datanya tertutup di Worker telaah-api dan TIDAK boleh ikut terbit di situs ini.
fs.mkdirSync(path.join(directory, 'kawal'), { recursive: true });
fs.copyFileSync(path.join(__dirname, 'kawal', 'index.html'), path.join(directory, 'kawal', 'index.html'));

// PANTAU ATR/BPN (siperi.id/pantau/). Data tidak ada di branch main: workflow
// mengambil payload.json dan meta.json dari branch pantau-data yang diterbitkan Apps Script.
{
  const src = path.join(__dirname, 'pantau');
  const out = path.join(directory, 'pantau');
  fs.mkdirSync(path.join(out, 'data'), { recursive: true });
  for (const file of ['index.html', 'pantau.css', 'pantau.js', 'peta-kab.svg', 'peta-prov.svg']) fs.copyFileSync(path.join(src, file), path.join(out, file));
  const hash = file => crypto.createHash('sha256').update(fs.readFileSync(path.join(out, file))).digest('hex').slice(0, 12);
  // Peta dimuat lewat fetch dari pantau.js; versinya ikut agar cache browser tidak basi.
  // Ditulis lebih dulu, karena hash pantau.js di index.html harus dari isi akhirnya.
  const js = path.join(out, 'pantau.js');
  let code = fs.readFileSync(js, 'utf8');
  for (const file of ['peta-kab.svg', 'peta-prov.svg']) code = code.replace("'" + file + "'", "'" + file + '?v=' + hash(file) + "'");
  fs.writeFileSync(js, code);
  const pantauIndex = path.join(out, 'index.html');
  let page = fs.readFileSync(pantauIndex, 'utf8');
  for (const file of ['pantau.css', 'pantau.js', 'peta-kab.svg', 'peta-prov.svg']) {
    page = page.split('"' + file + '"').join('"' + file + '?v=' + hash(file) + '"');
  }
  fs.writeFileSync(pantauIndex, page);
  console.log('PANTAU prepared in public/pantau/');
}

// TELAAH ATR/BPN (siperi.id/telaah/): rincian POK, riwayat revisi, dan perjalanan pagu dari ADK MyIntress.
// Sumber halaman: project-realisasi/web (disalin lewat alat/salin-ke-siperi.mjs). Data tidak ada di repo:
// diterbitkan admin ke Cloudflare KV lewat Worker telaah-api, lalu dibaca dasbor dari sana.
{
  const src = path.join(__dirname, 'telaah');
  const out = path.join(directory, 'telaah');
  const berkas = ['index.html', 'telaah.css', 'telaah.js', 'config.js', 'admin/index.html', 'admin/admin.css', 'admin/admin.js', 'admin/mesin.js', 'admin/unrar.wasm', 'lib/gsap.min.js', 'lib/ScrollTrigger.min.js', 'lib/SplitText.min.js'];
  for (const file of berkas) {
    fs.mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
    fs.copyFileSync(path.join(src, file), path.join(out, file));
  }
  const hash = file => crypto.createHash('sha256').update(fs.readFileSync(path.join(out, file))).digest('hex').slice(0, 12);
  const versikan = (halaman, daftar) => {
    let page = fs.readFileSync(path.join(out, halaman), 'utf8');
    for (const [rujukan, file] of daftar) page = page.split('"' + rujukan + '"').join('"' + rujukan + '?v=' + hash(file) + '"');
    fs.writeFileSync(path.join(out, halaman), page);
  };
  versikan('index.html', [['telaah.css', 'telaah.css'], ['telaah.js', 'telaah.js'], ['config.js', 'config.js']]);
  versikan('admin/index.html', [['../telaah.css', 'telaah.css'], ['admin.css', 'admin/admin.css'], ['admin.js', 'admin/admin.js'], ['../config.js', 'config.js']]);
  console.log('TELAAH prepared in public/telaah/');
}
