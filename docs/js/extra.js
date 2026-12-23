// Pages added in Dec 2026: compare states, charging gaps, EV cost calculator, policy tracker, state report card.
// Data in this file is cited inline; editable numbers in the calculator are labelled assumptions.

let C; // context from app.js: { D, M, P, S, stateProps, distProps, $, $$, fmt, big, pct, tonnes, esc, kpi, focusOn, goMap, lineChart }
export function initExtra(ctx) { C = ctx; }

// ------------------------------------------------------------------ state EV policies
// Dates: notification / effect month, from config/policies.yaml in niranjan6030/ev-policy-impact (verified Sep 2026).
// Incentives: CEEW Centre for Energy Finance, State EV Policy Matrix (table view). Incentive codes:
//   ['kwh', rate per kWh, cap]  ['pct', % of price, cap]  ['flat', amount]   null = none listed.
export const POLICY_SRC = {
  matrix: 'https://www.ceew.in/gfc/tools_and_dashboards/electric-mobility/state-policy-matrix',
  dates: 'https://github.com/niranjan6030/ev-policy-impact/blob/main/config/policies.yaml',
};
export const POLICY = {
  'Delhi': { date: '2020-08', name: 'Delhi Electric Vehicles Policy, 2020', url: 'https://transport.delhi.gov.in/sites/default/files/Transport/circulars-orders/delhi_electric_vehicles_policy_2020.pdf', inc: { '2w': ['kwh', 5000, 30000], '3w': ['flat', 30000], '4w': ['kwh', 10000, 150000] }, rt: 100, reg: 100 },
  'Gujarat': { date: '2021-07', name: 'Gujarat State Electric Vehicle Policy 2021', url: 'https://www.transportpolicy.net/wp-content/uploads/2021/06/Gujarat-State-EV-Policy-2021.pdf', inc: { '2w': ['kwh', 10000, null], '3w': ['kwh', 10000, null], '4w': ['kwh', 10000, null] } },
  'Maharashtra': { date: '2021-07', name: 'Maharashtra Electric Vehicle Policy, 2021', url: 'https://midc.maharashtra.gov.in/wp-content/uploads/2021/09/E-Vehicle-GR-_Eng_22_July-updated.pdf', inc: { '2w': ['kwh', 5000, 10000], '3w': ['kwh', 5000, 30000], '4w': ['kwh', 5000, 150000], bus: ['pct', 10, 2000000] }, rt: 100, reg: 100 },
  'Uttar Pradesh': { date: '2022-10', name: 'UP EV Manufacturing and Mobility Policy 2022', url: 'https://invest.up.gov.in/uttar-pradesh-electric-vehicle-manufacturing-policy-2022/', inc: { '2w': ['pct', 15, 5000], '3w': ['pct', 15, 12000], '4w': ['pct', 15, 100000], bus: ['pct', 15, 2000000] }, rt: 100, reg: 100 },
  'Karnataka': { date: '2017-09', name: 'Karnataka EV and Energy Storage Policy 2017', url: 'https://evyatra.beeindia.gov.in/wp-content/uploads/2022/11/Karnataka_EV_Policy_20170925.pdf', inc: {} },
  'Tamil Nadu': { date: '2019-09', name: 'Tamil Nadu EV Policy 2019 (revised Feb 2023)', url: 'https://tnswp.com/DIGIGOV/TN-pages/electric_vehicle_pol.jsp?pagedisp=static', inc: { '2w': ['kwh', 10000, 30000], '3w': ['kwh', 10000, 40000], '4w': ['kwh', 10000, 150000], bus: ['kwh', 20000, 1000000] }, rt: 100, reg: 100 },
  'Rajasthan': { date: '2022-09', name: 'Rajasthan Electric Vehicle Policy 2022', url: 'https://transport.rajasthan.gov.in/content/dam/transport/transport-dept/pdf/Pollution/REVP_2022.pdf', inc: { '2w': ['kwh', 2000, null], '3w': ['kwh', 2000, null], '4w': ['flat', 30000], bus: ['flat', 100000] }, range: 1 },
  'Kerala': { date: '2019-03', name: 'Kerala Electric Vehicle Policy 2019', url: 'https://evreporter.com/kerala-electric-vehicle-policy/', inc: { '3w': ['pct', 25, 30000] } },
  'Madhya Pradesh': { date: '2019-11', name: 'Madhya Pradesh EV Policy 2019', url: 'https://www.india.gov.in/madhya-pradesh-electric-vehicle-ev-policy-2019', inc: {} },
  'Telangana': { date: '2020-11', name: 'Telangana EV and Energy Storage Policy 2020-30', url: 'https://www.nsws.gov.in/s3fs/2021-08/Telangana%20EV%20policy.pdf', inc: {} },
  'Assam': { date: '2021-09', name: 'Electric Vehicle Policy of Assam, 2021', url: 'https://industriescom.assam.gov.in/portlet-innerpage/electric-vehicle-policy-of-assam-2021', inc: { '2w': ['kwh', 10000, null], '3w': ['kwh', 10000, null], '4w': ['kwh', 10000, null] }, rt: 100, reg: 100 },
  'Haryana': { date: '2022-07', name: 'Haryana Electric Vehicle Policy 2022', url: 'https://investharyana.in/content/pdfs/EV%20Policy%202022.pdf', inc: { '4w': ['pct', 15, null], bus: ['pct', 10, null] } },
  'Chandigarh': { date: '2022-09', name: 'Chandigarh Electric Vehicle Policy 2022', url: 'https://www.transportpolicy.net/wp-content/uploads/2019/09/Chandigarh-EV-policy-2022.pdf', inc: { '2w': ['kwh', 3000, 15000], '3w': ['kwh', 3000, 10000], '4w': ['kwh', 5000, 150000] }, range: 1 },
  'Jharkhand': { date: '2022-10', name: 'Jharkhand Electric Vehicle Policy, 2022', url: 'https://jharkhand.gov.in/PDepartment/ViewDocument?id=D014DO002SD00206022023112330748', inc: { '2w': ['kwh', 5000, 10000], '3w': ['kwh', 5000, 30000], '4w': ['kwh', 5000, 150000], bus: ['pct', 10, 2000000] }, rt: 100, reg: 100 },
  'Punjab': { date: '2023-02', name: 'Punjab Electric Vehicle Policy 2022', url: 'https://punjabtransport.org/Punjab%20Electric%20Vehicle%20Policy%20-%202022.pdf', inc: { '2w': ['kwh', 3000, 10000], '3w': ['kwh', 3000, 15000] }, rt: 100, reg: 100 },
  'Bihar': { date: '2023-12', name: 'Bihar Electric Vehicle Policy 2023', url: 'https://jmkresearch.com/wp-content/uploads/2023/12/Bihar-EV-Policy-2023.pdf', inc: {} },
  'Uttarakhand': { date: '2018-10', name: 'Uttarakhand EV Manufacturing, Usage Promotion and Infrastructure Policy 2018', url: 'https://evreporter.com/uttarakhand-ev-policy-summary/', inc: {} },
  'Odisha': { date: '2021-09', name: 'Odisha Electric Vehicle Policy, 2021 (amended 2023)', url: 'https://ct.odisha.gov.in/sites/default/files/2023-07/EV%20Policy%20-%202021(Amended%202023)_0.pdf', inc: { '2w': ['pct', 15, 5000], '3w': ['pct', 15, 12000], '4w': ['pct', 15, 100000], bus: ['pct', 10, 2000000] }, rt: 100, reg: 100 },
  'West Bengal': { date: '2021-06', name: 'West Bengal Electric Vehicle Policy 2021', url: 'https://wbpower.gov.in/wp-content/uploads/Electric%20Vehicle%20Policy%202021%20(Kolkata%20Gazette%20Notification).pdf', inc: {} },
  'Chhattisgarh': { date: '2022-04', name: 'Chhattisgarh State Electric Vehicle Policy 2022', url: 'https://cgtransport.gov.in/Notification/ChhattisgarhStateEVPolicy2022English.pdf', inc: { '2w': ['pct', 10, 150000], '3w': ['pct', 10, 150000], '4w': ['pct', 10, 150000], bus: ['pct', 10, 150000] }, reg: 100 },
  'Goa': { date: '2021-12', name: 'Goa Electric Mobility Promotion Policy 2021', url: 'https://www.goa.gov.in/wp-content/uploads/2021/12/Goa-Electric-Mobility-Promotion-Policy-2021.pdf', inc: { '2w': ['kwh', 2000, 30000], '3w': ['kwh', 2000, 60000], '4w': ['kwh', 2000, 300000] }, range: 1 },
  'Andhra Pradesh': { date: '2018-01', name: 'Andhra Pradesh Electric Mobility Policy 2018-23', url: 'https://www.transportpolicy.net/standard/india-state-level-ev-policies/', inc: {} },
  'Meghalaya': { date: '2021-04', name: 'Meghalaya Electric Vehicle Policy 2021', url: POLICY_SRC.matrix, inc: { '2w': ['kwh', 10000, null], '3w': ['kwh', 4000, null], '4w': ['kwh', 4000, null], bus: ['kwh', 4000, null] }, rt: 100, reg: 100 },
  'Ladakh': { date: '2022-08', name: 'Ladakh Electric Vehicle Policy 2022', url: POLICY_SRC.matrix, inc: { '2w': ['pct', 10, 15000], '3w': ['pct', 10, 30000], '4w': ['pct', 10, 250000], bus: ['pct', 25, 5000000] }, range: 1 },
  'Manipur': { date: '2022-08', name: 'Manipur Electric Vehicle Policy 2022', url: POLICY_SRC.matrix, inc: { '2w': ['pct', 30, null], '3w': ['pct', 30, null], '4w': ['pct', 20, null], bus: ['pct', 20, null] }, reg: 100 },
};
// central demand incentive still open in late 2026 (PM E-DRIVE): e-2W up to Rs 5,000 per vehicle; L5 e-3W support
// stopped in Dec 2025 (Business Standard, Aug 2026). Cars get none.
export const CENTRAL = { '2w': 5000, '3w': 0, '4w': 0, bus: 0 };
export function incentive(state, seg, price, kwh) {
  const c = POLICY[state]?.inc?.[seg];
  if (!c) return 0;
  let v = c[0] === 'kwh' ? c[1] * kwh : c[0] === 'pct' ? (c[1] / 100) * price : c[1];
  if (c[0] !== 'flat' && c[2]) v = Math.min(v, c[2]);
  return Math.min(v, 0.4 * price);
}
const incText = (c) => (!c ? '–' : c[0] === 'kwh' ? `₹${C.fmt(c[1])}/kWh${c[2] ? ', cap ₹' + C.fmt(c[2]) : ''}` : c[0] === 'pct' ? `${c[1]}%${c[2] ? ', cap ₹' + C.fmt(c[2]) : ''}` : `₹${C.fmt(c[1])}`);
export function policyYears(state, year) { const p = POLICY[state]; if (!p) return null; const [y, m] = p.date.split('-').map(Number); return year + 1 - (y + (m - 1) / 12); }

// ------------------------------------------------------------------ fuel prices
// Retail petrol / diesel, Rs per litre, 11 Dec 2026 (state capitals or the main city; Dynamite News / HDFC Sky daily tables).
export const FUEL_DATE = '11 Dec 2026';
export const FUEL = {
  'Delhi': [102.12, 95.20, 'Delhi'], 'Maharashtra': [111.21, 97.83, 'Mumbai'], 'West Bengal': [113.51, 99.82, 'Kolkata'], 'Tamil Nadu': [107.76, 99.55, 'Chennai'],
  'Karnataka': [111.68, 99.56, 'Bengaluru'], 'Telangana': [116.15, 104.23, 'Hyderabad'], 'Odisha': [108.97, 100.68, 'Bhubaneswar'], 'Rajasthan': [113.19, 98.25, 'Jaipur'],
  'Kerala': [115.49, 104.40, 'Thiruvananthapuram'], 'Haryana': [102.97, 95.64, 'Gurugram'], 'Chandigarh': [101.54, 89.47, 'Chandigarh'], 'Uttar Pradesh': [102.23, 95.71, 'Lucknow'], 'Bihar': [113.37, 99.36, 'Patna'],
};
const FUEL_AVG = Object.values(FUEL).reduce((a, f) => [a[0] + f[0] / 13, a[1] + f[1] / 13], [0, 0]);
export const fuelFor = (s) => FUEL[s] || [+FUEL_AVG[0].toFixed(2), +FUEL_AVG[1].toFixed(2), 'average of 13 cities'];

// ------------------------------------------------------------------ cost calculator defaults (assumptions)
export const TCO_SEG = {
  '2w': { name: 'Scooter / motorcycle', fuel: 'petrol', unit: 'km/l', ice: 95000, ev: 115000, eff: 45, kwhkm: 0.035, batt: 3, kmday: 30, mIce: 0.5, mEv: 0.25, tax: 8, pub: 10 },
  '3w': { name: 'Passenger auto-rickshaw (L5)', fuel: 'cng', unit: 'km/kg', ice: 300000, ev: 360000, eff: 30, kwhkm: 0.075, batt: 8, kmday: 100, mIce: 1.0, mEv: 0.6, tax: 6, pub: 30 },
  '4w': { name: 'Hatchback / compact car', fuel: 'petrol', unit: 'km/l', ice: 850000, ev: 1250000, eff: 16.5, kwhkm: 0.14, batt: 30, kmday: 40, mIce: 1.2, mEv: 0.6, tax: 10, pub: 20 },
  bus: { name: '12 m city bus (operator)', fuel: 'diesel', unit: 'km/l', ice: 10000000, ev: 16000000, eff: 2.5, kwhkm: 1.1, batt: 300, kmday: 200, mIce: 8, mEv: 5, tax: 0, pub: 0 },
};
export const TCO_ENERGY = { cng: 80, home: 7, public: 20, depot: 8 };

// ------------------------------------------------------------------ helpers
function seriesChart(years, series, f, opts = {}) {
  const W = 900, H = opts.h || 280, P = { l: 56, r: 16, t: 14, b: 26 };
  const vals = series.flatMap((s) => s.v).filter((v) => v != null && isFinite(v));
  const max = Math.max(...vals, 0) * 1.08 || 1;
  const x = (i) => P.l + (i / Math.max(1, years.length - 1)) * (W - P.l - P.r);
  const y = (v) => H - P.b - (v / max) * (H - P.t - P.b);
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = (max * i) / 4; g += `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" stroke="#eee7d6"/><text x="${P.l - 6}" y="${y(v) + 4}" text-anchor="end">${f(v)}</text>`; }
  years.forEach((yr, i) => { if (years.length < 16 || i % 2 === 0) g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${yr}</text>`; });
  for (const m of opts.marks || []) { const i = years.indexOf(m.year); if (i < 0 && m.frac == null) continue; const xi = m.frac != null ? x(m.frac) : x(i); g += `<line x1="${xi}" x2="${xi}" y1="${P.t}" y2="${H - P.b}" stroke="${m.c}" stroke-dasharray="4 3" stroke-width="1.5"/><text x="${xi + 4}" y="${P.t + 10 + (m.dy || 0)}" fill="${m.c}" style="font-weight:700">${C.esc(m.label)}</text>`; }
  for (const s of series) g += `<polyline fill="none" stroke="${s.c}" stroke-width="${s.w || 2.4}" ${s.dash ? 'stroke-dasharray="6 4"' : ''} points="${s.v.map((v, i) => (v == null ? '' : x(i) + ',' + y(v))).join(' ')}"/>`;
  return `<svg class="sc-chart${opts.keep ? ' keep' : ''}" viewBox="0 0 ${W} ${H}" ${opts.keep ? '' : 'preserveAspectRatio="none"'}>${g}</svg>`;
}
export { seriesChart };
const PALETTE = ['#2563eb', '#dc2626', '#16a34a', '#f0ab00'];
const qs = () => new URLSearchParams((location.hash.split('?')[1] || ''));
function setQS(page, params) {
  const q = new URLSearchParams(params).toString();
  history.replaceState(null, '', `#/${page}${q ? '?' + q : ''}`);
}

// state-level corridor coverage from district gap stats
export function stateGaps() {
  const out = {};
  for (const p of Object.values(C.distProps)) {
    const s = C.canonState(p.st), g = p.gap || [0, 0, 0];
    out[s] = out[s] || { km: 0, unc: 0 };
    out[s].km += g[0]; out[s].unc += g[1];
  }
  return out;
}

// all the numbers for one state (used by compare and the report card)
export function stateMetrics(s) {
  const { D, M, P, stateProps } = C, V = D.vahan, p = stateProps[s];
  const r = M.reg(V, s, M.LAST, 'all'), r24 = M.reg(V, s, M.LAST - 1, 'all'), r22 = M.reg(V, s, M.LAST - 3, 'all');
  const fleet = M.stock(V, P, s, M.LAST, 'all');
  const sg = stateGaps()[s] || { km: 0, unc: 0 };
  return {
    ev: r.ev, share: r.tot ? r.ev / r.tot : null, yoy: r24.ev ? r.ev / r24.ev - 1 : null, cagr: r22.ev > 100 ? Math.pow(r.ev / r22.ev, 1 / 3) - 1 : null,
    s2w: M.share(V, P, s, M.LAST, '2w'), s3w: M.share(V, P, s, M.LAST, '3w'), s4w: M.share(V, P, s, M.LAST, '4w'),
    fleet, co2: M.avoided(V, P, s, M.LAST, 'all'), pm: M.pollutant(V, P, s, M.LAST, 'all', 'pm'), nox: M.pollutant(V, P, s, M.LAST, 'all', 'nox'),
    st: p.ev[0], con: p.ev[1], fast: p.ev[2], dens: p.area ? (p.ev[0] / p.area) * 1000 : null, perCon: p.ev[1] ? fleet / p.ev[1] : null,
    cov: sg.km ? 1 - sg.unc / sg.km : null, corridor: sg.km,
    s30: M.share(V, P, s, 2030, 'all'), fleet30: M.stock(V, P, s, 2030, 'all'), co230: M.avoided(V, P, s, 2030, 'all'),
    pol: POLICY[s]?.date || null,
  };
}
const METRICS = () => [
  ['ev', `EVs registered ${C.M.YL()}`, (v) => C.big(v)], ['share', `EV share of new registrations ${C.M.YL()}`, (v) => C.pct(v)], ['yoy', `Growth on ${C.M.LAST - 1}`, (v) => (v == null ? '–' : (v > 0 ? '+' : '') + C.pct(v, 0))], ['cagr', `Growth per year ${C.M.LAST - 3}–${String(C.M.LAST).slice(2)}`, (v) => C.pct(v, 0)],
  ['s2w', '2W EV share', (v) => C.pct(v)], ['s3w', '3W EV share', (v) => C.pct(v)], ['s4w', 'Car EV share', (v) => C.pct(v)],
  ['fleet', 'EVs on the road', (v) => C.big(v)], ['co2', `CO₂ avoided ${C.M.YL()}`, (v) => C.tonnes(v)], ['pm', `Tailpipe PM2.5 avoided ${C.M.YL()}`, (v) => C.fmt(v, 1) + ' t'], ['nox', `Tailpipe NOx avoided ${C.M.YL()}`, (v) => C.fmt(v, 0) + ' t'],
  ['st', 'Public charging stations', (v) => C.fmt(v)], ['fast', 'Fast DC ≥ 50 kW', (v) => C.fmt(v)], ['dens', 'Stations per 1,000 km²', (v) => C.fmt(v, 1)], ['perCon', 'EVs per public connector', (v) => C.fmt(v), true],
  ['cov', 'Corridor km within 25 km of a fast charger', (v) => C.pct(v, 0)],
  ['pol', 'State EV policy since', (v) => v || 'none listed', null, true], ['s30', 'EV share 2030 (scenario)', (v) => C.pct(v, 0)], ['co230', 'CO₂ avoided 2030 (scenario)', (v) => C.tonnes(v)],
];

// ------------------------------------------------------------------ 2. compare states
export function renderCompare() {
  const el = C.$('#compare-body'), states = Object.keys(C.D.vahan.states).sort();
  let pick = (qs().get('s') || '').split(',').filter((s) => C.stateProps[s]);
  if (!pick.length) pick = ['Kerala', 'Karnataka', 'Uttar Pradesh'].filter((s) => C.stateProps[s]);
  const sel = (i) => `<label class="dd"><span class="dd-l"><i class="cmp-dot" style="background:${PALETTE[i]}"></i>State ${i + 1}</span><select data-i="${i}"><option value="">${i < 2 ? 'Pick a state' : '(optional)'}</option>${states.map((s) => `<option${pick[i] === s ? ' selected' : ''}>${C.esc(s)}</option>`).join('')}</select></label>`;
  const M = C.M, V = C.D.vahan, P = C.P;
  const yrs = V.years.filter((y) => y >= 2018 && y <= M.LAST);
  const rows = pick.map((s) => [s, stateMetrics(s)]);
  const best = {};
  for (const [k, , , rev, skip] of METRICS()) { if (skip) continue; const vals = rows.map((r) => r[1][k]).filter((v) => v != null); if (vals.length > 1) best[k] = rev ? Math.min(...vals) : Math.max(...vals); }
  el.innerHTML = `<div class="hero"><div class="hero-kicker">Compare</div><h1 class="hero-title">Compare states side by side</h1><p class="hero-sub">Pick two to four states. The best value in each row is highlighted. Scenario rows follow the pathway set on the Map page (${C.esc(M.SCENARIOS[P.scenario].name)}).</p></div>
    <div class="card cmp-pick">${[0, 1, 2, 3].map(sel).join('')}</div>
    ${rows.length ? `<div class="card"><h2>EV share of new registrations, all segments</h2><div class="chart-legend">${rows.map(([s], i) => `<span><i style="background:${PALETTE[i]}"></i>${C.esc(s)}${POLICY[s] ? ` <small>(policy ${POLICY[s].date.slice(0, 4)})</small>` : ''}</span>`).join('')}</div>
      ${seriesChart(yrs, rows.map(([s], i) => ({ c: PALETTE[i], v: yrs.map((y) => M.share(V, P, s, y, 'all')) })), (v) => C.fmt(v * 100, 0) + '%')}</div>
    <div class="card"><h2>Key numbers</h2><div class="tbl-wrap"><table class="tbl cmp-tbl"><thead><tr><th>Metric</th>${rows.map(([s], i) => `<th class="num"><i class="cmp-dot" style="background:${PALETTE[i]}"></i>${C.esc(s)}</th>`).join('')}</tr></thead><tbody>
      ${METRICS().map(([k, label, f]) => `<tr><td>${label}</td>${rows.map(([, m]) => `<td class="num${best[k] != null && m[k] === best[k] ? ' best' : ''}">${f(m[k])}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div>
    <div class="cmp-actions">${rows.map(([s]) => `<button class="btn-ghost" data-rep="${C.esc(s)}">${C.esc(s)} report card</button>`).join('')}</div></div>` : ''}`;
  C.$$('#compare-body select').forEach((x) => (x.onchange = () => {
    const ps = C.$$('#compare-body select').map((y) => y.value).filter(Boolean);
    setQS('compare', { s: [...new Set(ps)].join(',') }); renderCompare();
  }));
  C.$$('#compare-body [data-rep]').forEach((b) => (b.onclick = () => (location.hash = '#/report?s=' + encodeURIComponent(b.dataset.rep))));
}

// ------------------------------------------------------------------ 1. charging gap finder
export function renderGaps() {
  const el = C.$('#gaps-body'), G = C.D.gaps;
  if (!G) { el.innerHTML = '<p>Loading…</p>'; return; }
  const near = qs().get('all') !== '1';
  const sg = stateGaps();
  const stRows = Object.entries(sg).filter(([, v]) => v.km > 100).map(([s, v]) => ({ s, km: v.km, cov: 1 - v.unc / v.km, fast: C.stateProps[s]?.ev[2] || 0 })).sort((a, b) => a.cov - b.cov);
  const str = G.stretches.filter((s) => !near || s.near_km <= 150).slice(0, 25);
  el.innerHTML = `<div class="hero"><div class="hero-kicker">Charging gaps</div><h1 class="hero-title">Where highways and districts lack fast chargers</h1><p class="hero-sub">Every Natural Earth highway in India is cut into 5 km pieces and measured to the nearest public fast DC charger (≥ 50 kW) in the BEE list. The Ministry of Power guidelines ask for public charging every 25 km along highways and fast chargers for heavy and long-range vehicles every 100 km.</p></div>
    <div class="kpis sc-kpis">${C.kpi('Corridor length checked', C.fmt(G.corridor_km) + ' km')}${C.kpi('Within 25 km of a fast charger', G.within25_pct + '%', true)}${C.kpi('Within 50 km', G.within50_pct + '%')}${C.kpi('Stretches with no fast charger for 20+ km', C.fmt(G.n_stretches ?? G.stretches.length))}</div>
    <div class="card"><div class="card-head"><h2>Districts to prioritise</h2><button class="btn-ghost" id="gap-map">Show gaps on the map</button></div>
      <p class="hint">Score out of 100 = 50% uncovered corridor length (more than 25 km from a fast charger) + 30% low fast-charger density + 20% size of the largest city, each as a percentile across 791 districts.</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>District</th><th>State</th><th class="num">Score</th><th class="num">Corridor km</th><th class="num">Uncovered km</th><th class="num">Fast DC</th><th class="num">All stations</th></tr></thead><tbody>
      ${G.priority.slice(0, 30).map((p, i) => `<tr class="click" data-d="${p.id}"><td>${i + 1}</td><td><b>${C.esc(p.d)}</b></td><td>${C.esc(p.st)}</td><td class="num"><span class="score" style="--w:${p.score}%">${C.fmt(p.score, 0)}</span></td><td class="num">${C.fmt(p.corridor_km)}</td><td class="num">${C.fmt(p.uncovered_km)}</td><td class="num">${C.fmt(p.fast)}</td><td class="num">${C.fmt(p.stations)}</td></tr>`).join('')}
      </tbody></table></div></div>
    <div class="card"><div class="card-head"><h2>Longest stretches without a fast charger</h2><label class="chk"><input type="checkbox" id="gap-near" ${near ? 'checked' : ''}> Only within 150 km of a city of 3 lakh+</label></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Where (district, state)</th><th>Nearest big city</th><th class="num">Length</th><th class="num">Farthest point from a fast charger</th><th></th></tr></thead><tbody>
      ${str.map((s, i) => `<tr><td><b>${C.esc(s.district || '–')}</b>, ${C.esc(s.state)}</td><td>${C.esc(s.near)} <small>(${s.near_km} km)</small></td><td class="num">${s.km} km</td><td class="num">${s.max_gap_km} km</td><td><button class="linkbtn" data-c="${s.center.join(',')}">Map</button></td></tr>`).join('')}
      </tbody></table></div><p class="hint">Stretches are pieces of one mapped road where every 5 km sample is more than 50 km from a fast charger.</p></div>
    <div class="card"><h2>Corridor coverage by state</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>State</th><th class="num">Corridor km</th><th class="num">Within 25 km of fast DC</th><th class="num">Fast DC stations</th></tr></thead><tbody>
      ${stRows.map((r) => `<tr class="click" data-s="${C.esc(r.s)}"><td>${C.esc(r.s)}</td><td class="num">${C.fmt(r.km)}</td><td class="num"><span class="score" style="--w:${r.cov * 100}%">${C.pct(r.cov, 0)}</span></td><td class="num">${C.fmt(r.fast)}</td></tr>`).join('')}
      </tbody></table></div></div>
    <p class="hint">Limits: Natural Earth 1:10m roads are a simplified national network (not every NH); BEE station list to 26 Oct 2025; straight-line distance, not road distance; chargers on the other carriageway count.</p>`;
  C.$('#gap-near').onchange = (e) => { setQS('gaps', e.target.checked ? {} : { all: 1 }); renderGaps(); };
  C.$('#gap-map').onclick = () => C.goMap({ gap: true, layer: 'gap_score', geo: 'district' });
  C.$$('#gaps-body [data-c]').forEach((b) => (b.onclick = () => { const [lng, lat] = b.dataset.c.split(',').map(Number); C.goMap({ gap: true, center: [lng, lat], zoom: 8 }); }));
  C.$$('#gaps-body tr[data-d]').forEach((tr) => (tr.onclick = () => C.goMap({ gap: true, layer: 'gap_score', geo: 'district', focus: ['district', +tr.dataset.d] })));
  C.$$('#gaps-body tr[data-s]').forEach((tr) => (tr.onclick = () => C.goMap({ gap: true, focus: ['state', tr.dataset.s] })));
}

// ------------------------------------------------------------------ 6. EV vs petrol cost calculator
const T = { state: 'Delhi', seg: '2w', years: 8, disc: 8, stateInc: false };
export function renderTCO() {
  const el = C.$('#tco-body');
  const q = qs();
  if (q.get('s') && C.stateProps[q.get('s')]) T.state = q.get('s');
  if (q.get('v') && TCO_SEG[q.get('v')]) T.seg = q.get('v');
  if (!el.dataset.ready || el.dataset.seg !== T.seg) {
    el.dataset.ready = 1; el.dataset.seg = T.seg;
    const d = TCO_SEG[T.seg], f = fuelFor(T.state);
    T.v = { ...d, fuelPrice: d.fuel === 'cng' ? TCO_ENERGY.cng : d.fuel === 'diesel' ? f[1] : f[0], home: T.seg === 'bus' ? TCO_ENERGY.depot : TCO_ENERGY.home, public: TCO_ENERGY.public };
  }
  const v = T.v, d = TCO_SEG[T.seg];
  const num = (k, label, step = 1, unit = '') => `<label class="dd"><span class="dd-l">${label}</span><span class="num-in"><input type="number" data-k="${k}" value="${v[k]}" step="${step}" min="0">${unit ? `<em>${unit}</em>` : ''}</span></label>`;
  const states = Object.keys(C.stateProps).sort();
  // ---- model
  const km = v.kmday * 365, kwh = d.batt, pol = POLICY[T.state];
  const rtIce = (v.tax / 100) * v.ice, rtEv = pol?.rt === 100 ? 0 : (v.tax / 100) * v.ev;
  const sInc = T.stateInc ? incentive(T.state, T.seg, v.ev, kwh) : 0, cInc = CENTRAL[T.seg] || 0;
  const upIce = v.ice + rtIce, upEv = v.ev + rtEv - sInc - cInc;
  const tariff = ((100 - v.pub) / 100) * v.home + (v.pub / 100) * v.public;
  const runIce = km * (v.fuelPrice / v.eff + v.mIce), runEv = km * (v.kwhkm * tariff + v.mEv);
  let cIce = upIce, cEv = upEv, be = null;
  const yrs = [0], aI = [upIce], aE = [upEv];
  for (let y = 1; y <= T.years; y++) { const df = Math.pow(1 + T.disc / 100, -y); cIce += runIce * df; cEv += runEv * df; yrs.push(y); aI.push(cIce); aE.push(cEv); if (be == null && cEv <= cIce) be = y - 1 + (aE[y - 1] - aI[y - 1]) / ((aE[y - 1] - aI[y - 1]) - (cEv - cIce)); }
  if (upEv <= upIce) be = 0;
  const kmTot = km * T.years, rs = (x) => '₹' + C.big(Math.round(x));
  const fuelLbl = d.fuel === 'cng' ? 'CNG' : d.fuel[0].toUpperCase() + d.fuel.slice(1), lc = d.fuel === 'cng' ? 'CNG' : d.fuel;
  el.innerHTML = `<div class="hero"><div class="hero-kicker">Cost calculator</div><h1 class="hero-title">Electric or ${lc}? Total cost of ownership by state</h1><p class="hero-sub">Purchase price, road tax, incentives, energy and maintenance over the years you keep the vehicle, discounted to today. Fuel prices are the ${FUEL_DATE} retail prices; every other number is an editable assumption.</p></div>
    <div class="sc-grid">
      <aside class="card ctrl-like tco-ctl">
        <label class="dd"><span class="dd-l">State</span><select id="tco-state">${states.map((s) => `<option${s === T.state ? ' selected' : ''}>${C.esc(s)}</option>`).join('')}</select></label>
        <div class="seg tco-seg">${Object.entries(TCO_SEG).map(([k, x]) => `<button data-v="${k}" class="${k === T.seg ? 'on' : ''}">${k === '2w' ? '2W' : k === '3w' ? '3W' : k === '4w' ? 'Car' : 'Bus'}</button>`).join('')}</div>
        <div class="sub">${C.esc(d.name)}</div>
        <div class="dd-row">${num('kmday', 'Km per day', 5)}<label class="dd"><span class="dd-l">Years kept</span><select id="tco-years">${[3, 5, 6, 8, 10, 12, 15].map((y) => `<option${y === T.years ? ' selected' : ''}>${y}</option>`).join('')}</select></label></div>
        <div class="dd-row">${num('ice', `${fuelLbl} vehicle price`, 1000, '₹')}${num('ev', 'EV price (before incentives)', 1000, '₹')}</div>
        <div class="dd-row">${num('fuelPrice', `${fuelLbl} price`, 0.5, d.fuel === 'cng' ? '₹/kg' : '₹/l')}${num('eff', 'Mileage', 0.5, d.unit)}</div>
        <div class="dd-row">${num('kwhkm', 'EV energy use', 0.005, 'kWh/km')}${num('pub', 'Public charging share', 5, '%')}</div>
        <div class="dd-row">${num('home', T.seg === 'bus' ? 'Depot tariff' : 'Home tariff', 0.5, '₹/kWh')}${num('public', 'Public fast charging', 0.5, '₹/kWh')}</div>
        <div class="dd-row">${num('mIce', `${fuelLbl} upkeep`, 0.05, '₹/km')}${num('mEv', 'EV upkeep', 0.05, '₹/km')}</div>
        <div class="dd-row">${num('tax', 'Road tax (ICE)', 1, '%')}<label class="dd"><span class="dd-l">Discount rate</span><select id="tco-disc">${[0, 4, 6, 8, 10, 12].map((x) => `<option${x === T.disc ? ' selected' : ''} value="${x}">${x}%</option>`).join('')}</select></label></div>
        <label class="chk"><input type="checkbox" id="tco-inc" ${T.stateInc ? 'checked' : ''}> Add the state purchase incentive listed in its EV policy</label>
        <button class="linkbtn" id="tco-reset">Reset to defaults</button>
      </aside>
      <div>
        <div class="kpis sc-kpis">${C.kpi(`${T.years}-year cost, ${lc}`, rs(cIce))}${C.kpi(`${T.years}-year cost, electric`, rs(cEv), true)}${C.kpi(cEv < cIce ? 'EV saves' : 'EV costs more by', rs(Math.abs(cIce - cEv)))}${C.kpi('EV pays back in', be == null ? `> ${T.years} yrs` : be === 0 ? 'Day one' : C.fmt(be, 1) + ' yrs')}</div>
        <div class="card"><h2>Cumulative cost, discounted (₹)</h2><div class="chart-legend"><span><i style="background:#6b7280"></i>${fuelLbl}</span><span><i style="background:#16a34a"></i>Electric</span></div>${seriesChart(yrs, [{ c: '#6b7280', v: aI }, { c: '#16a34a', v: aE }], (x) => C.big(x), { h: 260 })}</div>
        <div class="card"><h2>Breakdown</h2><table class="tbl"><thead><tr><th></th><th class="num">${fuelLbl}</th><th class="num">Electric</th></tr></thead><tbody>
          <tr><td>Vehicle price</td><td class="num">${rs(v.ice)}</td><td class="num">${rs(v.ev)}</td></tr>
          <tr><td>Road tax ${pol?.rt === 100 ? '<small>(EV waived in ' + C.esc(T.state) + ')</small>' : '<small>(no EV waiver listed)</small>'}</td><td class="num">${rs(rtIce)}</td><td class="num">${rs(rtEv)}</td></tr>
          <tr><td>Central incentive (PM E-DRIVE)</td><td class="num">–</td><td class="num">${cInc ? '−' + rs(cInc) : '–'}</td></tr>
          <tr><td>State incentive ${pol?.inc?.[T.seg] ? '<small>(' + incText(pol.inc[T.seg]) + (pol.range ? ', lower end of range' : '') + ')</small>' : '<small>(none listed)</small>'}</td><td class="num">–</td><td class="num">${sInc ? '−' + rs(sInc) : T.stateInc ? '–' : '<small>not added</small>'}</td></tr>
          <tr><td>Energy per km</td><td class="num">₹${C.fmt(v.fuelPrice / v.eff, 2)}</td><td class="num">₹${C.fmt(v.kwhkm * tariff, 2)}</td></tr>
          <tr><td>Running cost per year (energy + upkeep)</td><td class="num">${rs(runIce)}</td><td class="num">${rs(runEv)}</td></tr>
          <tr><td><b>Cost per km over ${T.years} years</b></td><td class="num"><b>₹${C.fmt(cIce / kmTot, 2)}</b></td><td class="num"><b>₹${C.fmt(cEv / kmTot, 2)}</b></td></tr>
        </tbody></table>
        <p class="hint">Fuel price for ${C.esc(T.state)}: ${C.esc(fuelFor(T.state)[2])}, ${FUEL_DATE}. Assumptions: indicative ex-showroom prices for popular models; road tax as a flat share of price (actual slabs vary by state and price); CNG ₹${TCO_ENERGY.cng}/kg; residential tariff ₹${TCO_ENERGY.home}/kWh; public DC charging ₹${TCO_ENERGY.public}/kWh. Insurance, financing, resale value and battery replacement are left out. Central incentive: PM E-DRIVE e-2W support of up to ₹5,000 (extended to FY2028); L5 e-3W support ended Dec 2025; no central incentive for private cars. Most e-buses are leased per km under gross cost contracts, so the bus case is indicative only. State incentives come from the CEEW State EV Policy Matrix and many have lapsed or hit their caps, so they are off by default.</p></div>
      </div>
    </div>`;
  C.$$('#tco-body input[data-k]').forEach((i) => (i.onchange = () => { v[i.dataset.k] = +i.value || 0; renderTCO(); }));
  C.$('#tco-state').onchange = (e) => { T.state = e.target.value; const f = fuelFor(T.state); if (d.fuel !== 'cng') v.fuelPrice = d.fuel === 'diesel' ? f[1] : f[0]; setQS('tco', { s: T.state, v: T.seg }); renderTCO(); };
  C.$$('#tco-body .tco-seg button').forEach((b) => (b.onclick = () => { T.seg = b.dataset.v; setQS('tco', { s: T.state, v: T.seg }); renderTCO(); }));
  C.$('#tco-years').onchange = (e) => { T.years = +e.target.value; renderTCO(); };
  C.$('#tco-disc').onchange = (e) => { T.disc = +e.target.value; renderTCO(); };
  C.$('#tco-inc').onchange = (e) => { T.stateInc = e.target.checked; renderTCO(); };
  C.$('#tco-reset').onclick = () => { delete el.dataset.ready; renderTCO(); };
}

// ------------------------------------------------------------------ 7. policy tracker
export function renderPolicies() {
  const el = C.$('#policy-body'), V = C.D.vahan, M = C.M, P = C.P;
  const rows = Object.keys(C.stateProps).filter((s) => V.states[s]).map((s) => ({ s, p: POLICY[s], sh: M.share(V, P, s, M.LAST, 'all'), sh2: M.share(V, P, s, M.LAST, '2w'), pre: POLICY[s] ? (() => { const y = +POLICY[s].date.slice(0, 4); return y > 2015 ? M.share(V, P, s, y - 1, 'all') : null; })() : null }))
    .sort((a, b) => (a.p ? a.p.date : '9') .localeCompare(b.p ? b.p.date : '9') || b.sh - a.sh);
  const withP = rows.filter((r) => r.p), noP = rows.filter((r) => !r.p);
  const avg = (rs) => rs.reduce((a, r) => a + r.sh, 0) / (rs.length || 1);
  el.innerHTML = `<div class="hero"><div class="hero-kicker">Policy tracker</div><h1 class="hero-title">State EV policies next to adoption</h1><p class="hero-sub">${withP.length} states and UTs have a notified EV policy. Their average ${M.YL()} EV share of new registrations is ${C.pct(avg(withP))}, against ${C.pct(avg(noP))} for the ${noP.length} without one. Policy is not the only driver (income, fuel prices, local makers and e-rickshaws matter too), so read this as a pattern, not proof.</p></div>
    <div class="card"><div class="card-head"><h2>Policies and incentives</h2><button class="btn-ghost" id="pol-map">Map: years since policy</button></div><div class="tbl-wrap"><table class="tbl pol-tbl"><thead><tr><th>State</th><th>Policy (effective)</th><th>2W</th><th>3W</th><th>Car</th><th>Bus</th><th>Road tax</th><th>Registration</th><th class="num">EV share year before</th><th class="num">EV share ${M.YL()}</th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td><b>${C.esc(r.s)}</b></td><td>${r.p ? `<a href="${C.esc(r.p.url)}" target="_blank" rel="noopener">${C.esc(r.p.name)}</a> <small>${r.p.date}</small>` : '<span class="muted">No state policy listed</span>'}</td>${['2w', '3w', '4w', 'bus'].map((g) => `<td>${r.p ? incText(r.p.inc?.[g]) + (r.p.range && r.p.inc?.[g] ? '+' : '') : ''}</td>`).join('')}<td>${r.p?.rt ? r.p.rt + '% waived' : r.p ? '–' : ''}</td><td>${r.p?.reg ? r.p.reg + '% waived' : r.p ? '–' : ''}</td><td class="num">${r.pre == null ? '–' : C.pct(r.pre)}</td><td class="num"><b>${C.pct(r.sh)}</b></td></tr>`).join('')}
    </tbody></table></div>
    <p class="hint">Incentives as listed in the <a href="${POLICY_SRC.matrix}" target="_blank" rel="noopener">CEEW State EV Policy Matrix</a> (“+” = a range, lower end shown). Policy months from the <a href="${POLICY_SRC.dates}" target="_blank" rel="noopener">ev-policy-impact project</a>, which checks each date against the notification. Many state subsidies have since expired or hit their vehicle caps; Karnataka, Telangana, Andhra Pradesh, MP, Uttarakhand, West Bengal and Bihar focus on manufacturing and charging rather than buyer subsidies. Central support: PM E-DRIVE (e-2W up to ₹5,000 to FY2028, e-buses, e-trucks and chargers) and PM-eBus Sewa.</p></div>`;
  C.$('#pol-map').onclick = () => C.goMap({ layer: 'pol_age', geo: 'state' });
}

// ------------------------------------------------------------------ 4. state report card
export function renderReport() {
  const el = C.$('#report-body'), s = qs().get('s');
  const states = Object.keys(C.D.vahan.states).sort();
  const picker = `<div class="rep-tools no-print"><label class="dd"><span class="dd-l">State</span><select id="rep-state">${states.map((x) => `<option${x === s ? ' selected' : ''}>${C.esc(x)}</option>`).join('')}</select></label><button class="btn-primary" id="rep-print">Print or save as PDF</button></div>`;
  if (!s || !C.stateProps[s]) { el.innerHTML = picker + '<p>Pick a state.</p>'; bindRep(); return; }
  const M = C.M, V = C.D.vahan, P = C.P, m = stateMetrics(s);
  const all = states.map((x) => [x, stateMetrics(x)]);
  const rank = (k, rev) => { const arr = all.filter(([, y]) => y[k] != null).sort((a, b) => (rev ? a[1][k] - b[1][k] : b[1][k] - a[1][k])); return arr.findIndex(([x]) => x === s) + 1 + ' / ' + arr.length; };
  const yrs = V.years.filter((y) => y >= 2018 && y <= M.LAST), yrs2 = [...yrs]; for (let y = M.LAST + 1; y <= M.HORIZON; y++) yrs2.push(y);
  const segs = M.SEGS.filter((g) => !M.NAT_ONLY.includes(g));
  const pol = POLICY[s];
  const target = M.share(V, P, s, 2030, 'all');
  const fy = pol ? +pol.date.slice(0, 4) + (+pol.date.slice(5) - 1) / 12 : null;
  const gaps = Object.values(C.distProps).filter((p) => C.canonState(p.st) === s && p.gap).map((p) => ({ d: p.d, score: C.D.gaps?.score_by_id[p.id] ?? 0, uncovered_km: p.gap[1], fast: p.gap[2] })).sort((a, b) => b.score - a.score).slice(0, 5);
  const today = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  el.innerHTML = picker + `<article class="report">
    <header class="rep-head"><div><div class="rep-kicker">State EV report card · ${today}</div><h1>${C.esc(s)}</h1><div class="rep-sub">Scenario: ${C.esc(M.SCENARIOS[P.scenario].name)} · Data: Vahan to ${M.PARTIAL ? M.PARTIAL.asof : 'Dec ' + M.LAST}, BEE chargers to Oct 2025</div></div><img src="assets/mark.svg" alt="" class="rep-mark"></header>
    <section class="rep-kpis">
      ${[[`EV share ${M.YL()}`, C.pct(m.share), 'Rank ' + rank('share')], [`EVs registered ${M.YL()}`, C.big(m.ev), 'Rank ' + rank('ev')], [`Growth on ${M.LAST - 1}`, m.yoy == null ? '–' : (m.yoy > 0 ? '+' : '') + C.pct(m.yoy, 0), 'Rank ' + rank('yoy')], ['EVs on the road', C.big(m.fleet), 'Rank ' + rank('fleet')], [`CO₂ avoided ${M.YL()}`, C.tonnes(m.co2), 'Rank ' + rank('co2')], ['Public stations', C.fmt(m.st), 'Rank ' + rank('st')], ['EVs per connector', C.fmt(m.perCon), 'Rank ' + rank('perCon', true) + ' (fewer is better)'], ['Corridor within 25 km of fast DC', C.pct(m.cov, 0), 'Rank ' + rank('cov')]].map(([k, v, r]) => `<div><span>${k}</span><b>${v}</b><em>${r}</em></div>`).join('')}
    </section>
    <section class="rep-two">
      <div><h3>EV share of new registrations, by segment</h3>
        <div class="chart-legend">${segs.map((g) => `<span><i style="background:${M.SEG_COLOR[g]}"></i>${M.SEG_LABEL[g]}</span>`).join('')}<span>dashed = scenario</span></div>
        ${seriesChart(yrs2, segs.flatMap((g) => [{ c: M.SEG_COLOR[g], v: yrs2.map((y) => (y <= M.LAST ? M.share(V, P, s, y, g) : null)) }, { c: M.SEG_COLOR[g], dash: 1, v: yrs2.map((y) => (y >= M.LAST ? M.share(V, P, s, y, g) : null)) }]), (v) => C.fmt(v * 100, 0) + '%', { h: 420, keep: 1, marks: fy && fy >= 2018 ? [{ frac: fy - 2018, c: '#111', label: 'State EV policy' }] : [] })}
      </div>
      <div><h3>Registrations by segment, ${M.YL()}</h3><table class="tbl"><thead><tr><th>Segment</th><th class="num">EVs</th><th class="num">Share</th><th class="num">2030</th></tr></thead><tbody>
        ${segs.map((g) => { const r = M.reg(V, s, M.LAST, g); return `<tr><td>${M.SEG_LABEL[g]}</td><td class="num">${C.fmt(r.ev)}</td><td class="num">${C.pct(r.tot ? r.ev / r.tot : 0)}</td><td class="num">${C.pct(M.share(V, P, s, 2030, g), 0)}</td></tr>`; }).join('')}
      </tbody></table>
      <h3>The 2030 gap</h3><p class="rep-gap">${C.esc(s)} is at <b>${C.pct(m.share)}</b> EV share today. The scenario needs <b>${C.pct(target, 0)}</b> by 2030, which is ${C.fmt(Math.max(0, target - (m.share || 0)) * 100, 1)} percentage points more, or about <b>${C.big(M.projReg(V, P, s, 2030, 'all').ev)}</b> EVs a year by 2030 against ${C.big(m.ev)} in ${M.YL()}. Holding today's EVs per connector would need about <b>${m.con ? C.fmt((m.fleet30 / Math.max(1, m.fleet)) * m.con) : '–'}</b> public connectors (now ${C.fmt(m.con)}).</p></div>
    </section>
    <section class="rep-two">
      <div><h3>Climate and health</h3><table class="tbl"><tbody>
        <tr><td>CO₂ avoided ${M.YL()}</td><td class="num">${C.tonnes(m.co2)}</td></tr><tr><td>CO₂ avoided 2030 (scenario)</td><td class="num">${C.tonnes(m.co230)}</td></tr>
        <tr><td>Tailpipe PM2.5 avoided ${M.YL()}</td><td class="num">${C.fmt(m.pm, 1)} t</td></tr><tr><td>Tailpipe NOx avoided ${M.YL()}</td><td class="num">${C.fmt(m.nox, 0)} t</td></tr>
        <tr><td>Tailpipe NOx avoided 2030 (scenario)</td><td class="num">${C.fmt(M.pollutant(V, P, s, 2030, 'all', 'nox'), 0)} t</td></tr>
      </tbody></table>
      <h3>Policy</h3><p>${pol ? `<b>${C.esc(pol.name)}</b>, effective ${pol.date}. Buyer incentives: ${['2w', '3w', '4w', 'bus'].map((g) => `${{ '2w': '2W', '3w': '3W', '4w': 'car', bus: 'bus' }[g]} ${incText(pol.inc?.[g])}`).join('; ')}. Road tax waiver: ${pol.rt ? pol.rt + '%' : 'not listed'}.` : 'No state EV policy listed.'}</p></div>
      <div><h3>Charging gaps: districts to prioritise</h3>${gaps.length ? `<table class="tbl"><thead><tr><th>District</th><th class="num">Score</th><th class="num">Uncovered corridor</th><th class="num">Fast DC</th></tr></thead><tbody>${gaps.map((p) => `<tr><td>${C.esc(p.d)}</td><td class="num">${C.fmt(p.score, 0)}</td><td class="num">${C.fmt(p.uncovered_km)} km</td><td class="num">${p.fast}</td></tr>`).join('')}</tbody></table>` : '<p>No district data.</p>'}
      <p class="rep-fine">Fast DC = ≥ 50 kW. Corridor = Natural Earth highways; coverage = share of length within 25 km of a fast charger.</p></div>
    </section>
    <footer class="rep-foot">Mobility India · ambar5ingh.github.io/MObility · Sources: Vahan (MoRTH), BEE public charging list, CEA CO₂ baseline v20, ARAI/TERI emission factors, CEEW State EV Policy Matrix. Methodology and limits are on the website.</footer>
  </article>`;
  bindRep();
}
function bindRep() {
  C.$('#rep-state').onchange = (e) => (location.hash = '#/report?s=' + encodeURIComponent(e.target.value));
  C.$('#rep-print').onclick = () => window.print();
}
