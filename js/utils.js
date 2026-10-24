/* AeroFish: fungsi bersama (format, evaluasi status, toast) */
(function () {
  const AF = (window.AF = window.AF || {});
  AF.cfg = Object.assign({ API_BASE: '', USE_MOCK: true, MOCK_BASE: 'mock-api', POLL_MS: 5000 }, window.AEROFISH_CONFIG || {});

  AF.KEYS = ['temp', 'ph', 'turb', 'do'];
  AF.STATUS = { ok: { icon: '✓', label: 'Aman' }, warn: { icon: '!', label: 'Perlu Perhatian' }, crit: { icon: '▲', label: 'Bahaya' } };

  AF.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* Di dalam rentang "ok" = aman; di luar "ok" tapi di dalam "warn" = perlu perhatian; selebihnya bahaya. */
  AF.evaluate = (th, k, v) => {
    if (v == null || !th[k]) return null;
    const t = th[k];
    if (v >= t.ok[0] && v <= t.ok[1]) return 'ok';
    if (v >= t.warn[0] && v <= t.warn[1]) return 'warn';
    return 'crit';
  };
  AF.worst = (list) => (list.includes('crit') ? 'crit' : list.includes('warn') ? 'warn' : 'ok');

  const nf = (d) => ({ minimumFractionDigits: d, maximumFractionDigits: d });
  AF.num = (v, d = 0) => (v == null ? '–' : Number(v).toLocaleString('id-ID', nf(d)));
  AF.fmt = (th, k, v) => AF.num(v, th[k].dec);

  AF.hm = (t) => new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).replace('.', ':');
  AF.dayMon = (t) => new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  AF.dt = (t) => AF.dayMon(t) + ', ' + AF.hm(t);
  AF.ago = (t) => {
    const s = Math.max(0, Math.round((Date.now() - new Date(t)) / 1000));
    if (s < 10) return 'baru saja';
    if (s < 60) return s + ' detik lalu';
    const m = Math.round(s / 60);
    if (m < 60) return m + ' menit lalu';
    const h = Math.round(m / 60);
    return h < 24 ? h + ' jam lalu' : Math.round(h / 24) + ' hari lalu';
  };
  AF.inFuture = (t) => {
    const m = Math.round((new Date(t) - Date.now()) / 60000);
    if (m <= 0) return 'sebentar lagi';
    return m < 60 ? m + ' menit lagi' : Math.floor(m / 60) + ' jam ' + (m % 60 ? (m % 60) + ' menit ' : '') + 'lagi';
  };

  /* Ringkasan kondisi air dari pembacaan + ambang (dipakai mode contoh; server asli mengirim bentuk yang sama di /api/overview). */
  AF.summarize = (th, readings) => {
    const issues = [];
    AF.KEYS.forEach((k) => {
      const s = AF.evaluate(th, k, readings[k]);
      if (s === 'ok' || !s) return;
      const t = th[k], v = readings[k], low = v < t.ok[0];
      issues.push({ param: k, status: s, text: `${t.label} ${AF.fmt(th, k, v)} ${t.unit}`.trim() + (low ? ` di bawah batas aman ${AF.num(t.ok[0], t.dec)}` : ` di atas batas aman ${AF.num(t.ok[1], t.dec)}`) });
    });
    const status = AF.worst(issues.map((i) => i.status).concat('ok'));
    const summary = status === 'ok' ? 'Semua parameter berada dalam rentang aman.'
      : status === 'warn' ? `${issues.length} parameter mendekati batas. Pantau dan siapkan tindakan.`
      : 'Ada parameter di luar batas. Periksa kolam sekarang.';
    return { status, summary, issues };
  };

  AF.toast = (msg, kind) => {
    const box = document.getElementById('toasts'); if (!box) return;
    const el = document.createElement('div'); el.className = 'toast ' + (kind || ''); el.textContent = msg; box.appendChild(el);
    setTimeout(() => el.remove(), 3800);
  };
})();
