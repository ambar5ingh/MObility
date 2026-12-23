// Ruler: click points on the map to measure straight-line (great-circle) distance.
/* global maplibregl */

const R = 6371.0088; // mean Earth radius, km
const UNITS = { km: ['Kilometres', 1, 'km'], m: ['Metres', 1000, 'm'], mi: ['Miles', 0.621371, 'mi'] };
export function haversine(a, b) {
  const t = (d) => (d * Math.PI) / 180;
  const dLat = t(b[1] - a[1]), dLng = t(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(t(a[1])) * Math.cos(t(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
function bearing(a, b) {
  const t = (d) => (d * Math.PI) / 180;
  const y = Math.sin(t(b[0] - a[0])) * Math.cos(t(b[1]));
  const x = Math.cos(t(a[1])) * Math.sin(t(b[1])) - Math.sin(t(a[1])) * Math.cos(t(b[1])) * Math.cos(t(b[0] - a[0]));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export class Measure {
  constructor(mm, panel, button) {
    this.mm = mm; this.map = mm.map; this.el = panel; this.btn = button;
    this.pts = []; this.hover = null; this.unit = 'km'; this.on = false; this.done = false;
    this.onClick = (e) => this.add([e.lngLat.lng, e.lngLat.lat]);
    this.onMove = (e) => { if (!this.done && this.pts.length) { this.hover = [e.lngLat.lng, e.lngLat.lat]; this.draw(); } };
    this.onDbl = (e) => { e.preventDefault(); this.finish(); };
    this.onCtx = (e) => { e.preventDefault(); this.finish(); };
    this.onKey = (e) => {
      if (!this.on || /input|select|textarea/i.test(e.target.tagName)) return;
      if (e.key === 'Enter') this.finish();
      else if (e.key === 'Escape') this.toggle(false);
      else if (e.key === 'Backspace' || (e.key === 'z' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); this.undo(); }
    };
    this.map.on('style.load', () => this.ensureLayers());
    button.onclick = () => this.toggle();
    this.render();
  }
  ensureLayers() {
    const m = this.map;
    if (!m.getStyle() || m.getSource('measure')) return;
    m.addSource('measure', { type: 'geojson', data: this.geo() });
    m.addLayer({ id: 'measure-casing', type: 'line', source: 'measure', filter: ['==', ['get', 'k'], 'line'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': 6 } });
    m.addLayer({ id: 'measure-line', type: 'line', source: 'measure', filter: ['all', ['==', ['get', 'k'], 'line'], ['==', ['get', 'live'], 0]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#111', 'line-width': 2.5 } });
    m.addLayer({ id: 'measure-live', type: 'line', source: 'measure', filter: ['all', ['==', ['get', 'k'], 'line'], ['==', ['get', 'live'], 1]], paint: { 'line-color': '#111', 'line-width': 2, 'line-dasharray': [2, 1.5] } });
    m.addLayer({ id: 'measure-pt', type: 'circle', source: 'measure', filter: ['==', ['get', 'k'], 'pt'], paint: { 'circle-radius': ['case', ['==', ['get', 'end'], 1], 6, 4.5], 'circle-color': ['case', ['==', ['get', 'end'], 1], '#f0ab00', '#fff'], 'circle-stroke-color': '#111', 'circle-stroke-width': 2 } });
  }
  toggle(force) {
    this.on = force ?? !this.on;
    const m = this.map;
    this.mm.measuring = this.on;
    this.btn.classList.toggle('on', this.on);
    this.el.hidden = !this.on;
    if (this.on) {
      this.ensureLayers();
      m.doubleClickZoom.disable();
      m.on('click', this.onClick); m.on('mousemove', this.onMove); m.on('dblclick', this.onDbl); m.on('contextmenu', this.onCtx);
      document.addEventListener('keydown', this.onKey);
      m.getCanvas().style.cursor = 'crosshair';
      this.mm.h.tip?.(null);
    } else {
      m.doubleClickZoom.enable();
      m.off('click', this.onClick); m.off('mousemove', this.onMove); m.off('dblclick', this.onDbl); m.off('contextmenu', this.onCtx);
      document.removeEventListener('keydown', this.onKey);
      m.getCanvas().style.cursor = '';
      this.clear();
    }
    this.render();
  }
  add(p) {
    if (this.done) { this.pts = []; this.done = false; }
    const last = this.pts[this.pts.length - 1];
    if (last && Math.abs(last[0] - p[0]) < 1e-9 && Math.abs(last[1] - p[1]) < 1e-9) return; // double-click repeats the point
    this.pts.push(p); this.hover = null; this.draw(); this.render();
  }
  undo() { if (this.done) this.done = false; this.pts.pop(); this.hover = null; this.draw(); this.render(); }
  finish() { if (this.pts.length > 1) { this.done = true; this.hover = null; this.draw(); this.render(); } }
  clear() { this.pts = []; this.hover = null; this.done = false; this.draw(); this.render(); }
  segs(withHover) {
    const p = withHover && this.hover ? [...this.pts, this.hover] : this.pts;
    const out = [];
    for (let i = 1; i < p.length; i++) out.push({ a: p[i - 1], b: p[i], km: haversine(p[i - 1], p[i]), brg: bearing(p[i - 1], p[i]) });
    return out;
  }
  // densify each segment along the great circle so long lines curve correctly
  arc(a, b) {
    const km = haversine(a, b), n = Math.max(1, Math.min(64, Math.ceil(km / 50)));
    if (n === 1) return [a, b];
    const t = (d) => (d * Math.PI) / 180, g = (r) => (r * 180) / Math.PI;
    const [l1, p1, l2, p2] = [t(a[0]), t(a[1]), t(b[0]), t(b[1])];
    const d = km / R, out = [];
    for (let i = 0; i <= n; i++) {
      const f = i / n, A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
      const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2), y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2), z = A * Math.sin(p1) + B * Math.sin(p2);
      out.push([g(Math.atan2(y, x)), g(Math.atan2(z, Math.hypot(x, y)))]);
    }
    return out;
  }
  geo() {
    const f = [];
    const line = (pts, live) => { if (pts.length < 2) return; const c = []; for (let i = 1; i < pts.length; i++) c.push(...this.arc(pts[i - 1], pts[i]).slice(i > 1 ? 1 : 0)); f.push({ type: 'Feature', properties: { k: 'line', live }, geometry: { type: 'LineString', coordinates: c } }); };
    line(this.pts, 0);
    if (this.hover && this.pts.length) line([this.pts[this.pts.length - 1], this.hover], 1);
    this.pts.forEach((p, i) => f.push({ type: 'Feature', properties: { k: 'pt', end: i === 0 || i === this.pts.length - 1 ? 1 : 0 }, geometry: { type: 'Point', coordinates: p } }));
    return { type: 'FeatureCollection', features: f };
  }
  draw() { this.map.getSource('measure')?.setData(this.geo()); this.renderTotal(); }
  fmt(km, unit = this.unit) {
    const [, k, u] = UNITS[unit];
    let v = km * k;
    if (unit === 'km' && v < 1) return { v: (v * 1000).toLocaleString('en-IN', { maximumFractionDigits: 0 }), u: 'm' };
    return { v: v.toLocaleString('en-IN', { maximumFractionDigits: v < 10 ? 2 : v < 100 ? 1 : 0, minimumFractionDigits: v < 10 && unit !== 'm' ? 2 : 0 }), u };
  }
  renderTotal() {
    const s = this.segs(true), tot = s.reduce((a, x) => a + x.km, 0);
    const t = this.fmt(tot);
    const tv = this.el.querySelector('#ms-total'); if (!tv) return;
    tv.innerHTML = `<b>${t.v}</b><span>${t.u}</span>`;
    this.el.querySelector('#ms-label').textContent = this.done ? 'Total distance' : this.hover ? 'Total distance (to cursor)' : 'Total distance';
    const segs = this.segs(false);
    this.el.querySelector('#ms-segs').innerHTML = segs.length > 1 || (segs.length === 1 && this.done) ? `<ol>${segs.map((x) => { const f = this.fmt(x.km); return `<li><span>${f.v} ${f.u}</span><em>${Math.round(x.brg)}°</em></li>`; }).join('')}</ol>` : '';
  }
  render() {
    if (!this.on) return;
    const n = this.pts.length;
    this.el.innerHTML = `<div class="ms-head"><b>Measure distance</b><button class="ms-x" aria-label="Close ruler">×</button></div>
      <label class="dd"><span class="dd-l">Unit</span><select id="ms-unit">${Object.entries(UNITS).map(([k, u]) => `<option value="${k}"${k === this.unit ? ' selected' : ''}>${u[0]}</option>`).join('')}</select></label>
      <div class="ms-total"><div class="ms-k" id="ms-label">Total distance</div><div class="ms-v" id="ms-total"></div><div class="ms-sub">Straight line (great circle), not road distance</div></div>
      <div id="ms-segs" class="ms-segs"></div>
      <p class="ms-hint">${this.done ? 'Measured. Click the map to start a new line.' : n ? 'Keep clicking to add points. Double-click, right-click or press Enter to finish; Backspace removes the last point.' : 'Click on the map to drop the first point.'}</p>
      <div class="ms-actions"><button class="btn-primary" id="ms-finish" ${n > 1 && !this.done ? '' : 'disabled'}>Finish</button><button class="btn-ghost" id="ms-undo" ${n ? '' : 'disabled'}>Undo</button><button class="btn-ghost ms-clear" id="ms-clear" ${n ? '' : 'disabled'}>Clear</button></div>`;
    this.el.querySelector('.ms-x').onclick = () => this.toggle(false);
    this.el.querySelector('#ms-unit').onchange = (e) => { this.unit = e.target.value; this.renderTotal(); };
    this.el.querySelector('#ms-finish').onclick = () => this.finish();
    this.el.querySelector('#ms-undo').onclick = () => this.undo();
    this.el.querySelector('#ms-clear').onclick = () => this.clear();
    this.renderTotal();
  }
}
