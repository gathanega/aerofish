# AeroFish

**Sistem Smart Aquaculture Berbasis IoT dan Machine Learning untuk Pemberian Pakan Adaptif serta Pengendalian Kualitas Air Otomatis**

AeroFish adalah dashboard web untuk memantau kolam ikan dan mengendalikan alat pakan pintar. Dashboard menampilkan kualitas air secara real-time, keputusan pemberian pakan dari model machine learning, serta kontrol aerator dan pompa air.

![Tampilan desktop](docs/screenshots/dashboard-desktop.png)

## Daftar isi

1. [Fitur](#fitur)
2. [Arsitektur sistem](#arsitektur-sistem)
3. [Tata cara hosting web](#tata-cara-hosting-web)
4. [Penjelasan kontrol alat IoT](#penjelasan-kontrol-alat-iot)
5. [Kontrak API](#kontrak-api)
6. [Struktur proyek](#struktur-proyek)
7. [Pemecahan masalah](#pemecahan-masalah)

---

## Fitur

| Bagian | Isi |
|---|---|
| **Ringkasan** | Status air (Aman / Perlu Perhatian / Bahaya), indikator sisa pakan di wadah, keputusan ML terakhir beserta faktor penentunya |
| **Monitoring kualitas air** | Suhu, pH, kekeruhan (turbidity), dan oksigen terlarut (DO) dengan status dan sparkline. Grafik historis 6 jam, 24 jam, dan 7 hari |
| **Kontrol sistem pakan** | Mode Otomatis (prediksi ML) atau Manual, tombol **Beri Pakan Sekarang** dengan input takaran (gram), dan tabel riwayat pemberian pakan |
| **Pengendalian kualitas air** | Status ON/OFF aerator dan pompa air, mode otomatis (berdasarkan DO dan kekeruhan) atau manual, serta peringatan bila air memburuk di mode manual |

---

## Arsitektur sistem

Repositori ini **hanya berisi sisi dashboard** (HTML, CSS, JavaScript murni). Backend, firmware alat, dan model ML perlu disediakan terpisah dan mengikuti [kontrak API](#kontrak-api) di bawah.

```
 ┌──────────────────────── KOLAM ────────────────────────┐
 │  Sensor: suhu, pH, kekeruhan, DO                      │
 │  Aktuator: aerator, pompa air, motor pakan            │
 │              │ ▲                                      │
 │              ▼ │ (kabel ke pin GPIO / relay / driver) │
 │         Mikrokontroler (mis. ESP32)                   │
 └──────────────┬─▲──────────────────────────────────────┘
        data    │ │  perintah
        sensor  ▼ │  (MQTT atau HTTP)
        ┌─────────────────────┐        ┌───────────────┐
        │  Backend / API      │◄──────►│ Model ML      │
        │  + database + jadwal│        │ (keputusan    │
        └─────────▲───────────┘        │  pakan)       │
                  │ REST /api/...      └───────────────┘
                  │ (JSON, polling 5 detik)
        ┌─────────┴───────────┐
        │  Dashboard AeroFish │  ← repositori ini (situs statis)
        │  (browser)          │
        └─────────────────────┘
```

Prinsip penting: **browser tidak pernah berbicara langsung ke alat.** Dashboard hanya memanggil API backend. Backend yang menyimpan status resmi, memvalidasi perintah, lalu meneruskannya ke alat.

---

## Tata cara hosting web

Dashboard adalah situs statis: tidak perlu build, PHP, atau database. Cukup sajikan seluruh isi folder proyek lewat web server mana pun.

### Langkah 0. Siapkan kode

```bash
git clone https://github.com/<username>/aerofish.git
cd aerofish
```

Atau ekstrak `aerofish-main.zip`.

### Opsi A. Jalankan lokal (untuk uji coba)

Pilih salah satu:

```bash
# Python
python3 -m http.server 8000

# Node.js
npx serve .
```

Atau di VS Code, pasang ekstensi **Live Server**, klik kanan `index.html`, pilih *Open with Live Server*. Lalu buka <http://localhost:8000>.

Secara bawaan `USE_MOCK: true`, jadi dashboard langsung jalan dengan data contoh dan simulator lokal tanpa alat.

### Opsi B. GitHub Pages (gratis)

```bash
git init
git add .
git commit -m "AeroFish dashboard"
git branch -M main
git remote add origin https://github.com/<username>/aerofish.git
git push -u origin main
```

Lalu di GitHub: **Settings → Pages → Build and deployment**, pilih *Deploy from a branch*, branch `main`, folder `/ (root)`, klik **Save**. Alamat situs: `https://<username>.github.io/aerofish/`.

### Opsi C. Netlify / Cloudflare Pages / Vercel (gratis, paling mudah)

1. Buat akun, pilih **Add new site → Deploy manually** (Netlify) atau hubungkan repositori GitHub.
2. Seret folder proyek (atau pilih repo). *Build command* dikosongkan, *publish directory* diisi `.`.
3. Situs langsung tayang dengan HTTPS otomatis.

### Opsi D. VPS atau hosting sendiri (Nginx)

Cocok bila backend API juga berjalan di server yang sama.

```bash
sudo apt update && sudo apt install -y nginx
sudo mkdir -p /var/www/aerofish
sudo cp -r ./* /var/www/aerofish/
```

Buat `/etc/nginx/sites-available/aerofish`:

```nginx
server {
    listen 80;
    server_name dashboard.contoh.id;

    root /var/www/aerofish;
    index index.html;

    location / {
        try_files $uri $uri/ =404;
    }

    # Teruskan /api ke backend (mis. berjalan di port 3000).
    # Dengan cara ini dashboard dan API satu origin, jadi tidak ada masalah CORS.
    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

Aktifkan dan pasang HTTPS:

```bash
sudo ln -s /etc/nginx/sites-available/aerofish /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d dashboard.contoh.id
```

### Hubungkan dashboard ke backend

Edit `js/config.js` sebelum diunggah:

```js
window.AEROFISH_CONFIG = {
  API_BASE: "",       // kosong = origin yang sama (cocok dengan konfigurasi Nginx di atas)
                      // atau isi "https://api.contoh.id" bila API di domain lain
  USE_MOCK: false,    // false = pakai API sungguhan
  MOCK_BASE: "mock-api",
  POLL_MS: 5000       // jeda pembaruan sensor (ms)
};
```

Bila server tidak terjangkau, dashboard otomatis kembali ke data contoh dan menampilkan lencana **Mode contoh**. Jadi bila lencana itu muncul setelah `USE_MOCK: false`, berarti API belum bisa dijangkau.

### Hal yang wajib diperhatikan saat hosting

| Hal | Penjelasan |
|---|---|
| **HTTPS** | Gunakan HTTPS untuk dashboard. Jika dashboard HTTPS tetapi API HTTP, browser memblokir (*mixed content*). API juga harus HTTPS. |
| **CORS** | Bila `API_BASE` berbeda domain dari dashboard, backend harus mengirim header `Access-Control-Allow-Origin` (dan menangani preflight `OPTIONS` untuk `PUT`/`POST`). Paling mudah: satu domain dengan reverse proxy seperti contoh Nginx. |
| **Internet untuk CDN** | Chart.js 4.4.7 dimuat dari cdnjs dan font Outfit dari Google Fonts. Tanpa Chart.js, grafik SVG cadangan dipakai otomatis. |
| **Autentikasi** | Dashboard ini belum punya login. Siapa pun yang tahu alamatnya bisa menekan tombol kontrol. Lindungi lewat login di backend, *basic auth* Nginx, atau Cloudflare Access sebelum dipakai untuk kolam sungguhan. |
| **Cache** | Setelah mengubah file, lakukan *hard refresh* (Ctrl+Shift+R) agar CSS/JS terbaru dimuat. |

### Cek setelah hosting

1. Halaman terbuka tanpa error di konsol browser (F12).
2. Lencana koneksi di header menunjukkan terhubung, bukan **Mode contoh**.
3. Nilai sensor berubah tiap `POLL_MS`.
4. Coba toggle satu perangkat di mode manual dan pastikan alat benar-benar bereaksi.

---

## Penjelasan kontrol alat IoT

### 1. Perangkat yang dikendalikan

| Perangkat | ID di API | Jenis | Fungsi |
|---|---|---|---|
| Aerator | `aerator` | ON/OFF | Menambah oksigen terlarut (DO) |
| Pompa air | `pump` | ON/OFF | Mengganti/menyaring air untuk menurunkan kekeruhan |
| Motor pakan | endpoint `/api/feeding/...` | Berdasarkan takaran (gram) | Mengeluarkan pakan dari wadah |

Sensor yang dibaca: suhu air (`temp`), pH (`ph`), kekeruhan (`turb`), dan oksigen terlarut (`do`).

> Pemilihan komponen (jenis sensor, relay, driver motor) tidak ditentukan oleh repositori ini. Misalnya mikrokontroler ESP32, sensor suhu DS18B20, modul relay untuk aerator dan pompa, serta motor/servo/stepper dengan driver untuk pembuka pakan. Sesuaikan dengan alat Anda.

### 2. Alur data sensor (alat → dashboard)

1. Mikrokontroler membaca keempat sensor secara berkala (misalnya tiap 5 detik).
2. Mikrokontroler mengirim hasil ke backend lewat MQTT atau HTTP.
3. Backend menyimpan ke database dan menghitung status tiap parameter dari ambang batas.
4. Dashboard memanggil `GET /api/sensors/latest` dan `GET /api/overview` tiap `POLL_MS` (5 detik) lalu menggambar ulang tampilan.

Perhitungan status (dipakai di dashboard dan sebaiknya sama di backend):

| Kondisi nilai | Status |
|---|---|
| Di dalam rentang `ok` | **Aman** |
| Di luar `ok` tetapi di dalam `warn` | **Perlu Perhatian** |
| Di luar `warn` | **Bahaya** |

Ambang awal (sesuaikan dengan spesies ikan):

| Parameter | Aman | Perlu Perhatian |
|---|---|---|
| Suhu | 26–32 °C | 24–26 atau 32–34 °C |
| pH | 6,5–8,5 | 6,0–6,5 atau 8,5–9,0 |
| Kekeruhan | ≤ 25 NTU | 25–40 NTU |
| DO | ≥ 5 mg/L | 3–5 mg/L |

### 3. Alur perintah (dashboard → alat)

```
Klik toggle / tombol di dashboard
        │  PUT /api/water-control/devices/aerator   {"state":"on"}
        ▼
Backend: cek mode ─ otomatis? → balas 409 (ditolak)
        │  manual? → simpan status, publikasikan perintah
        ▼
MQTT: aerofish/AEROFISH-01/cmd/aerator  →  "on"
        ▼
ESP32: terima perintah → relay aktif → aerator menyala
        │  publikasikan status aktual
        ▼
MQTT: aerofish/AEROFISH-01/state/aerator →  "on"
        ▼
Backend memperbarui status → dashboard membaca pada polling berikutnya
```

Catatan perilaku dashboard (dari `js/api.js` dan `js/app.js`):

- Setelah perintah `PUT`/`POST` berhasil, dashboard langsung memanggil `poll()` untuk mengambil status terbaru dari server. Tampilan mengikuti status yang dilaporkan server, bukan tebakan lokal.
- Jika backend menolak (mis. status `409` atau `422`), pesan `message` dari JSON ditampilkan sebagai notifikasi.
- Saat mode **Otomatis** aktif, toggle perangkat dinonaktifkan di antarmuka dan formulir pakan manual ikut terkunci.

### 4. Kontrol aerator dan pompa air

Dua mode, diatur lewat `PUT /api/water-control/mode` dengan body `{"mode":"auto"}` atau `{"mode":"manual"}`.

**Mode Manual:** pengguna menyalakan/mematikan tiap perangkat lewat `PUT /api/water-control/devices/{aerator|pump}` dengan body `{"state":"on"|"off"}`. Bila kualitas air memburuk saat mode manual, dashboard menampilkan peringatan.

**Mode Otomatis:** perangkat diatur oleh aturan dengan **histeresis** (batas nyala dan batas mati berbeda) supaya relay tidak menyala-mati berulang di sekitar satu angka. Nilai aturan dikirim backend lewat `auto_rules` pada `GET /api/water-control`:

| Aturan | Nilai bawaan | Arti |
|---|---|---|
| `aerator_on_below_do` | 5,0 mg/L | Aerator **nyala** bila DO di bawah angka ini |
| `aerator_off_above_do` | 5,8 mg/L | Aerator **mati** bila DO sudah mencapai angka ini atau lebih |
| `pump_on_above_turb` | 25 NTU | Pompa **nyala** bila kekeruhan di atas angka ini |
| `pump_off_below_turb` | 18 NTU | Pompa **mati** bila kekeruhan sudah turun ke angka ini atau kurang |

Contoh: DO turun ke 4,8 → aerator nyala. DO naik ke 5,3 → aerator tetap nyala (belum mencapai 5,8). DO mencapai 5,8 → aerator mati.

> **Penting:** fungsi `applyAuto()` di `js/api.js` hanya dipakai simulator **Mode contoh**. Pada mode sungguhan, logika otomatis harus berjalan di **backend atau mikrokontroler**, bukan di browser. Bila tidak, aerator tidak akan menyala otomatis saat dashboard sedang ditutup.

### 5. Kontrol sistem pakan

**Mode Otomatis (ML).** Backend menjalankan model, menyimpan hasilnya di `ml_decision` (waktu jadwal `scheduled_at`, takaran `grams`, `confidence`, dan `factors` seperti suhu, DO, kekeruhan, riwayat nafsu makan), lalu pada waktu jadwal mengirim perintah pakan ke alat. Dashboard hanya menampilkan keputusan dan alasannya.

**Mode Manual.** Pengguna mengisi takaran (preset 25/50/100 g atau angka sendiri, maksimal `max_manual_grams`, bawaan 200 g), lalu menekan **Beri Pakan Sekarang**:

```
POST /api/feeding/manual   {"grams": 50}
```

Backend perlu memvalidasi:

| Kondisi | Status HTTP | Contoh pesan |
|---|---|---|
| Mode otomatis sedang aktif | `409` | "Mode Otomatis aktif. Ganti ke Mode Manual untuk memberi pakan." |
| Takaran di luar 1 sampai `max_manual_grams` | `422` | "Takaran harus 1 sampai 200 gram." |
| Sisa pakan di wadah tidak cukup | `422` | "Sisa pakan di wadah tidak cukup." |

Bila valid, backend mengirim perintah ke alat, menunggu laporan hasil, lalu menyimpan satu baris log (`source`: `ml` atau `manual`, `status`: `success` atau `failed`, plus `note`) dan mengurangi `remaining_grams`. Respons `POST` mengembalikan objek log tersebut.

**Cara alat mengeluarkan "gram".** Motor pakan tidak mengukur gram langsung. Umumnya dilakukan kalibrasi: ukur berapa gram keluar per detik (atau per putaran), lalu `durasi = gram ÷ laju_gram_per_detik`. Bila ada sensor berat (load cell), pakai itu sebagai umpan balik untuk memastikan takaran tercapai dan menandai `failed` bila motor tersendat.

### 6. Contoh protokol MQTT (saran, bukan bawaan repositori)

| Topik | Arah | Isi |
|---|---|---|
| `aerofish/AEROFISH-01/sensors` | alat → backend | `{"temp":29.3,"ph":7.52,"turb":10.6,"do":7.02}` |
| `aerofish/AEROFISH-01/cmd/aerator` | backend → alat | `on` atau `off` |
| `aerofish/AEROFISH-01/cmd/pump` | backend → alat | `on` atau `off` |
| `aerofish/AEROFISH-01/cmd/feed` | backend → alat | `{"grams":50,"id":201}` |
| `aerofish/AEROFISH-01/state/aerator` | alat → backend | status aktual `on`/`off` |
| `aerofish/AEROFISH-01/state/feed` | alat → backend | `{"id":201,"status":"success"}` |

Contoh potongan firmware ESP32 (Arduino, pustaka `PubSubClient`) untuk satu relay aerator:

```cpp
#include <WiFi.h>
#include <PubSubClient.h>

const int PIN_AERATOR = 26;         // pin ke modul relay
WiFiClient net;
PubSubClient mqtt(net);

void onMessage(char* topic, byte* payload, unsigned int len) {
  String t = topic, msg;
  for (unsigned int i = 0; i < len; i++) msg += (char)payload[i];

  if (t.endsWith("/cmd/aerator")) {
    bool on = (msg == "on");
    digitalWrite(PIN_AERATOR, on ? HIGH : LOW);   // sesuaikan dengan relay active-HIGH/LOW
    mqtt.publish("aerofish/AEROFISH-01/state/aerator", on ? "on" : "off", true);
  }
}

void setup() {
  pinMode(PIN_AERATOR, OUTPUT);
  // ... sambungkan WiFi, atur mqtt.setServer(...), mqtt.setCallback(onMessage)
  // ... mqtt.subscribe("aerofish/AEROFISH-01/cmd/#");
}

void loop() {
  if (!mqtt.connected()) { /* sambung ulang */ }
  mqtt.loop();
  // baca sensor, publikasikan ke .../sensors tiap beberapa detik
}
```

### 7. Praktik keamanan dan keandalan

- **Fail-safe di alat.** Mikrokontroler sebaiknya punya aturan lokal sederhana (mis. nyalakan aerator bila DO kritis) agar kolam tetap aman saat WiFi atau server mati.
- **Batas waktu pompa/aerator.** Beri batas durasi nyala berurutan dan tangani kegagalan relay.
- **Laporkan status aktual.** Alat mengirim kembali status sebenarnya, supaya dashboard tidak menunjukkan "ON" padahal relay gagal.
- **Beda sumber kebenaran.** Backend memegang status resmi (mode, status perangkat, sisa pakan). Dashboard hanya tampilan.
- **Autentikasi dan HTTPS** untuk dashboard dan API. Gunakan akun dan password pada broker MQTT, jangan biarkan terbuka ke internet.
- **Catu daya dan isolasi.** Aerator dan pompa memakai tegangan AC. Pastikan relay, kabel, dan pelindung dipasang aman oleh orang yang paham kelistrikan, dan jauhkan sambungan listrik dari air.

### 8. Menguji kontrol tanpa alat (Mode contoh)

Dengan `USE_MOCK: true`, simulator di `js/api.js` meniru sensor, aerator, pompa, dan motor pakan. Gunakan pemilih **Simulasi kondisi** (Aman, Perlu Perhatian, Bahaya) di bagian atas halaman untuk melihat aturan otomatis bekerja. Aerator yang menyala menaikkan DO simulasi, dan pompa yang menyala menurunkan kekeruhan simulasi.

---

## Kontrak API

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
- Struktur JSON mengikuti contoh di folder `mock-api/`. Gunakan file-file itu sebagai acuan bentuk respons.

---

## Struktur proyek

```
aerofish/
├── index.html                halaman utama
├── css/
│   ├── base.css              token warna dan komponen dasar
│   ├── header.css            header dan menu mobile
│   └── dashboard.css         gaya tiap bagian
├── js/
│   ├── config.js             pengaturan API (USE_MOCK, API_BASE, POLL_MS)
│   ├── utils.js              format, evaluasi status, notifikasi
│   ├── api.js                klien API + simulator mode contoh
│   ├── charts.js             Chart.js, grafik SVG cadangan, sparkline
│   └── app.js                render dan interaksi
├── mock-api/                 contoh payload JSON (+ mock-data.js untuk file://)
├── tools/generate-mock.mjs   pembuat ulang data contoh (node tools/generate-mock.mjs)
└── docs/screenshots/         gambar untuk README
```

---

## Pemecahan masalah

| Gejala | Kemungkinan penyebab | Solusi |
|---|---|---|
| Lencana "Mode contoh" tetap muncul | `USE_MOCK: true`, atau API tidak terjangkau | Set `USE_MOCK: false`, periksa `API_BASE`, buka `/api/overview` langsung di browser |
| Konsol: *blocked by CORS policy* | API beda domain tanpa header CORS | Aktifkan CORS di backend atau pakai reverse proxy satu domain |
| Konsol: *mixed content* | Dashboard HTTPS memanggil API HTTP | Pasang HTTPS pada API |
| Grafik tampil sederhana (SVG) | Chart.js dari CDN gagal dimuat | Periksa koneksi internet atau unduh Chart.js dan sajikan sendiri |
| Toggle perangkat abu-abu dan tidak bisa diklik | Mode Otomatis aktif | Ganti ke Mode Manual |
| Toast "Mode Otomatis aktif..." saat memberi pakan | Backend membalas `409` | Ganti mode pakan ke Manual |
| Perubahan CSS/JS tidak terlihat | Cache browser | Hard refresh (Ctrl+Shift+R) |
| 404 di GitHub Pages | Branch/folder Pages belum diatur, atau menunggu proses deploy | Cek **Settings → Pages**, tunggu beberapa menit |

---

## Catatan

- Repositori ini baru berisi sisi dashboard. Backend, firmware alat, dan model ML perlu menyediakan endpoint di atas.
- Gaya dan pola kode diadaptasi dari proyek referensi AirTracking.
- Tambahkan berkas lisensi sesuai kebutuhan proyek Anda.
