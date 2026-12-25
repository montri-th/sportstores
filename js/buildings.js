/**
 * Venue presence on original building footprints and CityMETER building parts.
 * Source semantics: the CityMETER production building layer (baseM/topM; 3 m display fallback).
 * Original polygons © OpenStreetMap contributors, ODbL 1.0:
 * https://www.openstreetmap.org/copyright
 * No generated footprints, nearest-building joins, sales or measured-height claims.
 */
import {interiorPoint, pointInRing} from './shell/venue-campus.js';
import {LOOK} from './look.js';

const SOURCE = 'venue-buildings';
const EXTRUSION = 'venue-buildings-3d';
const OUTLINE = 'venue-buildings-outline';
/** Layer ids, exported so the massing tiers can be inserted BEFORE the host extrusion (draw order = depth order). */
export const HOST_LAYERS = Object.freeze({extrusion: EXTRUSION, outline: OUTLINE, source: SOURCE});
const active = new WeakMap();

function list(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed : []; }
    catch { return []; }
  }
  return [];
}

const ringsOf = g => (g?.type === 'Polygon' ? [g.coordinates[0]] : g?.type === 'MultiPolygon' ? g.coordinates.map(p => p[0]) : []);

function colors(theme) {
  // Host buildings are map context, not a category: LDS map.activeLayer role
  // (light #347DA8 / dark #65B6DB) with the selected-stroke role for outlines.
  // Fallbacks are the exact values already distributed in assets/theme.css.
  const dark = theme === 'dark';
  const style = typeof document !== 'undefined' && typeof getComputedStyle === 'function'
    ? getComputedStyle(document.documentElement) : null;
  return {
    fill: style?.getPropertyValue('--map-active-layer').trim() || (dark ? '#65B6DB' : '#347DA8'),
    ink: style?.getPropertyValue('--map-selected-stroke').trim() || (dark ? '#68C4E2' : '#176B82'),
  };
}

export function buildingHeightLabel(properties = {}) {
  if (properties.height_status === 'model_height_review') {
    return 'ความสูงแบบจำลองรอตรวจ · 3 ม. เพื่อแสดงรูปทรง';
  }
  if (properties.height_status === 'unknown_display_fallback') {
    return properties.render_as === 'outline'
      ? 'ความสูง footprint ไม่ระบุ · ส่วนอาคารใช้ baseM/topM จากแหล่งข้อมูล'
      : 'ไม่มีข้อมูลความสูง · 3 ม. เป็นความสูงแสดงผลเท่านั้น';
  }
  const top = Number(properties.height_m);
  const base = Number(properties.base_m) || 0;
  if (!Number.isFinite(top)) return 'ไม่มีข้อมูลความสูง';
  const label = new Intl.NumberFormat('th-TH', {maximumFractionDigits: 2});
  if (properties.geometry_role === 'host_building_part_not_shop_unit') {
    return `ส่วนอาคาร ${label.format(base)}–${label.format(top)} ม. ตาม CityMETER · ไม่ใช่ผลรังวัด`;
  }
  return `ความสูง${properties.height_status === 'citymeter_model_estimate' ? 'ประมาณจากแบบจำลอง' : 'ตามแหล่งข้อมูล'} ${label.format(top)} ม. · ไม่ใช่ผลรังวัด`;
}

/**
 * Call after MapLibre style.load; call dispose before replacing the map style.
 * Only explicitly joined outlet_ids are selected. Legacy records without their
 * own verified geometry join remain uncovered rather than inheriting by proximity.
 */
export function installVenueBuildings(map, geojson, options = {}) {
  if (!map || typeof map.addSource !== 'function') throw new TypeError('A MapLibre map is required');
  active.get(map)?.dispose();
  const originals = geojson?.type === 'FeatureCollection' && Array.isArray(geojson.features)
    ? geojson.features.filter(f => f?.geometry && ['Polygon', 'MultiPolygon'].includes(f.geometry.type)) : [];
  let currentRows = Array.isArray(options.rows) ? options.rows : [];
  let enabled = options.enabled !== false;
  let theme = options.theme || 'light';
  let disposed = false;
  let displayed = [], drawnStep = null;
  // The drawn shape: the corner, the offset and the zoom steps of the grey buildings round it (js/look.js). `displayed` keeps the footprints as published.
  const shaper = LOOK.shaper(map);
  let campus = [];
  let coverage;
  const onSelect = typeof options.onSelect === 'function' ? options.onSelect : null;
  const before = options.beforeId && map.getLayer(options.beforeId) ? options.beforeId : undefined;

  map.addSource(SOURCE, {
    type: 'geojson', data: {type: 'FeatureCollection', features: []},
    attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> · CityMETER',
  });
  const palette = colors(theme);
  map.addLayer({
    id: EXTRUSION, type: 'fill-extrusion', source: SOURCE, minzoom: 14,
    filter: ['==', ['get', 'render_as'], 'extrusion'],
    layout: {visibility: enabled ? 'visible' : 'none'},
    paint: {
      'fill-extrusion-color': palette.fill,
      'fill-extrusion-height': ['get', 'display_height_m'],
      'fill-extrusion-base': ['get', 'display_base_m'],
      'fill-extrusion-opacity': LOOK.place.opacity,
      'fill-extrusion-vertical-gradient': true,
    },
  }, before);
  map.addLayer({
    id: OUTLINE, type: 'line', source: SOURCE, minzoom: 12,
    filter: ['==', ['get', 'geometry_role'], 'host_building_footprint_not_shop_unit'],
    layout: {visibility: enabled ? 'visible' : 'none'},
    paint: {'line-color': palette.ink, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, .6, 17, 1.5]},
  }, before);

  function getCoverage() { return {...coverage, unmatchedRowIds: [...(coverage?.unmatchedRowIds || [])]}; }

  function update(next = {}) {
    if (disposed) return getCoverage();
    if ('rows' in next) currentRows = Array.isArray(next.rows) ? next.rows : [];
    if ('enabled' in next) enabled = Boolean(next.enabled);
    if ('theme' in next) theme = next.theme || 'light';
    const byId = new Map(currentRows.map(r => [String(r.id), r]));
    const matched = new Set();
    const hosts = new Set();
    const unknownHosts = new Set();
    const estimatedHosts = new Set();
    const disputedHosts = new Set();
    const venues = new Set();
    displayed = [];
    for (const feature of originals) {
      const properties = feature.properties || {};
      const ids = list(properties.outlet_ids).filter(id => byId.has(String(id))).map(String);
      if (!ids.length) continue;
      const rs = ids.map(id => byId.get(id));
      ids.forEach(id => matched.add(id));
      rs.forEach(r => venues.add(r.venue));
      hosts.add(properties.host_id);
      if (properties.render_as === 'extrusion' && properties.height_status === 'unknown_display_fallback') unknownHosts.add(properties.host_id);
      if (properties.height_status === 'citymeter_model_estimate') estimatedHosts.add(properties.host_id);
      if (properties.height_status === 'model_height_review') disputedHosts.add(properties.host_id);
      displayed.push({...feature, properties: {...properties,
        selected_outlet_ids: ids, selected_pos: ids.length,
        selected_brands: new Set(rs.map(r => r.brand)).size,
        height_label: buildingHeightLabel(properties),
      }});
    }
    // A mall's campus (js/shell/venue-campus.js), for its rows on view. A mall with a published footprint keeps it: only the
    // other buildings of its checked site join, and none that footprint already holds.
    const published = new Map();
    for (const f of displayed) for (const id of list(f.properties.mall_ids)) published.set(String(id), [...(published.get(String(id)) || []), ...ringsOf(f.geometry)]);
    const campusVenues = new Set();
    for (const feature of campus) {
      const ids = list(feature.properties?.outlet_ids).filter(id => byId.has(String(id))).map(String);
      if (!ids.length) continue;
      const mall = String(list(feature.properties.mall_ids)[0] || ''), own = published.get(mall);
      if (own && (feature.properties.match_method !== 'site' || own.some(ring => pointInRing(interiorPoint({outer: feature._ring, holes: []}), ring)))) continue;
      const rs = ids.map(id => byId.get(id));
      ids.forEach(id => matched.add(id));
      rs.forEach(r => venues.add(r.venue));
      campusVenues.add(mall);
      displayed.push({...feature, properties: {...feature.properties, selected_outlet_ids: ids, selected_pos: ids.length,
        selected_brands: new Set(rs.map(r => r.brand)).size, height_label: buildingHeightLabel(feature.properties)}});
    }
    const unmatchedRows = currentRows.filter(r => !matched.has(String(r.id)));
    coverage = {
      totalRows: byId.size, matchedRows: matched.size, unmatchedRows: unmatchedRows.length,
      matchedVenues: venues.size, unmatchedVenues: new Set(unmatchedRows.map(r => r.venue)).size,
      hostBuildings: hosts.size, campusVenues: campusVenues.size, features: displayed.length,
      unknownHeightBuildings: unknownHosts.size, estimatedHeightBuildings: estimatedHosts.size,
      disputedHeightBuildings: disputedHosts.size,
      unmatchedRowIds: unmatchedRows.map(r => r.id), enabled,
      geometryRole: 'host_building_not_shop_unit', fallbackHeightM: 3,
    };
    const source = map.getSource(SOURCE);
    if (source) paint();
    const palette = colors(theme);
    if (map.getLayer(EXTRUSION)) {
      map.setLayoutProperty(EXTRUSION, 'visibility', enabled ? 'visible' : 'none');
      map.setPaintProperty(EXTRUSION, 'fill-extrusion-color', palette.fill);
    }
    if (map.getLayer(OUTLINE)) {
      map.setLayoutProperty(OUTLINE, 'visibility', enabled ? 'visible' : 'none');
      map.setPaintProperty(OUTLINE, 'line-color', palette.ink);
    }
    return getCoverage();
  }

  function click(event) {
    if (!enabled || disposed || !onSelect) return;
    const picked = event.features?.[0];
    if (!picked) return;
    const feature = displayed.find(f => String(f.id) === String(picked.id)) || picked;
    const ids = list(feature.properties?.selected_outlet_ids).map(String);
    const rs = currentRows.filter(r => ids.includes(String(r.id)));
    if (!rs.length) return;
    // A click intersecting both extrusion and outline is delivered only once.
    if (event.originalEvent && event.originalEvent.__citymeterVenueBuildingHandled) return;
    if (event.originalEvent) event.originalEvent.__citymeterVenueBuildingHandled = true;
    onSelect({type: 'building', feature, rows: rs, outletIds: rs.map(r => r.id),
      venueNames: [...new Set(rs.map(r => r.venue))], mallIds: list(feature.properties?.mall_ids),
      heightLabel: buildingHeightLabel(feature.properties)});
  }
  function enter() { if (enabled) map.getCanvas().style.cursor = 'pointer'; }
  function leave() { map.getCanvas().style.cursor = ''; }
  for (const layer of [EXTRUSION, OUTLINE]) {
    map.on('click', layer, click); map.on('mouseenter', layer, enter); map.on('mouseleave', layer, leave);
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    map.off('zoomend', zoomed);
    for (const layer of [OUTLINE, EXTRUSION]) {
      map.off('click', layer, click); map.off('mouseenter', layer, enter); map.off('mouseleave', layer, leave);
      if (map.getLayer(layer)) map.removeLayer(layer);
    }
    if (map.getSource(SOURCE)) map.removeSource(SOURCE);
    if (active.get(map) === controller) active.delete(map);
    leave();
  }
  /** Features currently drawn (hosts of the selected rows) — used to keep OSM massing from swallowing them. */
  function displayedFeatures() { return disposed || !enabled ? [] : displayed.slice(); }
  /** One of them as it is drawn, for the page's x-ray. */
  function drawnShape(feature) { return shaper.shaped(feature); }
  function paint() { map.getSource(SOURCE)?.setData({type: 'FeatureCollection', features: displayed.map(({_ring, ...f}) => shaper.shaped(f))}); drawnStep = shaper.step(); }
  function zoomed() { if (!disposed && displayed.length && shaper.step() !== drawnStep) paint(); }
  map.on('zoomend', zoomed);
  /** Replace the found campus buildings (features of js/shell/venue-campus.js) and redraw. */
  function setCampusFeatures(features) { campus = Array.isArray(features) ? features : []; return update(); }
  const controller = {update, getCoverage, displayedFeatures, drawnShape, setCampusFeatures, dispose};
  active.set(map, controller);
  update();
  return controller;
}
