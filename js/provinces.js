/**
 * Province frames for the country view (owner instruction 2026-10-22: when the
 * whole country is on screen the map must still show where the data is — the
 * provinces that hold brands get a frame to drill down into).
 *
 * Below PROVINCE_FILL_MAX_ZOOM every province that carries rows is filled with
 * the LDS `count` family (distinct brands per province — one brand's outlets when the filters leave one brand, model.js
 * MEASURES — all 41 samples by rank, legend switches with it); from there up only the frame outline
 * remains until PROVINCE_OUTLINE_MAX_ZOOM, where the neighborhoods carry the
 * reading. The selected province (the จังหวัด filter) keeps a solid selected
 * outline; the others go quiet (outline-only, no fill) — the same focus/quiet
 * rule as the neighborhoods.
 *
 * Boundaries: data/provinces.geojson, all 77 provinces from the CityMETER production boundaries as
 * CityMETER · Commercial District publishes them (its metadata keeps the source commit and SHA-256) —
 * frames for context and navigation, never an administrative claim.
 * EVID-05: measured (nonzero), measured_zero (province in the frame set with 0
 * brands in the current filter → lowest fill + zero outline, and no label: map-layers.js labelItems), out_of_scope
 * (provinces without rows in the dataset — nothing drawn).
 */
import {MEASURES, PROVINCES, isAdditive, provinceByName} from './model.js';
import {LANG} from './shell/i18n.js';
import {buildCountClasses, classify} from './scales.js';
import {featureBounds, firstLineLayerId} from './map-layers.js';

export const PROVINCE_FILL_MAX_ZOOM = 9;
export const PROVINCE_OUTLINE_MAX_ZOOM = 12;
export const PROVINCE_LABEL_MAX_ZOOM = 9.5;
const SOURCE = 'provinces';
export const PROVINCE_LAYERS = Object.freeze({fill: 'province-fill', zero: 'province-zero-outline', outline: 'province-outline', selected: 'province-selected'});

function cssVar(name, fallback) {
  const value = typeof getComputedStyle === 'function' && typeof document !== 'undefined' ? getComputedStyle(document.documentElement).getPropertyValue(name).trim() : '';
  return value || fallback;
}

/**
 * Per-province model: distinct brands and rows per province among `rows`, and the value the map reads (`measure`)
 * (rows carry the dataset province name; the frame set is the GeoJSON). Duplicates and parts of a listed place are not
 * counted a second time.
 */
export function buildProvinceModel(rows, geojson, {measure = MEASURES.brands} = {}) {
  const features = geojson?.features || [];
  const byCode = new Map();
  for (const r of rows || []) {
    const p = isAdditive(r) ? provinceByName(r.province) : null;
    if (!p) continue;
    const e = byCode.get(p.code) || {brands: new Set(), pos: 0};
    e.brands.add(r.brand); e.pos++;
    byCode.set(p.code, e);
  }
  const provinces = features.map(f => {
    const code = f.id || f.properties?.code;
    const meta = PROVINCES.find(p => p.code === code) || {code, th: f.properties?.name || code, en: f.properties?.nameEn || code};
    const e = byCode.get(code);
    const counts = {brands: e ? e.brands.size : 0, pos: e ? e.pos : 0};
    return {id: code, code, name: meta.th, nameEn: meta.en, ...counts, value: counts[measure.field], feature: f};
  });
  const classes = buildCountClasses(provinces.map(p => p.value), {unit: measure.unit});
  for (const p of provinces) { const c = classify(p.value, classes); p.state = c.state; p.fill = c.fill; p.ink = c.ink; p.outline = c.outline || null; }
  return {provinces, classes, measure, zeroCount: provinces.filter(p => p.state === 'measured_zero').length};
}

export function installProvinceLayers(map, geojson, {onSelect} = {}) {
  const beforeId = firstLineLayerId(map);
  map.addSource(SOURCE, {type: 'geojson', data: {type: 'FeatureCollection', features: []}, promoteId: 'code',
    // The outlines are CityMETER's production boundaries (data/provinces.geojson metadata), credited in the page language:
    // MapLibre joins credits into one text node the translator cannot split.
    attribution: LANG === 'en' ? 'Province outlines: CityMETER' : 'ขอบเขตจังหวัด: CityMETER'});
  const outlineColor = () => ['case', ['==', ['get', 'quiet'], 1], cssVar('--border-default', '#C9D0CB'), cssVar('--border-emphasis', '#7D877F')];
  map.addLayer({
    id: PROVINCE_LAYERS.fill, type: 'fill', source: SOURCE, maxzoom: PROVINCE_FILL_MAX_ZOOM,
    filter: ['==', ['get', 'filled'], 1],
    paint: {'fill-color': ['get', 'fill'], 'fill-opacity': 1, 'fill-antialias': true},
  }, beforeId);
  map.addLayer({
    id: PROVINCE_LAYERS.zero, type: 'line', source: SOURCE, maxzoom: PROVINCE_FILL_MAX_ZOOM,
    filter: ['all', ['==', ['get', 'state'], 'measured_zero'], ['==', ['get', 'filled'], 1]],
    paint: {'line-color': cssVar('--data-zero-outline', '#7D877F'), 'line-width': 2},
  }, beforeId);
  map.addLayer({
    id: PROVINCE_LAYERS.outline, type: 'line', source: SOURCE, maxzoom: PROVINCE_OUTLINE_MAX_ZOOM,
    paint: {'line-color': outlineColor(), 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.8, 9, 1.2, 12, 1.6], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 10.5, 1, 12, 0.35]},
  });
  map.addLayer({
    id: PROVINCE_LAYERS.selected, type: 'line', source: SOURCE, maxzoom: 13,
    filter: ['==', ['get', 'selected'], 1],
    paint: {'line-color': cssVar('--map-selected-stroke', '#176B82'), 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1.6, 9, 2.4], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 11, 1, 13, 0.3]},
  });
  if (onSelect) {
    map.on('click', PROVINCE_LAYERS.fill, e => { const f = e.features?.[0]; if (f) onSelect(f.properties.code); });
    map.on('mouseenter', PROVINCE_LAYERS.fill, () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', PROVINCE_LAYERS.fill, () => { map.getCanvas().style.cursor = ''; });
  }
  let current = {provinces: [], classes: null, measure: MEASURES.brands, zeroCount: 0};

  /** rows: the filtered scope WITHOUT the province filter, so every frame keeps its own count; selectedCode: the จังหวัด filter; `open`: its districts are drawn inside it (js/shell/subareas.js), so its own colour gives way to theirs. */
  function update({rows = [], selectedCode = '', visible = true, measure = MEASURES.brands, open = false} = {}) {
    current = buildProvinceModel(rows, geojson, {measure});
    for (const p of current.provinces) { p.selected = p.code === selectedCode; p.quiet = Boolean(selectedCode) && !p.selected; }
    const features = current.provinces.map(p => ({
      type: 'Feature', id: p.code, geometry: p.feature.geometry,
      properties: {code: p.code, name: p.name, value: p.value, brands: p.brands, pos: p.pos, state: p.state, fill: p.fill, filled: p.quiet || (open && p.selected) ? 0 : 1, quiet: p.quiet ? 1 : 0, selected: p.selected ? 1 : 0},
    }));
    map.getSource(SOURCE)?.setData({type: 'FeatureCollection', features});
    for (const id of Object.values(PROVINCE_LAYERS)) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
    return current;
  }
  function retheme() {
    if (map.getLayer(PROVINCE_LAYERS.outline)) map.setPaintProperty(PROVINCE_LAYERS.outline, 'line-color', outlineColor());
    if (map.getLayer(PROVINCE_LAYERS.selected)) map.setPaintProperty(PROVINCE_LAYERS.selected, 'line-color', cssVar('--map-selected-stroke', '#176B82'));
    if (map.getLayer(PROVINCE_LAYERS.zero)) map.setPaintProperty(PROVINCE_LAYERS.zero, 'line-color', cssVar('--data-zero-outline', '#7D877F'));
  }
  function dispose() {
    for (const id of Object.values(PROVINCE_LAYERS)) if (map.getLayer(id)) map.removeLayer(id);
    if (map.getSource(SOURCE)) map.removeSource(SOURCE);
  }
  return {update, retheme, dispose, model: () => current, layerIds: PROVINCE_LAYERS};
}

/** Bounds of one province frame (for the drill-down fit). */
export function provinceBounds(geojson, code, LngLatBounds) {
  const f = (geojson?.features || []).find(x => (x.id || x.properties?.code) === code);
  return f ? featureBounds(f, LngLatBounds) : null;
}
