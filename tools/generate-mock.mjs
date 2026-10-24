// Membuat contoh payload API (mock-api/*.json) dan salinannya untuk mode tanpa server (mock-api/mock-data.js).
// Jalankan:  node tools/generate-mock.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'mock-api');
mkdirSync(OUT, { recursive: true });

const NOW = Date.now();
const iso = (t) => new Date(t).toISOString();
const MIN = 60e3, HOUR = 3600e3, DAY = 24 * HOUR;
const round = (v, d) => +v.toFixed(d);

/* noise deterministik: nilai yang sama untuk waktu yang sama di semua rentang grafik */
function hash(n) { n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
const noise = (t, salt) => hash(Math.floor(t / (5 * MIN)) * 31 + salt) - 0.5;

/* model sederhana kolam: pola harian + gangguan kecil setelah jam makan */
function sample(t) {
  const h = new Date(t).getUTCHours() + new Date(t).getUTCMinutes() / 60 + 7; // WIB
  const hh = ((h % 24) + 24) % 24;
  const day = Math.sin(((hh - 9) / 24) * Math.PI * 2);        // puncak sekitar pukul 15
  const feedBump = [7, 12, 16].reduce((a, f) => a + Math.max(0, 1 - Math.abs(hh - (f + 0.5)) / 1.2), 0);
  return {
    temp: round(28.4 + 1.4 * day + noise(t, 1) * 0.35, 1),
    ph: round(7.4 + 0.16 * day + noise(t, 2) * 0.08, 2),
    turb: round(12 + 2.5 * feedBump + noise(t, 3) * 3, 1),
    do: round(6.5 + 0.9 * day - 0.5 * feedBump + noise(t, 4) * 0.35, 2),
  };
}
const series = (spanMs, stepMs) => {
  const out = [];
  for (let t = NOW - spanMs; t <= NOW; t += stepMs) out.push({ ts: iso(t), ...sample(t) });
  return out;
};

const thresholds = {
  temp: { label: 'Suhu Air', unit: '°C', dec: 1, ok: [26, 32], warn: [24, 34] },
  ph: { label: 'pH', unit: '', dec: 2, ok: [6.5, 8.5], warn: [6.0, 9.0] },
  turb: { label: 'Kekeruhan', unit: 'NTU', dec: 1, ok: [0, 25], warn: [0, 40] },
  do: { label: 'Oksigen Terlarut', unit: 'mg/L', dec: 2, ok: [5, 20], warn: [3, 20] },
};
const statusOf = (k, v) => {
  const t = thresholds[k];
  return v >= t.ok[0] && v <= t.ok[1] ? 'ok' : v >= t.warn[0] && v <= t.warn[1] ? 'warn' : 'crit';
};

const last = { ts: iso(NOW), ...sample(NOW) };
const server_time = iso(NOW);

const latest = {
  server_time,
  device_id: 'AEROFISH-01',
  pond: 'Kolam Utama',
  ts: last.ts,
  readings: Object.fromEntries(['temp', 'ph', 'turb', 'do'].map((k) => [k, { value: last[k], status: statusOf(k, last[k]) }])),
  thresholds,
};

const overview = {
  server_time,
  updated_at: last.ts,
  pond: 'Kolam Utama',
  device_id: 'AEROFISH-01',
  water: { status: 'ok', summary: 'Semua parameter berada dalam rentang aman.', issues: [] },
  feeder: { capacity_grams: 5000, remaining_grams: 3100, remaining_pct: 62, avg_daily_grams: 450, est_days_left: 6.9, low_pct: 20 },
  ml_decision: {
    decided_at: iso(NOW - 12 * MIN),
    scheduled_at: iso(NOW + 100 * MIN),
    grams: 50,
    confidence: 0.87,
    model: 'AeroFish-FeedNet v1.3',
    factors: [
      { key: 'temp', label: 'Suhu air', note: '28,4 °C, optimal untuk nafsu makan', effect: 'up', weight: 0.38 },
      { key: 'do', label: 'Oksigen terlarut', note: 'Cukup, ikan aktif makan', effect: 'up', weight: 0.31 },
      { key: 'turb', label: 'Kekeruhan', note: 'Sisa pakan sebelumnya rendah', effect: 'neutral', weight: 0.19 },
      { key: 'hist', label: 'Riwayat nafsu makan', note: 'Pakan terakhir habis dalam 9 menit', effect: 'up', weight: 0.12 },
    ],
  },
};

const feedingState = { server_time, mode: 'auto', max_manual_grams: 200, presets: [25, 50, 100], next_run_at: overview.ml_decision.scheduled_at };

const logs = [];
let id = 120;
for (let d = 0; d < 4; d++) {
  [4.3, 9.3, 14.3].forEach((h, i) => {
    const t = NOW - d * DAY - h * HOUR;
    if (t > NOW) return;
    logs.push({ id: id--, ts: iso(t), grams: [50, 50, 45][i] + (d % 2) * 5, source: 'ml', status: 'success', note: 'Jadwal prediksi ML' });
  });
}
logs.splice(4, 0, { id: 999, ts: iso(NOW - 1 * DAY - 2 * HOUR), grams: 30, source: 'manual', status: 'success', note: 'Pemberian manual dari dashboard' });
logs.splice(7, 0, { id: 998, ts: iso(NOW - 2 * DAY - 3.2 * HOUR), grams: 50, source: 'ml', status: 'failed', note: 'Motor pakan tersendat, dicoba ulang' });
logs.sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts));
logs.forEach((l, i) => { l.id = 200 - i; });
const feedingLogs = { server_time, total: logs.length, data: logs.slice(0, 10) };

const waterControl = {
  server_time,
  mode: 'auto',
  devices: {
    aerator: { label: 'Aerator', state: 'off', since: iso(NOW - 95 * MIN), runtime_today_min: 142, rule: 'Menyala otomatis saat DO < 5,0 mg/L' },
    pump: { label: 'Pompa Air', state: 'off', since: iso(NOW - 4 * HOUR), runtime_today_min: 36, rule: 'Menyala otomatis saat kekeruhan > 25 NTU' },
  },
  auto_rules: { aerator_on_below_do: 5, aerator_off_above_do: 5.8, pump_on_above_turb: 25, pump_off_below_turb: 18 },
};

const hist = (range, spanMs, stepMs) => ({ server_time, range, interval_min: stepMs / MIN, points: series(spanMs, stepMs) });

const files = {
  'overview': overview,
  'sensors-latest': latest,
  'sensors-history-6h': hist('6h', 6 * HOUR, 5 * MIN),
  'sensors-history-24h': hist('24h', 24 * HOUR, 15 * MIN),
  'sensors-history-7d': hist('7d', 7 * DAY, 2 * HOUR),
  'feeding-state': feedingState,
  'feeding-logs': feedingLogs,
  'water-control': waterControl,
};

for (const [name, data] of Object.entries(files)) writeFileSync(join(OUT, name + '.json'), JSON.stringify(data, null, 2) + '\n');
writeFileSync(join(OUT, 'mock-data.js'), '/* Dihasilkan oleh tools/generate-mock.mjs. Salinan mock-api/*.json untuk dipakai tanpa server (file://). */\nwindow.AF_MOCK = ' + JSON.stringify(files) + ';\n');
console.log('OK:', Object.keys(files).join(', '));
