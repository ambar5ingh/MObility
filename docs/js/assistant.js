// "Ask AI" panel. Sends the question plus a text summary of the dashboard's own data to a small
// Cloudflare Worker (worker/ in this repo) that runs a free Workers AI model.
// The panel stays hidden until an address is set: <meta name="ai-endpoint" content="https://…workers.dev">
// in index.html, or ?ai=https://… in the page address for testing.

let C, endpoint = '', history = [], busy = false;

export function initAssistant(ctx) {
  C = ctx;
  const q = new URLSearchParams(location.search).get('ai');
  endpoint = (q || document.querySelector('meta[name="ai-endpoint"]')?.content || '').trim().replace(/\/+$/, '');
  if (!/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)/.test(endpoint)) return;
  const btn = document.getElementById('btn-ai'), panel = document.getElementById('ai-panel');
  // show the button only once the Worker answers as the assistant (not, say, a static copy of the site)
  fetch(endpoint + '/', { headers: { Accept: 'application/json' } }).then((r) => r.json()).then((j) => { if (j && j.service === 'mobility-ai') btn.hidden = false; }).catch(() => {});
  btn.onclick = () => toggle(!panel.classList.contains('open'));
  panel.querySelector('.ai-close').onclick = () => toggle(false);
  panel.querySelector('form').onsubmit = (e) => { e.preventDefault(); ask(); };
  panel.querySelector('textarea').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(); } };
  panel.querySelectorAll('.ai-chips button').forEach((b) => (b.onclick = () => { panel.querySelector('textarea').value = b.textContent; ask(); }));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && panel.classList.contains('open')) toggle(false); });
}

function toggle(on) {
  const panel = document.getElementById('ai-panel');
  panel.classList.toggle('open', on);
  panel.setAttribute('aria-hidden', on ? 'false' : 'true');
  document.getElementById('btn-ai').classList.toggle('on', on);
  if (on) setTimeout(() => panel.querySelector('textarea').focus(), 50);
}

function add(role, text, cls = '') {
  const log = document.querySelector('#ai-panel .ai-log');
  const d = document.createElement('div');
  d.className = `ai-msg ${role} ${cls}`;
  d.textContent = text;
  log.appendChild(d);
  log.scrollTop = log.scrollHeight;
  return d;
}

async function ask() {
  const ta = document.querySelector('#ai-panel textarea');
  const question = ta.value.trim();
  if (!question || busy) return;
  busy = true; ta.value = '';
  document.querySelector('#ai-panel .ai-chips').hidden = true;
  add('user', question);
  const wait = add('assistant', 'Thinking…', 'wait');
  try {
    const r = await fetch(endpoint + '/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, history: history.slice(-6), context: buildContext() }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.answer) throw new Error(j.error || `The assistant is not reachable (${r.status}).`);
    wait.textContent = j.answer; wait.classList.remove('wait');
    history.push({ role: 'user', content: question }, { role: 'assistant', content: j.answer });
  } catch (e) {
    wait.textContent = e.message && !/fetch/i.test(e.message) ? e.message : 'The assistant is not reachable right now. Please try again later.';
    wait.classList.remove('wait'); wait.classList.add('err');
  }
  busy = false;
}

// ------------------------------------------------------------------ what the model is told
const n0 = (v) => (v == null || !isFinite(v) ? '–' : Math.round(v).toLocaleString('en-IN'));
const p1 = (v) => (v == null || !isFinite(v) ? '–' : (v * 100).toFixed(1) + '%');
const txt = (id, max) => (document.getElementById(id)?.innerText || '').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);

export function buildContext() {
  const { D, M, P, S, X, stateProps } = C, V = D.vahan, L = M.LAST, segs = M.ALL_SEGS;
  const out = [];
  const partial = M.PARTIAL ? ` ${L} covers 1 Jan to ${M.PARTIAL.asof} only (year to date).` : '';
  out.push(`ABOUT: Mobility India dashboard. Latest data year ${L}.${partial} Segments: 2W two-wheelers, 3W three-wheelers, 4W cars/passenger vehicles (LMV+LPV), bus (MPV+HPV), goods trucks (LGV+MGV+HGV). EV share = electric registrations / all registrations. Pages: Map, Compare, Charging gaps, Cost calculator, Policies, Scenarios, What works, Method, Sources.`);
  out.push(`CURRENT VIEW: layer ${S.layer}, year ${S.year}, segment ${S.seg}, geography ${S.geo}${S.focus ? ', selected ' + JSON.stringify(S.focus) : ''}, scenario "${M.SCENARIOS[P.scenario]?.name}".`);

  // national series
  out.push('INDIA, NEW REGISTRATIONS BY YEAR, per segment: "electric X of Y" means X electric vehicles (e.g. e-buses for bus) out of Y vehicles of all fuels registered:');
  for (const y of V.years) {
    const parts = segs.map((g) => { const r = M.reg(V, null, y, g); return r.tot ? `${g} electric ${n0(r.ev)} of ${n0(r.tot)} (${p1(r.ev / r.tot)})` : null; }).filter(Boolean);
    const a = M.reg(V, null, y, 'all');
    out.push(`${y}${y === L && M.PARTIAL ? ' (to date)' : ''}: all segments electric ${n0(a.ev)} of ${n0(a.tot)} (${p1(a.tot ? a.ev / a.tot : null)}); ${parts.join('; ')}`);
  }
  // national model outputs
  const natFleet = M.stock(V, P, null, L, 'all'), co2 = M.avoided(V, P, null, L, 'all');
  out.push(`INDIA MODEL ESTIMATES ${L}: EVs on the road ${n0(natFleet)}; CO2 avoided ${(co2 / 1e6).toFixed(2)} million tonnes; tailpipe PM2.5 avoided ${n0(M.pollutant(V, P, null, L, 'all', 'pm'))} t; NOx avoided ${n0(M.pollutant(V, P, null, L, 'all', 'nox'))} t.`);
  out.push(`SCENARIO 2030 (projection, "${M.SCENARIOS[P.scenario].name}": ${M.SCENARIOS[P.scenario].desc}): EV share of new registrations 2030 ${segs.map((g) => `${g} ${p1(M.share(V, P, null, 2030, g))}`).join(', ')}, all ${p1(M.share(V, P, null, 2030, 'all'))}; EVs on the road 2030 ${n0(M.stock(V, P, null, 2030, 'all'))}; CO2 avoided 2030 ${(M.avoided(V, P, null, 2030, 'all') / 1e6).toFixed(2)} Mt. Other scenarios: ${Object.values(M.SCENARIOS).map((s) => `${s.name} (${s.desc})`).join(' | ')}`);

  // charging
  const st = Object.values(stateProps).reduce((a, p) => [a[0] + p.ev[0], a[1] + p.ev[1], a[2] + p.ev[2]], [0, 0, 0]);
  out.push(`PUBLIC CHARGING (BEE list): ${n0(st[0])} stations, ${n0(st[1])} connectors, ${n0(st[2])} fast DC ≥50 kW stations.`);
  const g = D.gaps;
  if (g) out.push(`CHARGING GAPS ON NATIONAL HIGHWAYS: ${n0(g.corridor_km)} km of corridor; ${g.within25_pct}% within 25 km of a fast charger, ${g.within50_pct}% within 50 km; ${g.n_stretches} long uncovered stretches. Longest: ${(g.stretches || []).slice(0, 12).map((s) => `${s.km} km in ${s.district}, ${s.state} (near ${s.near})`).join('; ')}.`);

  // states
  out.push(`STATES ${L} (EVs registered; EV share all; 2W/3W/car/bus/goods EV share; EVs on road; CO2 avoided t; stations; fast DC; highway km within 25 km of fast charger; 2030 scenario share; EV policy):`);
  for (const s of Object.keys(stateProps).sort()) {
    let m; try { m = X.stateMetrics(s); } catch { continue; }
    const pol = X.POLICY[s];
    const sb = M.share(V, P, s, L, 'bus'), sg = M.share(V, P, s, L, 'goods');
    out.push(`${s}: ${n0(m.ev)}; ${p1(m.share)}; ${p1(m.s2w)}/${p1(m.s3w)}/${p1(m.s4w)}/${p1(sb)}/${p1(sg)}; ${n0(m.fleet)}; ${n0(m.co2)}; ${n0(m.st)}; ${n0(m.fast)}; ${p1(m.cov)}; ${p1(m.s30)}; ${pol ? `${pol.name} (${pol.date})` : 'none listed'}`);
  }
  // ready-made rankings (small models are poor at sorting long tables)
  const ms = Object.keys(stateProps).map((s) => { try { return [s, X.stateMetrics(s)]; } catch { return null; } }).filter(Boolean);
  const rank = (label, f, fmt, k = 6) => { const r = ms.filter(([, m]) => f(m) != null && isFinite(f(m))).sort((a, b) => f(b[1]) - f(a[1])); out.push(`RANKING ${label} ${L}: highest ${r.slice(0, k).map(([s, m]) => `${s} ${fmt(f(m))}`).join(', ')}; lowest ${r.slice(-3).reverse().map(([s, m]) => `${s} ${fmt(f(m))}`).join(', ')}.`); };
  rank('EV share of new registrations (all segments)', (m) => m.share, p1);
  rank('EVs registered', (m) => m.ev, n0);
  rank('2W EV share', (m) => m.s2w, p1); rank('3W EV share', (m) => m.s3w, p1); rank('car EV share', (m) => m.s4w, p1);
  rank('public charging stations', (m) => m.st, n0); rank('fast DC stations', (m) => m.fast, n0);
  rank('EVs on the road', (m) => m.fleet, n0); rank('2030 scenario EV share', (m) => m.s30, p1);
  // state growth history, EV share all segments
  out.push('STATE EV SHARE BY YEAR (all segments, ' + V.years.slice(-6).join(', ') + '):');
  for (const s of Object.keys(stateProps).sort()) out.push(`${s}: ${V.years.slice(-6).map((y) => { const r = M.reg(V, s, y, 'all'); return r.tot ? p1(r.ev / r.tot) : '–'; }).join(', ')}`);

  // policies and cost calculator assumptions
  out.push('STATE POLICY PURCHASE INCENTIVES (kwh = Rs per kWh with cap, pct = % of price with cap, flat = Rs; rt/reg = % road tax / registration fee waived): ' + Object.entries(X.POLICY).map(([s, p]) => `${s}: ${JSON.stringify(p.inc)}${p.rt ? ' rt ' + p.rt : ''}${p.reg ? ' reg ' + p.reg : ''}`).join('; '));
  out.push('COST CALCULATOR DEFAULTS (prices Rs, eff km per l or kg, kwhkm kWh per km, kmday km per day, mIce/mEv upkeep Rs per km): ' + Object.entries(X.TCO_SEG).map(([k, v]) => `${k} ${JSON.stringify(v)}`).join('; ') + `. Fuel prices ${X.FUEL_DATE}: ` + Object.entries(X.FUEL).map(([s, f]) => `${f[2]} petrol ${f[0]} diesel ${f[1]}`).join('; ') + '.');

  // the written pages
  out.push('METHOD PAGE:\n' + txt('method-body', 14000));
  out.push('WHAT WORKS PAGE:\n' + txt('works-body', 6000));
  out.push('SOURCES PAGE:\n' + txt('sources-body', 7000));
  return out.join('\n');
}
