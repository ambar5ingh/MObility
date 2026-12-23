// MapLibre GL street-level map with deck.gl hexagons. Light street basemap by default.
/* global maplibregl, deck */

const STYLES = {
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
  streets: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json',
  light: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
};
const BLANK = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#f2f2f0' } }] };
export const CHG_COLORS = { slow: '#2563eb', dc: '#7c3aed', fast: '#dc2626' };
export const INDIA = [[68, 6.5], [97.5, 36.5]];

export class MobilityMap {
  constructor(el, data, handlers) {
    this.D = data; this.h = handlers;
    this.opts = { choro: true, chg: true, fast: false, car: false, hex: false, heat: false, nh: true, rail: false, bldg: false, city: false, gap: false, metro: false, geo: 'state' };
    this.colors = { state: {}, district: {} };
    this.base = 'light';
    this.is3d = false;   // 2D by default; only the 3D tilt button turns on pitch
    this.map = new maplibregl.Map({
      container: el, style: STYLES.light, bounds: INDIA, fitBoundsOptions: { padding: this.pad() },
      maxZoom: 20, minZoom: 3, attributionControl: false, dragRotate: true, maxPitch: 70,
    });
    this.map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: 'Vahan (MoRTH) · BEE · Natural Earth · Open-Meteo' }));
    this.map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
    this.map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-right');
    this.styleFailed = false;
    this.map.on('error', (e) => {
      // basemap unreachable (offline, blocked): carry on with a plain dark background
      if (!this.styleFailed && !this.map.isStyleLoaded() && /style|Failed to fetch|NetworkError/i.test(String(e?.error?.message || e?.error || ''))) {
        this.styleFailed = true; this.map.setStyle(BLANK);
      }
    });
    this.map.on('style.load', () => this.addLayers());
    this.overlay = new deck.MapboxOverlay({ interleaved: false, layers: [] });
    this.map.addControl(this.overlay);
    this.aqMarkers = [];
    this.cityMarkers = [];
  }
  pad() { return window.innerWidth > 900 ? { left: 340, top: 80, right: 30, bottom: 30 } : 20; }
  fitIndia() { this.map.fitBounds(INDIA, { padding: this.pad(), pitch: this.is3d ? 45 : 0, bearing: 0, duration: 900 }); }

  setBase(name) {
    this.base = name; this.styleFailed = false;
    this.map.setStyle(name === 'none' ? BLANK : STYLES[name]);
  }
  firstSymbol() { const l = this.map.getStyle().layers.find((x) => x.type === 'symbol'); return l && l.id; }

  addLayers() {
    const m = this.map, D = this.D, before = this.firstSymbol();
    const dark = this.base === 'dark';
    m.addSource('states', { type: 'geojson', data: D.states, promoteId: 'state' });
    m.addSource('districts', { type: 'geojson', data: D.districts, promoteId: 'id' });
    const fillOp = ['interpolate', ['linear'], ['zoom'], 4, dark ? 0.78 : 0.7, 7, 0.5, 10, 0.18, 13, 0];
    for (const [id, src] of [['st', 'states'], ['di', 'districts']]) {
      m.addLayer({ id: id + '-fill', type: 'fill', source: src, paint: { 'fill-color': ['coalesce', ['feature-state', 'c'], dark ? '#2a2a2d' : '#ddd'], 'fill-opacity': fillOp } }, before);
      m.addLayer({ id: id + '-line', type: 'line', source: src, paint: { 'line-color': dark ? 'rgba(255,255,255,.28)' : 'rgba(0,0,0,.25)', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, id === 'st' ? 0.7 : 0.3, 9, id === 'st' ? 1.6 : 0.9] } }, before);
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
      m.addLayer({ id: 'bldg-3d', type: 'fill-extrusion', source: vs[0], 'source-layer': 'building', minzoom: 14,
        paint: { 'fill-extrusion-color': dark ? '#2b2f3a' : '#d9d4c7', 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.85 } }, 'chg-pt');
    }
    this.bindEvents();
    this.apply();
    this.paint();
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
      m.on('mousemove', 'gap-line', (e) => { const f = e.features[0]; if (f) this.h.gapTip?.(e.point, f.properties); });
      m.on('mouseleave', 'gap-line', () => this.h.gapTip?.(null));
    }
    if (D.metro && !m.getSource('metro')) {
      m.addSource('metro', { type: 'geojson', data: D.metro });
      m.addLayer({ id: 'metro-casing', type: 'line', source: 'metro', filter: ['==', ['get', 'kind'], 'line'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 2.5, 14, 8] } });
      m.addLayer({ id: 'metro-line', type: 'line', source: 'metro', filter: ['==', ['get', 'kind'], 'line'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['coalesce', ['get', 'colour'], '#e11d48'], 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1.5, 14, 5] } });
      m.addLayer({ id: 'metro-st', type: 'circle', source: 'metro', minzoom: 10, filter: ['==', ['get', 'kind'], 'station'], paint: { 'circle-color': '#fff', 'circle-stroke-color': '#111', 'circle-stroke-width': 1.5, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 2, 15, 5] } });
      m.on('click', 'metro-line', (e) => { const f = e.features[0]; if (f) new maplibregl.Popup({ maxWidth: '260px' }).setLngLat(e.lngLat).setHTML(`<b>${String(f.properties.name).replace(/[<>&]/g, '')}</b><br>${String(f.properties.network || f.properties.city).replace(/[<>&]/g, '')}<br><small>© OpenStreetMap contributors</small>`).addTo(m); });
      m.on('mouseenter', 'metro-line', () => (m.getCanvas().style.cursor = 'pointer'));
      m.on('mouseleave', 'metro-line', () => (m.getCanvas().style.cursor = ''));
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
        if (m.queryRenderedFeatures(e.point, { layers: ['chg-pt'] }).length) return;
        const f = e.features[0]; if (!f) return;
        const src = id === 'st-fill' ? 'states' : 'districts';
        if (hov && hov.id !== f.id) m.setFeatureState(hov, { hover: false });
        hov = { source: src, id: f.id }; m.setFeatureState(hov, { hover: true });
        this.h.tip(e.point, src === 'states' ? 'state' : 'district', f.id);
        m.getCanvas().style.cursor = 'pointer';
      });
      m.on('mouseleave', id, () => { clear(); m.getCanvas().style.cursor = ''; });
      m.on('click', id, (e) => {
        if (m.queryRenderedFeatures(e.point, { layers: ['chg-pt'] }).length) return;
        const f = e.features[0]; if (f) this.h.click(id === 'st-fill' ? 'state' : 'district', f.id);
      });
    }
    m.on('mouseenter', 'chg-pt', () => (m.getCanvas().style.cursor = 'pointer'));
    m.on('mouseleave', 'chg-pt', () => (m.getCanvas().style.cursor = ''));
    m.on('click', 'chg-pt', (e) => {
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
    this.vis('nh-line', o.nh); this.vis('nh-glow', o.nh); this.vis('rail-line', o.rail); this.vis('bldg-3d', o.bldg);
    const flt = ['all'];
    if (o.fast) flt.push(['>=', ['get', 'kw'], 50]);
    if (o.car) flt.push(['==', ['get', 'car'], 1]);
    m.setFilter('chg-pt', flt.length > 1 ? flt : null);
    m.setFilter('chg-heat', flt.length > 1 ? flt : null);
    this.hex();
    this.cities();
  }
  hex() {
    if (!this.opts.hex) { this.overlay.setProps({ layers: [] }); return; }
    const rows = this.D.stations.rows.filter((r) => (!this.opts.fast || r[2] >= 50) && (!this.opts.car || r[3] & 4));
    this.overlay.setProps({
      layers: [new deck.HexagonLayer({
        id: 'hex', data: rows, getPosition: (r) => [r[1], r[0]], radius: 6000, elevationScale: 120, extruded: true, coverage: 0.88, upperPercentile: 99.5,
        colorRange: [[255, 237, 160], [254, 217, 118], [254, 178, 76], [253, 141, 60], [240, 59, 32], [189, 0, 38]], opacity: 0.85, pickable: true,
        material: { ambient: 0.6, diffuse: 0.6, shininess: 32 },
      })],
      getTooltip: ({ object }) => object && { text: `${object.count ?? object.points?.length} public charging stations in this 6 km hexagon`, style: { background: '#fff', color: '#000', borderRadius: '8px', fontSize: '12px', padding: '6px 9px' } },
    });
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
  tilt() { this.is3d = !this.is3d; this.map.easeTo({ pitch: this.is3d ? 55 : 0, bearing: this.is3d ? -15 : 0, duration: 800 }); return this.is3d; }
  flyStreet(lng, lat) { this.map.flyTo({ center: [lng, lat], zoom: 16, pitch: this.is3d ? 60 : 0, bearing: this.is3d ? -20 : 0, duration: 3000 }); }
}
