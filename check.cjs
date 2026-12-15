const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'catalog-sources.json'), 'utf8'));
const services = JSON.parse(fs.readFileSync(path.join(__dirname, 'services.json'), 'utf8'));
class Element {
  constructor() { this.value=''; this.children=[]; this.handlers={}; this.hidden=false; }
  append(...items) { this.children.push(...items); }
  replaceChildren(...items) { this.children=items; }
  addEventListener(type, fn) { const previous=this.handlers[type]; this.handlers[type]=previous ? (...args)=>{previous(...args);fn(...args);} : fn; }
  scrollIntoView() {}
  focus() {}
  select() {}
}
const ids = new Map();
const document = {getElementById(id) {if(!ids.has(id)) ids.set(id,new Element());return ids.get(id);},createElement() {return new Element();},querySelector(selector){return this.getElementById(selector);},querySelectorAll(){return [];}};
document.getElementById('year').value='2026';
document.getElementById('stage').value='Pagu Anggaran';
document.getElementById('category').value='all';
let failFetch = false;
const location = {hash:'#pagu',href:'http://localhost:4173/#pagu'};
const history = {replaceState(a,b,hash){location.hash=hash;location.href='http://localhost:4173/'+hash;}};
const context = vm.createContext({document,URL,URLSearchParams,history,console,location,window:{addEventListener(){}},fetch:async url=>({ok:!failFetch,json:async()=>url.includes('services')?services:data})});
vm.runInContext(fs.readFileSync(path.join(__dirname,'app.js'),'utf8'),context);
const tick = () => new Promise(resolve=>setImmediate(resolve));
(async()=>{
  await tick();
  // Pengaman publikasi: hanya Peraturan, Pedoman, dan Informasi yang boleh ada di data publik.
  const publicTitle = title => /^(\d+\.\s*)?(peraturan|pedoman|informasi)\b/i.test(title) && !/progres/i.test(title);
  for (const source of data.sources) {
    assert.equal(source.url, undefined, 'Tautan Linktree sumber tidak dipublikasikan');
    for (const item of source.resources) assert.ok(publicTitle(item.title), `Bukan dokumen publik: ${item.title}`);
  }
  for (const [service, items] of Object.entries(services)) for (const item of items) {
    if (service === 'monitoring') assert.equal(item.url, 'https://siperi.id/pantau/');
    else assert.ok(publicTitle(item.title), `Bukan dokumen publik: ${item.title}`);
  }
  assert.deepEqual(services.pok, []);
  assert.deepEqual(services.realisasi, []);
  const raw = JSON.stringify([...data.sources.flatMap(source => source.resources), ...Object.values(services).flat()]);
  for (const word of ['POK ', 'Realisasi Anggaran', 'Usulan Revisi', 'DISTRIBUSI', 'KONTROL PAGU', 'TPNBP', 'TEMPLATE', 'BERITA ACARA', 'REVIU', 'linktr.ee']) assert.ok(!raw.toUpperCase().includes(word.toUpperCase()), `Data publik memuat ${word}`);
  assert.ok(!raw.includes('16x1RVNcvO3x9iPnN5yffEj1dZXSvIcizrBiKkppA66_07A6kzbg_VKnO'));
  assert.ok(!raw.includes('1ZwabcEZq6warOoEaYLMG6Gqa80otPH8V'));
  for(const source of data.sources) for(const item of source.resources) assert.ok(['https:','http:'].includes(new URL(item.url).protocol));

  // Penyusunan: filter tahun, tahap, pencarian, kosong, reset.
  document.getElementById('year').value='2026';
  document.getElementById('stage').value='Pagu Anggaran';
  document.getElementById('year').handlers.change();
  assert.equal(document.getElementById('results').children.length,1);
  assert.equal(document.getElementById('katalog').hidden,false);
  document.getElementById('reset').handlers.click();
  assert.equal(document.getElementById('results').children.length,14);
  document.getElementById('search').value='pedoman';
  document.getElementById('search').handlers.input();
  assert.equal(document.getElementById('results').children.length,2);
  document.getElementById('search').value='zzzz-no-match';
  document.getElementById('search').handlers.input();
  assert.equal(document.getElementById('results').children.length,0);
  assert.equal(document.getElementById('empty').hidden,false);
  document.getElementById('reset').handlers.click();
  assert.equal(document.getElementById('results').children.length,14);
  failFetch=true;
  await document.getElementById('retry').handlers.click();
  assert.equal(document.getElementById('error').hidden,false);
  failFetch=false;
  await document.getElementById('retry').handlers.click();
  assert.equal(document.getElementById('error').hidden,true);
  assert.equal(document.getElementById('results').children.length,14);

  // Beranda: tidak ada katalog; pencarian diteruskan ke Pusat Pengetahuan.
  location.hash='#beranda';vm.runInContext('route()',context);
  assert.equal(document.getElementById('katalog').hidden,true);
  document.getElementById('search').value='peraturan';
  document.getElementById('search-form').handlers.submit({preventDefault(){}});
  assert.equal(location.hash,'#pengetahuan?cari=peraturan');
  vm.runInContext('route()',context);
  assert.equal(document.getElementById('katalog').hidden,false);
  assert.equal(document.getElementById('results').children.length,3);

  // Layanan: POK dan Realisasi hanya menampilkan catatan akses internal.
  for (const service of ['pok','realisasi']) {
    location.hash='#'+service;vm.runInContext('route()',context);
    assert.equal(document.getElementById('katalog').hidden,true);
    assert.equal(document.getElementById('page-note').hidden,false);
    assert.match(document.getElementById('page-note').textContent,/Bagian Penganggaran/);
  }
  for (const service of ['monitoring','revisi']) {
    location.hash='#'+service;vm.runInContext('route()',context);
    assert.equal(document.getElementById('katalog').hidden,false);
    assert.equal(document.getElementById('results').children.length,services[service].length);
  }
  location.hash='#arsip';vm.runInContext('route()',context);
  assert.equal(document.getElementById('results').children.length,13);
  location.hash='#pagu?tahun=2025&tahap=Pagu+Alokasi';vm.runInContext('route()',context);
  assert.equal(document.getElementById('results').children.length,1);
  assert.equal(document.getElementById('year').value,'2025');
  document.getElementById('share').handlers.click();
  assert.ok(document.getElementById('share-url').value.includes('tahun=2025'));
  location.hash='#pagu?tahun=invalid&tahap=invalid';vm.runInContext('route()',context);
  assert.equal(document.getElementById('results').children.length,14);
  location.hash='#pengetahuan?topik=regulasi';vm.runInContext('route()',context);
  assert.ok(document.getElementById('results').children.length>0);
  assert.ok(document.getElementById('results').children.every(row=>/peraturan|pedoman/i.test(row.children[0].children[1].children[0].textContent)));
  document.getElementById('share').handlers.click();assert.ok(document.getElementById('share-url').value.includes('topik=regulasi'));
  location.hash='#pengetahuan?topik=materi';vm.runInContext('route()',context);
  assert.ok(document.getElementById('results').children.length>0);
  location.hash='#pengetahuan?topik=invalid';vm.runInContext('route()',context);
  assert.equal(document.getElementById('knowledge-center').hidden,false);
  console.log('PASS: katalog publik hanya peraturan/pedoman/informasi, beranda tanpa katalog, POK/Realisasi catatan internal, filter, pencarian, reset, URL, gagal muat. Tata letak browser tidak diuji.');
})().catch(error=>{console.error(error);process.exitCode=1;});
