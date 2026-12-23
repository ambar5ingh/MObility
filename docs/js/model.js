// Fleet, emissions and 2030 scenario model. Everything here is a pure function of
// the Vahan panel and the lever values, so the map, the scenario page and the CSV agree.

export let SEGS = ['2w', '3w', '4w'];
export const ALL_SEGS = ['2w', '3w', '4w', 'bus', 'goods'];
// Buses and goods vehicles: state-level Vahan series once the refresh workflow has them;
// until then national totals only (V.national_extra), projected in absolute numbers.
export let NAT_ONLY = [];
export function setSegs(V) {
  LAST = Math.min(V.years[V.years.length - 1], HORIZON - 1);
  PARTIAL = V.partial && V.partial.year === LAST ? V.partial : null;
  NAT_ONLY = ['bus', 'goods'].filter((s) => !V.cols.includes('e' + s) && V.national_extra?.[s]);
  SEGS = ALL_SEGS.filter((s) => V.cols.includes('e' + s) || NAT_ONLY.includes(s));
}
// 2030 e-registrations per year for national-only segments (see Methodology)
const NAT_TARGET = { policy: { bus: 7500, goods: 30000 }, ambitious: { bus: 12500, goods: 45000 } };
export const SEG_LABEL = { '2w': 'Two-wheelers', '3w': 'Three-wheelers', '4w': 'Cars / passenger 4W', bus: 'Buses', goods: 'Trucks & goods', all: 'All segments' };
export const SEG_COLOR = { '2w': '#2563eb', '3w': '#f0ab00', '4w': '#16a34a', bus: '#dc2626', goods: '#7c3aed', all: '#111111' };

// Technical defaults. Sources are listed on the Methodology page.
export const TECH = {
  '2w': { ice: 51, kwh: 0.035, life: 12, iceLabel: 'petrol scooter/motorcycle, ~45 km/l' },
  '3w': { ice: 88, kwh: 0.075, life: 7, iceLabel: 'CNG/petrol auto-rickshaw' },
  '4w': { ice: 140, kwh: 0.14, life: 15, iceLabel: 'petrol/diesel car, ~16.5 km/l' },
  bus: { ice: 1070, kwh: 1.1, life: 12, iceLabel: 'diesel city bus, ~2.5 km/l' },
  goods: { ice: 300, kwh: 0.3, life: 12, iceLabel: 'diesel light/medium goods vehicle, ~9 km/l' },
};

export const DEFAULTS = {
  scenario: 'policy', ef: 0.727, ef30: 0.55, loss: 18, wtt: 20,
  vkt2: 9000, vkt3: 30000, vkt4: 12000, vktb: 60000, vktg: 30000, disp3: 70, growth: 5,
};

export const SCENARIOS = {
  trend: { name: 'Current trend', short: 'Trend', desc: 'EV share keeps rising at the pace of the last three years on Vahan, segment by segment.' },
  policy: { name: '30% EV sales by 2030', short: '30% goal', desc: 'National goal of ~30% EV sales by 2030: 2W 35%, 3W 75%, cars 20% (CEEW recommends embedding this with segment sub-targets).' },
  ambitious: { name: 'EV30@30 ambition', short: 'Ambitious', desc: 'NITI Aayog-style ambition: 2W and 3W 80%, private cars 30% of new sales by 2030.' },
};
const TARGETS = { policy: { '2w': 0.35, '3w': 0.75, '4w': 0.20, bus: 0.25, goods: 0.05 }, ambitious: { '2w': 0.80, '3w': 0.80, '4w': 0.30, bus: 0.40, goods: 0.10 } };

const IDX = { '2w': 0, '3w': 2, '4w': 4, bus: 6, goods: 8 };
export let LAST = 2025;
export const HORIZON = 2030;
// latest Vahan year (may be a part year: V.partial)
export const YL = () => LAST + (PARTIAL ? ' (to date)' : '');
export let PARTIAL = null;

export function reg(V, state, year, seg) {
  if (NAT_ONLY.includes(seg)) return { ev: state ? 0 : (V.national_extra[seg][year] || 0), tot: 0 };
  if (seg === 'all') return SEGS.reduce((a, s) => { const r = reg(V, state, year, s); return { ev: a.ev + r.ev, tot: a.tot + r.tot }; }, { ev: 0, tot: 0 });
  const r = state ? V.states[state]?.[year] : nationalYear(V, year);
  if (!r) return { ev: 0, tot: 0 };
  if (seg === 'all') return SEGS.reduce((a, s) => ({ ev: a.ev + (r[IDX[s]] || 0), tot: a.tot + (r[IDX[s] + 1] || 0) }), { ev: 0, tot: 0 });
  return { ev: r[IDX[seg]] || 0, tot: r[IDX[seg] + 1] || 0 };
}
const natCache = new Map();
function nationalYear(V, year) {
  if (natCache.has(year)) return natCache.get(year);
  const out = new Array(10).fill(0);
  for (const s in V.states) { const r = V.states[s][year]; if (r) r.forEach((v, i) => (out[i] += v)); }
  natCache.set(year, out);
  return out;
}

export function gridEF(L, year) {
  if (year <= LAST) return L.ef;
  const t = Math.min(1, (year - LAST) / (HORIZON - LAST));
  return L.ef + (L.ef30 - L.ef) * t;
}

// tonnes CO2 avoided per EV-year
export function perVehicle(L, seg, year) {
  const T = TECH[seg];
  const vkt = { '2w': L.vkt2, '3w': L.vkt3, '4w': L.vkt4, bus: L.vktb, goods: L.vktg }[seg];
  const ice = T.ice * (1 + L.wtt / 100);                       // g/km well-to-wheel
  const ev = (T.kwh / (1 - L.loss / 100)) * gridEF(L, year) * 1000; // g/km at the plant
  const disp = seg === '3w' ? L.disp3 / 100 : 1;
  return (vkt * (ice - ev) * disp) / 1e6;
}

// ------------------------------------------------------------------ scenario projection
const smooth = (t) => t * t * (3 - 2 * t);
function natShare(V, seg, y) { const r = reg(V, null, y, seg); return r.tot ? r.ev / r.tot : 0; }

export function target2030(V, L, seg) {
  if (L.scenario === 'trend') {
    const s25 = natShare(V, seg, LAST), s22 = natShare(V, seg, LAST - 3);
    return Math.min(0.95, s25 + ((s25 - s22) / 3) * (HORIZON - LAST));
  }
  return TARGETS[L.scenario][seg];
}

// Projected registrations {ev, tot} for a state (or null = India) for year > LAST
const projCache = new Map();
export function clearCache() { projCache.clear(); stockCache.clear(); }
export function projReg(V, L, state, year, seg) {
  if (seg === 'all') return SEGS.reduce((a, s) => { const r = projReg(V, L, state, year, s); return { ev: a.ev + r.ev, tot: a.tot + r.tot }; }, { ev: 0, tot: 0 });
  if (year <= LAST) return reg(V, state, year, seg);
  if (NAT_ONLY.includes(seg)) {
    if (state) return { ev: 0, tot: 0 };
    const x = V.national_extra[seg], e25 = x[LAST] || 0, e24 = x[LAST - 1] || e25;
    let ev;
    if (L.scenario === 'trend') ev = e25 * Math.pow(1 + Math.max(0, e25 / e24 - 1) / 2, year - LAST);
    else ev = e25 + (NAT_TARGET[L.scenario][seg] - e25) * smooth((year - LAST) / (HORIZON - LAST));
    return { ev, tot: 0 };
  }
  if (!state) {
    let ev = 0, tot = 0;
    for (const s in V.states) { const r = projReg(V, L, s, year, seg); ev += r.ev; tot += r.tot; }
    return { ev, tot };
  }
  const key = state + '|' + year + '|' + seg;
  if (projCache.has(key)) return projCache.get(key);
  const base = reg(V, state, LAST, seg);
  const tot = base.tot * Math.pow(1 + L.growth / 100, year - LAST);
  const s0 = base.tot ? base.ev / base.tot : 0;
  const n0 = natShare(V, seg, LAST) || 1e-6;
  const rel = Math.min(3, Math.max(0.25, s0 / n0));
  const T = target2030(V, L, seg);
  const s30 = Math.min(0.95, Math.max(s0, T * Math.sqrt(rel)));
  const s = s0 + (s30 - s0) * smooth((year - LAST) / (HORIZON - LAST));
  const out = { ev: tot * s, tot };
  projCache.set(key, out);
  return out;
}

// EVs on the road at the end of `year`: registrations within the segment's lifetime
const stockCache = new Map();
export function stock(V, L, state, year, seg) {
  if (seg === 'all') return SEGS.reduce((a, s) => a + stock(V, L, state, year, s), 0);
  const key = (state || 'IN') + '|' + year + '|' + seg;
  if (stockCache.has(key)) return stockCache.get(key);
  let n = 0;
  for (let y = Math.max(V.years[0], year - TECH[seg].life + 1); y <= year; y++) n += projReg(V, L, state, y, seg).ev;
  stockCache.set(key, n);
  return n;
}

// tonnes CO2 avoided in `year` (fleet in service during the year ≈ mean of start and end stock)
export function avoided(V, L, state, year, seg) {
  if (seg === 'all') return SEGS.reduce((a, s) => a + avoided(V, L, state, year, s), 0);
  const fleet = (stock(V, L, state, year - 1, seg) + stock(V, L, state, year, seg)) / 2;
  return fleet * perVehicle(L, seg, year);
}

export function share(V, L, state, year, seg) {
  const r = year > LAST ? projReg(V, L, state, year, seg) : reg(V, state, year, seg);
  return r.tot ? r.ev / r.tot : 0;
}

// ------------------------------------------------------------------ health: tailpipe pollutants avoided
// g/km for the petrol, CNG or diesel vehicle an EV replaces. ARAI (2010) emission factors as tabulated by
// TERI (Air pollutant emission inventory, Ch. 6, Table 18), post-2005/2010 vintages. See Methodology.
export const HEALTH_EF = {
  '2w': { pm: 0.003, nox: 0.25, src: '2W petrol 4-stroke, post-2010' },
  '3w': { pm: 0.015, nox: 0.53, src: '3W petrol/CNG 4-stroke, post-2005' },
  '4w': { pm: 0.005, nox: 0.04, src: 'car petrol, post-2010 (PM < 0.005 reported as 0.00)' },
  bus: { pm: 0.39, nox: 8.35, src: 'heavy-duty diesel, post-2010' },
  goods: { pm: 0.06, nox: 0.52, src: 'light-duty diesel truck, post-2010' },
};
// tonnes of PM (exhaust, ~all PM2.5) or NOx avoided in `year`
export function pollutant(V, L, state, year, seg, k) {
  if (seg === 'all') return SEGS.reduce((a, s) => a + pollutant(V, L, state, year, s, k), 0);
  const fleet = (stock(V, L, state, year - 1, seg) + stock(V, L, state, year, seg)) / 2;
  const vkt = { '2w': L.vkt2, '3w': L.vkt3, '4w': L.vkt4, bus: L.vktb, goods: L.vktg }[seg];
  const disp = seg === '3w' ? L.disp3 / 100 : 1;
  return (fleet * vkt * HEALTH_EF[seg][k] * disp) / 1e6;
}
