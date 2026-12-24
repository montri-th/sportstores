/**
 * Neighborhood layers on the MapLibre map.
 *
 * Overview zooms (< 14.5) show the registry neighbourhoods that hold rows as a choropleth
 * of distinct brands per area — of the brand's outlets when the filters leave one brand (model.js MEASURES) — using the
 * LDS `count` family, all 41 samples by rank (scales.js). The
 * fill is inserted beneath the basemap's first line layer so roads and labels
 * stay readable above an exact, opaque data colour. From zoom 14.5 the fill
 * switches off (hard switch, no blended opacity) and only the outline, the
 * selected outline and the HTML labels remain, letting pins, logos and host
 * buildings carry the reading.
 *
 * Value states follow EVID-05: measured (nonzero), measured_zero (defined area
 * with 0 selected brands → lowest fill + zero outline), and out_of_scope for
 * everything outside the defined set (bare basemap, nothing drawn). An area at zero has its colour and outline but no
 * label (labelItems).
 */
import {MEASURES} from './model.js';
import {summarizeNeighborhoods} from './neighborhoods.js';
import {buildCountClasses, classify} from './scales.js';
import {frameChrome} from './frame-geometry.js';
import {LANG} from './shell/i18n.js';

/**
 * The outlines' credit, short enough to stay clear of the status chip on a desktop map: the CityMETER central registry
 * (draft) drawn from OpenStreetMap ways (ODbL). Commercial District's full wording is in docs/NEIGHBORHOOD_METHOD.md.
 */
export const NEIGHBOURHOOD_CREDIT = Object.freeze({
  th: 'ขอบย่าน: ทะเบียนย่านกลาง CityMETER (ร่าง) © OpenStreetMap contributors',
  en: 'Neighbourhoods: CityMETER central registry (draft) © OpenStreetMap contributors',
});

export const FILL_MAX_ZOOM = 14.5;
const COUNT = new Intl.NumberFormat('th-TH', {maximumFractionDigits: 0});
const SOURCE = 'neighborhoods';
const LAYERS = {fill: 'neighborhood-fill', zero: 'neighborhood-zero-outline', outline: 'neighborhood-outline', selected: 'neighborhood-selected'};
const areaId = f => f.id || f.properties?.id;

function cssVar(name, fallback) {
  const value = typeof getComputedStyle === 'function' ? getComputedStyle(document.documentElement).getPropertyValue(name).trim() : '';
  return value || fallback;
}

/** First basemap line layer id, so data fills stay under roads and labels. */
export function firstLineLayerId(map) {
  const layers = map.getStyle()?.layers || [];
  return (layers.find(l => l.type === 'line') || layers.find(l => l.type === 'symbol'))?.id;
}

export function featureBounds(feature, LngLatBounds) {
  const b = new LngLatBounds();
  const walk = v => { if (typeof v[0] === 'number') b.extend(v); else v.forEach(walk); };
  walk(feature.geometry.coordinates);
  return b;
}

/**
 * Build the per-area model used by the layer, the legend and the labels.
 * Returns {areas, classes, measure} where every defined area carries its value (`measure`: brands or outlets) and its
 * EVID-05 state.
 */
export function buildAreaModel(rows, geojson, {measure = MEASURES.brands} = {}) {
  const summaries = summarizeNeighborhoods(rows, geojson, {includeEmpty: true});
  const classes = buildCountClasses(summaries.map(s => s[measure.field]), {unit: measure.unit});
  const areas = summaries.map(s => {
    const value = s[measure.field], c = classify(value, classes);
    return {id: s.id, name: s.name, nameEn: s.nameEn, brands: s.brands, pos: s.pos, value, state: c.state, fill: c.fill, ink: c.ink, outline: c.outline || null, feature: s.feature, latitude: s.latitude, longitude: s.longitude};
  });
  return {areas, classes, measure, zeroCount: areas.filter(a => a.state === 'measured_zero').length};
}

/**
 * The areas of a model that get a label: those with a result under the current filters, and the selected or focused
 * ones. “0” is never written on the map — an area at zero keeps its colour, its outline, the legend's zero swatch and its
 * place in the panel's list. The selected area first, then the focused ones, then by the count: the first gets the room.
 */
export function labelItems(areas = [], {selectedId = ''} = {}) {
  const chosen = a => Number(a.id === selectedId) * 2 + Number(Boolean(a.inFocus));
  return areas.filter(a => a.value > 0 || a.id === selectedId || a.inFocus).sort((a, b) => chosen(b) - chosen(a) || b.value - a.value || b.pos - a.pos);
}
/** What a label's button says: the area, the counted unit first, the other count, and what a press does. */
export const labelWords = (area, measure, verb) => `${area.name}: ${COUNT.format(area.value)} ${measure.unit}, ${COUNT.format(area[measure.other])} ${measure.otherUnit} ${verb}`;

export function installNeighborhoodLayers(map, geojson, {onSelect} = {}) {
  const beforeId = firstLineLayerId(map);
  map.addSource(SOURCE, {type: 'geojson', data: {type: 'FeatureCollection', features: []}, promoteId: 'id', attribution: NEIGHBOURHOOD_CREDIT[LANG === 'en' ? 'en' : 'th']});
  const outlineColor = () => ['case', ['==', ['get', 'quiet'], 1], cssVar('--border-default', '#C9D0CB'), cssVar('--border-emphasis', '#7D877F')];
  map.addLayer({
    id: LAYERS.fill, type: 'fill', source: SOURCE, maxzoom: FILL_MAX_ZOOM,
    filter: ['==', ['get', 'filled'], 1],
    paint: {'fill-color': ['get', 'fill'], 'fill-opacity': 1, 'fill-antialias': true},
  }, beforeId);
  map.addLayer({
    id: LAYERS.zero, type: 'line', source: SOURCE, maxzoom: FILL_MAX_ZOOM,
    filter: ['all', ['==', ['get', 'state'], 'measured_zero'], ['==', ['get', 'filled'], 1]],
    paint: {'line-color': cssVar('--data-zero-outline', '#7D877F'), 'line-width': 2},
  }, beforeId);
  map.addLayer({
    id: LAYERS.outline, type: 'line', source: SOURCE,
    paint: {'line-color': outlineColor(), 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1, 14, ['case', ['==', ['get', 'quiet'], 1], 1, 1.6], 17, ['case', ['==', ['get', 'quiet'], 1], 1, 2.2]], 'line-dasharray': [3, 2]},
  });
  map.addLayer({
    id: LAYERS.selected, type: 'line', source: SOURCE,
    filter: ['==', ['get', 'selected'], 1],
    paint: {'line-color': cssVar('--map-selected-stroke', '#176B82'), 'line-width': 3},
  });
  if (onSelect) {
    map.on('click', LAYERS.fill, e => { const f = e.features?.[0]; if (f) onSelect(f.properties.id); });
    map.on('mouseenter', LAYERS.fill, () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', LAYERS.fill, () => { map.getCanvas().style.cursor = ''; });
  }
  let current = {areas: [], classes: null, measure: MEASURES.brands, zeroCount: 0};

  /**
   * Focus + context: with no selection every defined area is filled (the
   * overview Aha). With a selected area or an area focus, only those areas keep
   * their data fill; the rest stay as quiet outlines so attention goes to the
   * focused part without recolouring any data value.
   */
  function update({rows = [], selectedId = '', visible = true, focusIds = [], measure = MEASURES.brands} = {}) {
    current = buildAreaModel(rows, geojson, {measure});
    const focus = new Set(selectedId ? [selectedId] : focusIds);
    const focusMode = focus.size > 0;
    for (const a of current.areas) { a.focused = !focusMode || focus.has(a.id); a.quiet = focusMode && !focus.has(a.id); a.inFocus = focusMode && focus.has(a.id); }
    const features = current.areas.map(a => ({
      type: 'Feature', id: a.id, geometry: a.feature.geometry,
      properties: {id: a.id, name: a.name, value: a.value, brands: a.brands, pos: a.pos, state: a.state, fill: a.fill, filled: a.focused ? 1 : 0, quiet: a.quiet ? 1 : 0, selected: a.id === selectedId || (focusIds.includes(a.id) && !selectedId) ? 1 : 0},
    }));
    map.getSource(SOURCE)?.setData({type: 'FeatureCollection', features});
    for (const id of Object.values(LAYERS)) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
    return current;
  }

  function retheme() {
    if (map.getLayer(LAYERS.outline)) map.setPaintProperty(LAYERS.outline, 'line-color', outlineColor());
    if (map.getLayer(LAYERS.selected)) map.setPaintProperty(LAYERS.selected, 'line-color', cssVar('--map-selected-stroke', '#176B82'));
    if (map.getLayer(LAYERS.zero)) map.setPaintProperty(LAYERS.zero, 'line-color', cssVar('--data-zero-outline', '#7D877F'));
  }

  function dispose() {
    for (const id of Object.values(LAYERS)) if (map.getLayer(id)) map.removeLayer(id);
    if (map.getSource(SOURCE)) map.removeSource(SOURCE);
  }

  return {update, retheme, dispose, model: () => current, layerIds: LAYERS};
}

/**
 * HTML labels for the defined neighborhoods: name + the measure's number (brands, or one brand's outlets).
 * Collision-managed against each other and the map chrome; hidden below z11.5. The chrome includes the bottom
 * controls, the map's credit among them, as the pins keep clear of them (release 0.7.3).
 * installAreaLabels is the general form (province frames reuse it with their
 * own class, zoom window and wording).
 */
export function installNeighborhoodLabels(map, container, options = {}) {
  return installAreaLabels(map, container, {className: 'neighborhood-label', hostId: 'neighborhood-labels', hostLabel: 'ย่านบนแผนที่', minZoom: 11.5, maxZoom: Infinity, quietMinZoom: QUIET_LABEL_MIN_ZOOM, focusMinZoom: FOCUS_LABEL_MIN_ZOOM, verb: 'กดเพื่อสำรวจย่าน', ...options});
}

/**
 * Hundreds of registry neighbourhoods can hold rows (Luxury Brands had ten), so the labels of the quiet ones wait for a
 * closer zoom: a neighbourhood is named from `minZoom`, a quiet one from `quietMinZoom`. The three of the first view can
 * lie 15 km apart, so the 3D frame that holds them all can open below z11.5 on a short window (z11.3 at 1536 × 784 on
 * montri-th.github.io, 2026-12-09): a focused neighbourhood is named from `focusMinZoom`, the zoom from which the
 * neighbourhoods carry the colours and the legend (js/provinces.js PROVINCE_FILL_MAX_ZOOM); the province labels leave
 * there while neighbourhoods are in focus, so the numbers on the map are the ones the legend explains.
 * `maxZoom` may be a function: read at every layout.
 */
export const QUIET_LABEL_MIN_ZOOM = 13.2;
export const FOCUS_LABEL_MIN_ZOOM = 9;

export function installAreaLabels(map, container, {onSelect, reservedBottom = () => 0, className = 'area-label', hostId = 'area-labels', hostLabel = 'พื้นที่บนแผนที่', minZoom = 0, maxZoom = Infinity, quietMinZoom = minZoom, focusMinZoom = minZoom, verb = 'กดเพื่อสำรวจ', detailZoomClass = true} = {}) {
  const host = document.createElement('div');
  host.id = hostId;
  host.className = 'area-labels';
  host.setAttribute('aria-label', hostLabel);
  container.append(host);
  let labels = [], frame = 0, boxes = [];
  const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const CHROME = '.map-toolbar, .map-legend, .map-status, .map-aha, .maplibregl-ctrl-top-right, .maplibregl-ctrl-bottom-right, .maplibregl-ctrl-bottom-left';
  const OFFSETS = [[0, 0], [0, -30], [0, 30], [-40, 0], [40, 0], [0, -60], [0, 60]];
  // DOM writes only when a value changes, so a pan restyles the labels that moved and nothing else.
  const show = (e, value) => { if (e.shown !== value) { e.button.hidden = !value; e.shown = value; } };

  /**
   * Geometry comes from the frame's shared read (frame-geometry.js) and each label's size is read once, in one batch,
   * when it first shows: hundreds of neighbourhoods can hold rows, and reading a size after moving the previous
   * label made the browser lay the page out once per label.
   */
  function layout(t) {
    const panel = container.closest('.map-panel');
    const g = frameChrome(panel, container, t);
    const width = g.width, height = g.height - g.once(reservedBottom);
    const chrome = g.boxes(CHROME, 4);
    const placed = [];
    const zoom = map.getZoom();
    if (detailZoomClass) panel.classList.toggle('is-detail-zoom', zoom >= FILL_MAX_ZOOM);
    const until = typeof maxZoom === 'function' ? maxZoom() : maxZoom;
    const inWindow = zoom >= minZoom && zoom < until, focusWindow = zoom >= Math.min(minZoom, focusMinZoom) && zoom < until;
    const candidates = [];
    for (const e of labels) {
      const p = map.project(e.center);
      if (e.visible && (e.inFocus ? focusWindow : inWindow) && (!e.quiet || zoom >= quietMinZoom) && p.x > 0 && p.x < width && p.y > 48 && p.y < height) candidates.push([e, p]);
      else show(e, false);
    }
    const unsized = candidates.filter(([e]) => !e.size);
    if (unsized.length) {
      for (const [e] of unsized) show(e, true);
      for (const [e] of unsized) e.size = [e.button.offsetWidth, e.button.offsetHeight];
    }
    for (const [e, p] of candidates) {
      const [w, h] = e.size;
      let position = null;
      // An area smaller on screen than its label is named above (or below) it, never on top of its own pins.
      let offsets = OFFSETS;
      if (e.bounds) {
        const ys = e.bounds.map(c => map.project(c).y), top = Math.min(...ys), bottom = Math.max(...ys);
        // Stacked above first (in a pitched view the pins spread down and around the area), then below.
        const above = k => [0, top - h / 2 - 8 - k * (h + 6) - p.y], below = k => [0, bottom + h / 2 + 8 + k * (h + 6) - p.y];
        if (bottom - top < h * 2.5) offsets = [above(0), above(1), above(2), below(0), below(1), ...OFFSETS];
      }
      for (const [dx, dy] of offsets) {
        const x = p.x + dx, y = p.y + dy;
        const box = {left: x - w / 2 - 4, right: x + w / 2 + 4, top: y - h / 2 - 3, bottom: y + h / 2 + 3};
        if (box.left < 4 || box.right > width - 4 || box.top < 48 || box.bottom > height || placed.some(b => overlaps(box, b)) || chrome.some(b => overlaps(box, b))) continue;
        position = {x, y, box};
        break;
      }
      show(e, Boolean(position));
      if (!position) continue;
      if (e.x !== position.x) { e.button.style.left = `${position.x}px`; e.x = position.x; }
      if (e.y !== position.y) { e.button.style.top = `${position.y}px`; e.y = position.y; }
      placed.push(position.box);
    }
    boxes = placed;
  }
  const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(layout); };
  // Sizes read before the web fonts arrived are read again.
  const refit = () => { for (const e of labels) e.size = null; schedule(); };
  document.fonts?.addEventListener?.('loadingdone', refit);

  function update(areas, {selectedId = '', visible = true, LngLatBounds, measure = MEASURES.brands} = {}) {
    host.replaceChildren();
    labels = [];
    host.dataset.measure = measure.id;
    for (const a of labelItems(areas, {selectedId})) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `${className} is-${a.state}${a.id === selectedId ? ' is-selected' : ''}${a.quiet ? ' is-quiet' : ''}`;
      button.innerHTML = `<span class="label-name"></span><span class="label-count data-number" aria-hidden="true"></span>`;
      button.querySelector('.label-name').textContent = a.name;
      button.querySelector('.label-count').textContent = COUNT.format(a.value);
      button.setAttribute('aria-label', labelWords(a, measure, verb));
      button.title = `${a.name} · ${COUNT.format(a.value)} ${measure.unit} · ${COUNT.format(a[measure.other])} ${measure.otherUnit}`;
      button.setAttribute('aria-pressed', String(a.id === selectedId));
      if (a.state === 'measured_zero') { button.classList.add('is-zero'); }
      button.onclick = () => onSelect?.(a.id);
      const box = a.feature ? featureBounds(a.feature, LngLatBounds) : null;
      const center = box ? box.getCenter().toArray() : [a.longitude, a.latitude];
      const bounds = box ? [[box.getWest(), box.getSouth()], [box.getEast(), box.getSouth()], [box.getEast(), box.getNorth()], [box.getWest(), box.getNorth()]] : null;
      host.append(button);
      labels.push({button, center, bounds, visible, quiet: Boolean(a.quiet) && a.id !== selectedId, inFocus: Boolean(a.inFocus) || a.id === selectedId});
    }
    schedule();
  }
  map.on('move', schedule);
  map.on('resize', schedule);
  return {
    update, layout: schedule,
    /** The boxes of the labels shown in the last frame, in map-container pixels (the pins keep clear of them). */
    boxes: () => boxes,
    dispose() { cancelAnimationFrame(frame); map.off('move', schedule); map.off('resize', schedule); document.fonts?.removeEventListener?.('loadingdone', refit); host.remove(); },
  };
}
