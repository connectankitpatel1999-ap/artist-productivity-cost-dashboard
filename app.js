// Artist productivity & cost efficiency dashboard. Reads window.DEMO_DATA from data/data.js.
// Synthetic Demo Data — recreated for portfolio demonstration.
{
  const D = window.DEMO_DATA;
  const M = D.meta;
  const TARGET = M.target_per_min;
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const usd = (n, d = 0) => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const num = (n, d = 0) => Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const key = (b) => 'cost_' + b.toLowerCase().replace('/', '_').replace('-', '_');
  const monthName = (m) => new Date(+m.slice(0, 4), +m.slice(5) - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' });

  const artist = Object.fromEntries(D.artists.map(([id, name, pod, tenure]) => [id, { id, name, pod, tenure }]));
  const project = Object.fromEntries(D.projects.map(([id, title, format]) => [id, { id, title, format }]));
  const facts = D.facts.map((r) => Object.fromEntries(D.fact_cols.map((c, i) => [c, r[i]])));
  const runtime = D.runtime.map(([month, pid, tracker, final]) => ({ month, pid, tracker, final }));

  const state = { month: M.months[M.months.length - 1], pod: '', q: '',
    a: { sort: 'cpm', dir: -1, page: 0 }, p: { sort: 'net', dir: -1, page: 0 } };
  const PAGE = 12;

  // ---------- theme ----------
  $('theme').addEventListener('click', () => {
    const r = document.documentElement;
    const dark = r.dataset.theme ? r.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    r.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('theme', r.dataset.theme); } catch (e) {}
  });

  // ---------- filters ----------
  $('fMonth').innerHTML = M.months.map((m) => `<option value="${esc(m)}">${esc(monthName(m))}</option>`).join('');
  $('fPod').innerHTML = '<option value="">All pods</option>' + M.pods.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join('');
  $('fMonth').value = state.month;

  const scope = () => facts.filter((f) => f.month === state.month && (!state.pod || artist[f.artist_id].pod === state.pod));
  const net = (f) => f.gross_cost_usd - f.refund_usd;
  const quantile = (arr, q) => {
    if (!arr.length) return 0;
    const s = [...arr].sort((a, b) => a - b), i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i);
    return s[lo] + (s[hi] - s[lo]) * (i - lo);
  };

  function byArtist(list) {
    const m = {};
    for (const f of list) {
      const a = (m[f.artist_id] ||= { id: f.artist_id, name: artist[f.artist_id].name, pod: artist[f.artist_id].pod, projects: new Set(), minutes: 0, net: 0, gross: 0, refund: 0, gens: 0 });
      a.projects.add(f.project_id); a.minutes += f.output_min; a.net += net(f); a.gross += f.gross_cost_usd; a.refund += f.refund_usd; a.gens += f.video_generations;
    }
    return Object.values(m).map((a) => ({ ...a, projects: a.projects.size, cpm: a.net / a.minutes, gpm: a.gens / a.minutes, refund: (100 * a.refund) / a.gross }));
  }
  function byProject(list) {
    const m = {};
    for (const f of list) {
      const p = (m[f.project_id] ||= { id: f.project_id, title: project[f.project_id].title, format: project[f.project_id].format, artists: new Set(), minutes: 0, net: 0, gross: 0, vid: 0 });
      p.artists.add(f.artist_id); p.minutes += f.output_min; p.net += net(f); p.gross += f.gross_cost_usd; p.vid += f.cost_video;
    }
    return Object.values(m).map((p) => ({ ...p, artists: p.artists.size, cpm: p.net / p.minutes, video: (100 * p.vid) / p.gross }));
  }

  // ---------- KPIs + headline ----------
  function renderKpis(list, arts) {
    const mins = list.reduce((a, f) => a + f.output_min, 0);
    const n = list.reduce((a, f) => a + net(f), 0);
    const gross = list.reduce((a, f) => a + f.gross_cost_usd, 0);
    const refund = list.reduce((a, f) => a + f.refund_usd, 0);
    const gens = list.reduce((a, f) => a + f.video_generations, 0);
    const cpm = mins ? n / mins : 0;
    const p10 = quantile(arts.map((a) => a.cpm), 0.1), p90 = quantile(arts.map((a) => a.cpm), 0.9);
    const k = [
      ['Output minutes', num(mins), `${arts.length} artists · ${new Set(list.map((f) => f.project_id)).size} projects`, ''],
      ['Net cost per output minute', usd(cpm, 2), `target ${usd(TARGET)} · ${cpm > TARGET ? '+' : ''}${num((100 * (cpm - TARGET)) / TARGET, 1)}%`, cpm > TARGET ? 'bad' : 'good'],
      ['Artist spread (P10–P90)', `${usd(p10)}–${usd(p90)}`, `${num(p90 / Math.max(1, p10), 1)}× gap per minute`, ''],
      ['Video gens per output min', num(gens / Math.max(1, mins), 1), `${num(gens)} video generations`, ''],
      ['Refund rate', `${num((100 * refund) / Math.max(1, gross), 1)}%`, `${usd(refund)} credited back`, ''],
    ];
    $('kpis').innerHTML = k.map(([l, v, s, c]) => `<div class="kpi"><span>${l}</span><b class="${c}">${v}</b><small>${esc(s)}</small></div>`).join('');
    const over = arts.filter((a) => a.cpm > TARGET).length;
    $('headline').textContent = `${monthName(state.month)}: ${usd(cpm, 2)} per output minute, ${cpm > TARGET ? 'over' : 'under'} the ${usd(TARGET)} target, but ${over} of ${arts.length} artists are above it`;
    $('subline').textContent = `${state.pod || 'All pods'} · artist cost per minute runs from ${usd(p10)} (P10) to ${usd(p90)} (P90), so the average hides who drives cost.`;
  }

  // ---------- cost split ----------
  function renderSplit(list) {
    const vals = M.buckets.map((b) => [b, list.reduce((a, f) => a + f[key(b)], 0)]);
    const tot = vals.reduce((a, [, v]) => a + v, 0) || 1;
    const max = Math.max(...vals.map(([, v]) => v)) || 1;
    $('split').innerHTML = vals.map(([b, v]) => `<div class="bar"><span>${esc(b)}</span><div class="track"><div class="fill" style="width:${(100 * v) / max}%"></div></div><span class="val">${num((100 * v) / tot, 1)}%</span><span class="sub">${usd(v)}</span></div>`).join('');
  }

  // ---------- scatter ----------
  let points = [];
  function drawScatter() {
    const svg = $('sc');
    const W = svg.clientWidth || 500, H = svg.clientHeight || 300;
    const L = 46, R = 12, T = 12, B = 34;
    if (!points.length) { svg.innerHTML = ''; return; }
    const xmax = Math.max(...points.map((p) => p.minutes)) * 1.05;
    const ymax = Math.max(TARGET * 1.3, ...points.map((p) => p.cpm)) * 1.05;
    const x = (v) => L + (v / xmax) * (W - L - R);
    const y = (v) => H - B - (v / ymax) * (H - T - B);
    const yt = [0, 50, 100, 150, 200].filter((v) => v <= ymax);
    const xt = [0, 10, 20, 30, 40, 50, 60].filter((v) => v <= xmax);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `
      ${yt.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="12" fill="var(--muted)">$${v}</text>`).join('')}
      ${xt.map((v) => `<text x="${x(v)}" y="${H - B + 18}" text-anchor="middle" font-size="12" fill="var(--muted)">${v}</text>`).join('')}
      <text x="${(L + W - R) / 2}" y="${H - 4}" text-anchor="middle" font-size="12" fill="var(--muted)">Output minutes</text>
      <line x1="${L}" x2="${W - R}" y1="${y(TARGET)}" y2="${y(TARGET)}" stroke="var(--ink)" stroke-dasharray="5 4"/>
      <text x="${W - R}" y="${y(TARGET) - 6}" text-anchor="end" font-size="12" fill="var(--ink)">target $${TARGET}</text>
      ${points.map((p, i) => `<circle data-i="${i}" cx="${x(p.minutes)}" cy="${y(p.cpm)}" r="5" fill="${p.cpm > TARGET ? 'var(--red)' : 'var(--accent)'}" fill-opacity=".75" tabindex="0"/>`).join('')}`;
  }
  const ro = new ResizeObserver(drawScatter);
  ro.observe($('sc'));
  function tip(ev) {
    const c = ev.target.closest('circle');
    const t = $('tip');
    if (!c) { t.style.display = 'none'; return; }
    const p = points[+c.dataset.i];
    const box = $('chart').getBoundingClientRect(), cb = c.getBoundingClientRect();
    t.textContent = `${p.name} · ${p.pod} · ${num(p.minutes, 1)} min · ${usd(p.cpm)}/min`;
    t.style.left = `${cb.left - box.left + cb.width / 2}px`;
    t.style.top = `${cb.top - box.top}px`;
    t.style.display = 'block';
  }
  $('sc').addEventListener('pointerover', tip);
  $('sc').addEventListener('focusin', tip);
  $('sc').addEventListener('pointerleave', () => { $('tip').style.display = 'none'; });

  // ---------- tables ----------
  function sortRows(rows, st) {
    return [...rows].sort((a, b) => {
      const x = a[st.sort], y = b[st.sort];
      return (typeof x === 'string' ? x.localeCompare(y) : x - y) * st.dir;
    });
  }
  function page(rows, st, info, prev, next) {
    const pages = Math.max(1, Math.ceil(rows.length / PAGE));
    st.page = Math.min(st.page, pages - 1);
    $(info).textContent = `${rows.length} rows · page ${st.page + 1} of ${pages}`;
    $(prev).disabled = st.page === 0;
    $(next).disabled = st.page >= pages - 1;
    return rows.slice(st.page * PAGE, st.page * PAGE + PAGE);
  }
  function marks(tbl, st) {
    document.querySelectorAll(`#${tbl} th button`).forEach((b) => {
      b.textContent = b.textContent.replace(/ [▲▼]$/, '') + (b.dataset.k === st.sort ? (st.dir > 0 ? ' ▲' : ' ▼') : '');
    });
  }
  let artistRows = [], projectRows = [];
  function renderArtists() {
    const q = state.q.toLowerCase();
    const rows = sortRows(artistRows.filter((a) => !q || a.name.toLowerCase().includes(q) || a.pod.toLowerCase().includes(q)), state.a);
    $('tblA').tBodies[0].innerHTML = page(rows, state.a, 'pinfoA', 'prevA', 'nextA').map((a) => `<tr>
      <td>${esc(a.name)}</td><td>${esc(a.pod)}</td><td class="num">${a.projects}</td><td class="num">${num(a.minutes, 1)}</td>
      <td class="num">${usd(a.net)}</td><td class="num ${a.cpm > TARGET ? 'over' : ''}">${usd(a.cpm)}</td>
      <td class="num">${num(a.gpm, 1)}</td><td class="num">${num(a.refund, 1)}%</td></tr>`).join('') || '<tr><td colspan="8" class="muted">No artists match.</td></tr>';
    marks('tblA', state.a);
  }
  function renderProjects() {
    const rows = sortRows(projectRows, state.p);
    $('tblP').tBodies[0].innerHTML = page(rows, state.p, 'pinfoP', 'prevP', 'nextP').map((p) => `<tr>
      <td>${esc(p.title)} <span class="muted small">${esc(p.id)}</span></td><td>${esc(p.format)}</td><td class="num">${p.artists}</td>
      <td class="num">${num(p.minutes, 1)}</td><td class="num">${usd(p.net)}</td><td class="num ${p.cpm > TARGET ? 'over' : ''}">${usd(p.cpm)}</td>
      <td>${num(p.video)}%<span class="minibar"><b style="width:${p.video}%"></b></span></td></tr>`).join('');
    marks('tblP', state.p);
  }

  // ---------- runtime reconciliation (month only: it is a project-level check) ----------
  function renderRuntime() {
    const rows = runtime.filter((r) => r.month === state.month).map((r) => {
      const diff = r.final === null ? null : (100 * (r.final - r.tracker)) / r.tracker;
      const status = r.final === null ? 'missing' : Math.abs(diff) <= 5 ? 'matched' : 'mismatch';
      return { ...r, diff, status, title: project[r.pid].title };
    });
    const c = (s) => rows.filter((r) => r.status === s).length;
    $('rscore').innerHTML = `<span><b style="color:var(--green)">${c('matched')}</b>matched</span><span><b style="color:var(--red)">${c('mismatch')}</b>mismatch &gt;5%</span><span><b style="color:var(--amber)">${c('missing')}</b>no final runtime</span>`;
    const issues = rows.filter((r) => r.status !== 'matched').sort((a, b) => Math.abs(b.diff ?? 999) - Math.abs(a.diff ?? 999));
    $('tblR').tBodies[0].innerHTML = issues.map((r) => `<tr><td>${esc(r.month)}</td><td>${esc(r.title)} <span class="muted small">${esc(r.pid)}</span></td>
      <td class="num">${num(r.tracker, 2)}</td><td class="num">${r.final === null ? '—' : num(r.final, 2)}</td>
      <td class="num">${r.diff === null ? '—' : (r.diff > 0 ? '+' : '') + num(r.diff, 1) + '%'}</td>
      <td><span class="st ${r.status === 'mismatch' ? 'bad' : 'miss'}">${r.status === 'mismatch' ? 'Mismatch' : 'Missing final'}</span></td></tr>`).join('') || '<tr><td colspan="6" class="muted">Every project matches this month.</td></tr>';
    $('rnote').textContent = `${rows.length} projects checked for ${monthName(state.month)}; only the ones that need attention are listed. The pod filter does not apply here, because runtime is checked per project.`;
  }

  // ---------- wiring ----------
  function render() {
    const list = scope();
    artistRows = byArtist(list);
    projectRows = byProject(list);
    points = artistRows;
    renderKpis(list, artistRows); renderSplit(list); drawScatter(); renderArtists(); renderProjects(); renderRuntime();
  }
  $('fMonth').addEventListener('change', (e) => { state.month = e.target.value; state.a.page = state.p.page = 0; render(); });
  $('fPod').addEventListener('change', (e) => { state.pod = e.target.value; state.a.page = state.p.page = 0; render(); });
  $('reset').addEventListener('click', () => {
    Object.assign(state, { month: M.months[M.months.length - 1], pod: '', q: '' });
    $('fMonth').value = state.month; $('fPod').value = ''; $('q').value = ''; render();
  });
  $('q').addEventListener('input', (e) => { state.q = e.target.value; state.a.page = 0; renderArtists(); });
  $('prevA').addEventListener('click', () => { state.a.page--; renderArtists(); });
  $('nextA').addEventListener('click', () => { state.a.page++; renderArtists(); });
  $('prevP').addEventListener('click', () => { state.p.page--; renderProjects(); });
  $('nextP').addEventListener('click', () => { state.p.page++; renderProjects(); });
  const sorter = (tbl, st, fn) => document.querySelectorAll(`#${tbl} th button`).forEach((b) => b.addEventListener('click', () => {
    st.dir = st.sort === b.dataset.k ? -st.dir : (/name|pod|title|format/.test(b.dataset.k) ? 1 : -1);
    st.sort = b.dataset.k; fn();
  }));
  sorter('tblA', state.a, renderArtists);
  sorter('tblP', state.p, renderProjects);

  addEventListener('claude:export', (e) => {
    e.detail.setRows('#tblA', sortRows(artistRows, state.a).map((a) => ({ Artist: a.name, Pod: a.pod, Projects: a.projects, 'Output min': a.minutes.toFixed(1), 'Net spend': a.net.toFixed(2), '$ / min': a.cpm.toFixed(2), 'Video gens / min': a.gpm.toFixed(1), 'Refund %': a.refund.toFixed(1) })));
    e.detail.setRows('#tblP', sortRows(projectRows, state.p).map((p) => ({ Project: p.title, Format: p.format, Artists: p.artists, 'Output min': p.minutes.toFixed(1), 'Net spend': p.net.toFixed(2), '$ / min': p.cpm.toFixed(2), 'Video share': p.video.toFixed(0) + '%' })));
  });

  render();
}
