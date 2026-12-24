import * as M from './model.js';
import { INFO, renderWorks, renderMethod, renderSources } from './pages.js';
import { MobilityMap, CHG_COLORS } from './map.js';
import * as X from './extra.js';
import { Measure } from './measure.js';
import { initAssistant } from './assistant.js';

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
const pct = (v, d = 1) => (v == null || !isFinite(v) ? '–' : fmt(v * 100, d) + '%');

const D = {};            // loaded data
const P = { ...M.DEFAULTS };
const S = { layer: 'ev_share', geo: 'state', year: 2026, seg: 'all', focus: null };
let MM, aqPoints = null, pendingView = null;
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
  ev_per_chg: { name: 'EVs on the road per public connector', geo: ['state'], seg: true, reverse: true, val: (s, p) => (p.ev[1] ? M.stock(D.vahan, P, s, M.LAST, S.seg) / p.ev[1] : null), f: (v) => fmt(v, 0) },
  s2030: { name: 'Scenario: EV share of sales in 2030', geo: ['state'], seg: true, val: (s) => M.share(D.vahan, P, s, 2030, S.seg), f: (v) => pct(v, 0) },
  co2_2030: { name: 'Scenario: CO₂ avoided in 2030 (t/yr)', geo: ['state'], seg: true, val: (s) => M.avoided(D.vahan, P, s, 2030, S.seg), f: tonnes },
  pm: { name: 'Tailpipe PM2.5 avoided by EVs (t/yr)', geo: ['state'], yr: true, seg: true, val: (s) => M.pollutant(D.vahan, P, s, S.year, S.seg, 'pm'), f: (v) => fmt(v, 1) + ' t' },
  nox: { name: 'Tailpipe NOx avoided by EVs (t/yr)', geo: ['state'], yr: true, seg: true, val: (s) => M.pollutant(D.vahan, P, s, S.year, S.seg, 'nox'), f: (v) => fmt(v, 0) + ' t' },
  gap_score: { name: 'Charging gap priority score (0–100)', geo: ['district'], val: (s, p) => D.gaps?.score_by_id[p.id] ?? null, f: (v) => fmt(v, 0) },
  gap_unc: { name: 'Corridor km > 25 km from a fast charger', geo: ['state', 'district'], val: (s, p) => (s ? X.stateGaps()[s]?.unc : p.gap?.[1]) || null, f: (v) => fmt(v) + ' km' },
  gap_cov: { name: 'Corridor within 25 km of a fast charger', geo: ['state'], val: (s) => { const g = X.stateGaps()[s]; return g && g.km > 50 ? 1 - g.unc / g.km : null; }, f: (v) => pct(v, 0) },
  pol_age: { name: 'Years with a state EV policy', geo: ['state'], yr: true, val: (s) => { const v = X.policyYears(s, S.year); return v > 0 ? v : null; }, f: (v) => fmt(v, 1) + ' yrs' },
};
const RAMP = ['#fff6d5', '#fde9a6', '#fbd36b', '#f0ab00', '#d97f0e', '#a8560f', '#6b3410'];
const DIVERGE = ['#b2182b', '#ef8a62', '#fddbc7', '#f2f2f2', '#d1e5f0', '#67a9cf', '#2166ac'];

// ------------------------------------------------------------------ boot
async function load() {
  const files = ['vahan.json', 'states.geojson', 'districts.geojson', 'stations.json', 'roads.geojson', 'rail.geojson', 'cities.json', 'gaps.json'];
  let done = 0;
  const res = await Promise.all(files.map((f) => fetch('data/' + f).then((r) => r.json()).then((j) => { done++; $('#load-bar').style.width = (10 + (90 * done) / files.length) + '%'; return j; })));
  [D.vahan, D.states, D.districts, D.stations, D.roads, D.rail, D.cities, D.gaps] = res;
  // every city and town in the WRI India ASCENT city master list (optional file)
  try { const a = await fetch('data/ascent_cities.json').then((r) => r.json()); D.towns = a.rows.map((r) => ({ n: r[0], la: r[1], lo: r[2], st: a.states[r[3]], d: r[4], approx: !!r[5] })); } catch { D.towns = []; }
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
  $('.yr-ticks').innerHTML = `<span>2016</span><span>2021</span><span>${M.LAST}</span>`;
  $('#year').max = M.LAST; $('#year').value = S.year; $('#year-v').textContent = yLabel(S.year);
  $('#year-play').onclick = playYears;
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
  $('#year').oninput = (e) => { stopPlay(); S.year = +e.target.value; $('#year-v').textContent = yLabel(S.year); render(); };
  $('#seg').onchange = (e) => { S.seg = e.target.value; render(); };
  $('#scenario').onchange = (e) => { P.scenario = e.target.value; leversChanged(); };
  ['ef', 'ef30', 'loss', 'wtt', 'vkt2', 'vkt3', 'vkt4', 'vktb', 'vktg', 'disp3'].forEach((k) => ($('#' + k).onchange = (e) => { P[k] = +e.target.value; leversChanged(); }));
  $('#btn-reset').onclick = () => { Object.assign(P, M.DEFAULTS); syncLevers(); leversChanged(); };
  $('#ctrl-min').onclick = () => $('#ctrl').classList.toggle('min');
  $('#drawer-x').onclick = () => { $('#drawer').classList.remove('open'); $('#drawer-open').hidden = false; };
  $('#drawer-open').onclick = () => { $('#drawer').classList.add('open'); $('#drawer-open').hidden = true; };
  $$('.drawer .tabs button[data-tab]').forEach((b) => (b.onclick = () => {
    $$('.drawer .tabs button[data-tab]').forEach((x) => x.classList.toggle('active', x === b));
    $$('.drawer .tab-pane').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + b.dataset.tab));
  }));
  $('#btn-fit').onclick = () => MM.fitIndia();
  $('#btn-csv').onclick = downloadCSV;
  // overlays
  const ov = OV;
  for (const id in ov) $('#' + id).onchange = (e) => { MM.set(ov[id], e.target.checked); if (id === 'ov-bldg' && e.target.checked && MM.map.getZoom() < 14) flyStreet(); ovSummary(); renderLegend2(); };
  $('#ov-aq').onchange = () => { aqToggle(); ovSummary(); };
  $('#basemap').onchange = (e) => { MM.setBase(e.target.value); writeHash(); };
  $('#btn-link').onclick = copyLink;
  $('#btn-3d').onclick = (e) => { e.target.classList.toggle('on', MM.tilt()); writeHash(); };
  const MAJOR = ['Delhi', 'Mumbai', 'Bengaluru', 'Chennai', 'Kolkata', 'Hyderabad', 'Pune', 'Ahmedabad', 'Jaipur', 'Lucknow', 'Surat', 'Kochi', 'Chandigarh', 'Indore', 'Bhopal', 'Patna'];
  const byName = Object.fromEntries(D.cities.map((c) => [c[0], c]));
  const opt = (c) => `<option value="m:${esc(c[0])}">${esc(c[0])}</option>`;
  const byState = {};
  D.towns.forEach((t, i) => (byState[t.st] ||= []).push(i));
  const townOpts = Object.keys(byState).sort().map((st) => `<optgroup label="${esc(st)} (${byState[st].length})">${byState[st].map((i) => `<option value="t:${i}">${esc(D.towns[i].n)}${D.towns[i].approx ? ' (district area)' : ''}</option>`).join('')}</optgroup>`).join('');
  $('#city-jump').innerHTML = `<option value="">Pick a city…</option><optgroup label="Major cities">${MAJOR.filter((n) => byName[n]).map((n) => opt(byName[n])).join('')}</optgroup>` + (townOpts || `<optgroup label="All cities (A–Z)">${[...D.cities].sort((x, y) => x[0].localeCompare(y[0])).map(opt).join('')}</optgroup>`);
  $('#city-jump').onchange = (e) => {
    const v = e.target.value;
    if (v.startsWith('t:')) flyTown(D.towns[+v.slice(2)]);
    else { const c = byName[v.slice(2)]; if (c) MM.flyStreet(c[2], c[1]); }
  };
  document.addEventListener('click', (e) => { const d = $('#overlays'); if (d.open && !d.contains(e.target)) d.open = false; });
  initSearch();
  initInfo();
}
const OV = { 'ov-chg': 'chg', 'ov-chg-fast': 'fast', 'ov-chg-car': 'car', 'ov-hex': 'hex', 'ov-heat': 'heat', 'ov-gap': 'gap', 'ov-nh': 'nh', 'ov-rail': 'rail', 'ov-metro': 'metro', 'ov-bldg': 'bldg', 'ov-shade': 'shade', 'ov-city': 'city', 'ov-choro': 'choro' };
// ------------------------------------------------------------------ year player
let playT = null;
function stopPlay() { if (playT) { clearInterval(playT); playT = null; $('#year-play').textContent = '▶'; $('#year-play').classList.remove('on'); } }
function playYears() {
  if (playT) { stopPlay(); return; }
  if (!LAYERS[S.layer].yr) { S.layer = 'ev_share'; $('#layer').value = S.layer; }
  if (S.year >= M.LAST) S.year = 2015;
  $('#year-play').textContent = '❚❚'; $('#year-play').classList.add('on');
  const step = () => {
    if (S.year >= M.LAST) { stopPlay(); return; }
    S.year++; $('#year').value = S.year; $('#year-v').textContent = yLabel(S.year); render();
  };
  step(); playT = setInterval(step, 1100);
}
// ------------------------------------------------------------------ shareable links
// #/dashboard?l=layer&y=year&g=seg&geo=state&f=state:Kerala&sc=policy&b=light&ov=chg,nh&v=lng,lat,zoom&t=1
function writeHash() {
  if (!MM || !$('#page-dashboard').classList.contains('active')) return;
  const c = MM.map.getCenter();
  const q = new URLSearchParams({ l: S.layer, y: S.year, g: S.seg, geo: S.geo, sc: P.scenario, b: MM.base, ov: Object.keys(OV).filter((id) => $('#' + id).checked).map((id) => OV[id]).join(','), v: [c.lng.toFixed(3), c.lat.toFixed(3), MM.map.getZoom().toFixed(1)].join(',') });
  if (S.focus) q.set('f', S.focus.kind + ':' + S.focus.key);
  if (MM.is3d) q.set('t', 1);
  history.replaceState(null, '', '#/dashboard?' + q.toString());
}
function readHash() {
  const [path, qs] = location.hash.split('?');
  if (!qs || !/dashboard/.test(path || '')) return null;
  const q = new URLSearchParams(qs);
  if (q.get('l') && LAYERS[q.get('l')]) S.layer = q.get('l');
  if (q.get('geo') === 'district' || q.get('geo') === 'state') S.geo = q.get('geo');
  if (!LAYERS[S.layer].geo.includes(S.geo)) S.geo = LAYERS[S.layer].geo[0];
  const y = +q.get('y'); if (y >= 2016 && y <= M.LAST) S.year = y;
  if (q.get('g') && M.SEGS.concat('all').includes(q.get('g'))) S.seg = q.get('g');
  if (q.get('sc') && M.SCENARIOS[q.get('sc')]) P.scenario = q.get('sc');
  const f = q.get('f');
  if (f) { const [kind, ...rest] = f.split(':'); const key = kind === 'district' ? +rest.join(':') : rest.join(':'); if ((kind === 'state' && stateProps[key]) || (kind === 'district' && distProps[key])) S.focus = { kind, key }; }
  return q;
}
function applyHashView(q) {
  if (!q) return false;
  if (q.get('ov') != null) { const on = q.get('ov').split(','); for (const id in OV) { const el = $('#' + id); el.checked = on.includes(OV[id]); MM.opts[OV[id]] = el.checked; } MM.apply(); ovSummary(); }
  if (q.get('b') && q.get('b') !== MM.base && ['light', 'clear', 'streets', 'dark', 'none'].includes(q.get('b'))) { $('#basemap').value = q.get('b'); MM.setBase(q.get('b')); }
  if (q.get('t') === '1' && !MM.is3d) $('#btn-3d').classList.toggle('on', MM.tilt());
  const v = (q.get('v') || '').split(',').map(Number);
  if (v.length === 3 && v.every(isFinite)) { MM.map.jumpTo({ center: [v[0], v[1]], zoom: v[2], pitch: MM.is3d ? 50 : 0 }); return true; }
  if (S.focus) { MM.fitFeature(S.focus.kind, S.focus.key); openDrawer('profile'); return true; }
  return false;
}
async function copyLink() {
  writeHash();
  const url = location.href;
  try { await navigator.clipboard.writeText(url); flash('Link copied'); } catch (e) { prompt('Copy this link', url); }
}
function flash(msg) {
  const b = $('#btn-link'), t = b.textContent; b.textContent = msg; b.classList.add('on');
  setTimeout(() => { b.textContent = t; b.classList.remove('on'); }, 1600);
}
// open the map with a given view (used by the gaps and policy pages)
function goMap(o) {
  location.hash = '#/dashboard';
  setTimeout(() => {
    if (o.gap) { $('#ov-gap').checked = true; MM.set('gap', true); ovSummary(); }
    if (o.geo && o.geo !== S.geo) { S.geo = o.geo; $('#geo').value = o.geo; $('#geo').onchange({ target: $('#geo') }); }
    if (o.layer) { S.layer = o.layer; $('#layer').value = o.layer; }
    render();
    if (o.focus) focusOn(o.focus[0], o.focus[1]);
    else if (o.center) MM.map.flyTo({ center: o.center, zoom: o.zoom || 8, duration: 1500 });
    writeHash();
  }, 60);
}
const yLabel = (y) => (M.PARTIAL && y === M.LAST ? y + ' (to date)' : String(y));
const YRS2 = (yrs) => { const o = [...yrs]; for (let y = yrs[yrs.length - 1] + 1; y <= M.HORIZON; y++) o.push(y); return o; };
const SSEGS = () => M.SEGS.filter((g) => !M.NAT_ONLY.includes(g));
// towns placed only at their district centre open at district zoom, not street level
function flyTown(t) { if (t.approx) MM.map.flyTo({ center: [t.lo, t.la], zoom: 10.5, pitch: 0, bearing: 0, duration: 2500 }); else MM.flyStreet(t.lo, t.la); }
function flyStreet() { const c = D.cities.find((x) => x[0] === 'Bengaluru'); MM.flyStreet(c ? c[2] : 77.6408, c ? c[1] : 12.9719); }
function renderLegend2() { render(); }
function syncLevers() {
  $('#scenario').value = P.scenario;
  ['ef', 'ef30', 'loss', 'wtt', 'vkt2', 'vkt3', 'vkt4', 'vktb', 'vktg', 'disp3'].forEach((k) => {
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
function ovSummary() {
  const names = { 'ov-chg': 'Charging', 'ov-hex': '3D hexagons', 'ov-heat': 'Heatmap', 'ov-gap': 'Gaps', 'ov-nh': 'Corridors', 'ov-rail': 'Rail', 'ov-metro': 'Metro', 'ov-bldg': 'Buildings', 'ov-shade': 'Terrain', 'ov-city': 'Cities', 'ov-aq': 'Air quality' };
  const on = Object.keys(names).filter((k) => $('#' + k).checked).map((k) => names[k]);
  $('#ov-sum').textContent = on.length ? on.join(' · ') : 'None';
}

// ------------------------------------------------------------------ map
function initMap() {
  MM = window.__mm = new MobilityMap('map', D, {
    tip: (pt, kind, k) => {
      const t = $('#tip');
      if (!pt) { t.hidden = true; return; }
      const p = kind === 'state' ? stateProps[k] : distProps[k];
      if (!p) return;
      const name = kind === 'state' ? k : `${p.d}, ${p.st}`;
      t.innerHTML = `<b>${esc(name)}</b><br><span class="m">${LAYERS[S.layer].f(valueFor(kind, k))}</span> ${esc(LAYERS[S.layer].name.toLowerCase())}`;
      t.hidden = false; t.style.left = pt.x + 'px'; t.style.top = pt.y + 'px';
    },
    click: (kind, k) => { S.focus = { kind, key: k }; renderProfile(); openDrawer('profile'); writeHash(); },
    gapTip: (pt, p) => {
      const t = $('#tip');
      if (!pt) { t.hidden = true; return; }
      t.innerHTML = `<b>${fmt(p.d, 0)} km</b> to the nearest fast DC charger (≥ 50 kW)<br><span class="m">${fmt(p.d2, 0)} km</span> to any DC charger`;
      t.hidden = false; t.style.left = pt.x + 'px'; t.style.top = pt.y + 'px';
    },
    stationHTML: (i) => {
      const [la, lo, kw, cls, dc, op, guns, did, city] = D.stations.rows[i];
      const cl = [cls & 1 && '2W', cls & 2 && '3W', cls & 4 && 'Car', cls & 8 && 'Bus'].filter(Boolean).join(', ');
      return `<b>${esc(D.stations.ops[op])}</b><br>${esc(city)}${did ? ', ' + esc(distProps[did]?.d || '') : ''}<br>Max ${fmt(kw, 1)} kW ${dc ? 'DC' : 'AC'} · ${guns} connector${guns === 1 ? '' : 's'}<br>Serves: ${cl || '–'}<br><a href="https://www.google.com/maps/search/?api=1&query=${la},${lo}" target="_blank" rel="noopener">Open in Google Maps</a>`;
    },
  });
}
let hashT;
function hookMove() { MM.map.on('moveend', () => { clearTimeout(hashT); hashT = setTimeout(writeHash, 400); }); }
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function valueFor(kind, k) {
  const d = LAYERS[S.layer];
  if (d.seg && M.NAT_ONLY.includes(S.seg) && !S.layer.startsWith('chg')) return null;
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
  $('#year').disabled = !d.yr; $('#year-play').disabled = false; $('.yr-row').classList.toggle('off', !d.yr);
  $('#seg').disabled = !d.seg;
  const useDist = S.geo === 'district';
  MM.set('geo', S.geo);
  const keys = useDist ? Object.keys(distProps).map(Number) : Object.keys(stateProps);
  const entries = keys.map((k) => [k, valueFor(useDist ? 'district' : 'state', k)]);
  let br, ramp;
  if (d.diverge) {
    ramp = DIVERGE; br = [-0.25, -0.1, -0.01, 0.01, 0.25, 0.75];
  } else {
    ramp = d.reverse ? [...RAMP].reverse() : RAMP;
    br = breaks(entries.map((e) => e[1]).filter((v) => v > 0));
  }
  const cols = {};
  for (const [k, v] of entries) cols[k] = v == null || (!d.diverge && !(v > 0)) ? '#e7e5df' : ramp[classOf(v, br)];
  MM.setColors(useDist ? 'district' : 'state', cols);
  renderLegend(d, br, ramp);
  renderKPIs();
  renderRank(entries);
  if (S.focus) renderProfile();
  const sc = M.SCENARIOS[P.scenario];
  $('#scen-ex').textContent = sc.desc;
  $('#scen-pill').textContent = 'Scenario: ' + sc.short;
  writeHash();
  $('#scope-line').innerHTML = `<b>${esc(d.name)}</b>${d.yr ? ' · ' + yLabel(S.year) : ''}${d.seg ? ' · ' + M.SEG_LABEL[S.seg] : ''}. Vahan registrations by state${M.PARTIAL ? ' (' + M.LAST + ' to ' + M.PARTIAL.asof + ')' : ''}; Telangana and some states joined Vahan late, so early years undercount. Charging = BEE list to 26 Oct 2025.`;
}
function renderLegend(d, br, ramp) {
  const f = d.f;
  let labels = '';
  if (br.length) labels = `<div class="ramp-labels"><span>${f(br[0])}</span><span>${f(br[Math.floor(br.length / 2)])}</span><span>${f(br[br.length - 1])}</span></div>`;
  const chg = $('#ov-chg').checked ? `<div class="cat-legend"><div><span class="sw" style="background:${CHG_COLORS.slow}"></span>AC / slow</div><div><span class="sw" style="background:${CHG_COLORS.dc}"></span>DC &lt; 50 kW</div><div><span class="sw" style="background:${CHG_COLORS.fast}"></span>DC ≥ 50 kW</div><div><span class="sw" style="background:#1f2937;height:3px;border-radius:0"></span>National corridor</div></div>` : '';
  const gap = $('#ov-gap').checked ? `<div class="kv-note"><b>Highway distance to nearest fast DC (≥ 50 kW)</b></div><div class="cat-legend"><div><span class="sw" style="background:#16a34a;height:4px;border-radius:0"></span>≤ 25 km</div><div><span class="sw" style="background:#f0ab00;height:4px;border-radius:0"></span>25–50</div><div><span class="sw" style="background:#ea580c;height:4px;border-radius:0"></span>50–100</div><div><span class="sw" style="background:#b91c1c;height:4px;border-radius:0"></span>&gt; 100 km</div></div>` : '';
  const metro = $('#ov-metro').checked ? `<div class="kv-note">Metro lines in Delhi, Mumbai, Bengaluru, Chennai, Kolkata and Hyderabad, © OpenStreetMap contributors (June 2026).</div>` : '';
  const aq = $('#ov-aq').checked ? `<div class="kv-note"><span class="live-dot"></span>PM2.5 now (µg/m³, CAMS model via Open-Meteo), coloured on CPCB NAQI bands. ${D.aqTime ? 'Updated ' + esc(D.aqTime) : ''}</div>` : '';
  $('#legend').innerHTML = `<div class="t">${esc(d.name)}</div><div class="ramp" style="background:linear-gradient(90deg,${ramp.join(',')})"></div>${labels}${chg}${gap}${metro}${aq}`;
}
function kpi(k, v, accent) { return `<div class="kpi${accent ? ' accent' : ''}"><div class="k">${k}</div><div class="v">${v}</div></div>`; }
function renderKPIs() {
  const y = S.year, seg = S.seg, V = D.vahan;
  const r = M.reg(V, null, y, seg);
  const tot = Object.values(stateProps).reduce((a, p) => [a[0] + p.ev[0], a[1] + p.ev[1], a[2] + p.ev[2]], [0, 0, 0]);
  $('#kpis').innerHTML = [
    kpi(`EVs registered ${yLabel(y)}`, big(r.ev)),
    kpi('EV share', pct(r.tot ? r.ev / r.tot : null)),
    kpi('EV fleet', big(M.stock(V, P, null, y, seg))),
    kpi(`CO₂ avoided ${yLabel(y)}`, tonnes(M.avoided(V, P, null, y, seg)), true),
    kpi('Public stations', fmt(tot[0])),
    kpi('Fast DC ≥50 kW', fmt(tot[2])),
    kpi(`EV share 2030`, pct(M.NAT_ONLY.includes(seg) ? null : M.share(V, P, null, 2030, seg), 0)),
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
  MM.fitFeature(kind, k);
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
  if (opts.mark && years.indexOf(opts.mark) >= 0) { const i = years.indexOf(opts.mark); g += `<line x1="${x(i)}" x2="${x(i)}" y1="${P.t}" y2="${H - P.b}" stroke="#111" stroke-width="1.4"/><text x="${x(i) + 3}" y="${P.t + 9}" style="font-weight:700;fill:#111">policy</text>`; }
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
    const yrs = V.years.filter((y) => y >= 2018 && y <= M.LAST);
    const r = M.reg(V, s, M.LAST, 'all');
    const st = M.stock(V, P, s, M.LAST, 'all');
    const ops = topOps((row) => D.distState[row[7]] === s);
    el.innerHTML = `<div class="d-head"><div><h2>${esc(s)}</h2><div class="st">State / UT profile</div></div></div>
      <div class="mini-grid">
        <div class="mini"><div class="k">EVs ${M.YL()}</div><div class="v">${big(r.ev)}</div></div>
        <div class="mini"><div class="k">EV share</div><div class="v">${pct(r.tot ? r.ev / r.tot : 0)}</div></div>
        <div class="mini"><div class="k">EV fleet</div><div class="v">${big(st)}</div></div>
        <div class="mini"><div class="k">CO₂ avoided</div><div class="v">${tonnes(M.avoided(V, P, s, M.LAST, 'all'))}<small>/yr</small></div></div>
        <div class="mini"><div class="k">Stations</div><div class="v">${fmt(p.ev[0])}</div></div>
        <div class="mini"><div class="k">EVs / connector</div><div class="v">${p.ev[1] ? fmt(st / p.ev[1]) : '–'}</div></div>
        <div class="mini"><div class="k">PM2.5 avoided</div><div class="v">${fmt(M.pollutant(V, P, s, M.LAST, 'all', 'pm'), 1)}<small>t/yr</small></div></div>
        <div class="mini"><div class="k">NOx avoided</div><div class="v">${fmt(M.pollutant(V, P, s, M.LAST, 'all', 'nox'), 0)}<small>t/yr</small></div></div>
        <div class="mini"><div class="k">Corridor ≤25 km fast DC</div><div class="v">${(() => { const g = X.stateGaps()[s]; return g && g.km ? pct(1 - g.unc / g.km, 0) : '–'; })()}</div></div>
      </div>
      <div class="prof-actions"><button class="btn-primary" id="to-report">Report card (PDF)</button><button class="btn-ghost" id="to-compare">Compare</button><button class="btn-ghost" id="to-tco">EV cost</button></div>
      <p class="pol-line">${X.POLICY[s] ? `<b>EV policy:</b> <a href="${esc(X.POLICY[s].url)}" target="_blank" rel="noopener">${esc(X.POLICY[s].name)}</a>, effective ${X.POLICY[s].date}` : '<b>EV policy:</b> none listed'}</p>
      ${has ? `<div class="h4">EV share of new registrations</div>
      <div class="chart-legend">${SSEGS().map((g) => `<span><i style="background:${M.SEG_COLOR[g]}"></i>${M.SEG_LABEL[g]}</span>`).join('')}<span><i style="background:#94a3b8"></i>dashed = scenario</span></div>
      ${lineChart(SSEGS().flatMap((g) => [{ c: M.SEG_COLOR[g], v: YRS2(yrs).map((y) => (y <= M.LAST ? M.share(V, P, s, y, g) : null)) }, { c: M.SEG_COLOR[g], dash: 1, v: YRS2(yrs).map((y) => (y >= M.LAST ? M.share(V, P, s, y, g) : null)) }]), YRS2(yrs), { f: (v) => fmt(v * 100) + '%', split: M.LAST, mark: X.POLICY[s] ? +X.POLICY[s].date.slice(0, 4) : null })}
      <div class="h4">EV registrations by segment</div>
      <table class="spec">${SSEGS().map((g) => { const a = M.reg(V, s, M.LAST, g), b = M.reg(V, s, M.LAST - 1, g); return `<tr><td>${M.SEG_LABEL[g]}</td><td>${fmt(a.ev)} <small style="color:var(--muted)">(${pct(a.tot ? a.ev / a.tot : 0)} share, ${b.ev ? (a.ev >= b.ev ? '+' : '') + pct(a.ev / b.ev - 1, 0) : '–'} y/y)</small></td></tr>`; }).join('')}</table>
      <div class="h4">2030 · ${esc(M.SCENARIOS[P.scenario].name)}</div>
      <table class="spec"><tr><td>EV share of sales</td><td>${pct(M.share(V, P, s, 2030, 'all'), 0)}</td></tr><tr><td>EV fleet</td><td>${big(M.stock(V, P, s, 2030, 'all'))}</td></tr><tr><td>CO₂ avoided in 2030</td><td>${tonnes(M.avoided(V, P, s, 2030, 'all'))}</td></tr><tr><td>Connectors to hold today's ratio</td><td>${p.ev[1] ? fmt((M.stock(V, P, s, 2030, 'all') / st) * p.ev[1]) : '–'}</td></tr></table>` : '<p class="hint">No Vahan series for this state.</p>'}
      <div class="h4">Top charging operators</div>${ops}`;
    $('#to-report').onclick = () => (location.hash = '#/report?s=' + encodeURIComponent(s));
    $('#to-compare').onclick = () => (location.hash = '#/compare?s=' + encodeURIComponent([s, ...['Kerala', 'Karnataka', 'Delhi'].filter((x) => x !== s)].slice(0, 3).join(',')));
    $('#to-tco').onclick = () => (location.hash = '#/tco?v=2w&s=' + encodeURIComponent(s));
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
        <div class="mini"><div class="k">Corridor km</div><div class="v">${fmt(p.gap?.[0])}</div></div>
        <div class="mini"><div class="k">> 25 km from fast DC</div><div class="v">${fmt(p.gap?.[1])}<small>km</small></div></div>
        <div class="mini"><div class="k">Gap priority</div><div class="v">${fmt(D.gaps?.score_by_id[p.id], 0)}<small>/100</small></div></div>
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
const ALIAS = { 'Bruhat Bengaluru Mahanagara Palike': 'bengaluru bangalore bbmp', 'Greater Mumbai': 'mumbai bombay', 'Greater Hyderabad': 'hyderabad ghmc', 'Gvmc Visakhapatnam': 'visakhapatnam vizag', 'Municipal Corporation Of Delhi': 'delhi mcd', 'Jaipur Greater': 'jaipur', 'Jaipur Heritage': 'jaipur', Mysuru: 'mysore', Bengaluru: 'bangalore', Mumbai: 'bombay', Kolkata: 'calcutta', Chennai: 'madras', Mangaluru: 'mangalore', Belagavi: 'belgaum', Ballari: 'bellary', Vishakhapatnam: 'visakhapatnam vizag', Haora: 'howrah', Allahabad: 'prayagraj', Thiruvananthapuram: 'trivandrum', Kozhikode: 'calicut', Puducherry: 'pondicherry', Vadodara: 'baroda', Varanasi: 'banaras benares', Kalyan: 'dombivli' };
function initSearch() {
  const inp = $('#search'), box = $('#search-results');
  const townNames = new Set(D.towns.map((t) => t.n.toLowerCase()));
  const items = [...D.cities.filter((c) => !townNames.has(c[0].toLowerCase())).map((c) => ({ kind: 'city', key: c, label: c[0], alt: ALIAS[c[0]] || '', sub: 'City · street level' })),
    ...D.towns.map((t) => ({ kind: 'town', key: t, label: t.n, alt: ALIAS[t.n] || '', sub: `${t.d}, ${t.st}${t.approx ? ' · district area' : ''}` })), ...Object.keys(stateProps).map((s) => ({ kind: 'state', key: s, label: s, sub: 'State' })), ...Object.values(distProps).map((p) => ({ kind: 'district', key: p.id, label: p.d, sub: p.st }))];
  inp.oninput = () => {
    const q = inp.value.trim().toLowerCase();
    if (q.length < 2) { box.hidden = true; return; }
    const rank = (i) => { const l = i.label.toLowerCase(); return l === q ? 0 : l.startsWith(q) ? 1 : (i.alt && i.alt.includes(q)) ? 2 : l.includes(q) ? 3 : 9; };
    const hits = items.map((i) => [rank(i), i]).filter((x) => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1].label.length - b[1].label.length).slice(0, 12).map((x) => x[1]);
    box.innerHTML = hits.map((h, i) => `<button data-i="${i}">${esc(h.label)} <span>${esc(h.sub)}</span></button>`).join('');
    box.hidden = !hits.length;
    $$('#search-results button').forEach((b) => (b.onclick = () => {
      const h = hits[+b.dataset.i]; box.hidden = true; inp.value = h.label;
      if (h.kind === 'city') { MM.flyStreet(h.key[2], h.key[1]); return; }
      if (h.kind === 'town') { flyTown(h.key); return; }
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
  if (!on) { MM.setAQ(null); render(); return; }
  if (!aqPoints) {
    const cs = D.cities.slice(0, 60);
    const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${cs.map((c) => c[1]).join(',')}&longitude=${cs.map((c) => c[2]).join(',')}&current=pm2_5,pm10,nitrogen_dioxide&timezone=Asia%2FKolkata`;
    try {
      const res = await fetch(url).then((r) => r.json());
      const arr = Array.isArray(res) ? res : [res];
      aqPoints = arr.map((r, i) => {
        const v = r.current?.pm2_5; if (v == null) return null;
        const band = AQ_BANDS.find((b) => v <= b[0]);
        D.aqTime = (r.current.time || '').replace('T', ' ') + ' IST';
        return { lat: cs[i][1], lng: cs[i][2], v, color: band[1], html: `<b>${esc(cs[i][0])}</b><br>PM2.5 ${fmt(v, 0)} µg/m³ (${band[2]})<br>PM10 ${fmt(r.current.pm10, 0)} · NO₂ ${fmt(r.current.nitrogen_dioxide, 0)} µg/m³<br><small>CAMS forecast via Open-Meteo, ${esc(D.aqTime)}</small>` };
      }).filter(Boolean);
    } catch (e) {
      $('#ov-aq').checked = false; ovSummary();
      alertLegend('Live air quality could not be loaded (Open-Meteo unreachable).');
      return;
    }
  }
  MM.setAQ(aqPoints);
  render();
}
function alertLegend(msg) { $('#legend').insertAdjacentHTML('beforeend', `<div class="kv-note" style="color:#c8102e">${esc(msg)}</div>`); }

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
  $('#sc-leg1').innerHTML = SSEGS().map((g) => `<span><i style="background:${M.SEG_COLOR[g]}"></i>${M.SEG_LABEL[g]}</span>`).join('') + `<span><i style="background:#111"></i>All</span><span>Vahan actuals to ${M.YL()}, scenario after</span>`;
  $('#sc-share').outerHTML = bigChart('sc-share', yrs, [...SSEGS(), 'all'].map((g) => ({ c: g === 'all' ? '#111' : M.SEG_COLOR[g], v: yrs.map((y) => M.share(V, P, null, y, g)) })), (v) => fmt(v * 100) + '%');
  // stacked-ish CO2 by segment (lines incl. total), compare scenarios for total
  const save = P.scenario;
  const comp = Object.keys(M.SCENARIOS).map((k) => { P.scenario = k; M.clearCache(); return { k, v: yrs.map((y) => M.avoided(V, P, null, y, 'all') / 1e6) }; });
  P.scenario = save; M.clearCache();
  const cols = { trend: '#9b9b9b', policy: '#f0ab00', ambitious: '#111111' };
  $('#sc-leg2').innerHTML = comp.map((c) => `<span><i style="background:${cols[c.k]}"></i>${M.SCENARIOS[c.k].name}${c.k === P.scenario ? ' (selected)' : ''}</span>`).join('');
  $('#sc-co2').outerHTML = bigChart('sc-co2', yrs, comp.map((c) => ({ c: cols[c.k], v: c.v, w: c.k === P.scenario ? 3 : 1.6 })), (v) => fmt(v, 0));
  const hp = yrs.map((y) => M.pollutant(V, P, null, y, 'all', 'pm')), hn = yrs.map((y) => M.pollutant(V, P, null, y, 'all', 'nox'));
  $('#sc-leg3').innerHTML = `<span><i style="background:#7c3aed"></i>NOx (left numbers)</span><span><i style="background:#dc2626"></i>PM2.5 × 10 (to share the scale)</span>`;
  $('#sc-health').innerHTML = X.seriesChart(yrs, [{ c: '#7c3aed', v: hn }, { c: '#dc2626', v: hp.map((v) => v * 10) }], (v) => big(v), { h: 240 }) + `<p class="hint" style="font-size:.8rem">${M.YL()}: ${fmt(hp[yrs.indexOf(M.LAST)], 0)} t PM2.5 and ${big(hn[yrs.indexOf(M.LAST)])} t NOx kept out of city air. 2030 (scenario): ${fmt(hp[yrs.length - 1], 0)} t PM2.5 and ${big(hn[yrs.length - 1])} t NOx. Tailpipe only, using ARAI emission factors for the vehicles EVs replace; power-plant emissions from charging are not counted, and they occur away from where most people breathe. Buses and trucks carry most of the NOx gain per vehicle.</p>`;
  $('#sc-hd').innerHTML = `<table class="tbl"><thead><tr><th>Segment</th><th class="num">E-registrations ${M.LAST - 1}</th><th class="num">${M.YL()}</th><th class="num">2030 (scenario)</th><th class="num">Fleet 2030</th><th class="num">CO₂ avoided 2030</th></tr></thead><tbody>${M.NAT_ONLY.concat(M.SEGS.filter((g) => (g === 'bus' || g === 'goods') && !M.NAT_ONLY.includes(g))).map((g) => `<tr><td>${M.SEG_LABEL[g]}</td><td class="num">${fmt(M.reg(V, null, M.LAST - 1, g).ev)}</td><td class="num">${fmt(M.reg(V, null, M.LAST, g).ev)}</td><td class="num">${fmt(M.projReg(V, P, null, 2030, g).ev)}</td><td class="num">${big(M.stock(V, P, null, 2030, g))}</td><td class="num">${tonnes(M.avoided(V, P, null, 2030, g))}</td></tr>`).join('')}</tbody></table><p class="hint" style="font-size:.8rem">${M.NAT_ONLY.length ? 'India totals only. Fleet counts start in 2024, so they undercount older e-buses.' : 'Sum of state-level Vahan series (buses = MPV + HPV, goods = LGV + MGV + HGV), 2019 onwards; e-buses and e-trucks registered before 2019 are not counted in the fleet.'} ${M.NAT_ONLY.length ? '30% goal: 7,500 e-buses a year by 2030 and 30,000 e-trucks; EV30@30: 12,500 e-buses and 45,000 e-trucks; trend: latest growth rate halved.' : '30% goal: e-buses reach 25% and e-trucks 5% of new registrations by 2030 (the 30,000+ e-buses under PM-eBus Sewa and PM E-DRIVE need roughly this pace); EV30@30: 40% and 10% (in line with WRI India’s 50,000-bus goal); trend: the last three years’ pace continues.'}</p>`;
  // table
  const rows = Object.keys(V.states).map((s) => ({ s, sh25: M.share(V, P, s, M.LAST, 'all'), sh30: M.share(V, P, s, 2030, 'all'), fl: M.stock(V, P, s, 2030, 'all'), co2: M.avoided(V, P, s, 2030, 'all'), co25: M.avoided(V, P, s, M.LAST, 'all') })).sort((a, b) => b.co2 - a.co2);
  $('#sc-table').innerHTML = `<table class="tbl"><thead><tr><th>State</th><th class="num">EV share ${M.YL()}</th><th class="num">EV share 2030</th><th class="num">EV fleet 2030</th><th class="num">CO₂ avoided ${M.YL()}</th><th class="num">CO₂ avoided 2030</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r.s)}</td><td class="num">${pct(r.sh25)}</td><td class="num">${pct(r.sh30, 0)}</td><td class="num">${big(r.fl)}</td><td class="num">${tonnes(r.co25)}</td><td class="num">${tonnes(r.co2)}</td></tr>`).join('')}</tbody></table>`;
}
function bigChart(id, years, series, f) {
  const W = 900, H = 300, P = { l: 50, r: 16, t: 12, b: 26 };
  const max = Math.max(...series.flatMap((s) => s.v)) * 1.08 || 1;
  const x = (i) => P.l + (i / (years.length - 1)) * (W - P.l - P.r);
  const y = (v) => H - P.b - (v / max) * (H - P.t - P.b);
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = (max * i) / 4; g += `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" stroke="#eee7d6"/><text x="${P.l - 6}" y="${y(v) + 4}" text-anchor="end">${f(v)}</text>`; }
  years.forEach((yr, i) => (g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${yr}</text>`));
  const i25 = years.indexOf(M.LAST);
  g += `<rect x="${x(i25)}" y="${P.t}" width="${x(years.length - 1) - x(i25)}" height="${H - P.t - P.b}" fill="#f5e8c9" opacity=".35"/><text x="${x(i25) + 6}" y="${P.t + 12}" style="font-weight:700">Scenario →</text>`;
  for (const s of series) g += `<polyline fill="none" stroke="${s.c}" stroke-width="${s.w || 2.2}" points="${s.v.map((v, i) => x(i) + ',' + y(v)).join(' ')}"/>`;
  return `<svg class="sc-chart" id="${id}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${g}</svg>`;
}

// ------------------------------------------------------------------ CSV
function downloadCSV() {
  const V = D.vahan;
  const L0 = M.LAST; const head = ['state', `ev_reg_${L0}`, `ev_share_${L0}`, `ev_fleet_${L0}`, `co2_avoided_${L0}_t`, 'public_stations', 'connectors', 'fast_dc_50kw', 'scenario', 'ev_share_2030', 'ev_fleet_2030', 'co2_avoided_2030_t'];
  const rows = Object.keys(stateProps).sort().map((s) => { const p = stateProps[s]; const r = M.reg(V, s, M.LAST, 'all'); return [s, r.ev, (r.tot ? r.ev / r.tot : 0).toFixed(4), Math.round(M.stock(V, P, s, M.LAST, 'all')), Math.round(M.avoided(V, P, s, M.LAST, 'all')), p.ev[0], p.ev[1], p.ev[2], P.scenario, M.share(V, P, s, 2030, 'all').toFixed(4), Math.round(M.stock(V, P, s, 2030, 'all')), Math.round(M.avoided(V, P, s, 2030, 'all'))]; });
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
  $$('.main-nav a').forEach((a) => a.classList.toggle('active', a.dataset.page === page || (page === 'report' && a.dataset.page === 'compare')));
  if (page === 'dashboard') setTimeout(() => { MM.map.resize(); if (!MM._fitted) { MM._fitted = 1; if (!applyHashView(pendingView)) MM.fitIndia(); pendingView = null; render(); } }, 0);
  if (page === 'scenarios') renderScenarios();
  if (page === 'compare') X.renderCompare();
  if (page === 'gaps') X.renderGaps();
  if (page === 'tco') X.renderTCO();
  if (page === 'policies') X.renderPolicies();
  if (page === 'report') X.renderReport();
  if (page !== 'dashboard') stopPlay();
  const pg = $('#page-' + page); if (pg) pg.scrollTop = 0;
}

(async function main() {
  try {
    await load();
  } catch (e) {
    $('#load-text').textContent = 'Could not load data: ' + e.message;
    return;
  }
  M.setSegs(D.vahan);
  S.year = M.LAST;
  pendingView = readHash();
  [...$('#seg').options].forEach((o) => { if (M.NAT_ONLY.includes(o.value)) o.textContent += ' (India total only)'; });
  initMap();
  initControls();
  X.initExtra({ D, M, P, S, stateProps, distProps, $, $$, fmt, big, pct, tonnes, esc, kpi, focusOn, goMap, canonState });
  $('#geo').value = S.geo; $('#geo').onchange({ target: $('#geo') }); $('#layer').value = S.layer; $('#seg').value = S.seg; $('#scenario').value = P.scenario;
  $('#year').value = S.year; $('#year-v').textContent = yLabel(S.year);
  hookMove();
  new Measure(MM, $('#measure'), $('#btn-measure'));
  $$('.page-scroll').forEach((p) => p.insertAdjacentHTML('beforeend', `<footer class="footer"><b>Mobility India</b><span>EV transition and emissions atlas. Data: Vahan (MoRTH), BEE, CEA, Natural Earth, Open-Meteo. Evidence: WRI India, CEEW, ITDP.</span><a href="https://github.com/ambar5ingh/MObility" target="_blank" rel="noopener">Source code and data pipeline</a></footer>`));
  renderWorks($('#works-body'), D.vahan);
  renderMethod($('#method-body'), M);
  renderSources($('#sources-body'));
  initAssistant({ D, M, P, S, X, stateProps });
  render();
  renderProfile();
  ovSummary();
  window.addEventListener('hashchange', route);
  route();
  $('#loading').style.display = 'none';
})();
