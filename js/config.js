/* Konfigurasi AeroFish. Ubah di sini saat backend siap. */
window.AEROFISH_CONFIG = {
  // Alamat backend, mis. "https://api.aerofish.id". Kosong = origin yang sama.
  API_BASE: "",
  // true  = pakai mock-api/*.json (atau data tertanam bila dibuka lewat file://) dan simulasi lokal.
  // false = panggil API sungguhan; bila server tidak terjangkau tetap jatuh ke data contoh.
  USE_MOCK: true,
  MOCK_BASE: "mock-api",
  // Jeda pembaruan data sensor (ms)
  POLL_MS: 5000
};
