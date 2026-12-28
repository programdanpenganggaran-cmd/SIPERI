// Konfigurasi TELAAH. api: alamat Worker Cloudflare (tanpa garis miring akhir).
// pantau / kawal: payload siperi.id untuk nama, realisasi SP2D, dan akrual (dibaca mesin di halaman admin saja).
window.TELAAH_CONFIG = {
  api: 'https://telaah-api.siperi-cloudflare.workers.dev',
  pantau: '/pantau/data/payload.json',
  kawal: '/kawal/data/payload.json'
};
