// Konfigurasi TELAAH. api: alamat Worker Cloudflare (tanpa garis miring akhir).
// pantau / kawal: sumber nama, realisasi SP2D, dan akrual (dibaca mesin di halaman admin saja).
// KAWAL tertutup; mesin masuk dengan kata sandi admin yang sedang dipakai.
window.TELAAH_CONFIG = {
  api: 'https://telaah-api.siperi-cloudflare.workers.dev',
  pantau: '/pantau/data/payload.json',
  kawal: 'https://telaah-api.siperi-cloudflare.workers.dev/kawal'
};
