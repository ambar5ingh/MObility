// MapLibre GL street-level map with deck.gl hexagons. Light street basemap by default.
/* global maplibregl, deck */

// OpenFreeMap (free, no key, OpenMapTiles schema, OSM data) first; CARTO as the fallback if a style can't load.
const STYLES = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  clear: 'https://tiles.openfreemap.org/styles/liberty',
  streets: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json',
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
};
const FALLBACK = { light: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json', clear: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json' };
// Overture Maps buildings (OSM + Microsoft + Google footprints, ODbL) as PMTiles; releases are kept ~60 days, so the
// latest one is looked up from the public bucket listing at run time.
const OVERTURE = 'https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com';
// AWS Terrain Tiles (Mapzen terrarium encoding; SRTM / GMTED), open data on AWS
const TERRAIN = 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png';
if (window.pmtiles && !window.__pmt) { window.__pmt = new pmtiles.Protocol(); maplibregl.addProtocol('pmtiles', window.__pmt.tile); }
async function overtureBuildings() {
  try {
    const xml = await fetch(OVERTURE + '/?list-type=2&prefix=tiles/&delimiter=/').then((r) => r.text());
    const rel = [...xml.matchAll(/<Prefix>tiles\/([0-9-.]+)\/<\/Prefix>/g)].map((m) => m[1]).sort().pop();
    return rel ? `pmtiles://${OVERTURE}/tiles/${rel}/buildings.pmtiles` : null;
  } catch (e) { return null; }
}
const BLANK = { version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf', sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#f2f2f0' } }] };
export const CHG_COLORS = { slow: '#2563eb', dc: '#7c3aed', fast: '#dc2626' };
export const INDIA = [[68, 6.5], [97.5, 36.5]];

export class MobilityMap {
  constructor(el, data, handlers) {
    this.D = data; this.h = handlers;
    this.opts = { choro: true, chg: true, fast: false, car: false, hex: false, heat: false, nh: true, rail: false, bldg: true, city: false, gap: false, metro: false, shade: false, terrain: true, geo: 'state' };
    this.colors = { state: {}, district: {} };
    this.base = 'clear';
    this.is3d = false;   // 2D by default; only the 3D tilt button turns on pitch
    this.map = new maplibregl.Map({
      container: el, style: STYLES.clear, bounds: INDIA, fitBoundsOptions: { padding: this.pad() },
      maxZoom: 20, minZoom: 3, attributionControl: false, dragRotate: true, maxPitch: 70,
    });
    this.map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: 'Vahan (MoRTH) · BEE · Natural Earth · Open-Meteo · Basemap: OpenFreeMap / CARTO, © OpenStreetMap contributors' }));
    this.map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
    this.map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-right');
    this.styleFailed = false;
    this.map.on('error', (e) => {
      // basemap unreachable (offline, blocked): carry on with a plain dark background
      if (!this.styleFailed && !this.map.isStyleLoaded() && /style|Failed to fetch|NetworkError/i.test(String(e?.error?.message || e?.error || ''))) {
        const next = FALLBACK[this.base] && !this.usedFallback ? FALLBACK[this.base] : BLANK;
        if (next === BLANK) this.styleFailed = true; else this.usedFallback = true;
        setTimeout(() => this.map.setStyle(next, { diff: false }), 0);
      }
    });
    this.map.on('style.load', () => this.addLayers());
    this.overlay = null; // deck.gl canvas, created only while the 3D hexagons are on (an idle one still redraws every frame)
    this.aqMarkers = [];
    this.cityMarkers = [];
    this.terrainOn = false;
    overtureBuildings().then((u) => {
      // Overture tiles are large and served from the US, so they are fetched only in 3D (see apply)
      this.ovtUrl = u; if (u && this.is3d) this.apply();
    });
  }
  pad() { return window.innerWidth > 900 ? { left: 340, top: 80, right: 30, bottom: 30 } : 20; }
  fitIndia() { this.map.fitBounds(INDIA, { padding: this.pad(), pitch: this.is3d ? 45 : 0, bearing: 0, duration: 900 }); }

  setBase(name) {
    this.base = name; this.styleFailed = false; this.usedFallback = false;
    this.map.setStyle(name === 'none' ? BLANK : STYLES[name], { diff: false });
  }
  firstSymbol() { const l = this.map.getStyle().layers.find((x) => x.type === 'symbol'); return l && l.id; }

  // keep India's borders as this dashboard draws them: hide the basemap's national and disputed boundary lines
  tameBasemap() {
    const m = this.map;
    for (const l of m.getStyle().layers) {
      // the basemap's region (state/province) names: replaced by this dashboard's own state labels
      if (l.type === 'symbol' && /(^|[_-])(state|province)/i.test(l.id)) m.setLayoutProperty(l.id, 'visibility', 'none');
      if (l['source-layer'] === 'boundary') m.setFilter(l.id, ['all', ['>=', ['to-number', ['get', 'admin_level'], 0], 3], ['!=', ['get', 'disputed'], 1], ['!', ['has', 'claimed_by']]]);
      if (l.type === 'fill-extrusion' || (l['source-layer'] === 'building' && l.type === 'fill' && /3d/i.test(l.id))) m.setLayoutProperty(l.id, 'visibility', 'none');
      // the basemap's shaded-relief raster is mostly hidden under the choropleth but weighs ~8 MB at country zoom
      if (l.type === 'raster') m.setLayoutProperty(l.id, 'visibility', 'none');
      // English/Latin names only: skips downloading Urdu, Chinese, Burmese… glyphs for neighbouring countries
      const tf = l.type === 'symbol' && l.layout?.['text-field'];
      if (tf && /name/.test(JSON.stringify(tf))) m.setLayoutProperty(l.id, 'text-field', ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']]);
    }
  }
  textFont() {
    for (const l of this.map.getStyle().layers) {
      const f = l.type === 'symbol' && l.layout?.['text-font'];
      if (Array.isArray(f) && f.length && f.every((x) => typeof x === 'string') && f.some((x) => /regular/i.test(x))) return f;
    }
    return ['Noto Sans Regular'];
  }
  addLayers() {
    const m = this.map, D = this.D, before = this.firstSymbol();
    if (m.getSource('states')) return;
    if (!this.styleFailed) this.tameBasemap();
    const dark = this.base === 'dark';
    m.addSource('states', { type: 'geojson', data: D.states, promoteId: 'state' });
    m.addSource('districts', { type: 'geojson', data: D.districts, promoteId: 'id' });
    const fillOp = ['interpolate', ['linear'], ['zoom'], 4, dark ? 0.78 : 0.7, 7, 0.5, 10, 0.18, 13, 0];
    for (const [id, src] of [['st', 'states'], ['di', 'districts']]) {
      m.addLayer({ id: id + '-fill', type: 'fill', source: src, paint: { 'fill-color': ['coalesce', ['feature-state', 'c'], dark ? '#2a2a2d' : '#ddd'], 'fill-opacity': fillOp } }, before);
      if (id === 'st') m.addLayer({ id: 'st-casing', type: 'line', source: src, layout: { 'line-join': 'round' }, paint: { 'line-color': dark ? '#000' : '#fff', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 2.2, 9, 4.5], 'line-opacity': 0.9 } }, before);
      m.addLayer({ id: id + '-line', type: 'line', source: src, layout: { 'line-join': 'round' }, paint: { 'line-color': dark ? 'rgba(255,255,255,.55)' : id === 'st' ? '#4b5563' : 'rgba(0,0,0,.28)', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, id === 'st' ? 0.9 : 0.3, 9, id === 'st' ? 2 : 0.9] } }, before);
      m.addLayer({ id: id + '-hl', type: 'line', source: src, paint: { 'line-color': '#111', 'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 2.5, 0] } });
    }
    m.addSource('roads', { type: 'geojson', data: D.roads });
    m.addLayer({ id: 'nh-glow', type: 'line', source: 'roads', filter: ['==', ['get', 't'], 1], paint: { 'line-color': dark ? '#f0ab00' : '#111', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 3, 10, 9], 'line-opacity': 0.12, 'line-blur': 3 } }, before);
    m.addLayer({ id: 'nh-line', type: 'line', source: 'roads', paint: { 'line-color': dark ? ['case', ['==', ['get', 't'], 1], '#f0ab00', '#c98f2a'] : ['case', ['==', ['get', 't'], 1], '#1f2937', '#6b7280'], 'line-width': ['interpolate', ['linear'], ['zoom'], 4, ['case', ['==', ['get', 't'], 1], 1.2, 0.5], 10, ['case', ['==', ['get', 't'], 1], 3, 1.5]], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 4, 0.9, 12, 0.35] } }, before);
    m.addSource('rail', { type: 'geojson', data: D.rail });
    m.addLayer({ id: 'rail-line', type: 'line', source: 'rail', paint: { 'line-color': dark ? '#b9b9c3' : '#555', 'line-width': 1, 'line-dasharray': [3, 2], 'line-opacity': 0.6 } }, before);
    m.addSource('chg', { type: 'geojson', data: this.stationsGeo() });
    m.addLayer({ id: 'chg-heat', type: 'heatmap', source: 'chg', maxzoom: 13, paint: { 'heatmap-weight': ['interpolate', ['linear'], ['get', 'kw'], 0, 0.3, 60, 1], 'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 4, 0.6, 12, 2.5], 'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 4, 6, 12, 22], 'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', 0.2, '#5A1846', 0.4, '#900C3F', 0.6, '#C70039', 0.8, '#E3611C', 1, '#FFC300'], 'heatmap-opacity': 0.85 } });
    m.addLayer({
      id: 'chg-pt', type: 'circle', source: 'chg',
      paint: {
        'circle-color': ['case', ['>=', ['get', 'kw'], 50], CHG_COLORS.fast, ['==', ['get', 'dc'], 1], CHG_COLORS.dc, CHG_COLORS.slow],
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 1.3, 7, 2.4, 11, 4.5, 15, 8, 18, 11],
        'circle-opacity': 0.9,
        'circle-blur': ['interpolate', ['linear'], ['zoom'], 4, 0.4, 9, 0],
        'circle-stroke-color': dark ? '#0b0b0c' : '#fff',
        'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 8, 0, 12, 1.2],
      },
    });
    this.addLazy();
    // 3D buildings from the basemap's OpenMapTiles source, where it has one
    const vs = Object.entries(m.getStyle().sources).find(([, s]) => s.type === 'vector');
    if (vs) {
      m.addLayer({ id: 'bldg-flat', type: 'fill', source: vs[0], 'source-layer': 'building', minzoom: 13,
        paint: { 'fill-color': dark ? '#2b2f3a' : '#dcd7cb', 'fill-outline-color': dark ? '#3b4050' : '#c2bcae', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0.5, 15, 0.9] } }, 'chg-pt');
      m.addLayer({ id: 'bldg-3d', type: 'fill-extrusion', source: vs[0], 'source-layer': 'building', minzoom: 14,
        paint: { 'fill-extrusion-color': dark ? '#2b2f3a' : '#d9d4c7', 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.85 } }, 'chg-pt');
    }
    // state names (own layer, so labels follow this dashboard's boundaries)
    if (m.getStyle().glyphs) {
      m.addSource('st-label', { type: 'geojson', data: this.stateLabels() });
      m.addLayer({ id: 'st-label', type: 'symbol', source: 'st-label', maxzoom: 7.5,
        layout: { 'text-field': ['get', 'n'], 'text-font': this.textFont(), 'text-size': ['interpolate', ['linear'], ['zoom'], 4, 10, 7, 14], 'text-transform': 'uppercase', 'text-letter-spacing': 0.06, 'text-max-width': 7, 'text-padding': 4 },
        paint: { 'text-color': dark ? '#e5e7eb' : '#1f2937', 'text-halo-color': dark ? '#000' : '#fff', 'text-halo-width': 1.6 } });
    }
    m.addSource('dem', { type: 'raster-dem', tiles: [TERRAIN], encoding: 'terrarium', tileSize: 256, maxzoom: 14, attribution: 'Terrain: AWS Terrain Tiles (SRTM, GMTED)' });
    m.addSource('dem-hs', { type: 'raster-dem', tiles: [TERRAIN], encoding: 'terrarium', tileSize: 256, maxzoom: 14 });
    m.addLayer({ id: 'hillshade', type: 'hillshade', source: 'dem-hs', layout: { visibility: 'none' }, paint: { 'hillshade-exaggeration': 0.35, 'hillshade-shadow-color': '#6b6b6b', 'hillshade-highlight-color': '#ffffff', 'hillshade-accent-color': '#8a8a8a' } }, m.getLayer('st-fill') ? 'st-fill' : before);
    this.addBuildings();
    this.bindEvents();
    this.apply();
    this.paint();
    this.setTerrain(this.is3d && this.opts.terrain !== false);
  }
  stateLabels() {
    const feats = [];
    for (const f of this.D.states.features) {
      // label at the centre of the largest polygon's bounding box, nudged to the polygon's vertex mean
      const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
      let best = null, ba = -1;
      for (const p of polys) { const r = p[0]; let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); if (Math.abs(a) > ba) { ba = Math.abs(a); best = r; } }
      let cx = 0, cy = 0, A = 0;
      for (let i = 0, j = best.length - 1; i < best.length; j = i++) { const c = best[j][0] * best[i][1] - best[i][0] * best[j][1]; A += c; cx += (best[j][0] + best[i][0]) * c; cy += (best[j][1] + best[i][1]) * c; }
      feats.push({ type: 'Feature', properties: { n: f.properties.state.replace(' And ', ' & ').replace('Dadra & Nagar Haveli & Daman & Diu', 'DNH & DD') }, geometry: { type: 'Point', coordinates: [cx / (3 * A), cy / (3 * A)] } });
    }
    return { type: 'FeatureCollection', features: feats };
  }
  // Overture building footprints, extruded; heights where known, else from floors, else ~2 floors
  addBuildings() {
    const m = this.map;
    if (!this.ovtUrl || m.getSource('ovt') || !m.getSource('states')) return;
    const dark = this.base === 'dark';
    m.addSource('ovt', { type: 'vector', url: this.ovtUrl, attribution: 'Buildings: Overture Maps Foundation (OSM, Microsoft, Google; ODbL)' });
    const h = ['case', ['has', 'height'], ['to-number', ['get', 'height'], 7], ['has', 'num_floors'], ['*', ['to-number', ['get', 'num_floors'], 2], 3.2], 7];
    m.addLayer({ id: 'ovt-3d', type: 'fill-extrusion', source: 'ovt', 'source-layer': 'building', minzoom: 13,
      paint: { 'fill-extrusion-color': ['interpolate', ['linear'], h, 0, dark ? '#30343f' : '#e4dfd3', 15, dark ? '#3c4252' : '#d3cdbf', 40, dark ? '#4d5568' : '#b9b2a1', 120, dark ? '#6b7489' : '#8f8878'],
        'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.5, h], 'fill-extrusion-base': ['case', ['has', 'min_height'], ['to-number', ['get', 'min_height'], 0], 0], 'fill-extrusion-opacity': 0.9, 'fill-extrusion-vertical-gradient': true } }, m.getLayer('chg-pt') ? 'chg-pt' : undefined);
  }
  // relief in 3D, for regional views; at street level (zoom 12.5+) buildings take over and terrain is switched off
  setTerrain(want) {
    const m = this.map; this.terrainWanted = want;
    const on = want && m.getZoom() < 12.5;
    this.terrainOn = want;
    if (!m.getSource('dem')) return;
    if (!this._tz) { this._tz = true; m.on('zoomend', () => { if (this.terrainWanted) this.setTerrain(true); }); }
    const has = !!m.getTerrain();
    if (has !== on) try { m.setTerrain(on ? { source: 'dem', exaggeration: 1.4 } : null); } catch (e) { /* terrain unsupported */ }
    this.vis('hillshade', on || this.opts.shade);
    if (m.setSky) try { m.setSky(on ? { 'sky-color': '#cfe3f5', 'horizon-color': '#f4f1ea', 'fog-color': '#f4f1ea', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.2 } : {}); } catch (e) { /* older style spec */ }
  }

  // charging-gap corridor pieces and metro lines are loaded only when first switched on
  async ensure(kind) {
    const key = kind === 'gap' ? 'gapsGeo' : 'metro';
    this._pend = this._pend || {};
    if (this._pend[key]) return;
    this._pend[key] = 1;
    this.D[key] = await fetch(kind === 'gap' ? 'data/gaps.geojson' : 'data/metro.geojson').then((r) => r.json());
    this.addLazy(); this.apply();
  }
  addLazy() {
    const m = this.map, D = this.D;
    if (!m.getSource('states')) return;
    if (D.gapsGeo && !m.getSource('gaps')) {
      m.addSource('gaps', { type: 'geojson', data: D.gapsGeo });
      m.addLayer({ id: 'gap-line', type: 'line', source: 'gaps', layout: { 'line-cap': 'round' },
        paint: { 'line-color': ['step', ['get', 'd'], '#16a34a', 25, '#f0ab00', 50, '#ea580c', 100, '#b91c1c'], 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 2.2, 10, 6], 'line-opacity': 0.95 } }, m.getLayer('chg-pt') ? 'chg-pt' : undefined);
      m.on('mousemove', 'gap-line', (e) => { if (this.measuring) return; const f = e.features[0]; if (f) this.h.gapTip?.(e.point, f.properties); });
      m.on('mouseleave', 'gap-line', () => this.h.gapTip?.(null));
    }
    if (D.metro && !m.getSource('metro')) {
      m.addSource('metro', { type: 'geojson', data: D.metro });
      m.addLayer({ id: 'metro-casing', type: 'line', source: 'metro', filter: ['==', ['get', 'kind'], 'line'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 2.5, 14, 8] } });
      m.addLayer({ id: 'metro-line', type: 'line', source: 'metro', filter: ['==', ['get', 'kind'], 'line'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['coalesce', ['get', 'colour'], '#e11d48'], 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1.5, 14, 5] } });
      m.addLayer({ id: 'metro-st', type: 'circle', source: 'metro', minzoom: 10, filter: ['==', ['get', 'kind'], 'station'], paint: { 'circle-color': '#fff', 'circle-stroke-color': '#111', 'circle-stroke-width': 1.5, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 2, 15, 5] } });
      m.on('click', 'metro-line', (e) => { if (this.measuring) return; const f = e.features[0]; if (f) new maplibregl.Popup({ maxWidth: '260px' }).setLngLat(e.lngLat).setHTML(`<b>${String(f.properties.name).replace(/[<>&]/g, '')}</b><br>${String(f.properties.network || f.properties.city).replace(/[<>&]/g, '')}<br><small>© OpenStreetMap contributors</small>`).addTo(m); });
      m.on('mouseenter', 'metro-line', () => { if (!this.measuring) m.getCanvas().style.cursor = 'pointer'; });
      m.on('mouseleave', 'metro-line', () => { if (!this.measuring) m.getCanvas().style.cursor = ''; });
    }
  }

  stationsGeo() {
    const rows = this.D.stations.rows;
    return { type: 'FeatureCollection', features: rows.map((r, i) => ({ type: 'Feature', id: i, geometry: { type: 'Point', coordinates: [r[1], r[0]] }, properties: { i, kw: r[2], cls: r[3], dc: r[4], car: r[3] & 4 ? 1 : 0 } })) };
  }

  bindEvents() {
    if (this.bound) return; this.bound = true;
    const m = this.map;
    let hov = null;
    const clear = () => { if (hov) m.setFeatureState(hov, { hover: false }); hov = null; this.h.tip(null); };
    for (const id of ['st-fill', 'di-fill']) {
      m.on('mousemove', id, (e) => {
        if (this.measuring) return;
        if (m.queryRenderedFeatures(e.point, { layers: ['chg-pt'] }).length) return;
        const f = e.features[0]; if (!f) return;
        const src = id === 'st-fill' ? 'states' : 'districts';
        if (hov && hov.id !== f.id) m.setFeatureState(hov, { hover: false });
        hov = { source: src, id: f.id }; m.setFeatureState(hov, { hover: true });
        this.h.tip(e.point, src === 'states' ? 'state' : 'district', f.id);
        m.getCanvas().style.cursor = 'pointer';
      });
      m.on('mouseleave', id, () => { clear(); if (!this.measuring) m.getCanvas().style.cursor = ''; });
      m.on('click', id, (e) => {
        if (this.measuring) return;
        if (m.queryRenderedFeatures(e.point, { layers: ['chg-pt'] }).length) return;
        const f = e.features[0]; if (f) this.h.click(id === 'st-fill' ? 'state' : 'district', f.id);
      });
    }
    m.on('mouseenter', 'chg-pt', () => { if (!this.measuring) m.getCanvas().style.cursor = 'pointer'; });
    m.on('mouseleave', 'chg-pt', () => { if (!this.measuring) m.getCanvas().style.cursor = ''; });
    m.on('click', 'chg-pt', (e) => {
      if (this.measuring) return;
      const f = e.features[0]; if (!f) return;
      new maplibregl.Popup({ closeButton: true, maxWidth: '280px' }).setLngLat(f.geometry.coordinates).setHTML(this.h.stationHTML(f.properties.i)).addTo(m);
    });
  }

  // colours per feature id: {state: {name: '#hex'}, district: {id: '#hex'}}
  setColors(kind, colors) { this.colors[kind] = colors; this.paint(); }
  paint() {
    const m = this.map; if (!m.getSource('states')) return;
    for (const [kind, src] of [['state', 'states'], ['district', 'districts']]) {
      for (const [id, c] of Object.entries(this.colors[kind])) m.setFeatureState({ source: src, id: kind === 'district' ? +id : id }, { c });
    }
  }
  set(k, v) { this.opts[k] = v; this.apply(); }
  vis(id, on) { if (this.map.getLayer(id)) this.map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'); }
  apply() {
    const o = this.opts, m = this.map;
    if (!m.getLayer('st-fill')) return;
    const st = o.choro && o.geo === 'state', di = o.choro && o.geo === 'district';
    ['st-fill', 'st-hl'].forEach((id) => this.vis(id, st)); ['di-fill', 'di-line', 'di-hl'].forEach((id) => this.vis(id, di));
    this.vis('st-line', true);
    this.vis('chg-pt', o.chg); this.vis('chg-heat', o.heat);
    this.vis('gap-line', o.gap); ['metro-casing', 'metro-line', 'metro-st'].forEach((id) => this.vis(id, o.metro));
    if (o.gap && !this.D.gapsGeo) this.ensure('gap');
    if (o.metro && !this.D.metro) this.ensure('metro');
    this.vis('nh-line', o.nh); this.vis('nh-glow', o.nh); this.vis('rail-line', o.rail);
    // buildings: in 2D the basemap's own flat buildings (fast, from its CDN); in 3D Overture footprints extruded
    // (more complete in India), or the basemap's OpenMapTiles buildings if Overture is unavailable
    const want3d = o.bldg && this.is3d;
    if (want3d && this.ovtUrl && !m.getSource('ovt')) this.addBuildings();
    const ovt = !!m.getSource('ovt');
    this.vis('ovt-3d', want3d && ovt); this.vis('bldg-3d', want3d && !ovt);
    this.vis('bldg-flat', o.bldg && !this.is3d);
    for (const l of m.getStyle().layers) if (l.type === 'fill' && l['source-layer'] === 'building' && l.id !== 'bldg-flat') this.vis(l.id, o.bldg && !this.is3d);
    this.vis('hillshade', this.terrainOn || o.shade);
    const flt = ['all'];
    if (o.fast) flt.push(['>=', ['get', 'kw'], 50]);
    if (o.car) flt.push(['==', ['get', 'car'], 1]);
    m.setFilter('chg-pt', flt.length > 1 ? flt : null);
    m.setFilter('chg-heat', flt.length > 1 ? flt : null);
    this.hex();
    this.cities();
  }
  hex() {
    if (!this.opts.hex) { if (this.overlay) { this.map.removeControl(this.overlay); this.overlay = null; } return; }
    if (!window.deck) { // deck.gl (1.2 MB) is fetched the first time the hexagons are switched on
      if (!this._deckLoading) { this._deckLoading = true; const sc = document.createElement('script'); sc.src = 'vendor/deck/deck.min.js'; sc.onload = () => this.hex(); document.head.appendChild(sc); }
      return;
    }
    if (!this.overlay) { this.overlay = new deck.MapboxOverlay({ interleaved: false, layers: [] }); this.map.addControl(this.overlay); }
    const rows = this.D.stations.rows.filter((r) => (!this.opts.fast || r[2] >= 50) && (!this.opts.car || r[3] & 4));
    this.overlay.setProps({
      layers: [new deck.HexagonLayer({
        id: 'hex', data: rows, getPosition: (r) => [r[1], r[0]], radius: 6000, elevationScale: 120, extruded: true, coverage: 0.88, upperPercentile: 99.5,
        colorRange: [[255, 237, 160], [254, 217, 118], [254, 178, 76], [253, 141, 60], [240, 59, 32], [189, 0, 38]], opacity: 0.85, pickable: true,
        material: { ambient: 0.6, diffuse: 0.6, shininess: 32 },
      })],
      getTooltip: ({ object }) => object && { text: `${object.count ?? object.points?.length} public charging stations in this 6 km hexagon`, style: { background: '#fff', color: '#000', borderRadius: '8px', fontSize: '12px', padding: '6px 9px' } },
    });
    this.map.triggerRepaint();
  }
  cities() {
    this.cityMarkers.forEach((mk) => mk.remove()); this.cityMarkers = [];
    if (!this.opts.city) return;
    for (const [n, la, lo] of this.D.cities.slice(0, 30)) {
      const el = document.createElement('div');
      el.style.cssText = 'font:700 11px Inter,sans-serif;color:#111;text-shadow:0 0 4px #fff,0 0 2px #fff,0 0 2px #fff;white-space:nowrap;pointer-events:none';
      el.innerHTML = `<span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:#111;margin-right:4px;vertical-align:middle"></span>${n.replace(/[<>&]/g, '')}`;
      this.cityMarkers.push(new maplibregl.Marker({ element: el, anchor: 'left' }).setLngLat([lo, la]).addTo(this.map));
    }
  }
  setAQ(points) {
    this.aqMarkers.forEach((mk) => mk.remove()); this.aqMarkers = [];
    for (const p of points || []) {
      const el = document.createElement('div');
      el.className = 'aq-pin'; el.style.background = p.color; el.textContent = Math.round(p.v);
      this.aqMarkers.push(new maplibregl.Marker({ element: el }).setLngLat([p.lng, p.lat]).setPopup(new maplibregl.Popup({ offset: 14 }).setHTML(p.html)).addTo(this.map));
    }
  }
  fitFeature(kind, key) {
    const fc = kind === 'state' ? this.D.states : this.D.districts;
    const f = fc.features.find((x) => (kind === 'state' ? x.properties.state === key : x.properties.id === key));
    if (!f) return;
    let a = 180, b = 90, c = -180, d = -90;
    const walk = (co) => { if (typeof co[0] === 'number') { a = Math.min(a, co[0]); b = Math.min(b, co[1]); c = Math.max(c, co[0]); d = Math.max(d, co[1]); } else co.forEach(walk); };
    walk(f.geometry.coordinates);
    const pad = window.innerWidth > 900 ? { left: 340, top: 90, right: 410, bottom: 30 } : 20;
    this.map.fitBounds([[a, b], [c, d]], { padding: pad, maxZoom: 11, duration: 900 });
  }
  tilt() {
    this.is3d = !this.is3d;
    this.setTerrain(this.is3d && this.opts.terrain !== false);
    this.apply();
    this.map.easeTo({ pitch: this.is3d ? 55 : 0, bearing: this.is3d ? -15 : 0, duration: 800 });
    return this.is3d;
  }
  flyStreet(lng, lat) { this.map.flyTo({ center: [lng, lat], zoom: 16, pitch: this.is3d ? 60 : 0, bearing: this.is3d ? -20 : 0, duration: 3000 }); }
}
