/* AeroFish: grafik tren (Chart.js) + sparkline SVG.
   Bila Chart.js gagal dimuat (offline / CDN diblokir), grafik SVG sederhana dipakai sebagai cadangan. */
(function () {
  const AF = window.AF;
  const SPAN = { '6h': 6 * 3600e3, '24h': 24 * 3600e3, '7d': 168 * 3600e3 };
  const COLOR = { line: '#1E6FD9', band: 'rgba(15,181,166,.14)', crit: '#B3261E', grid: '#E6EFF6', tick: '#587089' };

  /* batas sumbu Y: ikut data, tapi pita aman tetap terlihat (rumus sama dengan referensi) */
  function yRange(vals, ok) {
    const mn = Math.min(...vals), mx = Math.max(...vals);
    let lo = Math.min(mn, ok[0]), hi = Math.max(mx, Math.min(ok[1], mx * 1.15 + 1));
    const pad = (hi - lo) * 0.08 || 1;
    lo -= pad; hi += pad;
    if (ok[0] === 0) lo = Math.max(0, lo);
    return [lo, hi];
  }
  const xLabel = (range) => (v) => (range === '7d' ? AF.dayMon(v) : AF.hm(v));

  AF.spark = (vals, status) => {
    if (vals.length < 2) return '<svg class="sp" aria-hidden="true"></svg>';
    const w = 120, h = 28, mn = Math.min(...vals), mx = Math.max(...vals), s = mx - mn || 1;
    const pts = vals.map((v, i) => [(i / (vals.length - 1)) * w, h - 3 - ((v - mn) / s) * (h - 8)]);
    const l = pts[pts.length - 1], c = status === 'crit' ? COLOR.crit : status === 'warn' ? '#9A6700' : COLOR.line;
    return `<svg class="sp" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="none" stroke="${c}" stroke-width="1.8" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><circle cx="${l[0].toFixed(1)}" cy="${l[1].toFixed(1)}" r="2.6" fill="${c}"/></svg>`;
  };

  /* ---------------- Chart.js ---------------- */
  const bandPlugin = {
    id: 'afBand',
    beforeDatasetsDraw(chart) {
      const b = chart.$band; if (!b) return;
      const { ctx, chartArea: a, scales: { y } } = chart;
      const top = y.getPixelForValue(Math.min(b[1], y.max)), bot = y.getPixelForValue(Math.max(b[0], y.min));
      ctx.save(); ctx.fillStyle = COLOR.band; ctx.fillRect(a.left, top, a.right - a.left, Math.max(0, bot - top)); ctx.restore();
    },
  };

  function drawChartJs(box, o) {
    const th = o.th[o.key], data = o.points.map((p) => ({ x: Date.parse(p.ts), y: p[o.key] })).filter((d) => d.y != null);
    let inst = box.__chart;
    if (!inst) {
      box.innerHTML = '<canvas role="img"></canvas>';
      inst = box.__chart = new Chart(box.firstChild.getContext('2d'), {
        type: 'line', plugins: [bandPlugin],
        data: { datasets: [{ data: [], borderColor: COLOR.line, borderWidth: 2.5, tension: 0.3, fill: true, pointHoverRadius: 5, pointHoverBackgroundColor: COLOR.line, pointHoverBorderColor: '#fff', pointHoverBorderWidth: 2,
          backgroundColor: (c) => { const a = c.chart.chartArea; if (!a) return 'rgba(30,111,217,.1)'; const g = c.chart.ctx.createLinearGradient(0, a.top, 0, a.bottom); g.addColorStop(0, 'rgba(30,111,217,.22)'); g.addColorStop(1, 'rgba(30,111,217,0)'); return g; },
          pointRadius: (c) => (c.chart.$crit && c.raw && c.chart.$crit(c.raw.y) ? 3.5 : 0),
          pointBackgroundColor: COLOR.crit, pointBorderColor: '#fff', pointBorderWidth: 2 }] },
        options: {
          responsive: true, maintainAspectRatio: false, animation: false, parsing: false, normalized: true,
          interaction: { mode: 'nearest', axis: 'x', intersect: false },
          scales: {
            x: { type: 'linear', grid: { display: false }, ticks: { color: COLOR.tick, maxTicksLimit: 6, maxRotation: 0 }, border: { color: COLOR.grid } },
            y: { grid: { color: COLOR.grid }, border: { display: false }, ticks: { color: COLOR.tick, maxTicksLimit: 5 } },
          },
          plugins: { legend: { display: false }, tooltip: { displayColors: false, backgroundColor: '#0C2B45', padding: 10 } },
        },
      });
    }
    const r = yRange(data.map((d) => d.y), th.ok), now = Date.now(), o2 = inst.options;
    inst.$band = th.ok;
    inst.$crit = (v) => AF.evaluate(o.th, o.key, v) === 'crit';
    inst.data.datasets[0].data = data;
    o2.scales.x.min = now - SPAN[o.range]; o2.scales.x.max = now;
    o2.scales.x.ticks.callback = xLabel(o.range);
    o2.scales.y.min = r[0]; o2.scales.y.max = r[1];
    o2.scales.y.ticks.callback = (v) => AF.num(v, th.dec > 1 ? 1 : th.dec);
    o2.plugins.tooltip.callbacks = {
      title: (items) => AF.dt(items[0].parsed.x),
      label: (c) => AF.num(c.parsed.y, th.dec) + (th.unit ? ' ' + th.unit : ''),
    };
    box.firstChild.setAttribute('aria-label', 'Grafik tren ' + th.label);
    inst.update('none');
  }

  /* ---------------- SVG cadangan ---------------- */
  function drawSvg(box, o) {
    const th = o.th[o.key], pts = o.points.filter((p) => p[o.key] != null).map((p) => ({ t: Date.parse(p.ts), v: +p[o.key] }));
    if (pts.length < 2) { box.style.height = 'auto'; box.innerHTML = '<div class="empty">Data belum cukup untuk grafik</div>'; return; }
    const W = 760, H = 300, L = 48, R = 14, T = 14, B = 30, now = Date.now(), x0 = now - SPAN[o.range], x1 = now;
    const [lo, hi] = yRange(pts.map((p) => p.v), th.ok);
    const X = (t) => L + ((t - x0) / (x1 - x0)) * (W - L - R), Y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    let g = `<rect x="${L}" y="${Y(Math.min(th.ok[1], hi))}" width="${W - L - R}" height="${Math.max(0, Y(Math.max(th.ok[0], lo)) - Y(Math.min(th.ok[1], hi)))}" fill="rgba(15,181,166,.14)"/>`;
    for (let i = 0; i <= 4; i++) { const v = lo + ((hi - lo) * i) / 4, y = Y(v); g += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="${COLOR.grid}"/><text x="${L - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="${COLOR.tick}">${AF.num(v, th.dec > 1 ? 1 : th.dec)}</text>`; }
    for (let i = 0; i <= 4; i++) { const t = x0 + ((x1 - x0) * i) / 4; g += `<text x="${X(t)}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}" font-size="11" fill="${COLOR.tick}">${xLabel(o.range)(t)}</text>`; }
    g += `<polyline fill="none" stroke="${COLOR.line}" stroke-width="2.4" stroke-linejoin="round" points="${pts.map((q) => X(q.t).toFixed(1) + ',' + Y(q.v).toFixed(1)).join(' ')}"/>`;
    pts.forEach((q) => { if (AF.evaluate(o.th, o.key, q.v) === 'crit') g += `<circle cx="${X(q.t)}" cy="${Y(q.v)}" r="3.5" fill="${COLOR.crit}" stroke="#fff" stroke-width="2"/>`; });
    const e = pts[pts.length - 1];
    g += `<circle cx="${X(e.t)}" cy="${Y(e.v)}" r="5" fill="${COLOR.line}" stroke="#fff" stroke-width="2"/><line id="xh" y1="${T}" y2="${H - B}" stroke="${COLOR.tick}" stroke-dasharray="3 3" style="display:none"/><circle id="dot" r="5" fill="${COLOR.line}" stroke="#fff" stroke-width="2" style="display:none"/>`;
    box.style.height = 'auto';
    box.innerHTML = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik tren ${AF.esc(th.label)}">${g}</svg><div class="tip"></div>`;
    const svg = box.firstChild, tip = box.lastChild, xh = svg.querySelector('#xh'), dot = svg.querySelector('#dot');
    svg.onpointermove = (ev) => {
      const r = svg.getBoundingClientRect(), t = x0 + ((((ev.clientX - r.left) / r.width) * W - L) / (W - L - R)) * (x1 - x0);
      let b = pts[0]; for (const q of pts) if (Math.abs(q.t - t) < Math.abs(b.t - t)) b = q;
      const cx = X(b.t), cy = Y(b.v);
      xh.setAttribute('x1', cx); xh.setAttribute('x2', cx); xh.style.display = '';
      dot.setAttribute('cx', cx); dot.setAttribute('cy', cy); dot.style.display = '';
      tip.style.display = 'block'; tip.style.left = (cx / W) * r.width + 'px'; tip.style.top = (cy / H) * r.height + 'px';
      tip.textContent = AF.dt(b.t) + '  ' + AF.num(b.v, th.dec) + (th.unit ? ' ' + th.unit : '');
    };
    svg.onpointerleave = () => { tip.style.display = 'none'; xh.style.display = 'none'; dot.style.display = 'none'; };
  }

  AF.chart = {
    engine: () => (window.Chart && !window.__noChartJs ? 'chartjs' : 'svg'),
    draw(box, o) { if (this.engine() === 'chartjs') drawChartJs(box, o); else drawSvg(box, o); },
  };
})();
