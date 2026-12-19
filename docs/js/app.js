import * as M from './model.js';
import { INFO, renderWorks, renderMethod, renderSources } from './pages.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const fmt = (v, d = 0) => (v == null || !isFinite(v) ? '–' : v.toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: d }));
const big = (v) => {
  if (v == null || !isFinite(v)) return '–';
  const a = Math.abs(v);
  if (a >= 1e7) return fmt(v / 1e7, 2) + ' cr';
  if (a >= 1e5) return fmt(v / 1e5, 1) + ' lakh';
  return fmt(v, 0);
};
const tonnes = (t) => (Math.abs(t) >= 1e6 ? fmt(t / 1e6, 2) + ' Mt' : Math.abs(t) >= 1e3 ? fmt(t / 1e3, 1) + ' kt' : fmt(t, 0) + ' t');
const pct = (v, d = 1) => fmt(v * 100, d) + '%';

const D = {};            // loaded data
const P = { ...M.DEFAULTS };
const S = { layer: 'ev_share', geo: 'state', year: 2025, seg: 'all', focus: null, chgFast: false, chgCar: false };
let map, stateLayer, distLayer, chgLayer, roadLayer, railLayer, cityLayer, aqLayer, baseLayer;
const distProps = {};    // id -> props
const stateProps = {};   // name -> props

// ------------------------------------------------------------------ layers
const LAYERS = {
  ev_share: { name: 'EV share of new registrations', geo: ['state'], unit: '%', yr: true, seg: true, val: (s) => M.share(D.vahan, P, s, S.year, S.seg), f: (v) => pct(v) },
  ev_reg: { name: 'EV registrations (Vahan)', geo: ['state'], yr: true, seg: true, val: (s) => M.reg(D.vahan, s, S.year, S.seg).ev, f: big },
  ev_growth: { name: 'EV registrations, change on previous year', geo: ['state'], yr: true, seg: true, diverge: true, val: (s) => { const a = M.reg(D.vahan, s, S.year, S.seg).ev, b = M.reg(D.vahan, s, S.year - 1, S.seg).ev; return b > 50 ? a / b - 1 : null; }, f: (v) => (v > 0 ? '+' : '') + pct(v, 0) },
  ev_stock: { name: 'EVs on the road (fleet)', geo: ['state'], yr: true, seg: true, val: (s) => M.stock(D.vahan, P, s, S.year, S.seg), f: big },
  co2: { name: 'CO₂ avoided by the EV fleet (t/yr)', geo: ['state'], yr: true, seg: true, val: (s) => M.avoided(D.vahan, P, s, S.year, S.seg), f: tonnes },
  chg_st: { name: 'Public charging stations', geo: ['state', 'district'], val: (s, p) => p.ev[0], f: (v) => fmt(v) },
  chg_fast: { name: 'Fast DC stations (≥ 50 kW)', geo: ['state', 'district'], val: (s, p) => p.ev[2], f: (v) => fmt(v) },
  chg_car: { name: 'Car-capable stations', geo: ['state', 'district'], val: (s, p) => p.ev[3], f: (v) => fmt(v) },
  chg_dens: { name: 'Stations per 1,000 km²', geo: ['state', 'district'], val: (s, p) => (p.area ? (p.ev[0] / p.area) * 1000 : null), f: (v) => fmt(v, 1) },
  ev_per_chg: { name: 'EVs on the road per public connector', geo: ['state'], seg: true, reverse: true, val: (s, p) => (p.ev[1] ? M.stock(D.vahan, P, s, 2025, S.seg) / p.ev[1] : null), f: (v) => fmt(v, 0) },
  s2030: { name: 'Scenario: EV share of sales in 2030', geo: ['state'], seg: true, val: (s) => M.share(D.vahan, P, s, 2030, S.seg), f: (v) => pct(v, 0) },
  co2_2030: { name: 'Scenario: CO₂ avoided in 2030 (t/yr)', geo: ['state'], seg: true, val: (s) => M.avoided(D.vahan, P, s, 2030, S.seg), f: tonnes },
};
const RAMP = ['#f7f3e3', '#dcefdc', '#b2dfc6', '#7cc6a4', '#46a283', '#22745e', '#13322c'];
const DIVERGE = ['#b42318', '#e7816e', '#f6d3c3', '#f2f2ee', '#c9e8d6', '#6fbf9c', '#13322c'];

// ------------------------------------------------------------------ boot
async function load() {
  const files = ['vahan.json', 'states.geojson', 'districts.geojson', 'stations.json', 'roads.geojson', 'rail.geojson', 'cities.json'];
  let done = 0;
  const res = await Promise.all(files.map((f) => fetch('data/' + f).then((r) => r.json()).then((j) => { done++; $('#load-bar').style.width = (10 + (90 * done) / files.length) + '%'; return j; })));
  [D.vahan, D.states, D.districts, D.stations, D.roads, D.rail, D.cities] = res;
  for (const f of D.states.features) stateProps[f.properties.state] = f.properties;
  for (const f of D.districts.features) distProps[f.properties.id] = f.properties;
  // district -> state lookup for stations
  D.distState = {};
  for (const f of D.districts.features) D.distState[f.properties.id] = canonState(f.properties.st);
}
function canonState(st) {
  const k = st.toLowerCase().replace(/&/g, 'and');
  for (const n in stateProps) if (n.toLowerCase().replace(/&/g, 'and') === k) return n;
  return st;
}

function initControls() {
  const lay = $('#layer');
  const fill = () => {
    lay.innerHTML = Object.entries(LAYERS).filter(([, d]) => d.geo.includes(S.geo)).map(([k, d]) => `<option value="${k}">${d.name}</option>`).join('');
    if (!LAYERS[S.layer].geo.includes(S.geo)) S.layer = S.geo === 'district' ? 'chg_st' : 'ev_share';
    lay.value = S.layer;
  };
  fill();
  $('#year').innerHTML = D.vahan.years.filter((y) => y >= 2016).reverse().map((y) => `<option>${y}</option>`).join('');
  $('#year').value = S.year;
  $('#scenario').innerHTML = Object.entries(M.SCENARIOS).map(([k, s]) => `<option value="${k}">${s.name}</option>`).join('');
  // range selects
  $$('select[data-range]').forEach((el) => {
    const [a, b, st] = el.dataset.range.split(',').map(Number), dec = +el.dataset.dec, u = el.dataset.unit || '';
    const opts = [];
    for (let v = a; v <= b + 1e-9; v += st) opts.push(+v.toFixed(dec));
    el.innerHTML = opts.map((v) => `<option value="${v}">${fmt(v, dec)}${u}</option>`).join('');
  });
  syncLevers();
  lay.onchange = () => { S.layer = lay.value; render(); };
  $('#geo').onchange = (e) => { S.geo = e.target.value; fill(); render(); };
  $('#year').onchange = (e) => { S.year = +e.target.value; render(); };
  $('#seg').onchange = (e) => { S.seg = e.target.value; render(); };
  $('#scenario').onchange = (e) => { P.scenario = e.target.value; leversChanged(); };
  ['ef', 'ef30', 'loss', 'wtt', 'vkt2', 'vkt3', 'vkt4', 'disp3'].forEach((k) => ($('#' + k).onchange = (e) => { P[k] = +e.target.value; leversChanged(); }));
  $('#btn-reset').onclick = () => { Object.assign(P, M.DEFAULTS); syncLevers(); leversChanged(); };
  $('#ctrl-min').onclick = () => $('#ctrl').classList.toggle('min');
  $('#drawer-x').onclick = () => { $('#drawer').classList.remove('open'); $('#drawer-open').hidden = false; };
  $('#drawer-open').onclick = () => { $('#drawer').classList.add('open'); $('#drawer-open').hidden = true; };
  $$('.drawer .tabs button[data-tab]').forEach((b) => (b.onclick = () => {
    $$('.drawer .tabs button[data-tab]').forEach((x) => x.classList.toggle('active', x === b));
    $$('.drawer .tab-pane').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + b.dataset.tab));
  }));
  $('#btn-fit').onclick = fitIndia;
  $('#btn-csv').onclick = downloadCSV;
  // overlays
  const ov = { 'ov-chg': () => toggle(chgLayer, $('#ov-chg').checked), 'ov-nh': () => toggle(roadLayer, $('#ov-nh').checked), 'ov-rail': () => toggle(railLayer, $('#ov-rail').checked), 'ov-city': () => toggle(cityLayer, $('#ov-city').checked), 'ov-aq': aqToggle, 'ov-base': baseToggle };
  for (const id in ov) $('#' + id).onchange = () => { ov[id](); ovSummary(); };
  $('#ov-chg-fast').onchange = (e) => { S.chgFast = e.target.checked; drawStations(); };
  $('#ov-chg-car').onchange = (e) => { S.chgCar = e.target.checked; drawStations(); };
  document.addEventListener('click', (e) => { const d = $('#overlays'); if (d.open && !d.contains(e.target)) d.open = false; });
  initSearch();
  initInfo();
}
function syncLevers() {
  $('#scenario').value = P.scenario;
  ['ef', 'ef30', 'loss', 'wtt', 'vkt2', 'vkt3', 'vkt4', 'disp3'].forEach((k) => {
    const el = $('#' + k);
    let best = el.options[0];
    for (const o of el.options) if (Math.abs(+o.value - P[k]) < Math.abs(+best.value - P[k])) best = o;
    el.value = best.value;
  });
}
function leversChanged() {
  M.clearCache();
  const custom = Object.keys(M.DEFAULTS).some((k) => k !== 'scenario' && k !== 'growth' && P[k] !== M.DEFAULTS[k]);
  $('#scen-custom').hidden = !custom;
  render();
  renderScenarios();
}
function toggle(layer, on) { if (!layer) return; on ? layer.addTo(map) : map.removeLayer(layer); }
function ovSummary() {
  const names = { 'ov-chg': 'Charging', 'ov-nh': 'Roads', 'ov-rail': 'Rail', 'ov-city': 'Cities', 'ov-aq': 'Air quality', 'ov-base': 'Basemap' };
  const on = Object.keys(names).filter((k) => $('#' + k).checked).map((k) => names[k]);
  $('#ov-sum').textContent = on.length ? on.join(' · ') : 'None';
}

// ------------------------------------------------------------------ map
function initMap() {
  map = L.map('map', { preferCanvas: true, zoomSnap: 0.25, minZoom: 3.5, maxZoom: 14, zoomControl: true });
  map.attributionControl.setPrefix(false);
  map.attributionControl.addAttribution('EV registrations: Vahan (MoRTH) · Charging: BEE · Roads/rail/cities: Natural Earth · Boundaries: datta07/INDIAN-SHAPEFILES');
  map.createPane('choro').style.zIndex = 390;
  map.createPane('lines').style.zIndex = 410;
  map.createPane('points').style.zIndex = 430;
  map.createPane('labels').style.zIndex = 440;
  const choroR = L.canvas({ pane: 'choro', padding: 0.3 });
  const lineR = L.canvas({ pane: 'lines', padding: 0.3 });
  stateLayer = L.geoJSON(D.states, { renderer: choroR, pane: 'choro', style: { weight: 0.8, color: '#ffffff', fillOpacity: 0.85 }, onEachFeature: (f, l) => bindHover(l, () => f.properties.state, 'state') });
  distLayer = L.geoJSON(D.districts, { renderer: choroR, pane: 'choro', style: { weight: 0.4, color: '#ffffff', fillOpacity: 0.85 }, onEachFeature: (f, l) => bindHover(l, () => f.properties.id, 'district') });
  roadLayer = L.geoJSON(D.roads, { renderer: lineR, pane: 'lines', interactive: false, style: (f) => ({ color: f.properties.t === 1 ? '#7a4b22' : '#a07c5a', weight: f.properties.t === 1 ? 1.6 : 0.8, opacity: f.properties.t === 1 ? 0.85 : 0.55 }) }).addTo(map);
  railLayer = L.geoJSON(D.rail, { renderer: lineR, pane: 'lines', interactive: false, style: { color: '#374151', weight: 1, opacity: 0.6, dashArray: '3 3' } });
  cityLayer = L.layerGroup(D.cities.map(([n, la, lo, p], i) => {
    const m = L.circleMarker([la, lo], { pane: 'labels', radius: p > 5e6 ? 4.5 : p > 1e6 ? 3.2 : 2.2, color: '#13322c', weight: 1.2, fillColor: '#fff', fillOpacity: 1, interactive: false });
    if (i < 24) m.bindTooltip(n, { permanent: true, direction: 'right', className: 'city-lbl', offset: [4, 0] });
    return m;
  })).addTo(map);
  chgLayer = L.layerGroup().addTo(map);
  drawStations();
  fitIndia();
  map.on('zoomend', () => drawStations());
}
function fitIndia() { map.fitBounds([[7, 68], [36.5, 97.5]], { paddingTopLeft: [330, 70], paddingBottomRight: [20, 20] }); }

const CHG_COL = (kw, dc) => (kw >= 50 ? '#d94b2b' : dc ? '#f6b31f' : '#1f3663');
function drawStations() {
  chgLayer.clearLayers();
  const z = map.getZoom();
  const r = z < 5 ? 1.2 : z < 6.5 ? 1.8 : z < 8 ? 3 : 4.5;
  const R = L.canvas({ pane: 'points', padding: 0.3 });
  const ops = D.stations.ops;
  for (const row of D.stations.rows) {
    const [la, lo, kw, cls, dc, op, guns, did, city] = row;
    if (S.chgFast && kw < 50) continue;
    if (S.chgCar && !(cls & 4)) continue;
    const m = L.circleMarker([la, lo], { renderer: R, pane: 'points', radius: r, stroke: z >= 7, color: '#fff', weight: 0.6, fillColor: CHG_COL(kw, dc), fillOpacity: z < 6 ? 0.7 : 0.9 });
    m.on('click', () => {
      const cl = [cls & 1 && '2W', cls & 2 && '3W', cls & 4 && 'Car', cls & 8 && 'Bus'].filter(Boolean).join(', ');
      L.popup({ className: 'chg-pop' }).setLatLng([la, lo]).setContent(`<b>${esc(ops[op])}</b><br>${esc(city)}${did ? ', ' + esc(distProps[did]?.d || '') : ''}<br>Max ${fmt(kw, 1)} kW ${dc ? 'DC' : 'AC'} · ${guns} connector${guns === 1 ? '' : 's'}<br>Serves: ${cl || '–'}`).openOn(map);
    });
    chgLayer.addLayer(m);
  }
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function bindHover(l, key, kind) {
  l.on('mousemove', (e) => {
    const k = key();
    const p = kind === 'state' ? stateProps[k] : distProps[k];
    const name = kind === 'state' ? k : `${p.d}, ${p.st}`;
    const v = valueFor(kind, k);
    const t = $('#tip');
    t.innerHTML = `<b>${esc(name)}</b><br><span class="m">${LAYERS[S.layer].f(v)}</span> ${esc(LAYERS[S.layer].name.toLowerCase())}`;
    t.hidden = false;
    const pt = e.containerPoint; t.style.left = pt.x + 'px'; t.style.top = pt.y + 'px';
    l.setStyle({ weight: 2, color: '#13322c' });
  });
  l.on('mouseout', () => { $('#tip').hidden = true; l.setStyle({ weight: kind === 'state' ? 0.8 : 0.4, color: '#fff' }); });
  l.on('click', () => { S.focus = { kind, key: key() }; renderProfile(); openDrawer('profile'); });
}
function valueFor(kind, k) {
  const d = LAYERS[S.layer];
  if (kind === 'state') { const p = stateProps[k]; if (!D.vahan.states[k] && !d.name.includes('station') && !S.layer.startsWith('chg')) return null; return d.val(k, p); }
  return d.val(null, distProps[k]);
}
function openDrawer(tab) {
  $('#drawer').classList.add('open'); $('#drawer-open').hidden = true;
  $$('.drawer .tabs button[data-tab]').forEach((x) => x.classList.toggle('active', x.dataset.tab === tab));
  $$('.drawer .tab-pane').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + tab));
}

// quantile classes
function breaks(vals, n = 7) {
  const v = vals.filter((x) => x != null && isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return [];
  const out = [];
  for (let i = 1; i < n; i++) out.push(v[Math.floor((i / n) * (v.length - 1))]);
  return out;
}
function classOf(v, br) { let i = 0; while (i < br.length && v > br[i]) i++; return i; }

function render() {
  const d = LAYERS[S.layer];
  $('#year').disabled = !d.yr;
  $('#seg').disabled = !d.seg;
  const useDist = S.geo === 'district';
  toggle(stateLayer, !useDist); toggle(distLayer, useDist);
  const lyr = useDist ? distLayer : stateLayer;
  const entries = [];
  lyr.eachLayer((l) => { const k = useDist ? l.feature.properties.id : l.feature.properties.state; entries.push([l, valueFor(useDist ? 'district' : 'state', k)]); });
  let br, ramp;
  if (d.diverge) {
    ramp = DIVERGE; br = [-0.25, -0.1, -0.01, 0.01, 0.25, 0.75];
  } else {
    ramp = d.reverse ? [...RAMP].reverse() : RAMP;
    br = breaks(entries.map((e) => e[1]).filter((v) => v > 0));
  }
  for (const [l, v] of entries) l.setStyle({ fillColor: v == null || (!d.diverge && !(v > 0)) ? '#e5e1d6' : ramp[classOf(v, br)] });
  renderLegend(d, br, ramp);
  renderKPIs();
  renderRank(entries.map(([l, v]) => [useDist ? l.feature.properties.id : l.feature.properties.state, v]));
  if (S.focus) renderProfile();
  const sc = M.SCENARIOS[P.scenario];
  $('#scen-ex').textContent = sc.desc;
  $('#scen-pill').textContent = 'Scenario: ' + sc.short;
  $('#scope-line').innerHTML = `<b>${esc(d.name)}</b>${d.yr ? ' · ' + S.year : ''}${d.seg ? ' · ' + M.SEG_LABEL[S.seg] : ''}. Vahan covers registrations of 2W, 3W and cars; Telangana and some states joined Vahan late, so early years undercount. Charging = BEE list to 26 Oct 2025.`;
}
function renderLegend(d, br, ramp) {
  const f = d.f;
  let labels = '';
  if (br.length) labels = `<div class="ramp-labels"><span>${f(br[0])}</span><span>${f(br[Math.floor(br.length / 2)])}</span><span>${f(br[br.length - 1])}</span></div>`;
  const chg = $('#ov-chg').checked ? `<div class="cat-legend" style="margin-top:8px"><div><span class="sw ev-dot" style="background:#1f3663"></span>AC / slow</div><div><span class="sw ev-dot" style="background:#f6b31f"></span>DC &lt; 50 kW</div><div><span class="sw ev-dot" style="background:#d94b2b"></span>DC ≥ 50 kW</div><div><span class="sw" style="background:#7a4b22;height:3px"></span>Highway</div></div>` : '';
  const aq = $('#ov-aq').checked ? `<div class="kv-note"><span class="live-dot"></span>PM2.5 now (µg/m³, CAMS model via Open-Meteo), coloured on CPCB NAQI bands. ${D.aqTime ? 'Updated ' + esc(D.aqTime) : ''}</div>` : '';
  $('#legend').innerHTML = `<div class="t">${esc(d.name)}</div><div class="ramp" style="background:linear-gradient(90deg,${ramp.join(',')})"></div>${labels}${chg}${aq}`;
}
function kpi(k, v, accent) { return `<div class="kpi${accent ? ' accent' : ''}"><div class="k">${k}</div><div class="v">${v}</div></div>`; }
function renderKPIs() {
  const y = S.year, seg = S.seg, V = D.vahan;
  const r = M.reg(V, null, y, seg);
  const tot = Object.values(stateProps).reduce((a, p) => [a[0] + p.ev[0], a[1] + p.ev[1], a[2] + p.ev[2]], [0, 0, 0]);
  $('#kpis').innerHTML = [
    kpi(`EVs registered ${y}`, big(r.ev)),
    kpi('EV share', pct(r.tot ? r.ev / r.tot : 0)),
    kpi('EV fleet', big(M.stock(V, P, null, y, seg))),
    kpi(`CO₂ avoided ${y}`, tonnes(M.avoided(V, P, null, y, seg)), true),
    kpi('Public stations', fmt(tot[0])),
    kpi('Fast DC ≥50 kW', fmt(tot[2])),
    kpi(`EV share 2030`, pct(M.share(V, P, null, 2030, seg), 0)),
  ].join('');
}
function renderRank(rows) {
  const d = LAYERS[S.layer];
  const name = (k) => (S.geo === 'district' ? `${distProps[k].d} <small style="color:var(--muted)">${esc(distProps[k].st)}</small>` : esc(k));
  const sorted = rows.filter((r) => r[1] != null).sort((a, b) => (d.reverse ? a[1] - b[1] : b[1] - a[1])).slice(0, 60);
  $('#tab-rank').innerHTML = `<div class="h4" style="margin-top:4px">${esc(d.name)}${d.yr ? ', ' + S.year : ''}</div><table class="rank-table"><thead><tr><th>#</th><th>${S.geo === 'district' ? 'District' : 'State'}</th><th class="num">Value</th></tr></thead><tbody>${sorted.map((r, i) => `<tr data-k="${esc(r[0])}"><td>${i + 1}</td><td>${name(r[0])}</td><td class="num">${d.f(r[1])}</td></tr>`).join('')}</tbody></table>`;
  $$('#tab-rank tr[data-k]').forEach((tr) => (tr.onclick = () => { const k = S.geo === 'district' ? +tr.dataset.k : tr.dataset.k; focusOn(S.geo, k); }));
}
function focusOn(kind, k) {
  S.focus = { kind, key: k };
  const lyr = kind === 'state' ? stateLayer : distLayer;
  lyr.eachLayer((l) => { const kk = kind === 'state' ? l.feature.properties.state : l.feature.properties.id; if (kk === k) map.fitBounds(l.getBounds(), { paddingTopLeft: [330, 80], paddingBottomRight: [400, 20], maxZoom: 9 }); });
  renderProfile(); openDrawer('profile');
}

// ------------------------------------------------------------------ profile
function lineChart(series, years, opts = {}) {
  const W = 340, H = 130, P = { l: 34, r: 8, t: 8, b: 18 };
  const all = series.flatMap((s) => s.v).filter((v) => v != null);
  const max = Math.max(opts.min || 0, ...all) * 1.08 || 1;
  const x = (i) => P.l + (i / (years.length - 1)) * (W - P.l - P.r);
  const y = (v) => H - P.b - (v / max) * (H - P.t - P.b);
  let g = '';
  for (let i = 0; i <= 3; i++) { const v = (max * i) / 3; g += `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" stroke="#eee7d6"/><text x="${P.l - 4}" y="${y(v) + 3}" text-anchor="end">${opts.f ? opts.f(v) : fmt(v)}</text>`; }
  years.forEach((yr, i) => { if (i % Math.ceil(years.length / 6) === 0 || i === years.length - 1) g += `<text x="${x(i)}" y="${H - 4}" text-anchor="middle">${yr}</text>`; });
  if (opts.split != null) { const i = years.indexOf(opts.split); g += `<line x1="${x(i)}" x2="${x(i)}" y1="${P.t}" y2="${H - P.b}" stroke="#94a3b8" stroke-dasharray="3 3"/>`; }
  for (const s of series) g += `<polyline class="st-line" stroke="${s.c}" ${s.dash ? 'stroke-dasharray="4 3"' : ''} points="${s.v.map((v, i) => (v == null ? '' : x(i) + ',' + y(v))).join(' ')}"/>`;
  return `<svg class="spark" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
function renderProfile() {
  const el = $('#tab-profile');
  if (!S.focus) { el.innerHTML = `<div class="empty">Click a state or district on the map, or a row in Rankings, to see its EV profile.</div>`; return; }
  const V = D.vahan;
  if (S.focus.kind === 'state') {
    const s = S.focus.key, p = stateProps[s];
    const has = !!V.states[s];
    const yrs = V.years.filter((y) => y >= 2018);
    const r = M.reg(V, s, 2025, 'all');
    const st = M.stock(V, P, s, 2025, 'all');
    const ops = topOps((row) => D.distState[row[7]] === s);
    el.innerHTML = `<div class="d-head"><div><h2>${esc(s)}</h2><div class="st">State / UT profile</div></div></div>
      <div class="mini-grid">
        <div class="mini"><div class="k">EVs 2025</div><div class="v">${big(r.ev)}</div></div>
        <div class="mini"><div class="k">EV share</div><div class="v">${pct(r.tot ? r.ev / r.tot : 0)}</div></div>
        <div class="mini"><div class="k">EV fleet</div><div class="v">${big(st)}</div></div>
        <div class="mini"><div class="k">CO₂ avoided</div><div class="v">${tonnes(M.avoided(V, P, s, 2025, 'all'))}<small>/yr</small></div></div>
        <div class="mini"><div class="k">Stations</div><div class="v">${fmt(p.ev[0])}</div></div>
        <div class="mini"><div class="k">EVs / connector</div><div class="v">${p.ev[1] ? fmt(st / p.ev[1]) : '–'}</div></div>
      </div>
      ${has ? `<div class="h4">EV share of new registrations</div>
      <div class="chart-legend">${M.SEGS.map((g) => `<span><i style="background:${M.SEG_COLOR[g]}"></i>${M.SEG_LABEL[g]}</span>`).join('')}<span><i style="background:#94a3b8"></i>dashed = scenario</span></div>
      ${lineChart(M.SEGS.flatMap((g) => [{ c: M.SEG_COLOR[g], v: [...yrs, 2026, 2027, 2028, 2029, 2030].map((y) => (y <= 2025 ? M.share(V, P, s, y, g) : null)) }, { c: M.SEG_COLOR[g], dash: 1, v: [...yrs, 2026, 2027, 2028, 2029, 2030].map((y) => (y >= 2025 ? M.share(V, P, s, y, g) : null)) }]), [...yrs, 2026, 2027, 2028, 2029, 2030], { f: (v) => fmt(v * 100) + '%', split: 2025 })}
      <div class="h4">EV registrations by segment</div>
      <table class="spec">${M.SEGS.map((g) => { const a = M.reg(V, s, 2025, g), b = M.reg(V, s, 2024, g); return `<tr><td>${M.SEG_LABEL[g]}</td><td>${fmt(a.ev)} <small style="color:var(--muted)">(${pct(a.tot ? a.ev / a.tot : 0)} share, ${b.ev ? (a.ev >= b.ev ? '+' : '') + pct(a.ev / b.ev - 1, 0) : '–'} y/y)</small></td></tr>`; }).join('')}</table>
      <div class="h4">2030 · ${esc(M.SCENARIOS[P.scenario].name)}</div>
      <table class="spec"><tr><td>EV share of sales</td><td>${pct(M.share(V, P, s, 2030, 'all'), 0)}</td></tr><tr><td>EV fleet</td><td>${big(M.stock(V, P, s, 2030, 'all'))}</td></tr><tr><td>CO₂ avoided in 2030</td><td>${tonnes(M.avoided(V, P, s, 2030, 'all'))}</td></tr><tr><td>Connectors to hold today's ratio</td><td>${p.ev[1] ? fmt((M.stock(V, P, s, 2030, 'all') / st) * p.ev[1]) : '–'}</td></tr></table>` : '<p class="hint">No Vahan series for this state.</p>'}
      <div class="h4">Top charging operators</div>${ops}`;
  } else {
    const p = distProps[S.focus.key];
    const ops = topOps((row) => row[7] === p.id);
    el.innerHTML = `<div class="d-head"><div><h2>${esc(p.d)}</h2><div class="st">${esc(p.st)} · district</div></div></div>
      <div class="mini-grid">
        <div class="mini"><div class="k">Stations</div><div class="v">${fmt(p.ev[0])}</div></div>
        <div class="mini"><div class="k">Connectors</div><div class="v">${fmt(p.ev[1])}</div></div>
        <div class="mini"><div class="k">Fast ≥50 kW</div><div class="v">${fmt(p.ev[2])}</div></div>
        <div class="mini"><div class="k">Car-capable</div><div class="v">${fmt(p.ev[3])}</div></div>
        <div class="mini"><div class="k">Per 1,000 km²</div><div class="v">${fmt((p.ev[0] / p.area) * 1000, 1)}</div></div>
        <div class="mini"><div class="k">Area</div><div class="v">${fmt(p.area)}<small>km²</small></div></div>
      </div>
      <p class="hint" style="font-size:.74rem;color:var(--muted)">Vahan registrations are published by RTO, not district, so this view shows charging infrastructure only. Click the state for registrations and emissions.</p>
      <div class="h4">Top charging operators</div>${ops}
      <button class="btn-ghost" id="to-state">Open ${esc(p.st)} profile</button>`;
    $('#to-state').onclick = () => focusOn('state', canonState(p.st));
  }
}
function topOps(pred) {
  const c = new Map();
  for (const row of D.stations.rows) if (pred(row)) c.set(row[5], (c.get(row[5]) || 0) + 1);
  const top = [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  if (!top.length) return '<p class="hint">No public stations listed.</p>';
  const max = top[0][1];
  return `<div class="bars">${top.map(([o, n]) => `<div class="b"><span title="${esc(D.stations.ops[o])}">${esc(D.stations.ops[o])}</span><i style="width:${(n / max) * 100}%"></i><em>${n}</em></div>`).join('')}</div>`;
}

// ------------------------------------------------------------------ search
function initSearch() {
  const inp = $('#search'), box = $('#search-results');
  const items = [...Object.keys(stateProps).map((s) => ({ kind: 'state', key: s, label: s, sub: 'State' })), ...Object.values(distProps).map((p) => ({ kind: 'district', key: p.id, label: p.d, sub: p.st }))];
  inp.oninput = () => {
    const q = inp.value.trim().toLowerCase();
    if (q.length < 2) { box.hidden = true; return; }
    const hits = items.filter((i) => i.label.toLowerCase().includes(q)).slice(0, 10);
    box.innerHTML = hits.map((h, i) => `<button data-i="${i}">${esc(h.label)} <span>${esc(h.sub)}</span></button>`).join('');
    box.hidden = !hits.length;
    $$('#search-results button').forEach((b) => (b.onclick = () => {
      const h = hits[+b.dataset.i]; box.hidden = true; inp.value = h.label;
      if (h.kind === 'district' && S.geo !== 'district') { S.geo = 'district'; $('#geo').value = 'district'; $('#geo').onchange({ target: $('#geo') }); }
      focusOn(h.kind, h.key);
    }));
  };
}

// ------------------------------------------------------------------ info popovers
function initInfo() {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.info');
    const pop = $('#popover');
    if (!b) { if (!e.target.closest('#popover')) pop.hidden = true; return; }
    e.preventDefault(); e.stopPropagation();
    const t = INFO[b.dataset.info]; if (!t) return;
    pop.innerHTML = `<button class="x" aria-label="Close">×</button><b>${t[0]}</b><p>${t[1]}</p>`;
    pop.hidden = false;
    const r = b.getBoundingClientRect();
    pop.style.left = Math.min(window.innerWidth - 340, r.left) + 'px';
    pop.style.top = r.bottom + 6 + 'px';
    pop.querySelector('.x').onclick = () => (pop.hidden = true);
  });
}

// ------------------------------------------------------------------ live air quality
const AQ_BANDS = [[30, '#1a9850', 'Good'], [60, '#91cf60', 'Satisfactory'], [90, '#e6c619', 'Moderate'], [120, '#f28c28', 'Poor'], [250, '#d7301f', 'Very poor'], [1e9, '#7f0000', 'Severe']];
async function aqToggle() {
  const on = $('#ov-aq').checked;
  if (!on) { if (aqLayer) map.removeLayer(aqLayer); render(); return; }
  if (!aqLayer) {
    const cs = D.cities.slice(0, 60);
    const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${cs.map((c) => c[1]).join(',')}&longitude=${cs.map((c) => c[2]).join(',')}&current=pm2_5,pm10,nitrogen_dioxide&timezone=Asia%2FKolkata`;
    try {
      const res = await fetch(url).then((r) => r.json());
      const arr = Array.isArray(res) ? res : [res];
      aqLayer = L.layerGroup(arr.map((r, i) => {
        const v = r.current?.pm2_5; if (v == null) return null;
        const band = AQ_BANDS.find((b) => v <= b[0]);
        D.aqTime = r.current.time?.replace('T', ' ') + ' IST';
        const ic = L.divIcon({ className: '', html: `<div class="aq-pin" style="width:24px;height:24px;background:${band[1]}">${Math.round(v)}</div>`, iconSize: [24, 24] });
        return L.marker([cs[i][1], cs[i][2]], { icon: ic, pane: 'labels' }).bindPopup(`<b>${esc(cs[i][0])}</b><br>PM2.5 ${fmt(v, 0)} µg/m³ (${band[2]})<br>PM10 ${fmt(r.current.pm10, 0)} · NO₂ ${fmt(r.current.nitrogen_dioxide, 0)} µg/m³<br><small>CAMS forecast via Open-Meteo, ${esc(D.aqTime)}</small>`);
      }).filter(Boolean));
    } catch (e) {
      $('#ov-aq').checked = false; ovSummary();
      alertLegend('Live air quality could not be loaded (Open-Meteo unreachable).');
      return;
    }
  }
  aqLayer.addTo(map);
  render();
}
function alertLegend(msg) { $('#legend').insertAdjacentHTML('beforeend', `<div class="kv-note" style="color:var(--red)">${esc(msg)}</div>`); }
function baseToggle() {
  baseLayer = baseLayer || L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', { attribution: '© OpenStreetMap contributors © CARTO', subdomains: 'abcd', maxZoom: 19 });
  if ($('#ov-base').checked) { baseLayer.addTo(map); stateLayer.setStyle({ fillOpacity: 0.55 }); distLayer.setStyle({ fillOpacity: 0.55 }); }
  else { map.removeLayer(baseLayer); stateLayer.setStyle({ fillOpacity: 0.85 }); distLayer.setStyle({ fillOpacity: 0.85 }); }
}

// ------------------------------------------------------------------ scenarios page
function renderScenarios() {
  const V = D.vahan;
  const ctl = $('#sc-controls');
  if (!ctl.dataset.ready) {
    ctl.dataset.ready = 1;
    ctl.innerHTML = `<h2 style="margin-top:0">Pathway</h2><div class="scen-cards" id="sc-cards" style="grid-template-columns:1fr">${Object.entries(M.SCENARIOS).map(([k, s]) => `<button data-k="${k}"><b>${s.name}</b><span>${s.desc}</span></button>`).join('')}</div>
      <label class="dd"><span class="dd-l">Vehicle market growth per year</span><select id="sc-growth">${[0, 2, 3, 4, 5, 6, 7, 8, 10].map((v) => `<option value="${v}">${v}%</option>`).join('')}</select></label>
      <p class="hint" style="font-size:.76rem;color:var(--muted)">Grid factors, km per year and losses are set under <b>Emissions levers</b> on the Map page and apply here too.</p>`;
    $$('#sc-cards button').forEach((b) => (b.onclick = () => { P.scenario = b.dataset.k; $('#scenario').value = P.scenario; leversChanged(); }));
    $('#sc-growth').onchange = (e) => { P.growth = +e.target.value; leversChanged(); };
  }
  $('#sc-growth').value = P.growth;
  $$('#sc-cards button').forEach((b) => b.classList.toggle('on', b.dataset.k === P.scenario));
  const yrs = []; for (let y = 2018; y <= 2030; y++) yrs.push(y);
  let cum = 0; for (let y = 2026; y <= 2030; y++) cum += M.avoided(V, P, null, y, 'all');
  $('#sc-kpis').innerHTML = [
    kpi('EV share of sales 2030', pct(M.share(V, P, null, 2030, 'all'), 0)),
    kpi('EV fleet 2030', big(M.stock(V, P, null, 2030, 'all'))),
    kpi('CO₂ avoided in 2030', tonnes(M.avoided(V, P, null, 2030, 'all')), true),
    kpi('Cumulative 2026–2030', tonnes(cum)),
  ].join('');
  $('#sc-leg1').innerHTML = M.SEGS.map((g) => `<span><i style="background:${M.SEG_COLOR[g]}"></i>${M.SEG_LABEL[g]}</span>`).join('') + `<span><i style="background:${M.SEG_COLOR.all}"></i>All</span><span>Vahan actuals to 2025, scenario after</span>`;
  $('#sc-share').outerHTML = bigChart('sc-share', yrs, [...M.SEGS, 'all'].map((g) => ({ c: M.SEG_COLOR[g], v: yrs.map((y) => M.share(V, P, null, y, g)) })), (v) => fmt(v * 100) + '%');
  // stacked-ish CO2 by segment (lines incl. total), compare scenarios for total
  const save = P.scenario;
  const comp = Object.keys(M.SCENARIOS).map((k) => { P.scenario = k; M.clearCache(); return { k, v: yrs.map((y) => M.avoided(V, P, null, y, 'all') / 1e6) }; });
  P.scenario = save; M.clearCache();
  const cols = { trend: '#94a3b8', policy: '#1f3663', ambitious: '#13322c' };
  $('#sc-leg2').innerHTML = comp.map((c) => `<span><i style="background:${cols[c.k]}"></i>${M.SCENARIOS[c.k].name}${c.k === P.scenario ? ' (selected)' : ''}</span>`).join('');
  $('#sc-co2').outerHTML = bigChart('sc-co2', yrs, comp.map((c) => ({ c: cols[c.k], v: c.v, w: c.k === P.scenario ? 3 : 1.6 })), (v) => fmt(v, 0));
  // table
  const rows = Object.keys(V.states).map((s) => ({ s, sh25: M.share(V, P, s, 2025, 'all'), sh30: M.share(V, P, s, 2030, 'all'), fl: M.stock(V, P, s, 2030, 'all'), co2: M.avoided(V, P, s, 2030, 'all'), co25: M.avoided(V, P, s, 2025, 'all') })).sort((a, b) => b.co2 - a.co2);
  $('#sc-table').innerHTML = `<table class="tbl"><thead><tr><th>State</th><th class="num">EV share 2025</th><th class="num">EV share 2030</th><th class="num">EV fleet 2030</th><th class="num">CO₂ avoided 2025</th><th class="num">CO₂ avoided 2030</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r.s)}</td><td class="num">${pct(r.sh25)}</td><td class="num">${pct(r.sh30, 0)}</td><td class="num">${big(r.fl)}</td><td class="num">${tonnes(r.co25)}</td><td class="num">${tonnes(r.co2)}</td></tr>`).join('')}</tbody></table>`;
}
function bigChart(id, years, series, f) {
  const W = 900, H = 300, P = { l: 50, r: 16, t: 12, b: 26 };
  const max = Math.max(...series.flatMap((s) => s.v)) * 1.08 || 1;
  const x = (i) => P.l + (i / (years.length - 1)) * (W - P.l - P.r);
  const y = (v) => H - P.b - (v / max) * (H - P.t - P.b);
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = (max * i) / 4; g += `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" stroke="#eee7d6"/><text x="${P.l - 6}" y="${y(v) + 4}" text-anchor="end">${f(v)}</text>`; }
  years.forEach((yr, i) => (g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${yr}</text>`));
  const i25 = years.indexOf(2025);
  g += `<rect x="${x(i25)}" y="${P.t}" width="${x(years.length - 1) - x(i25)}" height="${H - P.t - P.b}" fill="#f5e8c9" opacity=".35"/><text x="${x(i25) + 6}" y="${P.t + 12}" style="font-weight:700">Scenario →</text>`;
  for (const s of series) g += `<polyline fill="none" stroke="${s.c}" stroke-width="${s.w || 2.2}" points="${s.v.map((v, i) => x(i) + ',' + y(v)).join(' ')}"/>`;
  return `<svg class="sc-chart" id="${id}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${g}</svg>`;
}

// ------------------------------------------------------------------ CSV
function downloadCSV() {
  const V = D.vahan;
  const head = ['state', 'ev_reg_2025', 'ev_share_2025', 'ev_fleet_2025', 'co2_avoided_2025_t', 'public_stations', 'connectors', 'fast_dc_50kw', 'scenario', 'ev_share_2030', 'ev_fleet_2030', 'co2_avoided_2030_t'];
  const rows = Object.keys(stateProps).sort().map((s) => { const p = stateProps[s]; const r = M.reg(V, s, 2025, 'all'); return [s, r.ev, (r.tot ? r.ev / r.tot : 0).toFixed(4), Math.round(M.stock(V, P, s, 2025, 'all')), Math.round(M.avoided(V, P, s, 2025, 'all')), p.ev[0], p.ev[1], p.ev[2], P.scenario, M.share(V, P, s, 2030, 'all').toFixed(4), Math.round(M.stock(V, P, s, 2030, 'all')), Math.round(M.avoided(V, P, s, 2030, 'all'))]; });
  const csv = [head, ...rows].map((r) => r.map((c) => (typeof c === 'string' && c.includes(',') ? `"${c}"` : c)).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = 'india_mobility_states.csv'; a.click();
}

// ------------------------------------------------------------------ router
function route() {
  const page = (location.hash.match(/#\/(\w+)/) || [])[1] || 'dashboard';
  $$('.page').forEach((p) => p.classList.toggle('active', p.id === 'page-' + page));
  $$('.main-nav a').forEach((a) => a.classList.toggle('active', a.dataset.page === page));
  if (page === 'dashboard') setTimeout(() => { map.invalidateSize(); if (!map._fitted) { map._fitted = 1; fitIndia(); } }, 0);
  if (page === 'scenarios') renderScenarios();
}

(async function main() {
  try {
    await load();
  } catch (e) {
    $('#load-text').textContent = 'Could not load data: ' + e.message;
    return;
  }
  initMap();
  initControls();
  renderWorks($('#works-body'), D.vahan);
  renderMethod($('#method-body'), M);
  renderSources($('#sources-body'));
  render();
  renderProfile();
  ovSummary();
  window.addEventListener('hashchange', route);
  route();
  $('#loading').style.display = 'none';
})();
