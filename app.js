'use strict';
const elements = Object.fromEntries(['search','year','stage','category','results','status','empty','error','retry','catalog-title'].map(id => [id, document.getElementById(id)]));
let sources = [];
let resources = [];
let serviceResources = [];
let page = 'beranda';
let knowledgeTopic = 'all';
// Katalog publik hanya memuat folder Peraturan dan Pedoman 2022 yang isinya regulasi publik (lihat check.cjs).
// Beranda tidak menampilkan katalog; pencarian dari beranda dibuka di Pusat Pengetahuan.
const knowledgeTopics = {
  regulasi: /peraturan|pedoman/i
};
const pageInfo = {
  pengetahuan: ['Pusat Pengetahuan Anggaran', 'Pengetahuan bersama, pekerjaan lebih mudah.', 'Jelajahi rujukan, contoh dokumen, dan panduan anggaran menurut kebutuhan.'],
  'kartu-dipa': ['Kartu Pengetahuan', 'Mengenal DIPA TA 2027.', 'Enam kartu singkat tentang DIPA dan pagu ATR/BPN 2027.'],
  'buku-saku': ['Buku Saku Revisi Anggaran', 'Panduan revisi, siap dijelajahi.', 'Baca buku, telusuri topik, dan temukan halaman yang dibutuhkan.'],
  monitoring: ['PANTAU ATR/BPN', 'Pantau anggaran unit kerjamu.', 'Buka aplikasi Peta Anggaran Terintegrasi Antar Unit untuk memantau anggaran dan realisasi.'],
  beranda: ['Ruang kerja anggaran', 'Anggaran ATR/BPN, dari pagu sampai realisasi.', 'Temukan dokumen penyusunan, revisi, dan kelengkapan penganggaran dalam satu tempat.'],
  pagu: ['Penyusunan Anggaran', 'Susun anggaran dengan referensi yang tepat.', 'Pilih tahun sumber dan tahap untuk menemukan peraturan dan pedoman penyusunan.'],
  revisi: ['Revisi Anggaran', 'Dari usulan sampai penelaahan.', 'Panduan revisi tersedia di Buku Saku Revisi Anggaran.'],
  pok: ['POK SEKJEN', 'Rencana kegiatan, menurut unit kerja.', 'Petunjuk Operasional Kegiatan Sekretariat Jenderal dibagikan melalui jalur internal.'],
  realisasi: ['Realisasi Anggaran', 'Telusuri dokumen pelaksanaan anggaran.', 'Pantau ringkasan realisasi di PANTAU ATR/BPN; dokumen rinci melalui jalur internal.'],
  arsip: ['Arsip SiPERI', 'Dokumen lama tetap mudah dijangkau.', 'Peraturan dan pedoman penyusunan tahun sebelumnya.']
};
function route() {
  const [requested, queryString = ''] = location.hash.slice(1).split('?');
  const params = new URLSearchParams(queryString);
  page = Object.hasOwn(pageInfo, requested) ? requested : 'beranda';
  knowledgeTopic = page === 'pengetahuan' && Object.hasOwn(knowledgeTopics,params.get('topik')) ? params.get('topik') : 'all';
  const [label, title, description] = pageInfo[page];
  document.querySelector('.intro .eyebrow').textContent = label;
  document.getElementById('page-title').textContent = title;
  document.querySelector('.intro > p:not(.eyebrow)').textContent = description;
  document.title = page === 'beranda' ? 'SiPERI ATR/BPN | Penyusunan, Revisi, dan Realisasi Anggaran' : `${label} | SiPERI`;
  document.querySelectorAll('[data-page]').forEach(link => {
    const active = link.dataset.page === page;
    link.classList.toggle('current', active);
    if(active) link.setAttribute('aria-current','page'); else link.removeAttribute('aria-current');
  });
  document.getElementById('siklus').hidden = page !== 'beranda';
  document.getElementById('dipa-highlight').hidden = page !== 'beranda';
  document.getElementById('dipa-shortcut').hidden = page !== 'beranda';
  document.getElementById('monitoring-shortcut').hidden = page !== 'beranda';
  document.getElementById('application-stack').hidden = page !== 'beranda';
  document.getElementById('kawal-shortcut').hidden = page !== 'beranda';
  document.getElementById('telaah-shortcut').hidden = page !== 'beranda';
  document.getElementById('book-shortcut').hidden = !['beranda','revisi'].includes(page);
  document.getElementById('knowledge-center').hidden = page !== 'pengetahuan';
  document.getElementById('knowledge-shortcut').hidden = page !== 'beranda';
  document.querySelectorAll('[data-knowledge-topic]').forEach(link=>{
    if(link.dataset.knowledgeTopic === knowledgeTopic) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
  document.getElementById('pocket-book').hidden = page !== 'buku-saku';
  document.getElementById('dipa-cards').hidden = page !== 'kartu-dipa';
  document.getElementById('main').classList?.toggle('reading-book',['buku-saku','kartu-dipa'].includes(page));
  document.getElementById('main').classList?.toggle('is-home',page === 'beranda');
  // Halaman tanpa dokumen publik (POK, Realisasi) hanya menampilkan catatan akses.
  const hasPublic = !['buku-saku','kartu-dipa','beranda'].includes(page) && (!['monitoring','revisi','pok','realisasi'].includes(page) || serviceResources.some(item => item.service === page));
  document.getElementById('katalog').hidden = !hasPublic;
  document.getElementById('search-form').hidden = ['buku-saku','kartu-dipa'].includes(page);
  document.getElementById('scroll-data').hidden = page !== 'beranda' && !hasPublic;
  const scrollCue = document.getElementById('scroll-data');
  scrollCue.href = page === 'beranda' ? '#siklus' : '#katalog';
  if (scrollCue.lastElementChild) scrollCue.lastElementChild.textContent = page === 'beranda' ? 'Lihat siklus setahun' : 'Lihat katalog dokumen';
  if(page === 'buku-saku' && window.renderPocketBook) window.renderPocketBook();
  if(page === 'kartu-dipa' && window.renderDipaCards) window.renderDipaCards();
  document.getElementById('stage-filter').hidden = page !== 'pagu';
  const note = document.getElementById('page-note');
  const internal = 'Hubungi Bagian Penganggaran, Biro Perencanaan dan Kerja Sama.';
  const notes = {
    pagu:'Katalog publik hanya memuat peraturan dan pedoman. Distribusi pagu, TPNBP, template, informasi kegiatan, kelengkapan, dan berita acara dibagikan melalui jalur internal. ' + internal,
    revisi:'Usulan revisi, surat, hasil reviu, dan penelaahan dibagikan melalui jalur internal. Panduan umumnya ada di Buku Saku Revisi Anggaran. ' + internal,
    pok:'Dokumen POK unit kerja tidak dipublikasikan di SiPERI. Untuk memperolehnya, ' + internal.charAt(0).toLowerCase() + internal.slice(1),
    realisasi:'Data realisasi per unit kerja tidak dipublikasikan di SiPERI. Ringkasan anggaran dapat dipantau di PANTAU ATR/BPN. Untuk dokumen rinci, ' + internal.charAt(0).toLowerCase() + internal.slice(1),
    arsip:'Arsip publik hanya memuat peraturan dan pedoman.'
  };
  note.textContent = notes[page] || '';
  note.hidden = !notes[page];
  if(page === 'monitoring') {note.hidden=true;}
  elements.year.value = 'all';
  elements.stage.value = 'all';
  elements.category.value = 'all';
  elements.search.value = '';
  if(['all','2022','2023','2024','2025','2026'].includes(params.get('tahun'))) elements.year.value = params.get('tahun');
  if(page === 'pagu' && ['all','Pagu Anggaran','Pagu Alokasi'].includes(params.get('tahap'))) elements.stage.value = params.get('tahap');
  if(['all','Peraturan & pedoman'].includes(params.get('kelompok'))) elements.category.value = params.get('kelompok');
  elements.search.value = params.get('cari') || '';
  document.getElementById('share-panel').hidden = true;
  render();
  animatePage();
}
function animatePage() {
  if (!document.documentElement?.classList?.contains('motion-ok')) return;
  for (const id of ['page-title','katalog']) {
    const element = document.getElementById(id);
    if (!element.animate) continue;
    // Animasi CSS pembuka (judul tersingkap di beranda) dibiarkan selesai; hanya animasi perpindahan halaman yang diulang.
    const animations = element.getAnimations ? element.getAnimations() : [];
    const isCss = animation => typeof CSSAnimation === 'function' && animation instanceof CSSAnimation;
    if (animations.some(animation => isCss(animation) && animation.playState === 'running')) continue;
    animations.forEach(animation => { if (!isCss(animation)) animation.cancel(); });
    element.animate([{opacity:0.55,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}], {duration:180,easing:'ease-out'});
  }
}
function currentHash() {
  const params = new URLSearchParams();
  if(page === 'pengetahuan' && knowledgeTopic !== 'all') params.set('topik',knowledgeTopic);
  if(elements.year.value !== 'all') params.set('tahun',elements.year.value);
  if(page === 'pagu' && elements.stage.value !== 'all') params.set('tahap',elements.stage.value);
  if(elements.category.value !== 'all') params.set('kelompok',elements.category.value);
  if(elements.search.value.trim()) params.set('cari',elements.search.value.trim());
  return '#' + page + (params.size ? '?' + params.toString() : '');
}
function updateAddress() {
  history.replaceState(null,'',currentHash());
  if(!document.getElementById('share-panel').hidden) showShare(false);
}
function showShare(focus = true) {
  document.getElementById('share-panel').hidden = false;
  const field = document.getElementById('share-url');
  field.value = location.href.split('#')[0] + currentHash();
  if(focus) {field.focus();field.select();}
}
const normalize = value => value.toLocaleLowerCase('id').replace(/[^a-z0-9]+/g, ' ').trim();
function category(title) {
  return /peraturan|pedoman/i.test(title) ? 'Peraturan & pedoman' : 'Lainnya';
}
function sourceType(url) {
  if (url.includes('script.google.com/macros/') || url.includes('siperi.id/pantau')) return 'Aplikasi PANTAU';
  if (url.includes('script.google.com/d/')) return 'Editor Apps Script';
  const host = new URL(url).hostname;
  if (host === 'docs.google.com') return 'Google Sheets';
  if (host === 'drive.google.com') return 'Google Drive';
  if (host === '1drv.ms' || host === 'onedrive.live.com') return 'OneDrive';
  return host;
}
function textElement(tag, text, className) {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
}
function render() {
  if (!resources.length) return;
  const query = normalize(elements.search.value).replace(/\breview\b/g, 'reviu').replace(/\bprogress\b/g, 'progres');
  const terms = query.split(' ').filter(Boolean);
  const pool = [...resources, ...serviceResources].filter(item => page === 'beranda' || (page === 'pengetahuan' ? (knowledgeTopic === 'all' ? Object.values(knowledgeTopics).some(pattern=>pattern.test(item.title)) : knowledgeTopics[knowledgeTopic].test(item.title)) : (page === 'arsip' ? item.year && item.year < 2026 : item.service === page)));
  const matches = pool.filter(item =>
    (elements.year.value === 'all' || item.year === Number(elements.year.value)) &&
    (elements.stage.value === 'all' || item.stage === elements.stage.value) &&
    (elements.category.value === 'all' || item.category === elements.category.value) &&
    terms.every(term => item.search.includes(term)));
  window.siperiCatalog = [...resources, ...serviceResources];
  elements.results.replaceChildren();
  for (const item of matches) {
    const row = textElement('li', '', 'result');
    const copy = document.createElement('div');
    copy.append(textElement('p', `${item.year || 'Periode belum dikonfirmasi'} · ${item.stage} · ${item.category}`, 'meta'));
    const heading = document.createElement('h3');
    const link = textElement('a', item.title.replace(/^\d+\.\s*/, '').replace(/ - Google Drive$/i, ''));
    link.href = item.url;
    heading.append(link);
    copy.append(heading);
    const years = item.title.match(/\b20\d{2}\b/g) || [];
    if (years.some(year => Number(year) !== item.year)) copy.append(textElement('p', 'Periksa periode: tahun pada judul berbeda dari tahun sumber.', 'period-warning'));
    row.append(copy, textElement('span', sourceType(item.url), 'result-type'));
    elements.results.append(row);
  }
  elements.empty.hidden = matches.length > 0;
  elements.status.textContent = `${matches.length} akses ditemukan${query ? ` untuk “${elements.search.value}”` : ''}`;
  elements['catalog-title'].textContent = `${pageInfo[page][0]} · ${elements.year.value === 'all' ? 'Semua tahun' : elements.year.value}`;
}
async function load() {
  document.getElementById('catalog-loading').hidden = false;
  elements.error.hidden = true;
  elements.empty.hidden = true;
  elements.retry.disabled = true;
  elements.status.textContent = 'Memuat katalog...';
  try {
    const [response, serviceResponse] = await Promise.all([fetch('./catalog-sources.json'),fetch('./services.json')]);
    if (!response.ok || !serviceResponse.ok) throw new Error('Catalog unavailable');
    const data = await response.json();
    const services = await serviceResponse.json();
    if (!Array.isArray(data.sources)) throw new Error('Invalid catalog');
    sources = data.sources;
    resources = sources.flatMap(source => source.resources.map(item => {
      const group = category(item.title);
      let search = normalize(`${item.title} ${source.year} ${source.stage}`);
      search = search.replace(/\breview\b/g, 'reviu').replace(/\bprogress\b/g, 'progres');
      if (/template|tor|rab/i.test(item.title)) search += ' template tor rab kerangka acuan kerja rencana anggaran biaya';
      if (/reviu|apip|itjen|irjen/i.test(item.title)) search += ' reviu apip itjen irjen inspektorat jenderal';
      return {...item, service:'pagu', year: source.year, stage: source.stage, category: group, search};
    }));
    serviceResources = Object.entries(services).flatMap(([service, items]) => items.map(item => ({...item,service,stage:pageInfo[service][0],category:category(item.title),search:normalize(`${item.title} ${item.year || ''} ${pageInfo[service][0]}`).replace(/\bprogress\b/g,'progres').replace(/\breview\b/g,'reviu')})));
    route();
  } catch (error) {
    elements.results.replaceChildren();
    elements.error.hidden = false;
    elements.status.textContent = 'Katalog belum tersedia.';
  } finally { elements.retry.disabled = false; document.getElementById('catalog-loading').hidden = true; }
}
document.getElementById('search-form').addEventListener('submit', event => {
  event.preventDefault();
  const query = elements.search.value.trim();
  // Halaman tanpa katalog (beranda, POK, Realisasi): pencarian dibuka di Pusat Pengetahuan.
  if (document.getElementById('katalog').hidden) {location.hash = '#pengetahuan' + (query ? '?cari=' + encodeURIComponent(query) : ''); return;}
  render(); document.getElementById('katalog').scrollIntoView({block:'start'});
});
document.getElementById('scroll-data').addEventListener('click', event => {
  event.preventDefault();
  const target = document.getElementById(page === 'beranda' ? 'siklus' : 'katalog');
  const reduce = !document.documentElement?.classList?.contains('motion-ok');
  target.focus({preventScroll:true});
  target.scrollIntoView({behavior:reduce ? 'auto' : 'smooth',block:'start'});
});
elements.search.addEventListener('input', render);
for (const name of ['year','stage','category']) elements[name].addEventListener('change', () => {render();updateAddress();});
elements.search.addEventListener('input', updateAddress);
document.getElementById('reset').addEventListener('click', () => {history.replaceState(null,'','#'+page);route();});
document.getElementById('share').addEventListener('click', () => showShare());
document.getElementById('clear-search').addEventListener('click', () => {elements.year.value='all';elements.stage.value='all';elements.category.value='all';render();updateAddress();});
elements.retry.addEventListener('click', load);
window.addEventListener('hashchange', () => {route();document.getElementById('main').focus();});
load();
