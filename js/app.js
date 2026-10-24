/* AeroFish: dashboard. Data lewat AF.api (js/api.js), grafik lewat AF.chart (js/charts.js). */
(function () {
  const AF = window.AF, api = AF.api, S = api.state, { esc, num, KEYS, STATUS } = AF;
  const $ = (id) => document.getElementById(id);
  const ui = { param: 'temp', range: '24h', grams: 50, feeding: false, msg: '', msgKind: '', lastStatus: null, sig: {} };

  const ICON = {
    ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.500"/></svg>',
    warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4L2.800 20h18.400L12 4z"/><path d="M12 10v4.500M12 17.500v.1"/></svg>',
    crit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M8 3h8l5 5v8l-5 5H8l-5-5V8l5-5z"/><path d="M9 9l6 6M15 9l-6 6"/></svg>',
    fan: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><g class="spin"><path d="M12 12C12 7 14 4 17.500 4 17.500 8.500 15.500 11.500 12 12z"/><path d="M12 12C17 12 20 14 20 17.500 15.500 17.500 12.500 15.500 12 12z"/><path d="M12 12C12 17 10 20 6.500 20 6.500 15.500 8.500 12.500 12 12z"/><path d="M12 12C7 12 4 10 4 6.500 8.500 6.500 11.500 8.500 12 12z"/></g><circle cx="12" cy="12" r="1.900" fill="#fff"/></svg>',
    pump: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.500c3 3.800 5.500 6.500 5.500 9.700a5.500 5.500 0 0 1-11 0C6.500 9 9 6.300 12 2.500z"/><path class="flow" d="M3 21h18" stroke-dasharray="4 3"/></svg>',
    feed: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h14l-2 9a5 5 0 0 1-10 0L5 4z"/><path d="M12 18v3"/></svg>',
  };
  const pillHtml = (st, text) => `<span class="pill ${st}"><span aria-hidden="true">${STATUS[st].icon}</span>${esc(text || STATUS[st].label)}</span>`;

  /* render hanya bila datanya berubah; fokus keyboard dipertahankan */
  function renderIf(name, sig, el, html, after) {
    sig = typeof sig === 'string' ? sig : JSON.stringify(sig);
    if (ui.sig[name] === sig) return;
    ui.sig[name] = sig;
    const a = document.activeElement, fk = a && el.contains(a) ? a.dataset.fk : null;
    el.innerHTML = html();
    if (fk) { const n = el.querySelector(`[data-fk="${fk}"]`); if (n && !n.disabled) n.focus(); }
    if (after) after();
  }
  const hm = AF.hm;

  /* ---------- 1. ringkasan ---------- */
  function renderHero() {
    const w = S.overview.water, th = S.latest.thresholds, r = S.latest.readings, st = w.status;
    $('hero').className = 'card hero st-' + st;
    $('hero').innerHTML =
      `<div class="lbl">Kondisi air saat ini</div>` +
      `<div class="hero-main"><div class="hero-ico">${ICON[st]}</div><div><div class="hero-status">${STATUS[st].label}</div><div class="muted" style="font-size:14px;margin-top:2px">${esc(w.summary)}</div></div></div>` +
      (w.issues.length ? '<ul class="issues">' + w.issues.map((i) => `<li>${pillHtml(i.status)}<span>${esc(i.text)}</span></li>`).join('') + '</ul>' : '') +
      '<div class="chips">' + KEYS.map((k) => { const s = r[k].status; return `<div class="chip ${s === 'ok' ? '' : s}"><small>${esc(th[k].label)}</small><b>${AF.fmt(th, k, r[k].value)}<span style="font:500 11px var(--fb);color:var(--ink2)"> ${esc(th[k].unit)}</span></b></div>`; }).join('') + '</div>';
    if (ui.lastStatus !== st) { // umumkan ke pembaca layar hanya saat status berubah
      $('srStatus').textContent = 'Kondisi air: ' + STATUS[st].label + '. ' + w.summary; ui.lastStatus = st;
    }
  }

  function renderTank() {
    const f = S.overview.feeder, pct = f.remaining_pct, st = pct < f.low_pct ? 'crit' : pct < 40 ? 'warn' : 'ok';
    const col = st === 'crit' ? '#D64538' : st === 'warn' ? '#E0A800' : '#0FB5A6';
    const y = 6 + 116 * (1 - pct / 100);
    const label = st === 'crit' ? 'Segera isi ulang' : st === 'warn' ? 'Menipis' : 'Cukup';
    renderIf('tank', [pct, f.remaining_grams, f.est_days_left], $('tank'), () =>
      `<div class="lbl">Sisa pakan di wadah</div><div class="tank-body">` +
      `<svg viewBox="0 0 92 128" role="img" aria-label="Sisa pakan ${pct} persen"><defs><clipPath id="tkc"><rect x="6" y="6" width="80" height="116" rx="16"/></clipPath></defs>` +
      `<rect x="6" y="6" width="80" height="116" rx="16" fill="#F3F9FC"/><g clip-path="url(#tkc)"><g transform="translate(0 ${y.toFixed(1)})"><path class="wave" fill="${col}" fill-opacity=".85" d="M-40 0q10-6 20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0V130H-40z"/></g></g>` +
      `<rect x="6" y="6" width="80" height="116" rx="16" fill="none" stroke="#B9CFDE" stroke-width="2.500"/></svg>` +
      `<div class="tank-meta"><div class="tank-pct">${pct}<small>%</small></div>${pillHtml(st, label)}` +
      `<div class="small muted">${num(f.remaining_grams)} g dari ${num(f.capacity_grams)} g</div><div class="small muted">Cukup untuk ± ${num(f.est_days_left, 1)} hari</div></div></div>` +
      (st !== 'ok' ? `<p class="small" style="color:${st === 'crit' ? 'var(--crit)' : 'var(--warn)'}">${st === 'crit' ? `Di bawah ${f.low_pct}%. Isi ulang agar jadwal ML tidak terlewat.` : 'Rencanakan pengisian ulang dalam beberapa hari.'}</p>` : ''));
  }

  function renderML() {
    const m = S.overview.ml_decision, held = S.feedState.mode !== 'auto', mx = Math.max(...m.factors.map((f) => f.weight));
    $('ml').className = 'card ml' + (held ? ' held' : '');
    renderIf('ml', [m, held, Math.floor(Date.now() / 60000)], $('ml'), () =>
      `<div class="head" style="margin:0"><div class="lbl">Keputusan machine learning terakhir</div>${held ? '<span class="pill warn">Ditahan · Mode Manual</span>' : '<span class="pill ok">Aktif · Mode Otomatis</span>'}</div>` +
      `<p class="ml-text">Pemberian pakan dijadwalkan pukul <b>${hm(m.scheduled_at)}</b> dengan takaran <b>${num(m.grams)} gram</b></p>` +
      `<div class="ml-meta"><span class="pill">${AF.inFuture(m.scheduled_at)}</span><span class="pill">Keyakinan ${Math.round(m.confidence * 100)}%</span><span class="pill off">Dihitung ${AF.ago(m.decided_at)}</span></div>` +
      `<div><div class="lbl" style="margin-bottom:8px">Faktor penentu</div><ul class="factors">` +
      m.factors.map((f) => `<li><div class="t">${esc(f.label)}<small>${esc(f.note)}</small></div><div class="tr" title="Bobot ${Math.round(f.weight * 100)}%"><div class="fl" style="width:${(f.weight / mx * 100).toFixed(0)}%"></div></div></li>`).join('') +
      `</ul></div><p class="small muted">Model ${esc(m.model)}</p>`);
  }

  /* ---------- 2. monitoring ---------- */
  function buildPcards() {
    $('pcards').innerHTML = KEYS.map((k) => `<button type="button" class="card pc" data-k="${k}" aria-pressed="false"><div class="top"><span class="lbl"></span><span class="pill"></span></div><div class="val"></div><div class="spark"></div><div class="rng"></div></button>`).join('');
    $('pcards').querySelectorAll('button.pc').forEach((b) => { b.onclick = () => { ui.param = b.dataset.k; renderPcards(); drawChart(); }; });
  }
  function sparkVals(k) {
    const from = Date.now() - 6 * 3600e3, v = api.series('24h').filter((p) => Date.parse(p.ts) >= from).map((p) => p[k]), step = Math.ceil(v.length / 40) || 1;
    return v.filter((_, i) => i % step === 0 || i === v.length - 1);
  }
  const rangeText = (th, k) => (th.ok[0] <= 0 ? `aman ≤ ${num(th.ok[1], th.dec)}` : k === 'do' ? `aman ≥ ${num(th.ok[0], th.dec)}` : `aman ${num(th.ok[0], th.dec)}–${num(th.ok[1], th.dec)}`) + (th.unit ? ' ' + th.unit : '');
  function renderPcards() {
    const th = S.latest.thresholds;
    KEYS.forEach((k) => {
      const el = $('pcards').querySelector(`[data-k="${k}"]`), r = S.latest.readings[k];
      el.setAttribute('aria-pressed', k === ui.param);
      el.querySelector('.lbl').textContent = th[k].label;
      const p = el.querySelector('.pill'); p.className = 'pill ' + r.status; p.innerHTML = `<span aria-hidden="true">${STATUS[r.status].icon}</span>${STATUS[r.status].label}`;
      el.querySelector('.val').innerHTML = `${AF.fmt(th, k, r.value)}<small>${esc(th[k].unit)}</small>`;
      el.querySelector('.spark').innerHTML = AF.spark(sparkVals(k), r.status);
      el.querySelector('.rng').textContent = rangeText(th[k], k);
    });
  }
  async function drawChart() {
    const th = S.latest.thresholds, k = ui.param, range = ui.range;
    $('chartTitle').innerHTML = `Tren <span>${esc(th[k].label)}</span>${th[k].unit ? ' (' + esc(th[k].unit) + ')' : ''}`;
    $('ranges').querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', b.dataset.r === range));
    try { await api.history(range); } catch (e) { $('chartbox').innerHTML = '<div class="empty">Riwayat gagal dimuat: ' + esc(e.message) + '</div>'; return; }
    if (range !== ui.range || k !== ui.param) return; // pengguna sudah pindah
    const pts = api.series(range);
    AF.chart.draw($('chartbox'), { key: k, th, points: pts, range });
    const v = pts.map((p) => p[k]).filter((x) => x != null);
    if (v.length) {
      const avg = v.reduce((a, b) => a + b, 0) / v.length;
      $('stats').innerHTML = [['Terendah', Math.min(...v)], ['Rata-rata', avg], ['Tertinggi', Math.max(...v)]].map(([l, x]) => `<div><small>${l}</small><b>${num(x, th[k].dec)} ${esc(th[k].unit)}</b></div>`).join('');
    }
    $('liveline').lastChild.textContent = (api.isMock() ? 'Simulasi real-time' : 'Real-time') + ' · diperbarui ' + new Date(S.latest.ts).toLocaleTimeString('id-ID', { hour12: false }).replace(/\./g, ':');
  }

  /* ---------- 3. kontrol pakan ---------- */
  function renderFeedCtl() {
    const fs = S.feedState, auto = fs.mode === 'auto', rem = S.overview.feeder.remaining_grams;
    renderIf('feedctl', [fs.mode, fs.max_manual_grams, ui.feeding, ui.msg, ui.msgKind, rem], $('feedctl'), () =>
      `<div class="head"><h2>Mode pemberian pakan</h2></div>` +
      `<div class="seg teal" role="radiogroup" aria-label="Mode pemberian pakan" id="fmode"><button type="button" role="radio" data-m="auto" data-fk="fm-auto" aria-checked="${auto}">Otomatis (ML)</button><button type="button" role="radio" data-m="manual" data-fk="fm-manual" aria-checked="${!auto}">Manual</button></div>` +
      `<p class="modehint">${auto ? 'Pakan diberikan otomatis sesuai prediksi machine learning. Pemberian manual dikunci.' : 'Jadwal ML ditahan. Anda memberi pakan sendiri dengan tombol di bawah.'}</p>` +
      `<fieldset ${auto || ui.feeding ? 'disabled' : ''}><label for="grams">Takaran pakan</label>` +
      `<div class="inwrap" style="margin-top:6px"><input id="grams" data-fk="grams" type="number" inputmode="numeric" min="1" max="${fs.max_manual_grams}" step="1" value="${ui.grams}"><span>gram</span></div>` +
      `<div class="presets" role="group" aria-label="Takaran cepat">${fs.presets.map((g) => `<button type="button" data-g="${g}" data-fk="pre-${g}" aria-pressed="${g === ui.grams}">${g} g</button>`).join('')}</div>` +
      `<button type="button" class="btn teal feedbtn ${ui.feeding ? 'busy' : ''}" id="feedbtn" data-fk="feedbtn">${ICON.feed}${ui.feeding ? 'Memberi pakan…' : 'Beri Pakan Sekarang'}</button></fieldset>` +
      `<div class="fb-msg ${ui.msgKind}" role="status">${esc(ui.msg)}</div>`,
      bindFeedCtl);
  }
  function bindFeedCtl() {
    $('fmode').querySelectorAll('button').forEach((b) => { b.onclick = async () => {
      if (b.dataset.m === S.feedState.mode) return;
      ui.msg = ''; ui.msgKind = '';
      try { await api.setFeedMode(b.dataset.m); AF.toast(b.dataset.m === 'auto' ? 'Mode Otomatis (ML) aktif' : 'Mode Manual aktif', 'ok'); } catch (e) { AF.toast(e.message, 'err'); }
      renderAll();
    }; });
    const input = $('grams');
    input.oninput = () => { ui.grams = Math.round(+input.value) || 0; $('feedctl').querySelectorAll('.presets button').forEach((p) => p.setAttribute('aria-pressed', +p.dataset.g === ui.grams)); };
    $('feedctl').querySelectorAll('.presets button').forEach((p) => { p.onclick = () => { ui.grams = +p.dataset.g; input.value = ui.grams; input.oninput(); }; });
    input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('feedbtn').click(); } };
    $('feedbtn').onclick = async () => {
      const max = S.feedState.max_manual_grams, g = Math.round(+input.value);
      if (!(g >= 1 && g <= max)) { ui.msg = `Masukkan takaran 1 sampai ${max} gram.`; ui.msgKind = 'err'; renderFeedCtl(); $('grams') && $('grams').focus(); return; }
      ui.grams = g; ui.feeding = true; ui.msg = ''; ui.msgKind = ''; renderFeedCtl();
      try {
        await api.feedNow(g);
        ui.msg = `✓ ${g} gram pakan berhasil diberikan.`; ui.msgKind = 'ok'; AF.toast(`${g} gram pakan diberikan`, 'ok');
      } catch (e) { ui.msg = e.message; ui.msgKind = 'err'; AF.toast(e.message, 'err'); }
      ui.feeding = false; renderAll();
    };
  }

  function renderLogs() {
    const d = S.feedLogs.data;
    $('logcount').textContent = d.length ? `${d.length} terbaru dari ${S.feedLogs.total}` : '';
    const SRC = { ml: '<span class="pill">Prediksi ML</span>', manual: '<span class="pill off">Manual</span>' };
    const STS = { success: pillHtml('ok', 'Berhasil'), failed: pillHtml('crit', 'Gagal'), pending: pillHtml('warn', 'Menunggu') };
    renderIf('logs', d.map((l) => l.id + l.status), $('logtable'), () =>
      '<thead><tr><th>Waktu</th><th>Takaran</th><th>Sumber</th><th>Status</th><th class="hide-s">Catatan</th></tr></thead><tbody>' +
      (d.map((l) => `<tr><td class="tnum">${AF.dt(l.ts)}</td><td class="tnum"><b>${num(l.grams)}</b> g</td><td>${SRC[l.source] || esc(l.source)}</td><td>${STS[l.status] || esc(l.status)}</td><td class="hide-s muted">${esc(l.note || '')}</td></tr>`).join('') ||
        '<tr><td colspan="5" style="text-align:center;color:var(--ink2)">Belum ada riwayat pemberian pakan</td></tr>') + '</tbody>');
  }

  /* ---------- 4. pengendalian kualitas air ---------- */
  function renderWater() {
    const w = S.water, auto = w.mode === 'auto', th = S.latest.thresholds, r = S.latest.readings, ar = w.auto_rules;
    $('wmode').querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', b.dataset.m === w.mode));
    $('wmHint').textContent = auto ? 'Aerator dan pompa menyala sendiri berdasarkan sensor.' : 'Anda mengendalikan aerator dan pompa secara manual.';

    const dev = (key, icon) => {
      const d = w.devices[key], on = d.state === 'on';
      return `<article class="card dev ${on ? 'on' : ''}"><div class="dev-top"><div class="dev-ico">${icon}</div><div><div class="dev-name">${esc(d.label)}</div><span class="state"><i></i>${on ? 'ON' : 'OFF'}</span></div></div>` +
        `<div class="small muted">${on ? 'Menyala' : 'Mati'} sejak ${hm(d.since)} · aktif hari ini ${Math.round(d.runtime_today_min)} menit</div>` +
        `<div class="dev-foot"><span class="small muted">${auto ? esc(d.rule) : 'Kontrol manual'}</span>` +
        `<button type="button" class="switch" role="switch" data-dev="${key}" data-fk="sw-${key}" aria-checked="${on}" aria-label="${esc(d.label)}" ${auto ? 'disabled title="Ganti ke Mode Manual untuk mengubah"' : ''}></button></div></article>`;
    };
    renderIf('devs', [w.mode, w.devices.aerator.state, w.devices.pump.state, Math.round(w.devices.aerator.runtime_today_min), Math.round(w.devices.pump.runtime_today_min)], $('devs'), () => dev('aerator', ICON.fan) + dev('pump', ICON.pump), () => {
      $('devs').querySelectorAll('.switch').forEach((b) => { b.onclick = async () => {
        const on = b.getAttribute('aria-checked') !== 'true';
        try { await api.setDevice(b.dataset.dev, on); AF.toast(`${w.devices[b.dataset.dev].label} ${on ? 'dinyalakan' : 'dimatikan'}`, 'ok'); } catch (e) { AF.toast(e.message, 'err'); }
        renderAll();
      }; });
    });

    const al = [];
    if (!auto) {
      if (r.do.status !== 'ok' && w.devices.aerator.state === 'off') al.push(`Oksigen terlarut ${AF.fmt(th, 'do', r.do.value)} mg/L. Pertimbangkan menyalakan aerator.`);
      if (r.turb.status !== 'ok' && w.devices.pump.state === 'off') al.push(`Kekeruhan ${AF.fmt(th, 'turb', r.turb.value)} NTU. Pertimbangkan menyalakan pompa air.`);
    }
    $('walert').hidden = !al.length; $('walert').textContent = al.join(' ');

    renderIf('rules', [ar, auto, r.do.value, r.turb.value], $('rules'), () =>
      `<div><b>Aerator</b>Menyala saat DO &lt; ${num(ar.aerator_on_below_do, 1)} mg/L, mati kembali saat ≥ ${num(ar.aerator_off_above_do, 1)} mg/L. Sekarang ${AF.fmt(th, 'do', r.do.value)} mg/L.</div>` +
      `<div><b>Pompa air</b>Menyala saat kekeruhan &gt; ${num(ar.pump_on_above_turb)} NTU, mati kembali saat ≤ ${num(ar.pump_off_below_turb)} NTU. Sekarang ${AF.fmt(th, 'turb', r.turb.value)} NTU.</div>` +
      `<div><b>Mode Manual</b>Aturan otomatis dimatikan. Dashboard hanya memberi peringatan bila kondisi air memburuk.</div>`);
  }

  /* ---------- header, status koneksi ---------- */
  function renderConn(state) {
    const c = $('conn');
    if (state === 'off') { c.className = 'afh-live off'; c.lastChild.textContent = 'Terputus, mencoba lagi'; return; }
    c.className = 'afh-live' + (api.isMock() ? ' demo' : '');
    c.lastChild.textContent = api.isMock() ? 'Mode contoh' : 'Live · ' + new Date(S.latest.ts).toLocaleTimeString('id-ID', { hour12: false }).replace(/\./g, ':');
  }

  function renderAll() {
    $('pondName').textContent = S.overview.pond;
    $('updated').textContent = 'Diperbarui ' + new Date(S.latest.ts).toLocaleTimeString('id-ID', { hour12: false }).replace(/\./g, ':');
    renderHero(); renderTank(); renderML(); renderPcards(); renderFeedCtl(); renderLogs(); renderWater(); renderConn(); drawChart();
  }

  /* ---------- start ---------- */
  function bindStatic() {
    const burger = document.querySelector('.afh-burger'), nav = $('afh-nav');
    burger.onclick = () => { const o = nav.classList.toggle('is-open'); burger.setAttribute('aria-expanded', o); burger.setAttribute('aria-label', o ? 'Tutup menu' : 'Buka menu'); };
    nav.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => { nav.classList.remove('is-open'); burger.setAttribute('aria-expanded', 'false'); }));
    $('ranges').querySelectorAll('button').forEach((b) => { b.onclick = () => { ui.range = b.dataset.r; drawChart(); }; });
    $('wmode').querySelectorAll('button').forEach((b) => { b.onclick = async () => {
      if (b.dataset.m === S.water.mode) return;
      try { await api.setWaterMode(b.dataset.m); AF.toast(b.dataset.m === 'auto' ? 'Pengendalian otomatis aktif' : 'Pengendalian manual aktif', 'ok'); } catch (e) { AF.toast(e.message, 'err'); }
      renderAll();
    }; });
    $('scen').querySelectorAll('button').forEach((b) => { b.onclick = () => {
      api.setScenario(b.dataset.s);
      $('scen').querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', x === b));
      renderAll();
    }; });
    // menu aktif mengikuti bagian yang sedang dilihat
    if ('IntersectionObserver' in window) {
      const links = [...nav.querySelectorAll('.afh-link')], io = new IntersectionObserver((es) => {
        es.forEach((e) => { if (e.isIntersecting) links.forEach((l) => l.toggleAttribute('aria-current', l.getAttribute('href') === '#' + e.target.id)); });
      }, { rootMargin: '-35% 0px -60% 0px' });
      document.querySelectorAll('main section[id]').forEach((s) => io.observe(s));
    }
  }

  async function start() {
    const sr = document.createElement('div'); sr.id = 'srStatus'; sr.className = 'sr'; sr.setAttribute('role', 'status'); document.body.appendChild(sr);
    bindStatic(); buildPcards();
    try { await api.init(); }
    catch (e) {
      $('hero').innerHTML = `<div class="lbl">Kondisi air saat ini</div><div class="empty">Gagal memuat data: ${esc(e.message)}</div><button class="btn" type="button" onclick="location.reload()">Coba lagi</button>`;
      renderConn('off'); return;
    }
    $('demobar').hidden = !api.isMock();
    renderAll();
    setInterval(async () => {
      if (document.hidden) return;
      try { await api.poll(); renderAll(); } catch (e) { renderConn('off'); }
    }, AF.cfg.POLL_MS);
  }
  start();
})();
