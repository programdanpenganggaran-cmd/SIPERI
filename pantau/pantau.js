'use strict';
/* PANTAU ATR/BPN - versi statis untuk siperi.id/pantau/.
 * Logika filter, agregasi, tabel, ekspor, dan ringkasan eksekutif dibawa dari
 * versi Apps Script. Bedanya: data dan peta tidak lagi disisipkan server ke
 * HTML (4,5 MB per kunjungan, 7+ detik), tetapi diambil terpisah dari CDN
 * GitHub Pages dalam bentuk terkompres dan di-cache browser.
 * Data diterbitkan Apps Script (Terbit.gs) ke branch pantau-data. */
var D = null, GALAT = '', PANDUAN = '';
const el = function(i){ return document.getElementById(i); };
const nf = new Intl.NumberFormat('id-ID');

function rp(n){ var a=Math.abs(n);
 if(a>=1e12) return (n/1e12).toFixed(2).replace('.',',')+' T';
 if(a>=1e9)  return (n/1e9 ).toFixed(1).replace('.',',')+' M';
 if(a>=1e6)  return (n/1e6 ).toFixed(1).replace('.',',')+' Jt';
 return nf.format(Math.round(n)); }
/* Pembagian nol -> tanda hubung. Ada baris dengan pagu efektif 0 tapi realisasi >0;
   tanpa penjaga ini tampil "Infinity%". */
function pctT(r,p){ return p>0 ? (r/p*100).toFixed(2).replace('.',',')+'%' : '—'; }
function pctN(r,p){ return p>0 ? r/p*100 : null; }
/* Skala BERBATAS TETAP: kalau dinamis, satu wilayah >100% merusak gradasi peta.
   Palet divergen oranye -> biru: tetap terbaca oleh penderita buta warna merah-hijau,
   dan urutannya monoton (makin biru makin tinggi realisasinya).
   Kelas 60–100% dipecah tiga (Desember 2026): di akhir tahun hampir semua kantah
   berada di 80–95%, sehingga satu kelas 60–100% membuat peta seragam biru.
   b = batas atas kelas (eksklusif), kecuali kelas 90–100% yang memuat 100% tepat. */
var SKALA = [
  {b:30,  isi:'#c8553d', teks:'#a8402b', gelap:'#ff9e86', t:'<30%'},
  {b:45,  isi:'#ec9a5b', teks:'#94501a', gelap:'#ffb57a', t:'30–45%'},
  {b:60,  isi:'#f6d3ac', teks:'#86560f', gelap:'#f5cf9f', t:'45–60%'},
  {b:80,  isi:'#b9d3f0', teks:'#3d6fa6', gelap:'#b4d2f5', t:'60–80%'},
  {b:90,  isi:'#6c9fdf', teks:'#2a5ea6', gelap:'#8fbaf0', t:'80–90%'},
  {b:100, isi:'#2d63b3', teks:'#1f4f96', gelap:'#6ea6ec', t:'90–100%'},
  {b:Infinity, isi:'#13294f', teks:'#13294f', gelap:'#c9dcf7', t:'>100%'}
];
var KOSONG = {isi:'#e3e8ee', teks:'#5a697b', gelap:'#9fb1c6', t:'tanpa data'};
var LEBIH = SKALA.length-1;
function kelas(pc){ if(pc===null) return KOSONG;
  if(pc>100) return SKALA[LEBIH];
  for(var i=0;i<LEBIH-1;i++) if(pc<SKALA[i].b) return SKALA[i];
  return SKALA[LEBIH-1]; }
/* Legenda di halaman dibangun dari SKALA agar selalu sama dengan warna peta. */
function isiLegenda(){ var w=el('legendaIsi'); if(!w) return;
  w.innerHTML=SKALA.map(function(s){ return '<span><i class="sw" style="background:'+s.isi+'"></i>'+s.t.replace('<','&lt;').replace('>','&gt;')+'</span>'; }).join('')+
    '<span><i class="sw sw-kosong"></i>tanpa data</span>'; }
function warnaHex(pc){ return kelas(pc).isi; }
/* Warna teks di layar (ikut tema terang/gelap) dan di kertas laporan (selalu terang). */
function warnaTeks(pc){ var k=kelas(pc);
  return document.documentElement.dataset.theme==='dark' ? k.gelap : k.teks; }
function warnaCetak(pc){ return kelas(pc).teks; }
function gayaPill(pc){ var k=kelas(pc), terang=(k===KOSONG||(k!==SKALA[0]&&SKALA.indexOf(k)<=4));
  return 'background:'+k.isi+';color:'+(terang?'#14304f':'#fff'); }

/* ============ filter multi-pilih ============ */
/* Sepuluh filter, dua baris berisi lima.
   Baris atas  : dimensi struktur anggaran yang paling sering dipakai.
   Baris bawah : atribut penggolongan. */
const DEF = [
 {k:'prov',   t:'Provinsi',    kod:'prov',   nam:'prov',   br:0},
 {k:'satker', t:'Satker',      kod:'satker', nam:'satker', br:0},
 {k:'ro',     t:'RO',          kod:'ro',     nam:'ro',     br:0},
 {k:'akun',   t:'Akun',        kod:'akun',   nam:'akun',   br:0},
 {k:'beban',  t:'Sumber dana', kod:'beban',  nam:null,     br:0},
 {k:'kewenangan', t:'Kewenangan',  kod:'kewenangan', nam:null, br:1},
 {k:'giat',   t:'Kegiatan',    kod:'giat',   nam:null,     br:1},
 {k:'unit',   t:'Unit Pengampu', kod:'unit', nam:null,     br:1},
 {k:'pn',     t:'Prioritas Nasional', kod:'pn', nam:null,  br:1,
  pintas:[['Semua PN',function(v){ return v!=='Non PN'; }]]},
 {k:'ou',     t:'Output Utama',       kod:'ou', nam:null,  br:1,
  pintas:[['Semua Output Utama',function(v){ return v!=='Bukan Output Utama'; }]]}
];
const F = {};                      // k -> Set indeks terpilih (kosong = semua)
var TERSEDIA=null;                 // dimensi -> {indeks:1} yang lolos filter lain
DEF.forEach(function(d){ F[d.k]=new Set(); });

function buatFilter(){
  [0,1].forEach(function(br){
   el('filters'+br).innerHTML = DEF.filter(function(d){ return d.br===br; }).map(function(d){
    return '<div class="ms" id="ms_'+d.k+'"><label>'+d.t+'</label>'+
     '<div class="box" onclick="bukaMs(\''+d.k+'\',event)">Semua</div>'+
     '<div class="pop"><input type="text" placeholder="cari&hellip;" oninput="filterMs(\''+d.k+'\',this.value)">'+
     '<div class="list"></div><div class="bar">'+
     '<button onclick="semuaMs(\''+d.k+'\',true)">Pilih semua tampil</button>'+
     '<button onclick="semuaMs(\''+d.k+'\',false)">Kosongkan</button>'+
     (d.pintas?d.pintas.map(function(x,ix){
        return '<button onclick="pintasMs(\''+d.k+'\','+ix+')">'+x[0]+'</button>'; }).join(''):'')+
     '</div></div></div>';
   }).join('');
  });
  DEF.forEach(function(d){ isiMs(d,''); });
  document.addEventListener('click',function(e){
    document.querySelectorAll('.ms.open').forEach(function(m){
      if(!m.contains(e.target)) m.classList.remove('open'); });
  });
}
function labelMs(d,i){
  var kode=D.kamus[d.kod][i];
  return d.nam ? kode+' '+D.nama[d.nam][i] : kode;
}
function isiMs(d,q){
  var box=el('ms_'+d.k), list=box.querySelector('.list'), qq=q.toLowerCase();
  var ada=TERSEDIA?TERSEDIA[d.k]:null;
  var arr=D.kamus[d.kod].map(function(_,i){ return {i:i,t:labelMs(d,i)}; })
    // hanya nilai yang masih ada setelah filter lain; yang sudah terpilih tetap
    // ditampilkan agar bisa dilepas kembali
    .filter(function(o){ return !ada || ada[o.i] || F[d.k].has(o.i); })
    .filter(function(o){ return !qq || o.t.toLowerCase().indexOf(qq)>=0; })
    .sort(function(a,b){ return a.t.localeCompare(b.t,'id'); });
  list.innerHTML = arr.length ? arr.slice(0,400).map(function(o){
    return '<label class="it"><input type="checkbox" value="'+o.i+'"'+
      (F[d.k].has(o.i)?' checked':'')+' onchange="pilihMs(\''+d.k+'\','+o.i+',this.checked)">'+
      '<span>'+o.t+'</span></label>'; }).join('')
    : '<div class="it" style="color:var(--muted)">tidak ada yang cocok</div>';
  box.dataset.tampil = arr.map(function(o){return o.i;}).join(',');
}
/* Pintas seperti "Semua PN": pilih semua nilai yang lolos uji, sekali klik. */
function pintasMs(k,ix){
  var d=DEF.filter(function(x){ return x.k===k; })[0];
  var uji=d.pintas[ix][1];
  F[k].clear();
  D.kamus[d.kod].forEach(function(v,i){ if(uji(v)) F[k].add(i); });
  isiMs(d, el('ms_'+k).querySelector('input[type=text]').value);
  tandaMs(k); render();
}
function bukaMs(k,e){ e.stopPropagation();
  var m=el('ms_'+k), sudah=m.classList.contains('open');
  document.querySelectorAll('.ms.open').forEach(function(x){x.classList.remove('open');});
  if(!sudah){ m.classList.add('open'); var inp=m.querySelector('input[type=text]'); inp.value=''; 
    isiMs(DEF.filter(function(d){return d.k===k;})[0],''); inp.focus(); } }
function filterMs(k,q){ isiMs(DEF.filter(function(d){return d.k===k;})[0],q); }
function pilihMs(k,i,on){ if(on) F[k].add(i); else F[k].delete(i); tandaMs(k); render(); }
function semuaMs(k,on){
  var t=el('ms_'+k).dataset.tampil; if(!t){ if(!on) F[k].clear(); }
  else t.split(',').forEach(function(x){ var i=+x; if(on) F[k].add(i); else F[k].delete(i); });
  if(!on && !t) F[k].clear();
  isiMs(DEF.filter(function(d){return d.k===k;})[0],
        el('ms_'+k).querySelector('input[type=text]').value);
  tandaMs(k); render();
}
function tandaMs(k){
  var d=DEF.filter(function(x){return x.k===k;})[0], b=el('ms_'+k).querySelector('.box'), s=F[k];
  if(!s.size){ b.textContent='Semua'; b.classList.remove('sel'); return; }
  var a=Array.from(s);
  b.textContent = a.length===1 ? labelMs(d,a[0]) : a.length+' dipilih';
  b.classList.add('sel');
}

/* ============ agregasi satu lintasan ============ */
function hitung(){
  var n=D.pagu.length,k=D.kol;
  var DIM=['prov','satker','ro','akun','beban','kewenangan','giat','unit','pn','ou'];
  var aktif=DIM.map(function(d){ return F[d].size?F[d]:null; });
  var T={pt:0,bl:0,pe:0,rl:0}, TP={pe:0,rl:0};
  var kab={},prov={},satker={},ro={},roAkun={},roSat={},satRo={},volSet={};
  var lolos=[];   // indeks baris yang lolos, untuk rincian akun secara lazy

  // Filter bertingkat: satu lintasan mencatat berapa filter yang GAGAL per baris.
  // Baris yang lolos semua -> nilainya tersedia di semua dimensi.
  // Baris yang gagal TEPAT SATU filter -> nilainya tetap tersedia di dimensi itu,
  // supaya pengguna masih bisa menambahkan pilihan lain pada filter tersebut.
  var tersedia={}; DIM.forEach(function(d){ tersedia[d]={}; });
  var NB=D.kamus.beban.length;
  // Rincian per sumber dana disimpan sebagai satu array datar (3 angka per
  // sumber dana), bukan objek bersarang - jauh lebih ringan untuk ~37 ribu grup.
  function acc(m,key,pt,bl,rl,ib){ var o=m[key];
    if(!o){ o=m[key]={pt:0,bl:0,rl:0,B:null}; }
    o.pt+=pt; o.bl+=bl; o.rl+=rl;
    if(ib!==undefined){
      if(!o.B){ o.B=new Array(NB*3); for(var z=0;z<NB*3;z++) o.B[z]=0; }
      o.B[ib*3]+=pt; o.B[ib*3+1]+=bl; o.B[ib*3+2]+=rl; }
  }
  for(var i=0;i<n;i++){
    var gagal=0, dGagal=-1;
    for(var j=0;j<10;j++){
      var st=aktif[j];
      if(st && !st.has(k[DIM[j]][i])){ gagal++; dGagal=j; if(gagal>1) break; }
    }
    if(gagal===1){ tersedia[DIM[dGagal]][k[DIM[dGagal]][i]]=1; continue; }
    if(gagal>1) continue;
    for(var j2=0;j2<10;j2++) tersedia[DIM[j2]][k[DIM[j2]][i]]=1;
    var pt=D.pagu[i],bl=D.blokir[i],rl=D.real[i],pe=pt-bl;
    T.pt+=pt; T.bl+=bl; T.pe+=pe; T.rl+=rl;
    if(!T.B){ T.B=new Array(NB*3); for(var z0=0;z0<NB*3;z0++) T.B[z0]=0; }
    T.B[k.beban[i]*3]+=pt; T.B[k.beban[i]*3+1]+=bl; T.B[k.beban[i]*3+2]+=rl;
    var isk=k.satker[i];
    if(D.peta[D.kamus.satker[isk]]){ TP.pe+=pe; TP.rl+=rl; acc(kab,isk,pt,bl,rl,k.beban[i]); }
    acc(prov,k.prov[i],pt,bl,rl,k.beban[i]);
    acc(satker,k.satker[i],pt,bl,rl,k.beban[i]);
    acc(ro,k.ro[i],pt,bl,rl,k.beban[i]);
    var sr=k.satker[i]+':'+k.ro[i];
    acc(roSat,k.ro[i]+':'+k.satker[i],pt,bl,rl,k.beban[i]);
    acc(satRo,sr,pt,bl,rl,k.beban[i]);
    volSet[sr]=1;                        // volume dihitung sekali per satker x RO
    lolos.push(i);
    acc(roAkun,k.ro[i]+':'+k.akun[i],pt,bl,rl,k.beban[i]);
  }
  // volsout berulang di tiap baris akun; dijumlahkan per pasangan unik saja.
  var V=D.vol;
  for(var q=0;q<V.s.length;q++){
    if(!volSet[V.s[q]+':'+V.r[q]]) continue;
    var o=ro[V.r[q]]; if(o) o.vol=(o.vol||0)+V.v[q];
  }
  return {T:T,TP:TP,kab:kab,prov:prov,satker:satker,ro:ro,roAkun:roAkun,
          roSat:roSat,satRo:satRo,lolos:lolos,tersedia:tersedia};
}

/* ============ peta: zoom, geser, warna ============ */
var svg,paths,pathsKab=[],pathsProv=[],MODE='kab',VB0=null,VB=null,
    bboxProv={},bboxPath={},bpsSat=null;
function ganti(m){
  MODE=m;
  el('petaID').style.display  = m==='kab'  ? 'block':'none';
  el('petaProv').style.display= m==='prov' ? 'block':'none';
  el('bKab').classList.toggle('on',m==='kab');
  el('bProv').classList.toggle('on',m==='prov');
  el('petaTtl').textContent = m==='kab'
    ? 'Peta Realisasi per Kabupaten/Kota' : 'Peta Realisasi per Provinsi';
  svg = el(m==='kab'?'petaID':'petaProv');
  paths = m==='kab'?pathsKab:pathsProv;
  terap(); render();
}
function pasangPeta(){
  svg=el('petaID'); if(!svg) return;
  var sp=el('petaProv');
  pathsKab=Array.prototype.slice.call(svg.querySelectorAll('path'));
  pathsProv=sp?Array.prototype.slice.call(sp.querySelectorAll('path')):[];
  paths=pathsKab;
  // Kedua SVG dibangun dengan bounding box yang sama, jadi viewBox, zoom,
  // geser, dan ekspor gambar memakai kode yang persis sama.
  /* Batas tiap poligon dihitung dari koordinat path (hanya M/L/Z absolut),
     bukan getBBox(): di HP peta bisa masih tersembunyi di tab lain saat ini
     dijalankan, dan getBBox() pada elemen tersembunyi mengembalikan nol. */
  pathsKab.concat(pathsProv).forEach(function(p){
    var n=(p.getAttribute('d')||'').match(/-?\d+(?:\.\d+)?/g)||[], x1=Infinity,y1=Infinity,x2=-Infinity,y2=-Infinity;
    for(var i=0;i+1<n.length;i+=2){ var x=+n[i], y=+n[i+1];
      if(x<x1)x1=x; if(x>x2)x2=x; if(y<y1)y1=y; if(y>y2)y2=y; }
    if(x1<=x2) bboxPath[p.id]={x:x1,y:y1,w:x2-x1,h:y2-y1}; });
  var v=svg.getAttribute('viewBox').split(/\s+/).map(Number);
  VB0={x:v[0],y:v[1],w:v[2],h:v[3]}; VB={x:v[0],y:v[1],w:v[2],h:v[3]};
  var tip=el('tip');
  function isiTip(p){ return p.dataset.tip || ('<b>'+p.dataset.nama+'</b><br>'+p.dataset.prov+'<br>tidak ada data'); }
  pathsKab.concat(pathsProv).forEach(function(p){
    // Tooltip melayang hanya untuk tetikus; di layar sentuh, isi tampil di panel info.
    p.addEventListener('pointermove',function(e){
      if(e.pointerType!=='mouse' || geser) return;
      tip.innerHTML = isiTip(p);
      tip.style.opacity=1;
      tip.style.left=Math.min(e.clientX+14,window.innerWidth-300)+'px';
      tip.style.top=Math.max(e.clientY-10,6)+'px'; });
    p.addEventListener('pointerleave',function(){ tip.style.opacity=0; });
    p.addEventListener('click',function(){
      if(geserJauh) return;
      infoWilayah(p);
      var ip=p.dataset.iprov;
      if(ip===undefined||ip==='') { zoomKe(bboxPath[p.id],1.9); return; }
      var i=+ip;
      if(F.prov.size===1 && F.prov.has(i)){ F.prov.clear(); zoomReset(); }
      else { F.prov.clear(); F.prov.add(i); zoomKe(bboxProv[i],1.15); }
      tandaMs('prov'); render(); infoWilayah(p); });
  });
  /* Geser (satu jari / tetikus) dan cubit-zoom (dua jari) dengan Pointer Events,
     sehingga perilakunya sama di laptop, tablet, dan HP. */
  var ptr={}, d0=null, geser=false, cubit=null;
  function titikSvg(sv,cx,cy){ var r=sv.getBoundingClientRect();
    // viewBox dirender "meet": skala seragam, sisa ruang dibagi rata.
    var s=Math.max(VB.w/r.width, VB.h/r.height);
    var ox=(r.width*s-VB.w)/2, oy=(r.height*s-VB.h)/2;
    return {x:VB.x-ox+(cx-r.left)*s, y:VB.y-oy+(cy-r.top)*s, s:s}; }
  [el('petaID'),el('petaProv')].filter(Boolean).forEach(function(sv){
    sv.addEventListener('pointerdown',function(e){
      ptr[e.pointerId]={x:e.clientX,y:e.clientY};
      var ids=Object.keys(ptr);
      if(ids.length===1){ d0={x:e.clientX,y:e.clientY,vx:VB.x,vy:VB.y}; geserJauh=false; }
      if(ids.length===2){ var a=ptr[ids[0]], b=ptr[ids[1]];
        cubit={jarak:Math.hypot(a.x-b.x,a.y-b.y), vb:{x:VB.x,y:VB.y,w:VB.w,h:VB.h},
               pusat:titikSvg(sv,(a.x+b.x)/2,(a.y+b.y)/2)}; d0=null; geserJauh=true; }
    });
    sv.addEventListener('pointermove',function(e){
      if(!ptr[e.pointerId]) return;
      ptr[e.pointerId]={x:e.clientX,y:e.clientY};
      var ids=Object.keys(ptr);
      if(cubit && ids.length>=2){ var a=ptr[ids[0]], b=ptr[ids[1]];
        var f=Math.hypot(a.x-b.x,a.y-b.y)/Math.max(cubit.jarak,1);
        var w=Math.min(VB0.w*1.05,Math.max(VB0.w/40,cubit.vb.w/f)), k=w/cubit.vb.w;
        var c=cubit.pusat;
        VB={x:c.x-(c.x-cubit.vb.x)*k, y:c.y-(c.y-cubit.vb.y)*k, w:w, h:cubit.vb.h*k};
        terap(); return; }
      if(!d0) return;
      var dx=e.clientX-d0.x, dy=e.clientY-d0.y;
      if(Math.abs(dx)+Math.abs(dy)>6){ if(!geser){ geser=true; geserJauh=true; tip.style.opacity=0;
        try{ sv.setPointerCapture(e.pointerId); }catch(x){} } }
      if(!geser) return;
      var s=titikSvg(sv,0,0).s;
      VB.x=d0.vx-dx*s; VB.y=d0.vy-dy*s; terap(); });
    function lepas(e){ delete ptr[e.pointerId];
      if(Object.keys(ptr).length<2) cubit=null;
      if(!Object.keys(ptr).length){ d0=null; geser=false; setTimeout(function(){geserJauh=false;},60); } }
    sv.addEventListener('pointerup',lepas); sv.addEventListener('pointercancel',lepas);
    // Gulir tetikus memperbesar di titik kursor, bukan di tengah peta.
    sv.addEventListener('wheel',function(e){ e.preventDefault();
      zoomDi(e.deltaY<0?1.2:1/1.2, titikSvg(sv,e.clientX,e.clientY)); },{passive:false});
  });
  siapkanPulau();
}
var geserJauh=false;
function terap(){ if(!VB) return;
  [el('petaID'),el('petaProv')].filter(Boolean).forEach(function(x){ x.setAttribute('viewBox',VB.x+' '+VB.y+' '+VB.w+' '+VB.h); });
  var b=el('bReset'); if(b) b.disabled = VB0 && Math.abs(VB.w-VB0.w)<1 && Math.abs(VB.x-VB0.x)<1; }
function zoomDi(f,c){ if(!VB) return;
  var w=Math.min(VB0.w*1.05,Math.max(VB0.w/40,VB.w/f)), k=w/VB.w;
  VB={x:c.x-(c.x-VB.x)*k, y:c.y-(c.y-VB.y)*k, w:w, h:VB.h*k}; terap(); }
function zoomStep(f){ if(!VB) return; zoomDi(f,{x:VB.x+VB.w/2, y:VB.y+VB.h/2}); }
function zoomReset(){ if(!VB0) return; VB={x:VB0.x,y:VB0.y,w:VB0.w,h:VB0.h}; terap(); tandaPulau(null); }
/* Rasio kotak peta yang sedang tampil: di HP kotaknya lebih tinggi dari peta
   Indonesia, jadi bingkai zoom mengikuti kotak, bukan rasio asli peta. */
function rasio(){ var s=svg&&svg.getBoundingClientRect();
  return (s&&s.width&&s.height) ? s.width/s.height : VB0.w/VB0.h; }
function zoomKe(b,pad){ if(!b||!VB0) return;
  var r=rasio(), w=b.w*pad, h=b.h*pad;
  if(w/h<r) w=h*r; else h=w/r;
  VB={x:b.x+b.w/2-w/2, y:b.y+b.h/2-h/2, w:w, h:h}; terap(); }

/* ============ lompat cepat per pulau ============
   Di HP peta seluruh Indonesia hanya setinggi beberapa sentimeter. Tombol pulau
   langsung membingkai satu kepulauan; batasnya dihitung dari kode BPS poligon. */
var PULAU=[
  ['Sumatera',function(k){ return (k>=11&&k<=19)||k===21; }],
  ['Jawa–Bali',function(k){ return (k>=31&&k<=36)||k===51; }],
  ['Nusa Tenggara',function(k){ return k===52||k===53; }],
  ['Kalimantan',function(k){ return k>=61&&k<=65; }],
  ['Sulawesi',function(k){ return k>=71&&k<=76; }],
  ['Maluku',function(k){ return k===81||k===82; }],
  ['Papua',function(k){ return k>=91&&k<=99; }]
], bboxPulau=[];
function siapkanPulau(){
  bboxPulau=PULAU.map(function(){ return null; });
  pathsKab.forEach(function(p){ var k=+p.id.slice(1,3), b=bboxPath[p.id]; if(!b) return;
    PULAU.forEach(function(pl,i){ if(!pl[1](k)) return; var a=bboxPulau[i];
      if(!a){ bboxPulau[i]={x:b.x,y:b.y,w:b.w,h:b.h}; return; }
      var x1=Math.min(a.x,b.x),y1=Math.min(a.y,b.y),x2=Math.max(a.x+a.w,b.x+b.w),y2=Math.max(a.y+a.h,b.y+b.h);
      bboxPulau[i]={x:x1,y:y1,w:x2-x1,h:y2-y1}; }); });
  var w=el('pulau'); if(!w) return;
  w.innerHTML=PULAU.map(function(pl,i){ return bboxPulau[i]?
    '<button type="button" class="chip" data-i="'+i+'" aria-pressed="false">'+pl[0]+'</button>':''; }).join('');
  w.addEventListener('click',function(e){ var b=e.target.closest('button[data-i]'); if(!b) return;
    var i=+b.dataset.i;
    if(b.getAttribute('aria-pressed')==='true'){ zoomReset(); return; }
    zoomKe(bboxPulau[i],1.08); tandaPulau(i); });
}
function tandaPulau(i){ var w=el('pulau'); if(!w) return;
  w.querySelectorAll('button').forEach(function(b){ b.setAttribute('aria-pressed',String(+b.dataset.i===i)); }); }

/* Panel info di bawah peta: pengganti tooltip di layar sentuh, juga berguna di
   laptop karena isinya bertahan setelah kursor pindah. */
var INFO=null;
function infoWilayah(p){ INFO=p; var w=el('infoWil'); if(!w) return;
  if(!p){ w.hidden=true; return; }
  w.hidden=false;
  el('infoIsi').innerHTML=p.dataset.tip || ('<b>'+esc(p.dataset.nama)+'</b><br>'+esc(p.dataset.prov||'')+'<br>tidak ada data');
  var pc=p.dataset.pct; el('infoWil').style.setProperty('--aksen', pc? warnaHex(parseFloat(pc.replace(',','.'))) : KOSONG.isi);
}

function renderPeta(h){
  // bps -> daftar indeks satker yang mewarnainya. Satu poligon bisa diwarnai
  // beberapa kantah (Bogor I+II, Surabaya I+II) sehingga warnanya akumulasi.
  if(!bpsSat){
    bpsSat={};
    D.kamus.satker.forEach(function(sk,i){
      (D.peta[sk]||[]).forEach(function(b){ (bpsSat[b]=bpsSat[b]||[]).push(i); }); });
  }
  if(!Object.keys(bboxProv).length){
    var sk2prov={};
    for(var i=0;i<D.pagu.length;i++){ sk2prov[D.kol.satker[i]]=D.kol.prov[i]; }
    paths.forEach(function(p){
      var lis=bpsSat[p.id.slice(1)]; if(!lis||!lis.length) return;
      var ip=sk2prov[lis[0]]; if(ip===undefined) return;
      p.dataset.iprov=ip;
      var b=bboxPath[p.id], a=bboxProv[ip];
      if(!a) bboxProv[ip]={x:b.x,y:b.y,w:b.w,h:b.h};
      else{ var x1=Math.min(a.x,b.x),y1=Math.min(a.y,b.y),
                x2=Math.max(a.x+a.w,b.x+b.w),y2=Math.max(a.y+a.h,b.y+b.h);
            bboxProv[ip]={x:x1,y:y1,w:x2-x1,h:y2-y1}; } });
  }
  if(MODE==='prov'){
    // Warna provinsi memakai agregat h.prov (SELURUH satker termasuk pusat dan
    // kanwil), bukan hanya kantah - di level provinsi tidak ada yang tercecer.
    var kd2i={}; D.kamus.prov.forEach(function(k,i){ kd2i[k]=i; });
    pathsProv.forEach(function(p){
      var i=kd2i[p.dataset.kode], o=(i===undefined)?null:h.prov[i];
      var pc=o?pctN(o.rl,o.pt-o.bl):null;
      p.setAttribute('fill',warnaHex(pc));
      p.dataset.iprov=(i===undefined)?'':i;
      // Empat provinsi pemekaran 2022 belum ada di kodifikasi lokasi Kemenkeu,
      // sehingga anggarannya melekat pada provinsi induk. Harus dinyatakan.
      var ind=p.dataset.induk||'';
      var wk=ind?('<div class="rinci">Belum terpisah dalam kodifikasi anggaran.<br>'+
        'Angka di atas adalah angka <b>Provinsi '+ind+'</b> secara keseluruhan.</div>'):'';
      p.dataset.tip=o?('<b>'+p.dataset.nama+'</b><br>Pagu efektif: '+rp(o.pt-o.bl)+
        '<br>Realisasi: '+rp(o.rl)+'<br>% Realisasi: '+pctT(o.rl,o.pt-o.bl)+wk):'';
      p.dataset.pct=o?pctT(o.rl,o.pt-o.bl):'';
      p.dataset.wakil=ind?'1':'';
    });
  } else {
  pathsKab.forEach(function(p){
    var lis=bpsSat[p.id.slice(1)]||[];
    var pt=0,bl=0,rl=0,ada=false,rinci=[];
    lis.forEach(function(i){ var o=h.kab[i]; if(!o) return;
      ada=true; pt+=o.pt; bl+=o.bl; rl+=o.rl;
      rinci.push({nm:D.nama.satker[i],pe:o.pt-o.bl,rl:o.rl}); });
    var pe=pt-bl, pc=ada?pctN(rl,pe):null;
    p.setAttribute('fill',warnaHex(pc));
    if(!ada){ p.dataset.tip=''; p.dataset.pct=''; return; }
    var rin='';
    if(rinci.length>1){
      rinci.sort(function(a,b){ return b.pe-a.pe; });
      rin='<div class="rinci">'+rinci.map(function(x){
        return x.nm+': '+rp(x.rl)+' / '+rp(x.pe)+' ('+pctT(x.rl,x.pe)+')'; }).join('<br>')+'</div>';
    }
    // Wilayah tanpa kantah sendiri: poligon ini bukan poligon UTAMA satker
    // yang mewarnainya (elemen pertama D.peta[satker] adalah yang utama).
    // Wajib dinyatakan, kalau tidak angkanya terbaca sebagai milik wilayah ini.
    // Wilayah kerja yang tidak punya poligon di peta BIG (Kepulauan Seribu)
    // dinyatakan sebagai teks di poligon UTAMA kantah induknya, supaya tidak
    // terbaca seolah wilayah itu tidak dilayani siapa pun.
    var teks='';
    lis.forEach(function(i){
      var s=D.kamus.satker[i], t=(D.cakupan_teks||{})[s];
      if(t && (D.peta[s]||[])[0]===p.id.slice(1))
        teks+='<div class="rinci">Termasuk wilayah kerja <b>'+t.join(', ')+
              '</b>, yang batas wilayahnya tidak tersedia di peta BIG sehingga '+
              'tidak digambar terpisah. Angkanya sudah termasuk di atas.</div>';
    });
    var wakil='';
    if(lis.length===1){
      var sk=D.kamus.satker[lis[0]], daf=D.peta[sk]||[];
      if(daf.length>1 && daf[0]!==p.id.slice(1))
        wakil='<div class="rinci">Tidak memiliki kantor pertanahan sendiri.<br>'+
              'Diwakilkan oleh <b>'+D.nama.satker[lis[0]]+'</b>.<br>'+
              'Angka di atas adalah angka kantor tersebut, mencakup '+
              daf.length+' kabupaten/kota.</div>';
    }
    p.dataset.tip='<b>'+p.dataset.nama+'</b><br>'+p.dataset.prov+
      '<br>Pagu efektif: '+rp(pe)+'<br>Realisasi: '+rp(rl)+
      '<br>% Realisasi: '+pctT(rl,pe)+rin+wakil+teks;
    p.dataset.pct=pctT(rl,pe);
    p.dataset.wakil=wakil?'1':'';
  });
  }
  if(MODE==='prov'){
    el('petaNote').innerHTML='<b>Peta provinsi memuat SELURUH satker</b> — kantor '+
      'pertanahan, kantor wilayah, dan satker pusat. Angkanya sama persis dengan '+
      'kartu di atas. Perlu dicatat: satker pusat berkode lokasi DKI Jakarta, '+
      'sehingga DKI tampak jauh lebih besar. Pakai filter Kewenangan = Daerah '+
      'untuk melihat anggaran daerah saja.';
    return;
  }
  var luar=h.T.pe-h.TP.pe;
  el('petaNote').innerHTML='<b>Peta memuat kantor pertanahan saja.</b> '+rp(luar)+' ('+
    (h.T.pe>0?(luar/h.T.pe*100).toFixed(1).replace('.',','):'0')+
    '% dari pagu efektif tersaring) berada di satker pusat dan kantor wilayah, yang melayani '+
    'lingkup nasional atau provinsi dan bukan satu kabupaten/kota'+
    (D.tanpa_poligon.length?', atau di '+D.tanpa_poligon.length+' kantah yang batas wilayahnya tidak tersedia di sumber peta BIG':'')+
    '. Kartu di atas menampilkan total penuh, bukan total peta.'+
    (D.tanpa_poligon.length?'<br><span style="font-size:11px">Tanpa batas wilayah: '+D.tanpa_poligon.join(', ')+'</span>':'');
}

/* ============ ekspor peta jadi PNG ============
   SVG diserialisasi lalu digambar ke canvas. Warna sudah berupa atribut fill
   heksadesimal (bukan variabel CSS), jadi hasilnya utuh tanpa stylesheet.

   Nama wilayah TIDAK ada di gambar hasil kalau hanya mengandalkan hover.
   Solusinya: nama dicetak langsung ke canvas untuk wilayah yang cukup lebar
   di tampilan saat ini. Semakin dalam zoom, semakin banyak nama muncul -
   di tampilan nasional hanya wilayah besar yang diberi label supaya tidak
   bertumpuk, dan saat diperbesar ke satu provinsi hampir semuanya terbaca. */
function unduhPeta(){
  if(!svg||!VB){ alert('Peta belum siap.'); return; }
  var KALI=2, w=1600, h=Math.round(w*VB.h/VB.w);
  var judul=el('petaTtl').textContent, ket=ringkasFilter();
  var pad=26, atas=88, bawah=58;

  var klon=svg.cloneNode(true);
  klon.setAttribute('xmlns','http://www.w3.org/2000/svg');
  klon.setAttribute('viewBox',VB.x+' '+VB.y+' '+VB.w+' '+VB.h);
  klon.setAttribute('width',w); klon.setAttribute('height',h);
  klon.removeAttribute('style'); klon.removeAttribute('id');
  // atribut data-* hanya memperbesar berkas, tidak dipakai saat render
  Array.prototype.forEach.call(klon.querySelectorAll('path'),function(q){
    ['tip','nama','prov','kode','iprov','pct'].forEach(function(a){
      q.removeAttribute('data-'+a); }); });
  // JANGAN menuliskan deklarasi XML di sini, bahkan di dalam komentar.
  // Mesin templat Apps Script memindai SELURUH berkas mencari penanda
  // scriptlet dan mencoba menjalankan isinya sebagai kode server, sehingga
  // deklarasi XML akan menggagalkan doGet() dengan SyntaxError.
  // Data URI SVG tetap sah tanpanya selama atribut xmlns ada.
  var teks=new XMLSerializer().serializeToString(klon);

  var cv=document.createElement('canvas');
  cv.width=(w+pad*2)*KALI; cv.height=(h+atas+bawah)*KALI;
  var g=cv.getContext('2d'); g.scale(KALI,KALI);
  g.fillStyle='#ffffff'; g.fillRect(0,0,cv.width,cv.height);

  var img=new Image();
  img.onload=function(){
    try{
      g.drawImage(img,pad,atas,w,h);
      labelWilayah(g,pad,atas,w,h);

      g.fillStyle='#14304f'; g.font='700 27px Arial';
      g.fillText('PANTAU ATR/BPN — '+judul,pad,40);
      g.fillStyle='#5c6a79'; g.font='15px Arial';
      g.fillText('Data per '+D.tgl_update+'  ·  Basis SP2D  ·  '+ket.slice(0,110),pad,64);

      var leg=SKALA.concat([KOSONG]).map(function(s){ return [s.isi,s.t]; });
      var x=pad, y=atas+h+26;
      g.font='14px Arial';
      leg.forEach(function(l){ g.fillStyle=l[0]; g.fillRect(x,y-10,13,13);
        g.fillStyle='#5c6a79'; g.fillText(l[1],x+18,y+1);
        x+=g.measureText(l[1]).width+46; });
      g.fillStyle='#8a97a4'; g.font='12px Arial';
      g.fillText('Bagian Penganggaran, Biro Perencanaan dan Kerja Sama '+
                 'Kementerian ATR/BPN',pad,y+26);

      cv.toBlob(function(b){
        if(!b){ alert('Gagal membuat berkas gambar.'); return; }
        var a=document.createElement('a');
        a.href=URL.createObjectURL(b);
        a.download='peta_realisasi_'+D.tgl_update.replace(/\s/g,'_')+'.png';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function(){ URL.revokeObjectURL(a.href); },1000);
      },'image/png');
    }catch(e){ alert('Gagal menyiapkan gambar: '+e.message); }
  };
  img.onerror=function(){ alert('Gagal memuat peta ke gambar.'); };
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(teks);
}

/* Cetak nama wilayah ke canvas, dari yang terbesar dulu, melewati yang
   bertabrakan dengan label yang sudah terpasang. */
function labelWilayah(g,pad,atas,w,h){
  var sx=w/VB.w, sy=h/VB.h;
  var cal=[];
  paths.forEach(function(p){
    if(!p.dataset.nama || !p.dataset.pct) return;
    var b=bboxPath[p.id]; if(!b) return;
    var bw=b.w*sx, bh=b.h*sy;
    if(bw<38||bh<13) return;                       // terlalu kecil untuk dilabeli
    var cx=pad+(b.x+b.w/2-VB.x)*sx, cy=atas+(b.y+b.h/2-VB.y)*sy;
    if(cx<pad-40||cx>pad+w+40||cy<atas-20||cy>atas+h+20) return;   // di luar bingkai
    cal.push({t:p.dataset.nama.replace(/^Kota\s+/,'Kota '),v:p.dataset.pct,
              x:cx,y:cy,a:bw*bh});
  });
  cal.sort(function(a,b){ return b.a-a.a; });

  var pakai=[];
  function bentrok(r){
    for(var i=0;i<pakai.length;i++){ var q=pakai[i];
      if(r.x1<q.x2&&r.x2>q.x1&&r.y1<q.y2&&r.y2>q.y1) return true; }
    return false;
  }
  g.textAlign='center'; g.lineJoin='round';
  cal.forEach(function(c){
    g.font='600 12px Arial';
    var tw=Math.max(g.measureText(c.t).width, g.measureText(c.v).width);
    var r={x1:c.x-tw/2-2,x2:c.x+tw/2+2,y1:c.y-11,y2:c.y+11};
    if(bentrok(r)) return;
    pakai.push(r);
    // garis putih di belakang huruf agar terbaca di atas warna apa pun
    g.strokeStyle='rgba(255,255,255,.92)'; g.lineWidth=3.5;
    g.strokeText(c.t,c.x,c.y-1); g.fillStyle='#1a232e'; g.fillText(c.t,c.x,c.y-1);
    g.font='11px Arial';
    g.strokeText(c.v,c.x,c.y+11); g.fillStyle='#3d4b59'; g.fillText(c.v,c.x,c.y+11);
  });
  g.textAlign='left';
}

/* ============ bar progres ============ */
/* Level bar chart: null = otomatis (ikut ke satker bila tepat satu provinsi
   dipilih), atau dikunci pengguna ke 'prov'/'satker'. */
var BARLEVEL=null, BARASC=false;

function levelBar(m){ BARLEVEL=(BARLEVEL===m)?null:m; render(); }
function urutBar(){ BARASC=!BARASC;
  var b=el('bUrut'); if(b){ b.classList.toggle('on',BARASC);
    b.title=BARASC?'Urutkan dari terbesar':'Urutkan dari terkecil'; }
  render(); }

function renderBar(h){
  var perSatker = BARLEVEL ? (BARLEVEL==='satker') : (F.prov.size===1);
  el('bLvProv').classList.toggle('on',!perSatker);
  el('bLvSat').classList.toggle('on',perSatker);
  var src=perSatker?h.satker:h.prov;
  var kod=perSatker?D.kamus.satker:D.kamus.prov;
  var nam=perSatker?D.nama.satker:D.nama.prov;
  el('barTtl').textContent = perSatker
    ? '% Realisasi per Satker'+(F.prov.size===1?' — '+D.nama.prov[Array.from(F.prov)[0]]:'')
    : '% Realisasi per Provinsi';
  var rows=Object.keys(src).map(function(i){ var o=src[i], pe=o.pt-o.bl;
    return {t:nam[i]||kod[i], pc:pctN(o.rl,pe), pe:pe}; })
    .filter(function(r){ return r.pc!==null; })
    .sort(function(a,b){ return BARASC ? a.pc-b.pc : b.pc-a.pc; });
  el('bars').innerHTML = rows.length ? rows.map(function(r){
    return '<div class="brow"><div class="btop">'+
      '<span class="nm" title="'+r.t+'">'+r.t+'</span>'+
      '<span class="pc" style="color:'+warnaTeks(r.pc)+'">'+
        r.pc.toFixed(1).replace('.',',')+'%</span></div>'+
      '<div class="track"><div class="fill" style="width:'+Math.min(r.pc,100)+
      '%;background:'+warnaHex(r.pc)+'"></div></div></div>'; }).join('')
    : '<span class="sub">Tidak ada data untuk filter ini.</span>';
}

/* ============ tabel ============
   Dua susunan:
     TOP='ro'     : RO -> satker             (dua tingkat)
     TOP='satker' : Satker -> RO -> akun     (tiga tingkat)
   Rincian akun dihitung LAZY, hanya untuk baris yang dibuka. Menghitung
   seluruh grain satker x RO x akun di muka berarti ~60 ribu objek tiap
   render, padahal yang dilihat pengguna cuma beberapa baris. */
var TOP='ro', sortKey='pe', sortAsc=false, buka={};
/* Lima kolom uang bisa dimekarkan jadi rincian per sumber dana.
   Default tertutup; membuka semuanya sekaligus akan menghasilkan 25 kolom. */
var UANG=[['pt','Pagu total'],['bl','Blokir'],['pe','Pagu efektif'],
          ['rl','Realisasi'],['ss','Sisa']];
/* Sumber dana: kolom memakai singkatan, kepanjangannya muncul saat dihover.
   Diurutkan menurut huruf kode anggaran (A, B, C, D, H, I), bukan urutan
   kemunculan di data. */
var SD={A:['RM','Rupiah Murni'], B:['PLN','Pinjaman Luar Negeri'],
        C:['RMP','Local Cost / Rupiah Murni Pendamping'],
        D:['PNBP','Penerimaan Negara Bukan Pajak'],
        H:['HDN','Hibah Dalam Negeri'], I:['HLN','Hibah Luar Negeri']};
function sdInfo(ib){
  var t=D.kamus.beban[ib]||'', h=t.charAt(0), m=SD[h];
  return m ? {h:h, s:m[0], l:m[1]} : {h:h, s:t, l:t};
}
/* Indeks sumber dana untuk satu metrik, urut huruf, TANPA yang nilainya nol
   sepanjang kolom. Data tidak punya nilai negatif, jadi total nol berarti
   seluruh barisnya nol. */
function sdKolom(h,kk){
  var out=[];
  for(var ib=0; ib<D.kamus.beban.length; ib++){
    if(!h.T.B) continue;
    var v=nilaiB({B:h.T.B},kk,ib);
    if(v) out.push(ib);
  }
  return out.sort(function(a,b){ return sdInfo(a).h < sdInfo(b).h ? -1 : 1; });
}
var mekar={}, KOLSD={};
var JUDUL={ss:'Sisa Pagu Efektif (pagu efektif − realisasi)',
           pc:'% Realisasi dari Pagu Efektif'};
function tglMekar(k){ mekar[k]=!mekar[k]; renderTabel(hitung()); }

/* Nilai satu metrik untuk satu sumber dana. B datar: 3 angka per sumber dana. */
function nilaiB(r,kk,ib){
  if(!r.B) return null;
  var pt=r.B[ib*3], bl=r.B[ib*3+1], rl=r.B[ib*3+2];
  if(kk==='pt') return pt;
  if(kk==='bl') return bl;
  if(kk==='pe') return pt-bl;
  if(kk==='rl') return rl;
  return pt-bl-rl;                       // ss
}

function bangunHeader(hh){
  var h='<tr><th data-s="nm">Uraian</th><th data-s="pn">PN</th>'+
        '<th data-s="ou">Output Utama</th><th class="n" data-s="vol">Volume</th>';
  KOLSD={};
  UANG.forEach(function(u){
    var on=!!mekar[u[0]];
    h+='<th class="n" data-s="'+u[0]+'"'+(JUDUL[u[0]]?' title="'+JUDUL[u[0]]+'"':'')+'>'+
       '<span class="mk" onclick="event.stopPropagation();tglMekar(\''+u[0]+'\')" '+
       'title="'+(on?'Tutup rincian':'Rinci per sumber dana')+'">'+(on?'▾':'▸')+'</span> '+u[1]+'</th>';
    if(on){
      var lis=sdKolom(hh,u[0]); KOLSD[u[0]]=lis;
      lis.forEach(function(ib){ var m=sdInfo(ib);
        h+='<th class="n sub" title="'+m.s+' — '+m.l+'">'+m.s+'</th>'; });
    }
  });
  h+='<th class="n" data-s="pc" title="'+JUDUL.pc+'">%</th></tr>';
  el('th').innerHTML=h;
  el('th').querySelectorAll('th[data-s]').forEach(function(t){
    t.onclick=function(){ var k=t.dataset.s;
      if(sortKey===k) sortAsc=!sortAsc; else { sortKey=k; sortAsc=false; }
      renderTabel(hitung()); }; });
}

function setTop(m){ TOP=m; buka={};
  el('bTopRO').classList.toggle('on',m==='ro');
  el('bTopSat').classList.toggle('on',m==='satker');
  renderTabel(hitung()); }
function tog(k){ buka[k]=!buka[k]; renderTabel(hitung()); }
function bukaSemua(){
  var h=hitung(), src=TOP==='ro'?h.ro:h.satker;
  var semua=Object.keys(src).length>0 && Object.keys(src).every(function(i){ return buka[i]; });
  buka={}; if(!semua) Object.keys(src).forEach(function(i){ buka[i]=true; });
  el('bSemua').textContent=semua?'Buka semua':'Tutup semua';
  renderTabel(h); }

function bar(o){ var pe=o.pt-o.bl;
  return {pt:o.pt,bl:o.bl,pe:pe,rl:o.rl,ss:pe-o.rl,pc:pctN(o.rl,pe),B:o.B||null}; }

function baris1(h){
  var q=el('cari').value.trim().toLowerCase(), rows;
  if(TOP==='ro'){
    rows=Object.keys(h.ro).map(function(i){ var r=bar(h.ro[i]);
      r.i=i; r.kode=D.kamus.ro[i]; r.nm=D.nama.ro[i];
      r.vol=h.ro[i].vol||0; r.sat=D.satuan[i]||'';
      r.pn=D.roPN[i]||''; r.ou=(D.roOU[i]||['',''])[0];
      r.ouFull=(D.roOU[i]||['',''])[1]; return r; });
  } else {
    rows=Object.keys(h.satker).map(function(i){ var r=bar(h.satker[i]);
      r.i=i; r.kode=D.kamus.satker[i]; r.nm=D.nama.satker[i];
      r.vol=0; r.sat=''; r.pn=''; r.ou=''; r.ouFull=''; return r; });
  }
  if(q) rows=rows.filter(function(r){ return (r.kode+' '+r.nm).toLowerCase().indexOf(q)>=0; });
  return urutkan(rows);
}

/* Satu pengurut untuk SEMUA tingkat tabel (induk, anak, cucu), supaya baris
   yang dibuka ikut urutan kolom yang dipilih. Sebelumnya hanya baris induk
   yang diurutkan; anak dan cucu selalu menurut pagu efektif terbesar.
   Nilai sama -> pagu efektif terbesar dulu, agar urutan tetap bermakna
   (misalnya kolom Volume yang kosong di baris anak). */
function urutkan(rows){
  return rows.sort(function(a,b){
    var c;
    if(sortKey==='nm'||sortKey==='pn'||sortKey==='ou'){
      var x=String((sortKey==='nm'?a.kode:a[sortKey])||''), y=String((sortKey==='nm'?b.kode:b[sortKey])||'');
      c = x===y ? 0 : (x<y?-1:1);
    } else {
      var u=a[sortKey],v=b[sortKey];
      if(u===null||u===undefined)u=-1; if(v===null||v===undefined)v=-1; c=u-v;
    }
    if(!sortAsc) c=-c;
    return c || (b.pe-a.pe);
  });
}

function baris2(h,i){
  var out=[];
  if(TOP==='ro'){                                   // RO -> satker
    Object.keys(h.roSat).forEach(function(k){
      var a=k.split(':'); if(a[0]!==i) return;
      var r=bar(h.roSat[k]); r.kode=D.kamus.satker[a[1]]; r.nm=D.nama.satker[a[1]];
      r.vol=0; r.sat=''; r.pn=''; r.ou=''; r.ouFull=''; r.key=k; out.push(r); });
  } else {                                          // Satker -> RO
    Object.keys(h.satRo).forEach(function(k){
      var a=k.split(':'); if(a[0]!==i) return;
      var r=bar(h.satRo[k]); r.kode=D.kamus.ro[a[1]]; r.nm=D.nama.ro[a[1]];
      r.pn=D.roPN[a[1]]||''; r.ou=(D.roOU[a[1]]||['',''])[0];
      r.ouFull=(D.roOU[a[1]]||['',''])[1]; r.sat=D.satuan[a[1]]||'';
      r.vol=0; r.key=k; out.push(r); });
  }
  return urutkan(out);
}

function baris3(h,isk,iro){
  var m={},k=D.kol,S=+isk,R=+iro;
  for(var q=0;q<h.lolos.length;q++){ var i=h.lolos[q];
    if(k.satker[i]!==S || k.ro[i]!==R) continue;
    var ia=k.akun[i], o=m[ia], NB=D.kamus.beban.length;
    if(!o){ o=m[ia]={pt:0,bl:0,rl:0,B:new Array(NB*3)};
            for(var z=0;z<NB*3;z++) o.B[z]=0; }
    o.pt+=D.pagu[i]; o.bl+=D.blokir[i]; o.rl+=D.real[i];
    var ib=k.beban[i];
    o.B[ib*3]+=D.pagu[i]; o.B[ib*3+1]+=D.blokir[i]; o.B[ib*3+2]+=D.real[i]; }
  return urutkan(Object.keys(m).map(function(ia){ var r=bar(m[ia]);
    r.kode=D.kamus.akun[ia]; r.nm=D.nama.akun[ia];
    r.vol=0; r.sat=''; r.pn=''; r.ou=''; r.ouFull=''; return r; }));
}

function sel(r,pad,tanda){
  var t='<td style="padding-left:'+pad+'px">'+(tanda||'')+
    '<span class="kode">'+r.kode+'</span> '+r.nm+'</td>'+
    '<td>'+(r.pn?'<span class="tag tPN">'+r.pn+'</span>':'')+'</td>'+
    '<td>'+(r.ou?'<span class="tag tOU" title="'+r.ouFull+'">'+r.ou+'</span>':'')+'</td>'+
    '<td class="n">'+(r.vol?nf.format(Math.round(r.vol))+
      (r.sat?' <span class="kode">'+r.sat+'</span>':''):'')+'</td>';
  UANG.forEach(function(u){
    t+='<td class="n">'+rp(r[u[0]])+'</td>';
    if(mekar[u[0]]) (KOLSD[u[0]]||[]).forEach(function(ib){
      var v=nilaiB(r,u[0],ib);
      t+='<td class="n sub">'+(v?rp(v):'<span style="opacity:.35">–</span>')+'</td>'; });
  });
  t+='<td class="n" style="color:'+warnaTeks(r.pc)+';font-weight:600">'+pctT(r.rl,r.pe)+'</td>';
  return t;
}

function renderTabel(h){
  bangunHeader(h);
  var rows=baris1(h), out=[];
  rows.forEach(function(r){
    var tb=!!buka[r.i];
    out.push('<tr class="p" onclick="tog(\''+r.i+'\')">'+sel(r,8,tb?'▾ ':'▸ ')+'</tr>');
    if(!tb) return;
    baris2(h,r.i).forEach(function(c){
      if(TOP==='ro'){ out.push('<tr class="a">'+sel(c,30,'')+'</tr>'); return; }
      var tb2=!!buka[c.key];
      out.push('<tr class="a p" onclick="event.stopPropagation();tog(\''+c.key+'\')">'+
               sel(c,30,tb2?'▾ ':'▸ ')+'</tr>');
      if(tb2){ var a=c.key.split(':');
        baris3(h,a[0],a[1]).forEach(function(d){
          out.push('<tr class="a2">'+sel(d,54,'')+'</tr>'); }); }
    });
  });
  el('tb').innerHTML = out.length?out.join('')
    :'<tr><td colspan="'+(10+Object.keys(KOLSD).reduce(function(a,x){return a+KOLSD[x].length;},0))+'" class="sub">Tidak ada data untuk filter ini.</td></tr>';
  el('tinfo').textContent = rows.length+(TOP==='ro'?' RO':' satker')+' ditampilkan. '+
    'Klik baris untuk membuka rinciannya'+
    (TOP==='ro'?' per satker.':' per RO, lalu per akun.')+
    ' Persentase di atas 100% bukan galat: realisasi belanja pegawai dapat '+
    'melampaui pagu akun sebelum revisi POK.';
}

/* ============ layar penuh ============ */
function layarPenuh(){
  var w=el('kartuPeta');
  if(document.fullscreenElement||document.webkitFullscreenElement){
    (document.exitFullscreen||document.webkitExitFullscreen).call(document); return; }
  if(w.requestFullscreen) w.requestFullscreen();
  else if(w.webkitRequestFullscreen) w.webkitRequestFullscreen();
  else alert('Browser ini tidak mendukung mode layar penuh.');
}
['fullscreenchange','webkitfullscreenchange'].forEach(function(ev){
  document.addEventListener(ev,function(){
    var fs=document.fullscreenElement||document.webkitFullscreenElement;
    var b=el('bFS'); if(b){ b.classList.toggle('on',!!fs);
      b.title=fs?'Keluar layar penuh':'Layar penuh'; }
    // Browser tidak merender elemen di luar sasaran fullscreen. Tooltip harus
    // ikut masuk, kalau tidak hover di dalam layar penuh tidak memunculkan apa pun.
    var tip=el('tip');
    if(tip) (fs||document.body).appendChild(tip);
  });
});

/* ============ ekspor ============
   Setiap tombol menurunkan DUA berkas dengan grain berbeda:

     _ro    : Provinsi x Satker x RO                     (17.991 baris)
              memuat volume - di grain inilah volume berlaku, jadi tiap
              nilai muncul TEPAT SEKALI dan SUM di pivot selalu benar.
     _akun  : ... x Akun x Sumber dana                   (67.921 baris)
              tanpa volume, karena di grain ini volume akan berulang.

   Alasan dipisah: menaruh volume di berkas akun memaksa trik "tulis sekali
   per pasangan", yang rusak begitu pengguna menyaring atau mengurutkan ulang
   di Excel - baris pembawa volume terlepas dari kelompoknya dan totalnya
   salah tanpa peringatan. Dua berkas menghapus seluruh kelas masalah itu.

   Format PANJANG: sumber dana satu kolom berisi nilainya, bukan dipecah
   menjadi kolom per sumber dana, supaya bebas ditarik di PivotTable.
   Angka ditulis PENUH. Direktif sep= agar Excel berlokal Indonesia membuka
   kolomnya dengan benar. */

function ekspor(){        // mengikuti filter, pengurutan, dan pencarian
  var h=hitung();
  turunkanDua(h.lolos,'tersaring',ringkasFilter());
}
function eksporLengkap(){ // seluruh data, filter diabaikan
  var b=el('bLengkap'), lama=b.textContent;
  b.textContent='Menyiapkan…'; b.disabled=true;
  setTimeout(function(){        // beri kesempatan tombol tergambar ulang
    try{
      var semua=[]; for(var i=0;i<D.pagu.length;i++) semua.push(i);
      turunkanDua(semua,'lengkap','tidak ada filter — seluruh data');
    }catch(e){ alert('Gagal menyiapkan berkas: '+e.message); }
    b.textContent=lama; b.disabled=false;
  },30);
}

function turunkanDua(idx,tag,ket){
  var k=D.kol;
  function q(c){ c=String(c==null?'':c);
    return /[;"\r\n]/.test(c) ? '"'+c.replace(/"/g,'""')+'"' : c; }
  function pc(rl,pe){ return pe>0 ? (rl/pe*100).toFixed(4).replace('.',',') : ''; }
  // atribut yang sama untuk kedua berkas, diambil dari satu baris data
  function atribut(i){
    var ip=k.prov[i], isk=k.satker[i], iro=k.ro[i];
    return [ q(D.kamus.prov[ip]+' '+D.nama.prov[ip]),
             q(D.kamus.satker[isk]+' '+D.nama.satker[isk]),
             q(D.kamus.jenis[k.jenis[i]]),
             q(D.kamus.kewenangan[k.kewenangan[i]]),
             q(D.kamus.giat[k.giat[i]]),
             q(D.kamus.unit[k.unit[i]]),
             q(D.kamus.ro[iro]+' '+D.nama.ro[iro]),
             q(D.roPN[iro]||''),
             q((D.roOU[iro]||['',''])[1]) ];
  }
  var ATR=['provinsi','satker','jenis_satker','kewenangan','kegiatan',
           'unit_pengampu','ro','prioritas_nasional','output_utama'];
  var NILAI=['pagu_total','blokir','pagu_efektif','realisasi','sisa','persen_realisasi'];

  /* ---- berkas 1: grain Satker x RO, MEMUAT volume ---- */
  var agg={}, urut=[];
  for(var a=0;a<idx.length;a++){
    var i=idx[a], key=k.satker[i]+':'+k.ro[i], o=agg[key];
    if(!o){ o=agg[key]={i:i,pt:0,bl:0,rl:0}; urut.push(key); }
    o.pt+=D.pagu[i]; o.bl+=D.blokir[i]; o.rl+=D.real[i];
  }
  var volMap={};
  for(var v=0;v<D.vol.s.length;v++) volMap[D.vol.s[v]+':'+D.vol.r[v]]=D.vol.v[v];

  var L1=[ATR.concat(['volume','satuan']).concat(NILAI).join(';')];
  var t1={pt:0,bl:0,rl:0};
  urut.forEach(function(key){
    var o=agg[key], pe=o.pt-o.bl, iro=k.ro[o.i];
    var vol=volMap[key];
    t1.pt+=o.pt; t1.bl+=o.bl; t1.rl+=o.rl;
    L1.push(atribut(o.i).concat([
      // Volume berdesimal (mis. 1679,41 hektar). Membulatkan tiap nilai lalu
      // menjumlahkan akan menggeser totalnya, jadi ditulis apa adanya.
      vol===undefined?'':String(vol).replace('.',','),
      vol===undefined?'':q(D.satuan[iro]||''),
      o.pt, o.bl, pe, o.rl, pe-o.rl, pc(o.rl,pe)
    ]).join(';'));
  });
  ekorBerkas(L1, t1, ATR.length+2, ket,
    'Grain: Provinsi x Satker x RO. Volume muncul tepat sekali per baris.');

  /* ---- berkas 2: grain ... x Akun x Sumber dana, TANPA volume ---- */
  var L2=[ATR.concat(['akun','sumber_dana']).concat(NILAI).join(';')];
  var t2={pt:0,bl:0,rl:0};
  for(var b=0;b<idx.length;b++){
    var j=idx[b], pt=D.pagu[j], bl=D.blokir[j], rl=D.real[j], pe=pt-bl;
    t2.pt+=pt; t2.bl+=bl; t2.rl+=rl;
    L2.push(atribut(j).concat([
      q(D.kamus.akun[k.akun[j]]+' '+D.nama.akun[k.akun[j]]),
      q(D.kamus.beban[k.beban[j]]),
      pt, bl, pe, rl, pe-rl, pc(rl,pe)
    ]).join(';'));
  }
  ekorBerkas(L2, t2, ATR.length+2, ket,
    'Grain: Provinsi x Satker x RO x Akun x Sumber dana. Tanpa volume — ' +
    'di grain ini volume akan berulang; pakai berkas _ro untuk volume.');

  var stamp=D.tgl_update.replace(/\s/g,'_');
  simpan(L1.join('\r\n'), 'realisasi_'+tag+'_ro_'+stamp+'.csv');
  // jeda kecil: browser menolak dua unduhan yang dipicu di saat yang sama
  setTimeout(function(){
    simpan(L2.join('\r\n'), 'realisasi_'+tag+'_akun_'+stamp+'.csv');
  },400);
}

function ekorBerkas(L,t,kosong,ket,catatan){
  var pe=t.pt-t.bl, isi=new Array(kosong).join(';');
  L.push('');
  L.push('TOTAL'+isi+';'+t.pt+';'+t.bl+';'+pe+';'+t.rl+';'+(pe-t.rl)+';'+
         (pe>0?(t.rl/pe*100).toFixed(4).replace('.',','):''));
  L.push('');
  L.push('Data per;'+D.tgl_update);
  L.push('Cakupan;'+ket);
  L.push('Catatan;'+catatan);
  L.push('Catatan;persen_realisasi berlaku per baris. Di pivot hitung ulang ' +
         'dengan SUM(realisasi)/SUM(pagu_efektif), jangan dirata-ratakan.');
}

function simpan(isi,nama){
  var blob=new Blob(['\ufeff'+'sep=;\r\n'+isi],{type:'text/csv;charset=utf-8;'});
  var a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=nama;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(function(){ URL.revokeObjectURL(a.href); },1000);
}

function ringkasFilter(){
  var s=DEF.filter(function(d){ return F[d.k].size; })
    .map(function(d){ return d.t+': '+Array.from(F[d.k]).map(function(i){
      return labelMs(d,i); }).join(' | '); });
  return s.length? s.join(' ;; ') : 'tidak ada filter';
}

/* ============ pembantu teks ============ */
function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;')
  .replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function fpc(x,d){ return (x==null||!isFinite(x)) ? '—' : x.toFixed(d==null?1:d).replace('.',',')+'%'; }
function RpP(n){ return 'Rp '+nf.format(Math.round(n)); }

/* CSS bersama kartu komposisi DAN laporan. Ditulis dengan warna harfiah (bukan
   var(--...)) karena dipakai ulang apa adanya di berkas HTML yang diunduh. */
var CSS_LAP =
 '.lap{font:12.5px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;color:#1a232e}'+
 '.lap h1{font-size:19px;margin:0;color:#14304f}.lap .meta{font-size:11px;color:#5c6a79;margin-top:3px}'+
 '.lap .kepala{display:flex;gap:14px;align-items:center;padding-bottom:12px;border-bottom:3px solid #14304f}'+
 '.lap .kepala img{width:58px;height:58px;flex:none;object-fit:contain}'+
 '.lap .instansi{font-size:10.5px;font-weight:600;color:#5c6a79;text-transform:uppercase;letter-spacing:.4px;margin-bottom:2px}'+
 '.lap h2{font-size:13.5px;margin:22px 0 8px;color:#14304f;border-bottom:2px solid #14304f;padding-bottom:3px;break-after:avoid}'+
 '.lap h3{font-size:12px;margin:12px 0 6px;color:#1a232e}'+
 '.lap p{margin:0 0 7px;text-align:justify}.lap ul{margin:4px 0 8px;padding-left:18px}.lap li{margin-bottom:4px}'+
 '.lap .kp{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:7px;margin-top:12px}'+
 '.lap .kp div{border:1px solid #e2e5e9;border-left:4px solid #155cb5;border-radius:6px;padding:6px 8px}'+
 '.lap .kp b{display:block;font-size:14.5px}'+
 '.lap .kp span{font-size:10px;color:#5c6a79;text-transform:uppercase;letter-spacing:.3px}'+
 '.lap table{width:100%;border-collapse:collapse;font-size:11px;margin-bottom:6px}'+
 '.lap th,.lap td{padding:4px 6px;border-bottom:1px solid #e2e5e9;text-align:left;vertical-align:top}'+
 /* Dashboard memasang th{position:sticky;top:0} untuk tabel Rincian. Tanpa
    penetralan ini judul tabel laporan ikut menempel di atas lapisan dan
    menumpuk dengan bilah tombol "Unduh PDF / Cetak / Tutup". */
 '.lap th{position:static;z-index:auto;cursor:default}'+
 '.lap th{font-size:10px;color:#5c6a79;text-transform:uppercase;letter-spacing:.3px;background:#f5f6f8}'+
 '.lap td.n,.lap th.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}'+
 '.lap .dua{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px}'+
 '@media(max-width:700px){.lap .dua,.lap .kp{grid-template-columns:1fr}}'+
 '.lap .blok,.lap .grp{break-inside:avoid}.lap .catat{font-size:10.5px;color:#5c6a79}'+
 '.lap .pill{display:inline-block;padding:0 5px;border-radius:3px;font-weight:600;color:#fff;font-size:10.5px}'+
 '.lap .pasang{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:20px;align-items:start;'+
   'padding:12px 0;border-bottom:1px solid #eef0f3;break-inside:avoid}'+
 '.lap .pasang h3{margin:0 0 8px}.lap .nar p{font-size:12px;margin:0 0 6px;text-align:left}'+
 '.lap .nar .lbl{font-size:10px;color:#5c6a79;text-transform:uppercase;letter-spacing:.4px;margin-bottom:4px}'+
 /* Di kolom setengah halaman, nama di ATAS batang supaya terbaca utuh. */
 '.lap .prow{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:10px;row-gap:2px;font-size:10.5px;margin-bottom:6px}'+
 '.lap .prow .nm{grid-column:1;grid-row:1;white-space:normal;color:#1a232e}'+
 '.lap .prow .ptr{grid-column:1;grid-row:2}'+
 '.lap .prow .pv{grid-column:2;grid-row:1/3;align-self:center}'+

 '.lap .ptr{position:relative;height:11px;background:#eef0f3;border-radius:3px}'+
 '.lap .ptr i{display:block;height:11px;border-radius:3px}'+
 '.lap .ptr b{position:absolute;top:-3px;bottom:-3px;width:2px;background:#1a232e;opacity:.55}'+
 '.lap .pv{text-align:right;font-weight:600;font-variant-numeric:tabular-nums;min-width:44px}'+
 '.lap .prow.tot .nm{font-weight:700}.lap .prow.tot{padding-bottom:6px;border-bottom:1px dashed #d6dade;margin-bottom:8px}'+
 /* tabel-grafik komposisi: batang di atas, angka di bawah, satu kolom per kategori */
 '.lap .kt{width:100%;border-collapse:collapse;table-layout:fixed;font-size:10.5px;break-inside:avoid;margin:4px 0 6px}'+
 '.lap .kt td,.lap .kt th{border:0;padding:4px 3px;text-align:center;background:none;text-transform:none;letter-spacing:0;'+
   'font-variant-numeric:tabular-nums;white-space:nowrap}'+
 '.lap .kt .lb{text-align:left;width:74px;color:#5c6a79}'+
 '.lap .kt .gk{border-left:1px solid #dde1e6}'+
 '.lap .kt thead th{font-size:12px;font-weight:700;color:#a65f12;border-bottom:1px solid #dde1e6;padding:6px 3px}'+
 '.lap .kt thead th.lb{font-size:10px;font-weight:400;color:#5c6a79}'+
 '.lap .kt tr.br td{height:96px;vertical-align:bottom;padding:4px 3px 0;border-bottom:1.5px solid #1a232e}'+
 '.lap .kt .bw{display:flex;align-items:flex-end;justify-content:center;gap:2px;height:92px}'+
 '.lap .kt .bw i{display:block;width:26%;min-height:1px}'+
 '.lap .kt tr.nm td{font-weight:700;font-size:11px;color:#1a232e;border-bottom:1px solid #dde1e6}'+
 '.lap .kt tr.ang td{border-bottom:1px solid #eef0f3}'+
 '.lap .kt tr.pc td{font-weight:700;color:#155cb5;font-size:11px}'+
 '.lap .kt .tot{font-weight:700}'+
 '.lap .kt .sw{display:inline-block;width:9px;height:9px;margin-right:5px;vertical-align:-1px}'+
 '.lap .prog{position:relative;display:flex;height:24px;background:#eef0f3;border-radius:4px;margin:4px 0 8px}'+
 '.lap .prog>div{height:24px}.lap .prog>div:first-child{border-radius:4px 0 0 4px}'+
 '.lap .prog .mk{position:absolute;top:-5px;bottom:-5px;width:2px;background:#c8553d}'+
 '.lap .leg{font-size:10px;color:#5c6a79;display:flex;flex-wrap:wrap;gap:4px 12px}'+
 '.lap .leg span:before{content:"";display:inline-block;width:9px;height:9px;margin-right:4px;vertical-align:-1px;background:var(--w)}'+
 '@media(max-width:700px){.lap .pasang{grid-template-columns:1fr}}'+
 '@page{size:A4;margin:14mm 12mm}'+
 '@media print{*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}';

/* ============ komposisi pagu (hanya untuk laporan) ============
   Kartu komposisi di dashboard dihapus 5 Nov 2026 atas permintaan pengguna;
   komposisi kini hanya tampil di Ringkasan Eksekutif sebagai tabel-grafik.
   Jenis belanja dan program dihitung dari baris yang lolos (h.lolos) saat
   laporan dibuka, jadi hitung() tidak bertambah berat. Program diturunkan
   dari kegiatan, jenis belanja dari 2 digit akun - tidak ada kolom baru per
   baris di payload. */
var AJ=null, GP=null, HTERAKHIR=null;
function siapkanTurunan(){
  AJ = D.akunJenis || D.kamus.akun.map(function(a){ return String(a).substring(0,2); });
  GP = D.giatProgram || null;
  // GP null = payload lama (sebelum bangunUlang); laporan melewatkan kolom program.
}
function namaJenis(j){ return j+' '+((D.namaJenis&&D.namaJenis[j])||'(nama tersedia setelah bangunUlang)'); }
function namaProg(p){ return p ? p+' '+((D.namaProgram&&D.namaProgram[p])||'') : '(program tidak diketahui)'; }
function kmpData(h,dim){
  var out=[], k=D.kol;
  if(dim==='beban'){
    var B=h.T.B; if(!B) return out;
    D.kamus.beban.forEach(function(t,ib){ var pt=B[ib*3],bl=B[ib*3+1],rl=B[ib*3+2];
      if(pt||bl||rl) out.push({t:t,pt:pt,bl:bl,rl:rl,fk:'beban',fi:ib}); });
  } else if(dim==='prov'||dim==='satker'){
    var src=h[dim];
    Object.keys(src).forEach(function(i){ var o=src[i];
      out.push({t:D.nama[dim][i]||D.kamus[dim][i],pt:o.pt,bl:o.bl,rl:o.rl,fk:dim,fi:+i}); });
  } else {
    var m={};
    for(var q=0;q<h.lolos.length;q++){ var i=h.lolos[q];
      var key = dim==='jenis' ? AJ[k.akun[i]] : (GP ? GP[k.giat[i]] : '');
      var o=m[key]||(m[key]={pt:0,bl:0,rl:0});
      o.pt+=D.pagu[i]; o.bl+=D.blokir[i]; o.rl+=D.real[i]; }
    Object.keys(m).forEach(function(key){ var o=m[key];
      out.push({t:dim==='jenis'?namaJenis(key):namaProg(key),pt:o.pt,bl:o.bl,rl:o.rl}); });
  }
  return out.sort(function(a,b){ return b.pt-a.pt; });
}
/* Lebar batang relatif terhadap pagu total terbesar; blokir ditumpuk di ujung
   pagu efektif, sehingga panjang total = pagu total. */
/* ============ ringkasan eksekutif ============
   Laporan dirakit di browser dari data dan filter yang SAMA dengan dashboard.
   Tidak ada panggilan ke server dan tidak ada pustaka PDF: "Simpan PDF" memakai
   dialog cetak browser dengan CSS cetak yang menyembunyikan dashboard.
   Narasi disusun dari aturan dan angka, bukan AI - setiap kalimat bisa
   ditelusuri ke angka di tabel di bawahnya. */
var BULAN={januari:0,februari:1,maret:2,april:3,mei:4,juni:5,juli:6,agustus:7,september:8,
  oktober:9,november:10,desember:11,january:0,february:1,march:2,may:4,june:5,july:6,
  august:7,october:9,december:11};
function tanggalData(){
  var m=/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/.exec(D.tgl_update||''); if(!m) return null;
  var b=BULAN[m[2].toLowerCase()]; return b===undefined ? null : new Date(+m[3],b,+m[1]);
}
/* Acuan: porsi hari yang sudah lewat dalam tahun anggaran. BUKAN target
   resmi - hanya patokan kasar untuk membaca angka realisasi. */
function acuanLinier(){
  var t=tanggalData(); if(!t) return null;
  var awal=new Date(t.getFullYear(),0,1), akhir=new Date(t.getFullYear()+1,0,1);
  return {pc:(t-awal)/864e5/((akhir-awal)/864e5)*100+100/((akhir-awal)/864e5), tgl:t};
}
function agregatLap(h){
  var k=D.kol, A={unit:{},pn:{},ou:{},roUnit:{},satProv:{}};
  function tambah(m,key,pt,bl,rl){ var o=m[key]||(m[key]={pt:0,bl:0,rl:0});
    o.pt+=pt; o.bl+=bl; o.rl+=rl; }
  for(var q=0;q<h.lolos.length;q++){ var i=h.lolos[q], pt=D.pagu[i], bl=D.blokir[i], rl=D.real[i];
    tambah(A.unit,k.unit[i],pt,bl,rl); tambah(A.pn,k.pn[i],pt,bl,rl); tambah(A.ou,k.ou[i],pt,bl,rl);
    if(A.roUnit[k.ro[i]]===undefined) A.roUnit[k.ro[i]]=k.unit[i];
    if(A.satProv[k.satker[i]]===undefined) A.satProv[k.satker[i]]=k.prov[i]; }
  return A;
}
function daftarEntitas(src,dim,A){
  return Object.keys(src).map(function(i){ var o=src[i], pe=o.pt-o.bl;
    var e={i:+i,kode:D.kamus[dim][i],t:D.nama[dim][i]||D.kamus[dim][i],pt:o.pt,bl:o.bl,pe:pe,rl:o.rl,
           pc:pctN(o.rl,pe),sisa:pe-o.rl};
    if(dim==='satker') e.ket=D.nama.prov[A.satProv[i]]||'';
    if(dim==='ro') e.ket=(D.kamus.unit[A.roUnit[i]]||'').replace(/^(\d\d) /,'$1 · ');
    return e; });
}
/* ---------- laporan: pasangan GRAFIK | NARASI berdampingan ----------
   Setiap bagian menaruh satu grafik di kiri dan narasi yang menjelaskannya
   di kanan. Bahasa narasi ditujukan untuk pembaca awam: selalu sebutkan
   KEDUA angka yang dibandingkan ("22,7%, jauh di bawah rata-rata 50,2%"),
   bukan selisih "poin" yang harus dihitung sendiri oleh pembaca. */

/* Batang persentase realisasi, warna mengikuti skala peta. Garis tipis = acuan.
   Baris bertanda .tot (misalnya "PN keseluruhan") ditebalkan. */
function grafikPersen(rows,L){
  return rows.map(function(r){ var pc=pctN(r.rl,r.pe);
    return '<div class="prow'+(r.tot?' tot':'')+'"><span class="nm" title="'+esc(r.t)+'">'+esc(r.t)+'</span>'+
      '<div class="ptr"><i style="width:'+(pc===null?0:Math.min(pc,100)).toFixed(1)+'%;background:'+warnaHex(pc)+'"></i>'+
      (L?'<b style="left:'+Math.min(L.pc,100).toFixed(1)+'%"></b>':'')+'</div>'+
      '<span class="pv" style="color:'+warnaCetak(pc)+'">'+fpc(pc,1)+'</span></div>'; }).join('');
}
/* Satu batang pagu total: realisasi | sisa pagu efektif | blokir, dengan
   penanda acuan pada posisi (acuan x pagu efektif). */
function grafikProgres(T,L){
  if(T.pt<=0) return '';
  function w(x){ return (Math.max(0,x)/T.pt*100).toFixed(2)+'%'; }
  var rl=Math.min(T.rl,T.pe), sisa=Math.max(0,T.pe-T.rl);
  return '<div class="prog"><div style="width:'+w(rl)+';background:#1f5aa5"></div>'+
    '<div style="width:'+w(sisa)+';background:#c9d4df"></div><div style="width:'+w(T.bl)+';background:#c47f0f"></div>'+
    (L?'<div class="mk" style="left:'+w(T.pe*L.pc/100)+'" title="Acuan"></div>':'')+'</div>'+
    '<div class="leg"><span style="--w:#1f5aa5">Realisasi Rp'+rp(T.rl)+'</span>'+
    '<span style="--w:#c9d4df">Belum terealisasi Rp'+rp(Math.max(0,T.pe-T.rl))+'</span>'+
    '<span style="--w:#c47f0f">Diblokir Rp'+rp(T.bl)+'</span>'+
    (L?'<span style="--w:#c8553d">Acuan '+fpc(L.pc,1)+'</span>':'')+'</div>';
}
function tabelLap(rows,kolKet,judulKet){
  if(!rows.length) return '<p class="catat">Tidak ada data.</p>';
  return '<table><thead><tr><th>#</th><th>Nama</th>'+(kolKet?'<th>'+judulKet+'</th>':'')+
    '<th class="n">Pagu efektif</th><th class="n">Realisasi</th><th class="n">%</th></tr></thead><tbody>'+
    rows.map(function(r,n){ return '<tr><td>'+(n+1)+'</td><td>'+(r.kode&&r.kode!==r.t?'<span class="catat">'+esc(r.kode)+'</span> ':'')+
      esc(r.t)+'</td>'+(kolKet?'<td>'+esc(r.ket||'')+'</td>':'')+
      '<td class="n">'+rp(r.pe)+'</td><td class="n">'+rp(r.rl)+'</td>'+
      '<td class="n"><span class="pill" style="'+gayaPill(r.pc)+'">'+fpc(r.pc,1)+'</span></td></tr>';
    }).join('')+'</tbody></table>';
}
function tabelKelompok(rows){
  return '<table><thead><tr><th>Kelompok</th><th class="n">Pagu efektif</th><th class="n">Blokir</th>'+
    '<th class="n">Realisasi</th><th class="n">%</th></tr></thead><tbody>'+
    rows.map(function(r){ var pc=pctN(r.rl,r.pe);
      return '<tr'+(r.tot?' style="font-weight:700;background:#f5f6f8"':'')+'><td>'+esc(r.t)+'</td><td class="n">'+rp(r.pe)+'</td><td class="n">'+
      rp(r.bl)+'</td><td class="n">'+rp(r.rl)+'</td><td class="n"><span class="pill" style="'+
      gayaPill(pc)+'">'+fpc(pc,1)+'</span></td></tr>'; }).join('')+'</tbody></table>';
}
function barisKelompok(m,namaFn){
  return Object.keys(m).map(function(key){ var o=m[key];
    return {t:namaFn(key),pt:o.pt,bl:o.bl,pe:o.pt-o.bl,rl:o.rl}; });
}
function jumlahkan(rows,label){
  var o={t:label,pt:0,bl:0,pe:0,rl:0,tot:true};
  rows.forEach(function(r){ o.pt+=r.pt; o.bl+=r.bl; o.pe+=r.pe; o.rl+=r.rl; });
  return o;
}
function urutPersen(a){ return a.slice().sort(function(x,y){ return (pctN(y.rl,y.pe)||0)-(pctN(x.rl,x.pe)||0); }); }
function urutNama(a){ return a.slice().sort(function(x,y){ return String(x.t).localeCompare(String(y.t),'id',{numeric:true}); }); }
function pasang(judul,grafik,narasi){
  return '<div class="pasang"><div class="gr"><h3>'+judul+'</h3>'+grafik+'</div>'+
    '<div class="nar"><div class="lbl">Catatan analisis</div>'+
    (narasi.length?narasi.map(function(p){ return '<p>'+p+'</p>'; }).join('')
                  :'<p class="catat">Tidak ada catatan untuk cakupan ini.</p>')+'</div></div>';
}

/* Tabel-grafik komposisi: kolom dikelompokkan Sumber dana | Jenis belanja |
   Program | Total. Batang (pagu, blokir, realisasi) memakai SATU skala untuk
   semua kolom supaya tinggi bisa dibandingkan antarkelompok. Kategori tanpa
   data pada cakupan aktif TIDAK ditampilkan (bukan ditulis 0), misalnya
   satker yang tidak punya sumber dana HDN. Satuan otomatis: Rp miliar, atau
   Rp juta bila pagu total di bawah Rp10 M agar angka kecil tidak jadi 0,0. */
function tabelKomposisi(h){
  var T=h.T, SDS=(typeof SD!=='undefined')?SD:{};
  function ada(r){ return r.pt||r.bl||r.rl; }
  var sd=kmpData(h,'beban').filter(ada).sort(function(a,b){ return a.t<b.t?-1:1; })
    .map(function(r){ var m=SDS[r.t.charAt(0)]; return {k:m?m[0]:r.t,full:r.t.replace(/^[A-Z] /,''),pt:r.pt,bl:r.bl,rl:r.rl}; });
  var jb=kmpData(h,'jenis').filter(ada).map(function(r){ return {k:r.t.replace(/^\d\d /,'').replace(/^Belanja /,''),
    kode:r.t.slice(0,2),full:r.t.replace(/^\d\d /,''),pt:r.pt,bl:r.bl,rl:r.rl}; })
    .sort(function(a,b){ return a.kode<b.kode?-1:1; });
  var pg=GP?kmpData(h,'prog').filter(ada).map(function(r){ return {k:r.t.split(' ')[0],
    full:r.t.replace(/^\S+ /,''),pt:r.pt,bl:r.bl,rl:r.rl}; }):[];   // urut pagu terbesar
  var grup=[['Sumber dana',sd],['Jenis belanja',jb],['Program',pg]].filter(function(g){ return g[1].length; });
  if(!grup.length) return '<p class="catat">Tidak ada data.</p>';
  var juta=T.pt<1e10, bagi=juta?1e6:1e9;
  var nf1=new Intl.NumberFormat('id-ID',{minimumFractionDigits:1,maximumFractionDigits:1});
  function v(x){ return nf1.format(x/bagi); }
  function pe(r){ return pctN(r.rl,r.pt-r.bl); }
  var mx=0; grup.forEach(function(g){ g[1].forEach(function(r){ mx=Math.max(mx,r.pt,r.rl); }); });
  function tinggi(x){ return mx>0?Math.max(0,x)/mx*100:0; }
  var W={pt:'#a9bcd3',bl:'#e08a2e',rl:'#1f4e8c'};
  function sel(fn,cls){ var o=[]; grup.forEach(function(g){ g[1].forEach(function(r,i){
      o.push('<td'+(i===0?' class="gk"':'')+'>'+fn(r)+'</td>'); }); }); return o.join(''); }
  var head='<tr><th class="lb">'+(juta?'Rp juta':'Rp miliar')+'</th>'+grup.map(function(g){
      return '<th class="gk" colspan="'+g[1].length+'">'+g[0]+'</th>'; }).join('')+'<th class="gk">Total</th></tr>';
  var bars='<tr class="br"><td></td>'+sel(function(r){ return '<div class="bw" title="'+esc(r.full)+'">'+
      '<i style="height:'+tinggi(r.pt).toFixed(1)+'%;background:'+W.pt+'"></i>'+
      '<i style="height:'+tinggi(r.bl).toFixed(1)+'%;background:'+W.bl+'"></i>'+
      '<i style="height:'+tinggi(r.rl).toFixed(1)+'%;background:'+W.rl+'"></i></div>'; })+'<td class="gk"></td></tr>';
  var nama='<tr class="nm"><td></td>'+sel(function(r){ return esc(r.k); })+'<td class="gk"></td></tr>';
  function baris(lbl,warna,fn,tot){ return '<tr class="ang"><td class="lb"><span class="sw" style="background:'+warna+'"></span>'+
      lbl+'</td>'+sel(fn)+'<td class="gk tot">'+tot+'</td></tr>'; }
  var ket=[];
  if(pg.length) ket.push('Program: '+pg.map(function(r){ return esc(r.k)+' = '+esc(r.full); }).join('; ')+'.');
  return '<table class="kt"><thead>'+head+'</thead><tbody>'+bars+nama+
    baris('Pagu',W.pt,function(r){ return v(r.pt); },v(T.pt))+
    baris('Blokir',W.bl,function(r){ return v(r.bl); },v(T.bl))+
    baris('Realisasi',W.rl,function(r){ return v(r.rl); },v(T.rl))+
    '<tr class="pc"><td class="lb" style="color:#1a232e">%efektif</td>'+sel(function(r){ return fpc(pe(r),1); })+
    '<td class="gk">'+fpc(pctN(T.rl,T.pe),1)+'</td></tr></tbody></table>'+
    '<p class="catat">%efektif = realisasi dibagi pagu efektif (pagu − blokir). Kategori yang tidak punya data pada cakupan ini tidak ditampilkan.'+
    (ket.length?' '+ket.join(' '):'')+'</p>';
}

function buatLaporan(h){
  var T=h.T, A=agregatLap(h), pc=pctN(T.rl,T.pe), L=acuanLinier();
  var thr=Math.min(1e9, T.pe*0.001);       // ambang ikut peringkat: Rp1 M, atau 0,1% bila data difilter kecil
  var sat=daftarEntitas(h.satker,'satker',A), ro=daftarEntitas(h.ro,'ro',A);
  function layak(a){ return a.filter(function(r){ return r.pe>=thr && r.pc!==null; }); }
  function atas(a){ return layak(a).sort(function(x,y){ return y.pc-x.pc; }).slice(0,10); }
  function bawah(a){ return layak(a).sort(function(x,y){ return x.pc-y.pc || y.sisa-x.sisa; }).slice(0,10); }
  function sisaBesar(a){ return a.filter(function(r){ return r.sisa>0; })
    .sort(function(x,y){ return y.sisa-x.sisa; }).slice(0,10); }
  // '05 Direktorat Jenderal ...' -> 'Direktorat Jenderal ...'; '6. Akses Reforma Agraria' -> 'Akses Reforma Agraria'
  function polos(t){ return String(t).replace(/^\d\d /,'').replace(/^\d\. /,''); }
  var RATA = pc===null ? '' : fpc(pc,1);
  /* Perbandingan dengan rata-rata dalam kata-kata, dengan KEDUA angka disebut.
     "jauh" = selisih lebih dari 10 angka persen. */
  function banding(x){
    if(pc===null||x===null) return '';
    var d=x-pc;
    if(Math.abs(d)<2) return 'hampir sama dengan rata-rata '+RATA;
    return (Math.abs(d)>10?'jauh ':'')+(d<0?'di bawah':'di atas')+' rata-rata '+RATA;
  }
  var sisaTot=Math.max(0,T.pe-T.rl), filt=ringkasFilter();

  /* Narasi untuk grafik persen (unit, PN, Output Utama).
     Untuk unit pengampu, subjek kalimatnya "RO yang diampu <unit>", BUKAN unit
     itu sendiri: angkanya menggabungkan RO tersebut di SEMUA satker pelaksana,
     termasuk satker daerah. "Ditjen X tertinggi" bisa dibaca seolah kinerja
     satker Ditjen X yang tinggi - itu yang dihindari. */
  function subjek(t,satuan){ return satuan==='unit' ? 'RO yang diampu <b>'+esc(polos(t))+'</b>' : '<b>'+esc(polos(t))+'</b>'; }
  function narPersen(rows,satuan){
    var s=[], rr=rows.map(function(r){ return {r:r,pc:pctN(r.rl,r.pe)}; })
      .filter(function(x){ return x.pc!==null && x.r.pe>=thr; }).sort(function(a,b){ return b.pc-a.pc; });
    if(rr.length<2) return s;
    var hi=rr[0], lo=rr[rr.length-1];
    s.push(satuan==='unit'
      ? 'Realisasi paling tinggi ada pada '+subjek(hi.r.t,satuan)+' ('+fpc(hi.pc,1)+'), paling rendah pada '+
        subjek(lo.r.t,satuan)+' ('+fpc(lo.pc,1)+'). Angka ini mencakup RO tersebut di semua satker pelaksana, '+
        'termasuk satker daerah, bukan hanya satker unit itu sendiri.'
      : 'Realisasi paling tinggi dicapai '+subjek(hi.r.t,satuan)+' ('+fpc(hi.pc,1)+'), '+
        'paling rendah '+subjek(lo.r.t,satuan)+' ('+fpc(lo.pc,1)+').');
    if(pc!==null){
      var lambat=rr.filter(function(x){ return x.pc<pc-10; });
      if(lambat.length) s.push('Perlu didorong: '+lambat.map(function(x){
        return (satuan==='unit'?'RO yang diampu ':'')+esc(polos(x.r.t))+' baru '+fpc(x.pc,1); }).join(', ')+
        ', jauh di bawah rata-rata '+RATA+'.');
      else s.push('Tidak ada '+(satuan==='unit'?'kelompok RO menurut unit pengampu':satuan)+
        ' yang realisasinya jauh di bawah rata-rata '+RATA+'.');
    }
    if(L){ var capai=rr.filter(function(x){ return x.pc>=L.pc; }).length;
      var sb = satuan==='unit' ? 'kelompok RO' : satuan;
      s.push(capai===0 ? 'Belum ada '+sb+' yang mencapai acuan '+fpc(L.pc,1)+' (garis tipis pada grafik).'
        : capai===rr.length ? 'Semua '+sb+' sudah mencapai acuan '+fpc(L.pc,1)+'.'
        : capai+' dari '+rr.length+' '+sb+' sudah mencapai acuan '+fpc(L.pc,1)+' (garis tipis pada grafik).'); }
    return s;
  }

  // ---------- gambaran umum
  var nU=[];
  nU.push('Per '+esc(D.tgl_update)+', pagu '+(filt==='tidak ada filter'?'Kementerian ATR/BPN ':'pada cakupan ini ')+
    'sebesar <b>Rp'+rp(T.pt)+'</b>. Sebagian, yaitu Rp'+rp(T.bl)+' ('+fpc(T.pt>0?T.bl/T.pt*100:null,2)+
    '), masih diblokir sehingga belum bisa dipakai. Pagu yang bisa dibelanjakan (pagu efektif) <b>Rp'+rp(T.pe)+'</b>.');
  nU.push('Yang sudah dibelanjakan <b>Rp'+rp(T.rl)+'</b>, atau <b>'+fpc(pc,2)+'</b> dari pagu efektif. '+
    'Masih ada Rp'+rp(sisaTot)+' yang belum terealisasi.');
  if(L&&pc!==null) nU.push('Per tanggal ini, '+fpc(L.pc,1)+' waktu tahun anggaran sudah berjalan; angka itu dipakai '+
    'sebagai <b>acuan</b>. '+(pc<L.pc
      ? 'Realisasi '+fpc(pc,1)+' masih <b>di bawah acuan '+fpc(L.pc,1)+'</b>. Untuk mengejarnya dibutuhkan tambahan '+
        'realisasi sekitar <b>Rp'+rp(T.pe*(L.pc-pc)/100)+'</b>.'
      : 'Realisasi '+fpc(pc,1)+' sudah <b>melampaui acuan '+fpc(L.pc,1)+'</b>.'));

  // ---------- unit pengampu, PN, Output Utama
  var rUnit=barisKelompok(A.unit,function(k){ return D.kamus.unit[k]; }),
      // Non PN dan Bukan Output Utama dikeluarkan: yang ingin dilihat adalah
      // capaian kelompok prioritas, bukan sisanya.
      rPN=barisKelompok(A.pn,function(k){ return D.kamus.pn[k]; }).filter(function(r){ return r.t!=='Non PN'; }),
      rOU=barisKelompok(A.ou,function(k){ return D.kamus.ou[k]; }).filter(function(r){ return r.t!=='Bukan Output Utama'; });
  var totPN=jumlahkan(rPN,'PN keseluruhan'), totOU=jumlahkan(rOU,'Output Utama keseluruhan');
  var pcPN=pctN(totPN.rl,totPN.pe), pcOU=pctN(totOU.rl,totOU.pe);
  var nPN=[], nOU=[];
  if(totPN.pe>0) nPN.push('Secara keseluruhan, kegiatan Prioritas Nasional (pagu efektif Rp'+rp(totPN.pe)+
    ') sudah terealisasi <b>'+fpc(pcPN,1)+'</b>, '+banding(pcPN)+'.');
  nPN=nPN.concat(narPersen(rPN,'kelompok PN'));
  if(totOU.pe>0) nOU.push('Secara keseluruhan, RO Output Utama (pagu efektif Rp'+rp(totOU.pe)+
    ') sudah terealisasi <b>'+fpc(pcOU,1)+'</b>, '+banding(pcOU)+'.');
  nOU=nOU.concat(narPersen(rOU,'klasifikasi'));

  // ---------- perlu perhatian
  var nol=sat.filter(function(r){ return r.pe>0 && r.rl===0; }),
      lebih=sat.filter(function(r){ return r.pe>0 && r.rl>r.pe; }),
      lebihRO=ro.filter(function(r){ return r.pe>0 && r.rl>r.pe; });
  var W=[];
  if(L&&pc!==null&&pc<L.pc) W.push('<b>Realisasi '+fpc(pc,1)+' masih di bawah acuan '+fpc(L.pc,1)+'.</b> '+
    'Dibutuhkan tambahan realisasi sekitar Rp'+rp(T.pe*(L.pc-pc)/100)+' untuk mengejarnya.');
  if(nol.length) W.push('<b>'+nol.length+' satker belum mencatat realisasi sama sekali</b> (realisasi Rp0): '+
    nol.sort(function(a,b){return b.pe-a.pe;}).slice(0,5).map(function(r){ return esc(r.t)+' (pagu Rp'+rp(r.pe)+')'; })
    .join(', ')+(nol.length>5?', dan lainnya':'')+'.');
  var lambatU=rUnit.filter(function(r){ var p=pctN(r.rl,r.pe); return p!==null && pc!==null && r.pe>=thr && p<pc-10; });
  lambatU.forEach(function(r){ W.push('<b>RO yang diampu '+esc(polos(r.t))+'</b> baru terealisasi '+fpc(pctN(r.rl,r.pe),1)+
    ', jauh di bawah rata-rata kementerian '+RATA+'. Angka ini mencakup RO tersebut di semua satker pelaksana, '+
    'termasuk satker daerah.'); });
  if(totPN.pe>0 && pc!==null && pcPN<pc-5) W.push('<b>Kegiatan Prioritas Nasional</b> baru terealisasi '+fpc(pcPN,1)+
    ', di bawah rata-rata '+RATA+'.');
  if(totOU.pe>0 && pc!==null && pcOU<pc-5) W.push('<b>RO Output Utama</b> baru terealisasi '+fpc(pcOU,1)+
    ', di bawah rata-rata '+RATA+'.');
  if(lebih.length||lebihRO.length) W.push('<b>Realisasi lebih besar dari pagunya</b> tercatat pada '+
    [lebih.length?lebih.length+' satker':'', lebihRO.length?lebihRO.length+' RO':''].filter(Boolean).join(' dan ')+
    '. Biasanya terjadi pada belanja pegawai yang revisi POK-nya belum diproses; perlu dipastikan revisinya sudah diajukan.');
  if(!W.length) W.push('Tidak ada temuan menonjol.');

  // ---------- rakit
  var kp=[['Pagu total',rp(T.pt),'#5c6a79'],['Blokir',rp(T.bl),'#c47f0f'],['Pagu efektif',rp(T.pe),'#155cb5'],
          ['Realisasi',rp(T.rl),'#1f5aa5'],['% Realisasi',fpc(pc,2),warnaCetak(pc)]];
  var skr=new Date(), cetak=skr.toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'})+' '+
    skr.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'});
  var thrTeks=thr>=1e9?'Rp1 M':'Rp'+rp(thr);
  var top10sisa=sisaBesar(sat);
  return '<div class="lap">'+
   '<div class="kepala">'+(el('logo')&&el('logo').src?'<img src="'+el('logo').src+'" alt="Logo Kementerian ATR/BPN">':'')+
   '<div><div class="instansi">Kementerian Agraria dan Tata Ruang/Badan Pertanahan Nasional</div>'+
   '<h1>Ringkasan Eksekutif Realisasi Anggaran</h1>'+
   '<div class="meta">PANTAU ATR/BPN · Data per '+esc(D.tgl_update)+' · Dicetak '+cetak+'</div>'+
   '<div class="meta">Cakupan: '+(filt==='tidak ada filter'?'seluruh satker, tanpa filter':esc(filt.replace(/ ;; /g,' · ')))+'</div>'+
   '</div></div>'+
   '<div class="kp">'+kp.map(function(x){ return '<div style="border-left-color:'+x[2]+'"><span>'+x[0]+'</span><b>'+x[1]+'</b></div>'; }).join('')+'</div>'+

   '<h2>Gambaran umum</h2>'+
   pasang('Posisi pagu dan realisasi',grafikProgres(T,L),nU)+
   '<div class="grp"><h2>Perlu perhatian</h2><ul>'+W.map(function(w){ return '<li>'+w+'</li>'; }).join('')+'</ul></div>'+
   '<div class="grp"><h2>Pagu, blokir, dan realisasi per sumber dana, jenis belanja, dan program</h2>'+tabelKomposisi(h)+'</div>'+

   '<div class="grp"><h2>Capaian realisasi</h2>'+
   pasang('RO menurut unit pengampu',grafikPersen(urutPersen(rUnit),L),narPersen(rUnit,'unit'))+'</div>'+
   // "PN keseluruhan" selalu di paling atas, tidak ikut diurutkan.
   (rPN.length?pasang('Per Prioritas Nasional',grafikPersen([totPN].concat(urutPersen(rPN)),L),nPN):'')+
   (rOU.length?pasang('Per Output Utama',grafikPersen(urutPersen(rOU),L),nOU):'')+

   '<div class="grp"><h2>Peringkat satker</h2>'+
   '<div class="blok"><h3>10 realisasi tertinggi</h3>'+tabelLap(atas(sat),true,'Provinsi')+'</div></div>'+
   '<div class="blok"><h3>10 realisasi terendah</h3>'+tabelLap(bawah(sat),true,'Provinsi')+'</div>'+
   '<div class="blok"><h3>10 sisa pagu terbesar</h3>'+tabelLap(top10sisa,true,'Provinsi')+'</div>'+
   '<div class="grp"><h2>Peringkat Rincian Output (RO)</h2>'+
   '<div class="blok"><h3>10 realisasi tertinggi</h3>'+tabelLap(atas(ro),true,'Unit pengampu')+'</div></div>'+
   '<div class="blok"><h3>10 realisasi terendah</h3>'+tabelLap(bawah(ro),true,'Unit pengampu')+'</div>'+
   '<div class="blok"><h3>10 sisa pagu terbesar</h3>'+tabelLap(sisaBesar(ro),true,'Unit pengampu')+'</div>'+

   '<div class="grp"><h2>Lampiran: angka per kelompok</h2>'+
   '<div class="blok"><h3>RO menurut unit pengampu</h3>'+tabelKelompok(urutNama(rUnit))+'</div></div>'+
   (rPN.length?'<div class="blok"><h3>Prioritas Nasional</h3>'+tabelKelompok([totPN].concat(urutNama(rPN)))+'</div>':'')+
   (rOU.length?'<div class="blok"><h3>Output Utama</h3>'+tabelKelompok(urutNama(rOU))+'</div>':'')+

   '<div class="grp"><h2>Catatan</h2><ul class="catat">'+
   '<li><b>Pagu efektif</b> = pagu dikurangi blokir, yaitu pagu yang benar-benar bisa dibelanjakan. '+
     'Persentase realisasi dihitung terhadap pagu efektif.</li>'+
   (L?'<li><b>Acuan</b> '+fpc(L.pc,1)+' = porsi waktu tahun anggaran yang sudah berjalan per tanggal data. '+
     'Hanya patokan kasar, bukan target resmi.</li>':'')+
   '<li><b>Unit pengampu</b> adalah unit eselon I yang bertanggung jawab atas suatu RO. Angka "RO menurut unit '+
     'pengampu" menggabungkan RO tersebut di semua satker pelaksana, pusat maupun daerah; jadi bukan capaian '+
     'satker unit itu sendiri.</li>'+
   '<li><b>"Jauh di bawah rata-rata"</b> berarti realisasinya lebih rendah lebih dari 10 angka persen dari rata-rata '+
     '(misalnya rata-rata '+(RATA||'50%')+', tetapi realisasinya di bawah '+(pc!==null?fpc(pc-10,1):'40%')+').</li>'+
   '<li>Peringkat dan perbandingan hanya memuat satker, RO, atau kelompok dengan pagu efektif minimal '+thrTeks+
     ', agar pagu yang sangat kecil tidak mendominasi.</li>'+
   '<li>Warna mengikuti skala peta: di bawah 30% merah bata, 30–45% oranye, 45–60% krem, '+
     '60–80% biru muda, 80–90% biru, 90–100% biru tua, di atas 100% navy.</li>'+
   '<li>Catatan analisis disusun otomatis dari angka dengan aturan tetap, bukan analisis manusia.</li>'+
   '<li>Sumber pagu: ADK SatuDJA. Sumber realisasi: MyIntress (SP2D). Bila berbeda dengan sumber utama, '+
     'yang berlaku adalah data SPAN/SAKTI.</li></ul></div>'+
  '</div>';
}

function rgkBuka(){
  var h=HTERAKHIR||hitung();
  el('rgkIsi').innerHTML=buatLaporan(h);
  el('rgkSub').textContent='· sesuai filter aktif · '+D.tgl_update;
  el('rgk').hidden=false; el('rgk').scrollTop=0;
  document.body.style.overflow='hidden';
}
function rgkTutup(){ el('rgk').hidden=true; document.body.style.overflow=''; }
/* Nama berkas: Ringkasan_Eksekutif_PANTAU_<yyyymmdd>[_<cakupan>].
   Cakupan ditulis bila hanya SATU nilai pada SATU filter (mis. satu provinsi
   atau satu satker); filter lain cukup "_terfilter" agar nama tetap pendek. */
function namaBerkasLap(){
  var t=tanggalData(), z=function(n){ return (n<10?'0':'')+n; };
  var nama='Ringkasan_Eksekutif_PANTAU_'+(t?t.getFullYear()+z(t.getMonth()+1)+z(t.getDate()):'data');
  var aktif=DEF.filter(function(d){ return F[d.k].size; });
  if(aktif.length===1 && F[aktif[0].k].size===1){
    var d=aktif[0], i=Array.from(F[d.k])[0];
    var lbl=d.nam ? D.nama[d.nam][i] : D.kamus[d.kod][i];
    nama+='_'+String(lbl).replace(/[^A-Za-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,50);
  } else if(aktif.length) nama+='_terfilter';
  return nama;
}

/* PDF langsung: html2pdf.js (html2canvas + jsPDF) dimuat dari CDN HANYA saat
   tombol pertama kali diklik - dashboard tidak bertambah berat. Versi dikunci
   dan diperiksa sidik SRI-nya; bila berkas di CDN berubah, browser menolaknya.
   Konsekuensi: halaman PDF berupa GAMBAR, jadi teksnya tidak bisa dipilih atau
   dicari. Bila perlu teks yang bisa disalin, pakai tombol Cetak. */
var H2P_URL='https://cdn.jsdelivr.net/npm/html2pdf.js@0.14.0/dist/html2pdf.bundle.min.js',
    H2P_SRI='sha384-EaWTV/aVUkLz3tfwg3+5ycX7Q/d9ET9ruOKUgUuFIRUCfzHO1eo2J62a844iWPmY';
function muatH2P(cb){
  if(window.html2pdf) return cb();
  var sc=document.createElement('script');
  sc.src=H2P_URL; sc.integrity=H2P_SRI; sc.crossOrigin='anonymous';
  sc.onload=function(){ cb(window.html2pdf?null:new Error('pustaka tidak terbaca')); };
  sc.onerror=function(){ cb(new Error('pustaka PDF tidak bisa dimuat dari '+H2P_URL.split('/')[2])); };
  document.head.appendChild(sc);
}
function rgkPDF(){
  var b=el('bPDF'), teks=b.textContent, sub=el('rgkSub'), subLama=sub.textContent;
  b.disabled=true; b.textContent='Menyiapkan PDF…';
  function selesai(pesan){ b.disabled=false; b.textContent=teks;
    if(pesan){ sub.textContent='· '+pesan; sub.style.color='#c8553d';
      setTimeout(function(){ sub.textContent=subLama; sub.style.color=''; },9000); } }
  muatH2P(function(err){
    if(err) return selesai('Gagal: '+err.message+'. Gunakan tombol Cetak.');
    window.html2pdf().set({
      margin:[10,10,12,10], filename:namaBerkasLap()+'.pdf',
      image:{type:'jpeg',quality:0.92},
      html2canvas:{scale:2,useCORS:true,backgroundColor:'#ffffff',logging:false},
      jsPDF:{unit:'mm',format:'a4',orientation:'portrait'},
      // Jangan memotong di tengah pasangan grafik-narasi, tabel, atau baris.
      pagebreak:{mode:['css','legacy'],avoid:['.grp','.pasang','.blok','.kepala','.kp','table.kt','li','tr','p']}
    }).from(el('rgkIsi').querySelector('.lap')).save()
      .then(function(){ selesai(); }, function(e){ selesai('Gagal membuat PDF ('+(e&&e.message||e)+'). Gunakan tombol Cetak.'); });
  });
}
function rgkCetak(){
  var lama=document.title; document.title=namaBerkasLap();
  window.print();
  setTimeout(function(){ document.title=lama; },1000);
}
/* ============ render ============ */
function reset(){ DEF.forEach(function(d){ F[d.k].clear(); tandaMs(d.k); });
  el('cari').value=''; buka={}; zoomReset(); render(); }
/* Kartu: judul (hover) menampilkan angka rupiah penuh, klik menyalinnya.
   Yang disalin angka mentah tanpa pemisah, siap ditempel ke Excel. */
function kartu(id,tampil,penuh,mentah){
  var e=el(id); if(!e) return;
  e.textContent=tampil;
  e.title=penuh+'  (klik untuk menyalin)';
  e.onclick=function(){
    var t=String(mentah);
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(t).then(function(){ tandaSalin(e); });
    } else {
      var ta=document.createElement('textarea'); ta.value=t;
      document.body.appendChild(ta); ta.select();
      try{ document.execCommand('copy'); tandaSalin(e); }catch(x){}
      document.body.removeChild(ta);
    }
  };
}
function tandaSalin(e){ e.classList.add('ok');
  setTimeout(function(){ e.classList.remove('ok'); },1400); }

function render(){
  var h=hitung(), T=h.T, pc=pctN(T.rl,T.pe);
  TERSEDIA=h.tersedia; HTERAKHIR=h;
  // segarkan isi tiap dropdown yang sedang tertutup, dan tandai jumlah pilihan
  DEF.forEach(function(d){
    var m=el('ms_'+d.k); if(!m) return;
    if(!m.classList.contains('open')) isiMs(d,'');
    var sisa=Object.keys(TERSEDIA[d.k]).length;
    var lbl=m.querySelector('label');
    if(lbl) lbl.textContent = d.t + (sisa<D.kamus[d.kod].length ? ' ('+sisa+')' : '');
  });
  function Rp(n){ return 'Rp '+nf.format(Math.round(n)); }
  kartu('k1',rp(T.pt),Rp(T.pt),Math.round(T.pt));
  el('k1n').textContent='sebelum blokir';
  kartu('k2',rp(T.bl),Rp(T.bl),Math.round(T.bl));
  el('k2n').textContent=T.pt>0?(T.bl/T.pt*100).toFixed(2).replace('.',',')+'% dari pagu total':'';
  kartu('k3',rp(T.pe),Rp(T.pe),Math.round(T.pe));
  el('k3n').textContent='pagu total − blokir';
  kartu('k4',rp(T.rl),Rp(T.rl),Math.round(T.rl));
  el('k4n').textContent='sisa '+rp(T.pe-T.rl);
  kartu('k5',pctT(T.rl,T.pe),pctT(T.rl,T.pe),
        T.pe>0?(T.rl/T.pe*100).toFixed(4).replace('.',','):'');
  // Kotak % Realisasi berwarna biru tetap; kelas warna peta tampil sebagai label kecil.
  el('k5c').style.setProperty('--aksen',warnaHex(pc));
  var kls=el('k5k'); kls.hidden=pc===null; kls.lastChild.textContent='Kelas '+kelas(pc).t;
  el('k5m').style.width=(pc===null?0:Math.min(pc,100))+'%';
  el('k5n').textContent='terhadap pagu efektif';
  renderKomposisi(T);
  renderPeta(h); renderBar(h); renderTabel(h);
  tandaFilterAktif();
  if(INFO && document.contains(INFO)) infoWilayah(INFO);
}
/* Batang komposisi di bawah angka utama: pagu total = realisasi | sisa pagu efektif | blokir.
   Lebar memakai flex-grow sehingga celah 2px tidak membuat batang meluber. */
function renderKomposisi(T){
  var box=el('kmp'); if(!box) return;
  box.hidden=!(T.pt>0); if(box.hidden) return;
  var r=Math.max(0,Math.min(T.rl,T.pe)), s=Math.max(0,T.pe-T.rl), b=Math.max(0,T.bl);
  function pp(n){ return (n/T.pt*100).toFixed(n/T.pt<.1?2:1).replace('.',',')+'%'; }
  [['kmpR',r,'Realisasi Rp '+rp(T.rl)+' · '+pp(T.rl)],
   ['kmpS',s,'Sisa pagu efektif Rp '+rp(s)+' · '+pp(s)],
   ['kmpB',b,'Blokir Rp '+rp(b)+' · '+pp(b)]].forEach(function(x){
    var seg=el(x[0]); seg.hidden=!(x[1]>0); seg.style.flex=x[1]+' 1 0'; seg.dataset.tip=x[2]; seg.setAttribute('aria-label',x[2]);
  });
  el('kmpJudul').textContent='Isi pagu total Rp '+rp(T.pt);
  el('kmpLR').textContent='Realisasi '+rp(T.rl);
  el('kmpLS').textContent='Sisa pagu efektif '+rp(s);
  el('kmpLB').textContent='Blokir '+rp(b);
  el('kmpKurung').style.width='calc('+((r+s)/T.pt*100).toFixed(3)+'% - 2px)';
  el('kmpKurungTeks').textContent='Pagu efektif '+rp(T.pe);
  el('kmpBatang').setAttribute('aria-label','Pagu total Rp '+rp(T.pt)+': realisasi '+rp(T.rl)+', sisa pagu efektif '+rp(s)+', blokir '+rp(b));
  var tip=el('kmpTip'); if(tip) tip.remove();
}
/* Tooltip segmen batang: hover dan fokus keyboard. Tetap di dalam lebar batang. */
function pasangTipKomposisi(){
  var batang=el('kmpBatang'); if(!batang) return;
  function hilang(){ var t=el('kmpTip'); if(t) t.remove(); }
  function tampil(seg){ hilang();
    var t=document.createElement('span'); t.id='kmpTip'; t.className='tip-kpi'; t.textContent=seg.dataset.tip;
    t.style.left=(seg.offsetLeft+seg.offsetWidth/2)+'px'; batang.appendChild(t);
    var a=t.getBoundingClientRect(), w=batang.getBoundingClientRect();
    if(a.right>w.right) t.style.left=(parseFloat(t.style.left)-(a.right-w.right))+'px';
    if(a.left<w.left) t.style.left=(parseFloat(t.style.left)+(w.left-a.left))+'px'; }
  batang.querySelectorAll('.seg').forEach(function(seg){
    seg.addEventListener('pointerenter',function(){ tampil(seg); });
    seg.addEventListener('pointerleave',hilang);
    seg.addEventListener('focus',function(){ tampil(seg); });
    seg.addEventListener('blur',hilang);
  });
}
/* Animasi pembuka angka utama: sekali, setelah data pertama tampil. Pergantian filter
   tidak dianimasikan. Mengikuti prefers-reduced-motion dan tombol jeda animasi SiPERI. */
function animasiPembuka(){
  var kpi=document.querySelector('.kpi'); if(!kpi) return;
  var diam=window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  try{ if(localStorage.getItem('siperi-motion')==='off') diam=true; }catch(e){}
  if(diam) return;
  kpi.classList.add('anim');
  setTimeout(function(){ kpi.classList.remove('anim'); },1800);
  // Angka % menghitung naik bersama meterannya. aria-live dimatikan sementara
  // supaya pembaca layar hanya mendengar nilai akhir.
  var e=el('k5'), akhir=e.textContent, n=parseFloat(akhir.replace(',','.'));
  if(!isFinite(n)) return;
  kpi.setAttribute('aria-live','off');
  var mulai=performance.now()+250, lama=950, tertulis=akhir;
  function langkah(now){
    // Filter diganti saat angka masih menghitung: berhenti, biarkan angka baru.
    if(e.textContent!==tertulis){ kpi.setAttribute('aria-live','polite'); return; }
    var t=Math.min(1,Math.max(0,(now-mulai)/lama)), k=t===1?1:1-Math.pow(2,-10*t);
    tertulis=e.textContent=t===1?akhir:(n*k).toFixed(2).replace('.',',')+'%';
    if(t<1) requestAnimationFrame(langkah); else kpi.setAttribute('aria-live','polite');
  }
  requestAnimationFrame(langkah);
}
/* Jumlah filter aktif: lencana di tab Filter (HP) dan di tombol Reset. */
function tandaFilterAktif(){
  var n=DEF.filter(function(d){ return F[d.k].size; }).length;
  document.querySelectorAll('[data-hitung-filter]').forEach(function(b){
    b.textContent=n?String(n):''; b.hidden=!n; });
  var r=el('bReset2'); if(r) r.disabled=!n && !el('cari').value;
}
function init(){
  // Tombol Panduan muncul hanya bila ada PDF di folder PANDUAN; tetap ada walau data gagal dimuat.
  if(PANDUAN){ document.querySelectorAll('[data-panduan]').forEach(function(a){ a.href=PANDUAN; a.hidden=false; }); }
  if(GALAT){ el('galat').hidden=false; el('galat').textContent=GALAT; }
  if(!D){ el('sub').textContent='Data belum tersedia.'; el('tgl').textContent='Data belum tersedia'; document.body.classList.remove('memuat'); return; }
  // Apps Script menulis nama bulan berbahasa Inggris ("1 December 2026"); ringkasan
  // eksekutif membaca nama bulan Indonesia untuk menghitung acuan linier.
  var EN=['january','february','march','april','may','june','july','august','september','october','november','december'],
      ID=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  D.tgl_update=String(D.tgl_update||'').replace(/[A-Za-z]+/,function(b){ var i=EN.indexOf(b.toLowerCase()); return i<0?b:ID[i]; });
  el('tgl').textContent='Data per '+D.tgl_update;
  var st=document.createElement('style'); st.textContent=CSS_LAP; document.head.appendChild(st);
  siapkanTurunan();
  buatFilter(); pasangPeta();
  el('cari').oninput=function(){ renderTabel(hitung()); tandaFilterAktif(); };
  pasangTipKomposisi();
  render();
  document.body.classList.remove('memuat');
  animasiPembuka();
}

/* ============ pemuatan ============
   Tiga permintaan paralel: data, peta kab/kota, peta provinsi. Semuanya berkas
   statis yang dikompres gzip oleh GitHub Pages dan disimpan cache browser.
   meta.json kecil dan dimuat tanpa cache agar tanggal data selalu terbaru;
   versinya dipakai sebagai penanda cache payload. */
function ambil(url,jenis,opsi){
  return fetch(url,opsi||{}).then(function(r){
    if(!r.ok) throw new Error(url.split('/').pop()+' HTTP '+r.status);
    return jenis==='json'?r.json():r.text(); }); }
function muat(){
  var meta=ambil('data/meta.json','json',{cache:'no-cache'}).catch(function(){ return {}; });
  var peta=Promise.all([ambil('peta-kab.svg','text'),ambil('peta-prov.svg','text')]).then(function(s){
    el('petaBox').innerHTML=s[0]+s[1];
    el('petaProv').style.display='none'; });
  var data=meta.then(function(m){
    PANDUAN=m.panduan||'';
    return ambil('data/payload.json'+(m.versi?'?v='+encodeURIComponent(m.versi):''),'json'); });
  Promise.all([data,peta]).then(function(h){ D=h[0]; init(); })
  .catch(function(e){
    GALAT='Data PANTAU belum bisa dimuat ('+e.message+'). Periksa koneksi lalu muat ulang halaman.';
    init(); });
}

/* ============ navigasi bawah (HP) ============
   Di layar kecil dasbor dipecah menjadi lima tampilan, satu per tab, seperti
   tab bar siperi.id. Di layar lebar semua bagian tetap tampil bersamaan. */
var TAB=['ringkas','peta','peringkat','rincian','filter'];
function bukaTab(t,dariHash){
  if(TAB.indexOf(t)<0) t='ringkas';
  document.body.dataset.tampil=t;
  document.querySelectorAll('.tabbar [data-tab]').forEach(function(a){
    var on=a.dataset.tab===t;
    a.classList.toggle('current',on);
    if(on) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current'); });
  if(!dariHash && location.hash!=='#'+t) history.replaceState(null,'','#'+t);
  if(window.matchMedia('(max-width: 760px)').matches) window.scrollTo(0,0);
}
document.addEventListener('click',function(e){
  var a=e.target.closest('a[data-tab],button[data-tab]'); if(!a) return;
  e.preventDefault(); bukaTab(a.dataset.tab); });
addEventListener('hashchange',function(){ bukaTab(location.hash.slice(1),true); });

/* ============ tema terang/gelap, sama dengan siperi.id ============ */
(function(){
  var b=el('bTema'); if(!b) return;
  function sinkron(){ var g=document.documentElement.dataset.theme==='dark';
    b.setAttribute('aria-pressed',String(g));
    b.setAttribute('aria-label',g?'Gunakan tema terang':'Gunakan tema gelap'); b.title=b.getAttribute('aria-label');
    var m=document.querySelector('meta[name="theme-color"]'); if(m) m.content=g?'#102238':'#f5f9ff'; }
  b.addEventListener('click',function(){
    var r=document.documentElement; r.dataset.theme=r.dataset.theme==='dark'?'light':'dark';
    try{ localStorage.setItem('siperi-theme',r.dataset.theme); }catch(x){}
    sinkron(); if(D) render(); });
  sinkron();
})();

bukaTab(location.hash.slice(1),true);
isiLegenda();
muat();
