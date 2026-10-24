/* AeroFish: klien API + simulator mode contoh.
   Mode live  : memanggil endpoint di README (GET/PUT/POST /api/...).
   Mode contoh: membaca mock-api/*.json (atau data tertanam bila dibuka via file://) dan mensimulasikan sensor, aerator, pompa, dan pakan secara lokal. */
(function () {
  const AF = window.AF, cfg = AF.cfg;
  let mock = !!cfg.USE_MOCK, offset = null, scenario = 'aman';
  const S = { overview: null, latest: null, feedState: null, feedLogs: null, water: null, hist: {}, live: [] };

  const ROUTES = {
    overview: { live: '/api/overview', file: 'overview' },
    latest: { live: '/api/sensors/latest', file: 'sensors-latest' },
    feedState: { live: '/api/feeding/state', file: 'feeding-state' },
    feedLogs: { live: '/api/feeding/logs?limit=10', file: 'feeding-logs' },
    water: { live: '/api/water-control', file: 'water-control' },
    history: (r) => ({ live: '/api/sensors/history?range=' + r, file: 'sensors-history-' + r }),
  };

  const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const delay = (ms) => new Promise((r) => setTimeout(r, ms));
  const err = (msg, status, net) => Object.assign(new Error(msg), { status, net });
  const round = (v, d) => +v.toFixed(d);

  /* Geser semua waktu pada data contoh agar titik terakhir = sekarang. */
  function rebase(x) {
    if (typeof x === 'string') return ISO.test(x) ? new Date(Date.parse(x) + offset).toISOString() : x;
    if (Array.isArray(x)) return x.map(rebase);
    if (x && typeof x === 'object') { const o = {}; for (const k in x) o[k] = k === 'server_time' ? x[k] : rebase(x[k]); return o; }
    return x;
  }

  function getJson(url, opt) {
    return fetch(url, opt).then(
      (r) => r.text().then((t) => {
        let j; try { j = t ? JSON.parse(t) : {}; } catch (e) { throw err('Server tidak membalas JSON', r.status, true); }
        if (!r.ok) throw err((j && j.message) || 'Permintaan gagal (' + r.status + ')', r.status);
        return j;
      }),
      () => { throw err('Server tidak terjangkau', 0, true); }
    );
  }
  const live = (method, path, body) => getJson(cfg.API_BASE.replace(/\/$/, '') + path, {
    method, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: body ? JSON.stringify(body) : undefined,
  });

  async function load(route) {
    if (!mock) {
      try { return await live('GET', route.live); } catch (e) { if (!e.net) throw e; mock = true; }
    }
    let data;
    try { data = await getJson(cfg.MOCK_BASE + '/' + route.file + '.json'); }
    catch (e) {
      data = window.AF_MOCK && window.AF_MOCK[route.file];
      if (!data) throw err('Data contoh tidak ditemukan', 0, true);
      data = clone(data);
    }
    if (offset == null && data.server_time) offset = Date.now() - Date.parse(data.server_time);
    return offset == null ? data : rebase(data);
  }

  function pushLive() {
    const p = { ts: S.latest.ts };
    AF.KEYS.forEach((k) => { p[k] = S.latest.readings[k].value; });
    const last = S.live[S.live.length - 1];
    if (!last || last.ts !== p.ts) S.live.push(p);
    if (S.live.length > 1000) S.live.shift();
  }

  async function init() {
    const [overview, latest, feedState, feedLogs, water, h24] = await Promise.all([
      load(ROUTES.overview), load(ROUTES.latest), load(ROUTES.feedState), load(ROUTES.feedLogs), load(ROUTES.water), load(ROUTES.history('24h')),
    ]);
    Object.assign(S, { overview, latest, feedState, feedLogs, water });
    S.hist['24h'] = h24.points;
    S.live = []; pushLive();
    return S;
  }

  async function history(range) {
    if (!S.hist[range]) S.hist[range] = (await load(ROUTES.history(range))).points;
    return S.hist[range];
  }

  /* Riwayat + titik real-time sejak halaman dibuka, dipotong sesuai rentang. */
  function series(range) {
    const span = { '6h': 6, '24h': 24, '7d': 168 }[range] * 3600e3, from = Date.now() - span;
    const h = S.hist[range] || [], first = S.live.length ? Date.parse(S.live[0].ts) : Infinity;
    return h.filter((p) => Date.parse(p.ts) < first).concat(S.live).filter((p) => Date.parse(p.ts) >= from);
  }

  /* ---------------- simulator (mode contoh) ---------------- */
  const BASE = {
    aman: { temp: 28.8, ph: 7.45, turb: 12, do: 6.6 },
    warn: { temp: 32.8, ph: 7.2, turb: 27, do: 4.2 },
    bahaya: { temp: 34.8, ph: 5.8, turb: 46, do: 2.4 },
  };
  const AMP = { temp: 0.08, ph: 0.02, turb: 0.5, do: 0.1 };

  function setDev(name, on) {
    const d = S.water.devices[name], st = on ? 'on' : 'off';
    if (d.state === st) return;
    d.state = st; d.since = new Date().toISOString();
  }
  function applyAuto() {
    const r = S.water.auto_rules, v = S.latest.readings;
    if (v.do.value < r.aerator_on_below_do) setDev('aerator', true); else if (v.do.value >= r.aerator_off_above_do) setDev('aerator', false);
    if (v.turb.value > r.pump_on_above_turb) setDev('pump', true); else if (v.turb.value <= r.pump_off_below_turb) setDev('pump', false);
  }
  function tick() {
    const th = S.latest.thresholds, r = S.latest.readings, t = Object.assign({}, BASE[scenario]), d = S.water.devices;
    if (d.aerator.state === 'on') t.do += 1.8;
    if (d.pump.state === 'on') t.turb -= 9;
    const vals = {};
    AF.KEYS.forEach((k) => {
      let v = r[k].value + (t[k] - r[k].value) * 0.25 + (Math.random() - 0.5) * AMP[k] * 2;
      r[k].value = round(Math.max(0, v), th[k].dec); vals[k] = r[k].value;
      r[k].status = AF.evaluate(th, k, vals[k]);
    });
    S.latest.ts = new Date().toISOString();
    S.overview.updated_at = S.latest.ts;
    S.overview.water = AF.summarize(th, vals);
    if (S.water.mode === 'auto') applyAuto();
    Object.values(d).forEach((x) => { if (x.state === 'on') x.runtime_today_min = round(x.runtime_today_min + cfg.POLL_MS / 60000, 2); });
    pushLive();
  }

  /* ---------------- polling ---------------- */
  async function poll() {
    if (mock) { tick(); return S; }
    const [overview, latest, water, feedLogs, feedState] = await Promise.all([
      load(ROUTES.overview), load(ROUTES.latest), load(ROUTES.water), load(ROUTES.feedLogs), load(ROUTES.feedState)]);
    Object.assign(S, { overview, latest, water, feedLogs, feedState });
    pushLive();
    return S;
  }

  /* ---------------- aksi ---------------- */
  async function feedNow(grams) {
    if (!mock) { const log = await live('POST', '/api/feeding/manual', { grams }); await poll(); return log; }
    await delay(900); // motor pakan berputar
    const max = S.feedState.max_manual_grams, f = S.overview.feeder;
    if (S.feedState.mode !== 'manual') throw err('Mode Otomatis aktif. Ganti ke Mode Manual untuk memberi pakan.', 409);
    if (!(grams >= 1 && grams <= max)) throw err('Takaran harus 1 sampai ' + max + ' gram.', 422);
    if (grams > f.remaining_grams) throw err('Sisa pakan di wadah tidak cukup.', 422);
    f.remaining_grams -= grams;
    f.remaining_pct = Math.round((f.remaining_grams / f.capacity_grams) * 100);
    f.est_days_left = round(f.remaining_grams / f.avg_daily_grams, 1);
    const log = { id: ((S.feedLogs.data[0] || {}).id || 0) + 1, ts: new Date().toISOString(), grams, source: 'manual', status: 'success', note: 'Pemberian manual dari dashboard' };
    S.feedLogs.data.unshift(log); S.feedLogs.data = S.feedLogs.data.slice(0, 10); S.feedLogs.total += 1;
    return log;
  }
  async function setFeedMode(mode) {
    if (!mock) { await live('PUT', '/api/feeding/mode', { mode }); return poll(); }
    S.feedState.mode = mode; return S;
  }
  async function setWaterMode(mode) {
    if (!mock) { await live('PUT', '/api/water-control/mode', { mode }); return poll(); }
    S.water.mode = mode; if (mode === 'auto') applyAuto(); return S;
  }
  async function setDevice(name, on) {
    if (!mock) { await live('PUT', '/api/water-control/devices/' + name, { state: on ? 'on' : 'off' }); return poll(); }
    if (S.water.mode !== 'manual') throw err('Mode Otomatis aktif. Ganti ke Mode Manual untuk mengendalikan perangkat.', 409);
    setDev(name, on); return S;
  }
  function setScenario(s) { if (BASE[s]) { scenario = s; tick(); } return S; }

  AF.api = { state: S, init, poll, history, series, feedNow, setFeedMode, setWaterMode, setDevice, setScenario, isMock: () => mock, scenario: () => scenario };
})();
