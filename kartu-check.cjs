const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const deck=JSON.parse(fs.readFileSync(path.join(__dirname,'kartu-dipa.json'),'utf8'));
class Element{constructor(tag){this.tagName=tag;this.hidden=false;this.disabled=false;this.children=[];this.attributes={};this.handlers={};this.textContent='';this.style={setProperty(){}};}append(...x){this.children.push(...x);}replaceChildren(...x){this.children=x;}setAttribute(k,v){this.attributes[k]=v;}getAttribute(k){return this.attributes[k];}addEventListener(k,f){this.handlers[k]=f;}}
const elements=new Map();const el=id=>{if(!elements.has(id))elements.set(id,new Element('DIV'));return elements.get(id);};
const location={hash:'#kartu-dipa'};const docHandlers={};let fail=false;
const context=vm.createContext({document:{getElementById:el,createElement:tag=>new Element(tag.toUpperCase()),addEventListener(k,f){docHandlers[k]=f;}},window:{addEventListener(){}},location,URLSearchParams,fetch:async()=>({ok:!fail,json:async()=>deck})});
vm.runInContext(fs.readFileSync(path.join(__dirname,'kartu-dipa.js'),'utf8'),context);
const text=node=>[node.textContent,...node.children.map(text)].join(' ');
(async()=>{
  await new Promise(r=>setImmediate(r));
  assert.equal(deck.cards.length,6);
  deck.cards.forEach((card,i)=>{assert.equal(card.number,i+1);assert.ok(fs.existsSync(path.join(__dirname,'kartu-dipa',`kartu-${i+1}.webp`)));});
  assert.ok(fs.readFileSync(path.join(__dirname,deck.pdf)).subarray(0,5).equals(Buffer.from('%PDF-')));
  assert.equal(el('kartu-img').getAttribute('src'),'kartu-dipa/kartu-1.webp');
  assert.equal(el('kartu-prev').disabled,true);
  assert.equal(el('kartu-daftar').children.length,6);
  location.hash='#kartu-dipa?kartu=6';await context.window.renderDipaCards();
  assert.equal(el('kartu-img').getAttribute('src'),'kartu-dipa/kartu-6.webp');
  assert.equal(el('kartu-next').disabled,true);
  assert.match(text(el('kartu-teks')),/Rp7,31 T/);
  assert.match(text(el('kartu-teks')),/Rp10\.758\.191\.532\.000/);
  location.hash='#kartu-dipa?kartu=4';await context.window.renderDipaCards();
  assert.match(text(el('kartu-teks')),/Halaman IV B/);
  docHandlers.keydown({key:'ArrowRight',target:{tagName:'BODY'}});assert.equal(location.hash,'kartu-dipa?kartu=5');
  location.hash='#kartu-dipa?kartu=5';await context.window.renderDipaCards();
  docHandlers.keydown({key:'ArrowLeft',target:{tagName:'TEXTAREA'}});assert.equal(location.hash,'#kartu-dipa?kartu=5');
  location.hash='#kartu-dipa?kartu=99';await context.window.renderDipaCards();
  assert.equal(el('kartu-img').getAttribute('src'),'kartu-dipa/kartu-1.webp');
  // Program dan sumber dana masing-masing berjumlah sekitar total Rp10,76 T (selisih pembulatan).
  const figures=deck.cards[5].figures;
  for(const group of ['Menurut program','Menurut sumber dana']){const sum=figures.filter(f=>f.group===group).reduce((a,f)=>a+f.value,0);assert.ok(Math.abs(sum-10.758)<0.02,group);}
  console.log('PASS kartu: 6 gambar dan PDF ada, rute kartu, batas tombol, angka pagu, panah keyboard, kartu tidak valid kembali ke 1');
})().catch(e=>{console.error(e);process.exitCode=1;});
