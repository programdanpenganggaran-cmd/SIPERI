const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const files = {'/':'index.html','/index.html':'index.html','/styles.css':'styles.css','/app.js':'app.js','/catalog-sources.json':'catalog-sources.json','/services.json':'services.json'};
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8'};
files['/robots.txt'] = 'robots.txt';
files['/sitemap.xml'] = 'sitemap.xml';
files['/pantau-preview.webp'] = 'pantau-preview.webp';
files['/kawal-preview.webp'] = 'kawal-preview.webp';
for (const file of ['light.css', 'themes.css', 'themes.js', 'clarity.css', 'mobile-nav.css', 'mobile-nav.js', 'siklus.css', 'siklus.js', 'fonts/gantari-latin.woff2', 'fonts/literata-latin.woff2', 'fonts/gantari-latin-ext.woff2']) files['/' + file] = file;
types['.svg'] = 'image/svg+xml';
types['.woff2'] = 'font/woff2';
types['.txt'] = 'text/plain; charset=utf-8';
types['.xml'] = 'application/xml; charset=utf-8';
files['/bidik/']='bidik/index.html';files['/bidik']='bidik/index.html';
files['/atr-bpn.png']='atr-bpn.png';
types['.png']='image/png';
for(const file of ['buku-saku.js','buku-saku.json','buku-saku-revisi-2026.pdf']) files['/'+file]=file;
types['.pdf']='application/pdf';
files['/book-cover.webp']='book-cover.webp';
types['.webp']='image/webp';
files['/bot.js']='bot.js';files['/bot-config.js']='bot-config.js';files['/peri-asn.webp']='peri-asn.webp';files['/portal-motion.js']='portal-motion.js';
for(const file of ['natal.css','natal.js',...fs.readdirSync(path.join(__dirname,'natal')).map(f=>'natal/'+f)]) files['/'+file]=file;
http.createServer((req,res)=>{
  const file = files[new URL(req.url,'http://localhost').pathname];
  if(!file){res.writeHead(404);res.end('Not found');return;}
  fs.readFile(path.join(__dirname,file),(error,bytes)=>{
    if(error){res.writeHead(500);res.end('Unable to read file');return;}
    res.writeHead(200,{'Content-Type':types[path.extname(file)],'Cache-Control':'no-store'});res.end(bytes);
  });
}).listen(Number(process.env.SIPERI_PREVIEW_PORT || 4173),'127.0.0.1',()=>console.log('SiPERI preview: http://127.0.0.1:'+(process.env.SIPERI_PREVIEW_PORT || 4173)));
