// Static content: info popovers, What works in India, Methodology, Data & sources.

export const INFO = {
  layer: ['Choropleth layer', 'Registration layers come from Vahan and are state level. Charging layers come from the BEE public charging station list (to 26 Oct 2025) and also work at district level. Scenario layers depend on the pathway and levers.'],
  segment: ['Vehicle segment', 'Vahan vehicle classes grouped into two-wheelers, three-wheelers (including e-rickshaws and e-carts) and cars / passenger four-wheelers. Buses and goods vehicles are not in this panel yet.'],
  scenario: ['Pathway to 2030', 'Each state moves from its 2025 EV share towards the national 2030 target of the pathway, scaled by how far ahead or behind the national average it is today (square-root scaling, capped at 95%).'],
  ef: ['Grid emission factor', 'tCO₂ per MWh of electricity generated. Default 0.727 is the CEA CO₂ Baseline Database v20 weighted average for FY 2023-24. The 2030 value is reached linearly from 2026.'],
  loss: ['Grid and charging loss', 'Share of generated electricity lost in transmission, distribution and charging before it reaches the battery. Default 18%.'],
  wtt: ['Fuel upstream (well-to-tank)', 'Adds the emissions of producing and transporting petrol, diesel or CNG to the tailpipe figure, so ICE and EV are both counted from the source. Default +20%.'],
  disp3: ['3W displacing ICE', 'Many e-rickshaws replace cycle-rickshaws or walking rather than a CNG or petrol auto. Only this share of electric three-wheelers is counted as avoiding ICE emissions.'],
};

const A = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;

export function renderWorks(el, V) {
  const cards = [
    { tag: 'Incentives', big: '1.13 million <small>EVs in year one</small>', h: 'Demand incentives that taper still move volume', p: 'PM E-DRIVE halved the per-kWh incentive to ₹5,000 compared with FAME II, yet delivered 3.4× FAME II’s annual EV volume in its first year. CEEW reads this as parts of the market becoming self-sustaining, and recommends shifting budget dynamically to segments that still lag.', s: A('https://www.ceew.in/press-releases/pm-edrive-delivers-113-million-evs-half-subsidy-vehicle-compared-fame-ii-ceew', 'CEEW Green Finance Centre, Dec 2025') },
    { tag: 'Incentives', id: 'fame', big: '<span id="ww-fame">–</span>', h: 'A clear price signal shows up overnight in Vahan', p: 'When the FAME II demand incentive for e-2Ws was raised in June 2021, the national e-2W share of registrations stepped up within a month. The number above is computed live from the Vahan panel used on the map (June → August 2021).', s: 'Vahan panel in this dashboard; ' + A('https://github.com/niranjan6030/ev-policy-impact', 'ev-policy-impact (2026)') },
    { tag: 'Segment', tag2: 'amber', big: '<span id="ww-3w">–</span> <small>of 3W sales are electric</small>', h: 'Three-wheelers are India’s EV success story', p: 'E-rickshaws run at about ₹1.30/km and e-autos ₹2.10/km at 100 km a day, cheaper than CNG, petrol or diesel even without subsidy, and e-autos pay back within 3–6 years. Ride-hailing 3Ws do 80–150 km a day, so the savings compound. Against FY25 targets, commercial e-3Ws reached 153%.', s: A('https://wri-india.org/node/41662', 'WRI India, Busting the cost barrier') + ' · ' + A('https://www.ceew.in/press-releases/pm-edrive-delivers-113-million-evs-half-subsidy-vehicle-compared-fame-ii-ceew', 'CEEW 2025') },
    { tag: 'Public transport', tag2: 'navy', big: '10,000 <small>e-buses, 169 cities</small>', h: 'Aggregated procurement plus operating support for e-buses', p: 'PM-eBus Sewa (2023) put $2.4 billion behind 10,000 e-buses with 10 years of operating support; 30,000 are now committed. WRI India recommends prioritising small and mid-sized cities (MoHUA’s benchmark is 60 buses per 100,000 people; many cities have fewer than 10), a payment security fund for operators, and funding for charging and depots, not just buses.', s: A('https://www.wri.org/insights/india-electric-bus-expansion-small-cities', 'WRI, May 2025') + ' · ' + A('https://www.wri.org/outcomes/india-rolls-out-10000-electric-buses-dozens-cities', 'WRI outcome, 2024') },
    { tag: 'Charging', big: '~235 <small>EVs per public station</small>', h: 'Charging grew 5× in three years, but it is mostly for small vehicles', p: 'Public charging stations rose from about 5,000 (FY22) to over 26,000 (early FY25), and PM E-DRIVE funds 72,000 fast chargers. In the BEE list mapped here, half of all stations serve only two- and three-wheelers. ITDP recommends land allocation, single-window approvals, tariff rationalisation and state EV load forecasting.', s: A('https://itdp.org/2025/11/11/accelerating-charging-infrastructure-for-indias-electric-future/', 'ITDP India, Nov 2025') + ' · BEE list (Oct 2025)' },
    { tag: 'States', big: '5× <small>gap in e-2W uptake</small>', h: 'State policy and income shape adoption', p: 'E-2W penetration in higher-income states is nearly five times that of lower-income states, while in Bihar and Tripura e-3Ws make up over half of EV sales. Delhi and Chandigarh lead adoption and Tamil Nadu leads production. CEEW calls for clearer state targets aligned to a national 30% goal with segment sub-targets.', s: A('https://www.ceew.in/press-releases/pm-edrive-delivers-113-million-evs-half-subsidy-vehicle-compared-fame-ii-ceew', 'CEEW 2025') + ' · ' + A('https://www.wri.org/outcomes/india-significantly-scales-electric-vehicle-adoption', 'WRI, Mar 2025') },
    { tag: 'Outcome', tag2: 'navy', big: '0.7% → 8% <small>EV share, 2020 → 2025</small>', h: 'The national trajectory', p: 'EVs were 0.7% of sales in 2020, 6.3% in 2024 and about 8% in CY2025 (2.27 million: 1.28 M e-2W, 0.80 M e-3W, 0.18 M cars, 16,000 commercial). WRI estimates about 10 Mt of CO₂ avoided between 2020 and 2024; the model on this site gives about half that with its conservative default levers (see Methodology).', s: A('https://www.wri.org/outcomes/india-significantly-scales-electric-vehicle-adoption', 'WRI, Mar 2025') + ' · ' + A('https://www.autocarpro.in/analysis/ev-sales-in-india-hit-record-227-million-in-cy2025-all-4-segments-scale-new-highs-130452', 'Autocar Pro (Vahan), Jan 2026') },
    { tag: 'Cost', tag2: 'amber', big: 'Cheaper <small>to own today</small>', h: 'Two- and three-wheelers already win on total cost', p: 'CEEW’s cost-of-ownership study across segments, fuels and powertrains finds electric two- and three-wheelers already cheaper to own than petrol variants; cars, buses and trucks depend more on utilisation, financing and charging costs.', s: A('https://www.ceew.in/publications/cost-of-ownership-for-road-transport-sector-for-different-vehicle-segments-fuels-and-powertrains', 'CEEW, Cost of ownership for road transport (2025)') },
    { tag: 'Freight', big: '7,750 <small>e-trucks demand by 2030</small>', h: 'Trucks are next, and need corridors', p: 'WRI India is technical partner for the Bharat Zero Emission Trucking policy advisory and secretariat of e-FAST India; Flipkart and IKEA have piloted e-truck logistics. Highways on the map show where corridor fast charging would matter.', s: A('https://www.wri.org/outcomes/india-significantly-scales-electric-vehicle-adoption', 'WRI, Mar 2025') },
    { tag: 'Not yet working', tag2: 'amber', big: '5% <small>of e-rickshaw target</small>', h: 'Where progress lags', p: 'E-rickshaws and e-carts reached only 5% of their FY25 PM E-DRIVE target, and e-buses remain a small share. On a grid still near 0.7 tCO₂/MWh, an EV’s climate benefit depends on how fast the grid cleans up; try the grid levers on the Scenarios page.', s: A('https://www.ceew.in/press-releases/pm-edrive-delivers-113-million-evs-half-subsidy-vehicle-compared-fame-ii-ceew', 'CEEW 2025') },
    { tag: 'Avoid & shift', tag2: 'navy', big: 'Walk, cycle, bus', h: 'Electrification is one lever of three', p: 'WRI’s work pairs e-buses with last-mile pedestrian infrastructure, street design and data-driven scheduling, and sets workforce targets so more women ride and work in public transport. Cleaner cars do not fix congestion; good buses and streets do.', s: A('https://www.wri.org/insights/india-electric-bus-expansion-small-cities', 'WRI, May 2025') + ' · ' + A('https://india-prod.wri.org/initiatives/powering-ev-shift-building-indias-charging-ecosystem', 'WRI India, charging ecosystem') },
  ];
  el.innerHTML = `<div class="hero"><div class="hero-kicker">Evidence</div><h1 class="hero-title">What works in India: evidence for the transition</h1>
    <p class="hero-sub">Short findings from WRI India, CEEW, ITDP and Vahan data on which policies and business models are moving Indian transport. Each card links to the source.</p></div>
    <div class="ww-grid">${cards.map((c) => `<div class="card ww"><span class="tag ${c.tag2 || ''}">${c.tag}</span><div class="big">${c.big}</div><h2>${c.h}</h2><p>${c.p}</p><div class="src">Source: ${c.s}</div></div>`).join('')}</div>`;
  // live numbers from the Vahan panel
  {
    const sh = (k, i) => V.monthly[k][i] / V.monthly[k][i + 1];
    const a = sh('2021-06', 0), b = sh('2021-08', 0);
    document.getElementById('ww-fame').innerHTML = `${(a * 100).toFixed(2)}% → ${(b * 100).toFixed(2)}% <small>e-2W share</small>`;
    let e = 0, t = 0; for (const s in V.states) { const r = V.states[s]['2025']; if (r) { e += r[2]; t += r[3]; } }
    document.getElementById('ww-3w').textContent = Math.round((100 * e) / t) + '%';
  }
}

export function renderMethod(el, M) {
  const T = M.TECH, D = M.DEFAULTS;
  el.innerHTML = `<div class="hero"><div class="hero-kicker">How it is calculated</div><h1 class="hero-title">Methodology</h1><p class="hero-sub">How registrations become a fleet, how the fleet becomes CO₂ avoided, and how the 2030 pathways are built. Every number can be changed with the levers.</p></div>
  <div class="toc"><a href="#m-fleet">Fleet</a><a href="#m-co2">CO₂ avoided</a><a href="#m-scen">Scenarios</a><a href="#m-chg">Charging</a><a href="#m-lim">Limits</a></div>
  <div class="card" id="m-fleet"><h2>1. From Vahan registrations to EVs on the road</h2>
    <p>Monthly registrations by state and vehicle class are summed into three segments for each calendar year. The fleet in year <i>t</i> is all EVs registered in the last <i>L</i> years, where <i>L</i> is the segment lifetime (straight retirement).</p>
    <div class="method-eq">Fleet(s, g, t) = Σ  Registrations_EV(s, g, y)     for y = t − L_g + 1 … t
L_2W = ${T['2w'].life} yr,  L_3W = ${T['3w'].life} yr,  L_car = ${T['4w'].life} yr</div></div>
  <div class="card" id="m-co2"><h2>2. CO₂ avoided</h2>
    <p>Each EV is compared with the ICE vehicle it replaces, over the same distance, counting fuel from well to wheel and electricity at the power plant. The fleet in service during a year is the average of the fleet at its start and end.</p>
    <div class="method-eq">Avoided(t) = Fleet_avg × km/yr × [ ICE_g/km × (1 + WTT) − EV_kWh/km ÷ (1 − loss) × EF_grid(t) ] × displacement
EF_grid(t) = EF_today for t ≤ 2025, then linear to EF_2030</div>
    <table class="tbl"><thead><tr><th>Segment</th><th>ICE comparator</th><th>ICE g CO₂/km (tailpipe)</th><th>EV kWh/km</th><th>km / year (default)</th></tr></thead><tbody>
      <tr><td>Two-wheeler</td><td>${T['2w'].iceLabel}</td><td>${T['2w'].ice}</td><td>${T['2w'].kwh}</td><td>${D.vkt2.toLocaleString('en-IN')}</td></tr>
      <tr><td>Three-wheeler</td><td>${T['3w'].iceLabel}</td><td>${T['3w'].ice}</td><td>${T['3w'].kwh}</td><td>${D.vkt3.toLocaleString('en-IN')} (× ${D.disp3}% displacing ICE)</td></tr>
      <tr><td>Car</td><td>${T['4w'].iceLabel}</td><td>${T['4w'].ice}</td><td>${T['4w'].kwh}</td><td>${D.vkt4.toLocaleString('en-IN')}</td></tr>
      <tr><td>Bus</td><td>${T.bus.iceLabel}</td><td>${T.bus.ice}</td><td>${T.bus.kwh}</td><td>${D.vktb.toLocaleString('en-IN')}</td></tr>
      <tr><td>Truck / goods</td><td>${T.goods.iceLabel}</td><td>${T.goods.ice}</td><td>${T.goods.kwh}</td><td>${D.vktg.toLocaleString('en-IN')}</td></tr></tbody></table>
    <p>Petrol emits about 2.31 kg CO₂ per litre, diesel 2.68 kg per litre and CNG about 2.75 kg per kg when burned. Grid factor default ${D.ef} tCO₂/MWh is the CEA CO₂ Baseline Database v20 weighted average for FY 2023-24 (${A('https://www.saurenergy.com/solar-energy-news/ceas-co2-baseline-database-impact-of-re-on-indian-grid-emissions-intensity', 'reported Jan 2025')}); 2030 default ${D.ef30} reflects the renewable build-out and is a lever, not a forecast. Loss ${D.loss}% covers T&amp;D and charging. Upstream fuel +${D.wtt}%.</p>
    <p><b>Benchmark.</b> WRI estimates about 10 Mt CO₂ avoided by Indian EVs from 2020 to 2024. With default levers this model gives about 5 Mt for 2020–2024 and a fleet of 5.4 million EVs at the end of 2024 (WRI: nearly 5 million). The CO₂ gap comes from conservative defaults: only 70% of e-3Ws are counted as replacing an ICE auto, buses and goods vehicles are excluded, and the grid factor is held at today's level for past years. Three-wheelers dominate because they drive 3–4× more than private vehicles.</p></div>
  <div class="card" id="m-scen"><h2>3. Scenarios to 2030</h2>
    <p>Total registrations in each state and segment grow at the market growth rate (default ${D.growth}%/yr). The EV share follows a smooth S-curve from its 2025 value to a 2030 value:</p>
    <div class="method-eq">share_2030(s, g) = min(95%, max(share_2025(s,g), Target_g × √(share_2025(s,g) / share_2025(India,g))))
relative position capped between 0.25× and 3× the national share</div>
    <table class="tbl"><thead><tr><th>Pathway</th><th>2W</th><th>3W</th><th>Cars</th><th>Basis</th></tr></thead><tbody>
      <tr><td>Current trend</td><td colspan="3">2025 share + 5 × average yearly gain 2022–2025 (Vahan)</td><td>Momentum only</td></tr>
      <tr><td>30% EV sales by 2030</td><td>35%</td><td>75%</td><td>20%</td><td>National 30% goal with segment sub-targets (CEEW recommendation)</td></tr>
      <tr><td>EV30@30 ambition</td><td>80%</td><td>80%</td><td>30%</td><td>NITI Aayog ambition widely cited for 2030</td></tr></tbody></table></div>
  <div class="card" id="m-chg"><h2>4. Charging infrastructure</h2>
    <p>Stations come from the Bureau of Energy Efficiency list of public charging stations (data to 26 October 2025), parsed into 29,184 stations by operator and coordinates. 104 stations with copied coordinates and a few outside India are dropped. Each station is assigned to a district by point-in-polygon. <i>Fast</i> means at least one connector of 50 kW or more; <i>car-capable</i> means a CCS2, CHAdeMO, Type 2 or Bharat connector usable by a four-wheeler. EVs per connector divides the 2025 EV fleet by public connectors, so it overstates the need where most charging happens at home.</p></div>
  <div class="card" id="m-lim"><h2>5. Limits</h2><ul>
    <li>Vahan does not cover Telangana for most years before 2024 and a few other states joined late, so their early fleet is undercounted. Vahan is revised as RTOs upload late records; this panel is the 2026 vintage.</li>
    <li>Buses and goods vehicles use India totals from Vahan as reported for CY2024–2025 (Autocar Pro, Jan 2026), because Vahan refused connections from GitHub’s servers in December 2026. Their fleet starts in 2024 and has no state split until the refresh workflow runs from India.</li>
    <li>No scrappage curve, rebound effect or change in kilometres driven by fuel type. E-rickshaw displacement is uncertain, so it is a lever.</li>
    <li>Grid factor is national, not state-wise or hourly; actual benefits are larger where charging happens on solar-rich daytime grids.</li>
    <li>Roads and rail are Natural Earth 1:10m (major corridors only), not the full national highway network.</li></ul></div>`;
}

export function renderSources(el) {
  const rows = [
    ['snap', 'Vahan dashboard (MoRTH)', 'Monthly EV and total registrations by state and vehicle class, 2015–2025, grouped into 2W, 3W and cars.', A('https://vahan.parivahan.gov.in/vahan4dashboard/', 'vahan.parivahan.gov.in') + ' · extracted by ' + A('https://github.com/niranjan6030/ev-policy-impact', 'niranjan6030/ev-policy-impact')],
    ['snap', 'BEE public charging stations', '29,184 public stations, 39,640 chargers, data to 26 Oct 2025; operator, power, connector and vehicle class.', A('https://beeindia.gov.in/', 'Bureau of Energy Efficiency') + ' · parsed by ' + A('https://github.com/shrinivas-sn/ev-charging-stations-api', 'shrinivas-sn/ev-charging-stations-api')],
    ['live', 'Open-Meteo Air Quality API', 'Current PM2.5, PM10 and NO₂ for 60 largest cities, fetched in your browser each time the layer is turned on (CAMS model, hourly).', A('https://open-meteo.com/en/docs/air-quality-api', 'open-meteo.com')],
    ['snap', 'Electric buses and goods vehicles', 'India e-bus and e-truck registrations, CY2024–2025 (Vahan, as analysed by Autocar Pro).', A('https://www.autocarpro.in/analysis/ev-sales-in-india-hit-record-227-million-in-cy2025-all-4-segments-scale-new-highs-130452', 'Autocar Pro, Jan 2026')],
    ['snap', 'CEA CO₂ Baseline Database v20', 'Weighted average grid emission factor 0.727 tCO₂/MWh, FY 2023-24.', A('https://cea.nic.in/', 'Central Electricity Authority')],
    ['snap', 'Natural Earth 1:10m', 'Major roads, railways and populated places (cities with 300,000+ people).', A('https://www.naturalearthdata.com/', 'naturalearthdata.com')],
    ['snap', 'State and district boundaries', 'INDIA_DISTRICTS GeoJSON (791 districts) from the INDIAN-SHAPEFILES collection by datta07; state outlines dissolved from the districts.', A('https://github.com/datta07/INDIAN-SHAPEFILES', 'github.com/datta07/INDIAN-SHAPEFILES')],
    ['snap', 'Reports and evidence', 'WRI India, CEEW, ITDP, NITI Aayog: see What works in India.', A('https://www.ceew.in/', 'CEEW') + ' · ' + A('https://wri-india.org/', 'WRI India') + ' · ' + A('https://www.niti.gov.in/sites/default/files/2025-08/Electric-Vehicles-WEB-LOW-Report.pdf', 'NITI Aayog EV report 2025')],
  ];
  const rt = [
    ['live', 'Vahan dashboard', 'Updated daily by RTOs. No public API: data sits behind a JSF/PrimeFaces form. The repo has a refresh workflow, but in December 2026 Vahan timed out every connection from GitHub-hosted runners (outside India), so it needs a self-hosted runner in India.', 'Monthly refresh (India runner)'],
    ['live', 'e-AMRIT charging locator (NITI Aayog)', 'JSON endpoint behind e-amrit.niti.gov.in/charging-map. Its policy asks for an email before reuse.', 'Weekly refresh, with permission'],
    ['key', 'CPCB real-time AQI (data.gov.in)', 'Hourly readings from 500+ CPCB monitoring stations. Free API key from data.gov.in. Measured data, unlike the modelled Open-Meteo values used now.', 'Upgrade for AQ layer'],
    ['key', 'OpenAQ v3', 'Aggregates CPCB and other monitors worldwide; free key.', 'Alternative AQ'],
    ['key', 'Open Charge Map API', 'Crowd-sourced charger locations with status fields; free key, CORS-enabled.', 'Supplement BEE list'],
    ['key', 'Bolt.Earth Discovery API / TomTom EV availability', 'Real-time charger availability (free/busy). Commercial terms.', 'Live charger status'],
    ['key', 'Grid-India daily reports', 'Daily all-India generation by source, which would allow a daily grid emission factor.', 'Daily grid factor'],
  ];
  const badge = (t) => (t === 'live' ? '<span class="badge-live">LIVE</span>' : t === 'key' ? '<span class="badge-key">KEY / TERMS</span>' : '<span class="badge-snap">SNAPSHOT</span>');
  el.innerHTML = `<div class="hero"><div class="hero-kicker">Data</div><h1 class="hero-title">Data &amp; sources</h1><p class="hero-sub">What the dashboard uses today, and the real-time feeds that could be connected next.</p></div>
    <div class="card"><h2>Used in this dashboard</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th></th><th>Dataset</th><th>What it gives</th><th>Source</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${badge(r[0])}</td><td><b>${r[1]}</b></td><td>${r[2]}</td><td>${r[3]}</td></tr>`).join('')}</tbody></table></div></div>
    <div class="card"><h2>Real-time and frequently updated feeds</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th></th><th>Feed</th><th>Notes</th><th>Use here</th></tr></thead><tbody>${rt.map((r) => `<tr><td>${badge(r[0])}</td><td><b>${r[1]}</b></td><td>${r[2]}</td><td>${r[3]}</td></tr>`).join('')}</tbody></table></div></div>
    <div class="card"><h2>Rebuilding the data</h2><p><code>pipeline/build_data.py</code> rebuilds every file in <code>docs/data/</code> from the Vahan panel, the BEE station list, Natural Earth and the boundary files. See the repository README.</p></div>`;
}
