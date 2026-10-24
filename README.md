# AeroFish

**Sistem Smart Aquaculture Berbasis IoT dan Machine Learning untuk Pemberian Pakan Adaptif serta Pengendalian Kualitas Air Otomatis**

AeroFish adalah dashboard web untuk memantau kolam ikan dan mengendalikan alat pakan pintar. Dashboard menampilkan kualitas air secara real-time, keputusan pemberian pakan dari model machine learning, serta kontrol aerator dan pompa air.

![Tampilan desktop](docs/screenshots/dashboard-desktop.png)

## Fitur

| Bagian | Isi |
|---|---|
| **Ringkasan** | Status air (Aman / Perlu Perhatian / Bahaya), indikator sisa pakan di wadah, keputusan ML terakhir (mis. "Pemberian pakan dijadwalkan pukul 16:00 dengan takaran 50 gram") beserta faktor penentunya |
| **Monitoring kualitas air** | Suhu, pH, kekeruhan (turbidity), dan oksigen terlarut (DO), masing-masing dengan status dan sparkline. Grafik historis 6 jam, 24 jam, dan 7 hari yang diperbarui real-time |
| **Kontrol sistem pakan** | Toggle mode Otomatis (prediksi ML) atau Manual, tombol **Beri Pakan Sekarang** dengan input takaran (gram), dan tabel riwayat pemberian pakan |
| **Pengendalian kualitas air** | Status ON/OFF aerator dan pompa air, toggle otomatis (aktif saat DO rendah atau air keruh) atau manual, serta peringatan bila air memburuk di mode manual |

Antarmuka berwarna biru, putih, dan hijau tosca, responsif untuk mobile dan desktop, dengan label status yang tidak hanya bergantung pada warna.

<details>
<summary>Kondisi Bahaya dan tampilan mobile</summary>

![Kondisi bahaya](docs/screenshots/kondisi-bahaya.png)

<img src="docs/screenshots/dashboard-mobile.png" alt="Tampilan mobile" width="320">

</details>

## Instalasi

Dashboard adalah situs statis (HTML, CSS, JavaScript murni). Tidak perlu build, PHP, atau database.

### 1. Ambil kode
```bash
git clone https://github.com/<username>/aerofish.git
cd aerofish
```

### 2. Jalankan (pilih salah satu)

**Python** (sudah terpasang di sebagian besar sistem):
```bash
python3 -m http.server 8000
```

**Node.js**:
```bash
npx serve .
```

**VS Code**: pasang ekstensi *Live Server*, klik kanan `index.html`, pilih *Open with Live Server*.

Lalu buka <http://localhost:8000>. Membuka `index.html` langsung dengan klik ganda juga bisa; data contoh dibaca dari `mock-api/mock-data.js`.

### 3. Mode contoh
Secara bawaan dashboard memakai data contoh dan simulator lokal, jadi bisa langsung dicoba tanpa alat. Di bagian atas halaman ada pemilih **Simulasi kondisi** (Aman, Perlu Perhatian, Bahaya). Pada mode otomatis, aerator dan pompa akan menyala sendiri saat DO rendah atau air keruh.

> Grafik memakai [Chart.js](https://www.chartjs.org) 4.4.7 dari CDN, dan font Outfit dari Google Fonts. Perlu internet saat pertama kali dibuka. Tanpa Chart.js, grafik SVG cadangan dipakai otomatis.

## Menghubungkan ke backend

Edit `js/config.js`:

```js
window.AEROFISH_CONFIG = {
  API_BASE: "https://api.contoh.id", // kosong = origin yang sama
  USE_MOCK: false,                    // false = pakai API sungguhan
  POLL_MS: 5000                       // jeda pembaruan sensor (ms)
};
```

Bila server tidak terjangkau, dashboard otomatis kembali ke data contoh dan menampilkan lencana "Mode contoh".

### Kontrak API

| Metode | Endpoint | Fungsi | Contoh payload |
|---|---|---|---|
| GET | `/api/overview` | Status air, sisa pakan, keputusan ML | `mock-api/overview.json` |
| GET | `/api/sensors/latest` | Bacaan sensor terakhir + ambang batas | `mock-api/sensors-latest.json` |
| GET | `/api/sensors/history?range=6h\|24h\|7d` | Riwayat sensor untuk grafik | `mock-api/sensors-history-24h.json` |
| GET | `/api/feeding/state` | Mode pakan dan takaran maksimum | `mock-api/feeding-state.json` |
| PUT | `/api/feeding/mode` | Body `{"mode":"auto"\|"manual"}` | |
| POST | `/api/feeding/manual` | Body `{"grams":50}`, mengembalikan objek log | |
| GET | `/api/feeding/logs?limit=10` | Riwayat pemberian pakan | `mock-api/feeding-logs.json` |
| GET | `/api/water-control` | Mode, status aerator dan pompa, aturan otomatis | `mock-api/water-control.json` |
| PUT | `/api/water-control/mode` | Body `{"mode":"auto"\|"manual"}` | |
| PUT | `/api/water-control/devices/{aerator\|pump}` | Body `{"state":"on"\|"off"}` | |

Ketentuan:
- Semua waktu memakai ISO 8601 UTC.
- Error berupa JSON `{"message":"..."}` dengan status 4xx. Pesannya ditampilkan sebagai notifikasi. Pakai `409` bila perintah manual dikirim saat mode otomatis, dan `422` untuk takaran tidak valid.
- Status parameter dihitung dari `thresholds`: nilai di dalam `ok` berstatus **Aman**, di luar `ok` tetapi dalam `warn` berstatus **Perlu Perhatian**, selebihnya **Bahaya**.

Ambang awal (silakan sesuaikan dengan spesies ikan):

| Parameter | Aman | Perlu Perhatian |
|---|---|---|
| Suhu | 26–32 °C | 24–26 atau 32–34 °C |
| pH | 6,5–8,5 | 6,0–6,5 atau 8,5–9,0 |
| Kekeruhan | ≤ 25 NTU | 25–40 NTU |
| DO | ≥ 5 mg/L | 3–5 mg/L |

## Struktur proyek

```
aerofish/
├── index.html                halaman utama
├── css/
│   ├── base.css              token warna dan komponen dasar
│   ├── header.css            header dan menu mobile
│   └── dashboard.css         gaya tiap bagian
├── js/
│   ├── config.js             pengaturan API
│   ├── utils.js              format, evaluasi status, notifikasi
│   ├── api.js                klien API + simulator mode contoh
│   ├── charts.js             Chart.js, grafik SVG cadangan, sparkline
│   └── app.js                render dan interaksi
├── mock-api/                 contoh payload JSON (+ mock-data.js untuk file://)
├── tools/generate-mock.mjs   pembuat ulang data contoh
└── docs/screenshots/         gambar untuk README
```

Membuat ulang data contoh: `node tools/generate-mock.mjs`.

## Mengunggah ke GitHub

```bash
git init
git add .
git commit -m "AeroFish dashboard"
git branch -M main
git remote add origin https://github.com/<username>/aerofish.git
git push -u origin main
```

Untuk menayangkan sebagai situs, buka **Settings → Pages**, pilih branch `main` dan folder `/ (root)`.

## Catatan

- Repositori ini baru berisi sisi dashboard. Backend, firmware alat, dan model ML perlu menyediakan endpoint di atas.
- Gaya dan pola kode diadaptasi dari proyek referensi AirTracking.
- Tambahkan berkas lisensi sesuai kebutuhan proyek Anda.
