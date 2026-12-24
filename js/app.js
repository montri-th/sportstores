/**
 * CityMETER · Sport Stores — application orchestration (the code of CityMETER · Optical Shops 0.1.9, itself built from
 * CityMETER · Luxury Brands 0.8.4; what belongs to this dataset is in js/dataset.js).
 *
 * Every listing of the research register is in the default view with its status (at the owner's request); duplicates and
 * parts of a listed place are shown and stay out of every total (model.js isAdditive). What an area total counts —
 * brands, or one brand's outlets when the filters leave one brand — is state.measure (model.js MEASURES).
 *
 * One committed selection drives everything. Three row scopes exist and are
 * named consistently throughout:
 *   scopeRows — rows after search/cohort/segment/province/channel/venue filters,
 *               BEFORE any neighborhood selection or area focus. This is the
 *               comparison base for the Aha, the choropleth and the charts.
 *   baseRows  — scopeRows narrowed by the selected neighborhood (if any).
 *   rows      — baseRows narrowed by the area focus (if any).
 *               Pins, counters, the table and the panel counts use `rows`.
 *
 * Area focus has three modes (state.focusAreaIds / state.autoFocus):
 *   auto     — default: the top-three neighborhoods of the current scope are
 *              the focus, so the first screen already shows detail only there
 *              (the first Aha in 3D); URL stays clean. Not when the filters leave
 *              one brand: the finding is then where all its outlets are.
 *   explicit — ?areas=a,b,c chosen by the user.
 *   none     — ?areas=all: every area filled, nothing quiet.
 *
 * Focus + quiet on the map: data fills, category pins, logos, host buildings
 * and rounded focus massing only for the focused part; everything else stays
 * visible but quiet (outline-only areas, grey dots, pale city massing).
 *
 * Camera: 3D by default (camera.js presets city/model/eye) with a 2D plan
 * toggle; the basemap is generated (map-style.js) on OpenFreeMap tiles.
 * Panel modes: overview | neighborhood | venue | store (with a back stack).
 * URL state (own names, inside): filters (neighborhood among them), areas, view, store, place, view3d, cam —
 * written in the shared grammar d · at · e · f.* · focus · view · v3d · cam by citymeter-shell (js/shell/url.js):
 * the ย่าน (this dataset's own core, not a production Locale) stays `f.neighborhood`, a filter that opens a level;
 * one browser history entry per level (the back button goes up a level), restored on load.
 * Resilience: core data first; the map (MapLibre, CDN) and optional datasets
 * are independent and retryable; charts are vendor-free.
 *
 * ย่าน here are neighbourhoods of the CityMETER central neighbourhood registry (the outlines CityMETER · Commercial
 * District publishes), not this dataset's own cores; membership is precomputed per row (`areaId`, scripts/build-data.py).
 */
import './lang.js';
import {DATASET, THEME_KEY} from './dataset.js';
import {trendAt, contextFile, contextDoc, validTrend, trendBlocks, trendSource} from './trend-view.js';
import {LANG} from './shell/i18n.js';
import {SEGMENTS, CHANNELS, DEFAULT_COHORT, MEASURES, PROVINCES, cohortOptions, provinceByName, provinceByCode, provinceNameFrom, filterRows, summarize, measureOf, hasPoint, isAdditive, isUnverified} from './model.js';
import {chanceTop, summarizeAreaInsight, summarizeOutletInsight, filterAreaRows} from './area-insight.js';
import {renderInsightChart} from './charts.js';
import {loadMapLibrary} from './vendors.js';
import {installStorePins} from './pins.js';
import {installVenueBuildings, HOST_LAYERS} from './buildings.js';
import {installVenueXray} from './venue-xray.js';
import {installVenueCampus} from './shell/venue-campus.js';
import {assignNeighborhood} from './neighborhoods.js';
import {configureBrandLogos, brandLogoMarkup} from './brand-logos.js';
import {configureVenueLogos} from './venue-logos.js';
import {rampLegendHTML} from './scales.js';
import {registerDataNames} from './lang.js';
import {installNeighborhoodLayers, installNeighborhoodLabels, installAreaLabels, buildAreaModel, featureBounds} from './map-layers.js';
import {installProvinceLayers, buildProvinceModel, provinceBounds, PROVINCE_FILL_MAX_ZOOM, PROVINCE_LABEL_MAX_ZOOM} from './provinces.js';
import {buildOverviewInsights, buildNeighborhoodProfile, buildStoreDetail, buildVenueProfile, describeStatus, rankVenues, withParts, UNVERIFIED_LABEL} from './profile-model.js';
import {renderOverview, renderNeighborhood, renderVenue, renderStore, renderFilterChips, headline, outletWords, statusNotes, statusPill, sourceLink, esc, num} from './panel.js';
import {buildMapStyle, basemapPalette, TILEJSON_URL, MASSING_BEFORE} from './map-style.js';
import {installMassing, outerRings} from './massing.js';
import {presetFor, applyPreset, fitPitched, framePoint} from './camera.js';
import {buildBreadcrumb, renderBreadcrumb, breadcrumbText} from './breadcrumb.js';
import {createCodec, createNavigator} from './shell/url.js';
import {mapBudget, budgetPixelRatio, reloadOnContextLoss} from './shell/maplibre-guard.js';
import {pageTitle} from './shell/title.js';

const $ = id => document.getElementById(id);
const FIELDS = ['search', 'cohort', 'segment', 'province', 'channel', 'venue', 'neighborhood'];
const BANGKOK = {center: [100.548, 13.738], zoom: 12.6};
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobilePortrait = () => matchMedia('(max-width: 760px) and (orientation: portrait)').matches;
const SEGMENT_LIST = Object.entries(SEGMENTS).map(([id, name]) => ({id, name}));

const state = {
  // The area's context series (js/trend-view.js): documents by file, the files that failed, the chosen range.
  trend: {docs: new Map(), failed: new Set(), loading: new Set(), chip: ''},
  data: null, neighborhoods: null, buildingData: null, provinces: null,
  scopeRows: [], baseRows: [], rows: [], tableRows: [], measure: MEASURES.brands, brand: '',
  view: 'centers', page: 0,
  focusAreaIds: [], autoFocus: true, focusIds: [], selectedId: '',
  panel: {mode: 'overview', id: '', venue: ''}, history: [],
  map: null, loaded: false, mapTheme: '', popup: null, initialCameraDone: false, firstFrame: null, tileTemplate: '',
  view3d: true, twoPoint: true, showNeighborhoods: true,
  pins: null, buildings: null, massing: null, xray: null, areaLayers: null, labels: null, areaModel: null,
  provinceLayers: null, provinceLabels: null, provinceModel: null,
};

/* ---------- helpers ---------- */
const values = () => Object.fromEntries(FIELDS.map(k => [k, $(k).value]));
const areaKey = f => (f ? f.id || f.properties.id : '');
const selectedNeighborhood = () => state.neighborhoods.features.find(f => areaKey(f) === $('neighborhood').value) || null;
const areaById = id => state.neighborhoods.features.find(f => areaKey(f) === id) || null;
const rowById = id => state.data.rows.find(r => r.id === id) || null;
const bottomSpace = () => $('insights').getBoundingClientRect().height + 12;
const activeFilterCount = f => FIELDS.filter(k => f[k] && !(k === 'cohort' && f[k] === DEFAULT_COHORT)).length;
const overviewPanel = () => ({mode: 'overview', id: '', venue: ''});
/** On a phone the bottom sheet covers the lower map, so targets are lifted into the visible strip. */
const sheetOffset = () => (mobilePortrait() ? [0, -Math.round(window.innerHeight * 0.2)] : [0, 0]);
const announce = text => { $('announcement').textContent = text; };
const theme = () => document.documentElement.dataset.theme;
const focusMode = () => (state.focusAreaIds.length ? 'explicit' : state.focusIds.length ? 'auto' : 'none');
// The two-point venue view needs the full screen: while the mobile sheet covers the map it waits (model preset), and the sheet's close re-frames.
const sheetOpen = () => mobilePortrait() && $('panel').classList.contains('is-open');
const cameraPreset = () => presetFor({view3d: state.view3d, mode: state.panel.mode === 'overview' ? 'overview' : 'detail', twoPoint: state.twoPoint && venueLevel() && !sheetOpen()});
const animate = () => !reduced();

/* ---------- address (citymeter-shell, js/shell/url.js) ---------- */
// The page keeps its own parameter names inside (saveURL / restoreFromURL); the shell writes them in the shared
// grammar d · at · e · f.* · focus · view · v3d · cam, and opening a ย่าน, a store or a venue adds one browser history
// entry, so the back button goes up a level. A ย่าน here is this dataset's own analytical core
// (data/neighborhoods.geojson), not a production Locale, so it never goes in `at`: it stays the filter
// `f.neighborhood=<core id>`, a filter that opens a level (citymeter-shell levelFilters); a province is `at=BKK`. Old
// links (?province=, ?neighborhood=, ?store=, ?place=, ?areas=, ?view3d= …) still open and are rewritten.
// `d=sportStores` is this repository's proposal, not a production dataset yet (the registry row research.TH.sport
// has no product_dataset_id); the `e` kinds are provisional until the dataset registry declares them: `store` (the
// master's outlet id) and `venue` (the CityMETER retail venue id, else the CityMETER Shopping Center id;
// data/shops.json centers[].id).
const nav = createNavigator(createCodec({
  dataset: DATASET.key, levels: ['P'], place: {province: 'province'},
  items: {store: 'store', place: 'venue'}, filters: FIELDS, levelFilters: ['neighborhood'],
  rename: {areas: 'focus', view: 'view', view3d: 'v3d', cam: 'cam'},
}), {onPop: restoreFromHistory});

function saveURL() {
  const f = values(), p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) {
    if (!v || v === ({cohort: DEFAULT_COHORT}[k] || '')) continue;
    p.set(k, k === 'province' ? (provinceByName(v)?.code || v) : v);
  }
  if (state.focusAreaIds.length) p.set('areas', state.focusAreaIds.join(','));
  else if (!state.autoFocus) p.set('areas', 'all');
  if (state.view !== 'centers') p.set('view', state.view);
  if (state.panel.mode === 'store' && state.panel.id) p.set('store', state.panel.id);
  if (state.panel.mode === 'venue' && state.panel.id) p.set('place', state.panel.id);
  if (!state.view3d) p.set('view3d', '0');
  if (!state.twoPoint) p.set('cam', 'model');
  nav.commit(p);
}

/* ---------- theme ---------- */
function applyTheme() {
  const value = $('theme').value;
  const next = value === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : value;
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem(THEME_KEY, value); } catch {}
  if (state.map && next !== state.mapTheme) {
    state.loaded = false;
    state.xray?.dispose(); state.xray = null;
    state.buildings?.dispose(); state.buildings = null;
    state.massing?.dispose(); state.massing = null;
    state.areaLayers = null; state.provinceLayers = null;
    state.mapTheme = next;
    state.map.setStyle(buildMapStyle(next), {diff: false});
  }
  if (state.data) drawChart();
}

/* ---------- selection ---------- */
function update({fit = false} = {}) {
  const f = values(), feature = selectedNeighborhood();
  state.scopeRows = filterRows(state.data.rows, {...f, neighborhoodIds: null});
  state.measure = measureOf(state.scopeRows);
  state.brand = new Set(state.scopeRows.map(r => r.brand)).size === 1 ? state.scopeRows[0].brand : '';
  state.baseRows = feature ? state.scopeRows.filter(r => assignNeighborhood(r, state.neighborhoods) === feature) : state.scopeRows;
  const top = summarizeAreaInsight(state.baseRows, state.neighborhoods);
  state.focusIds = state.focusAreaIds.length ? state.focusAreaIds : (state.autoFocus && !feature && !oneBrand() ? top.areaIds : []);
  state.rows = state.focusIds.length ? filterAreaRows(state.baseRows, state.neighborhoods, new Set(state.focusIds)) : state.baseRows;
  state.tableRows = withParts(state.rows);
  state.page = 0;
  state.areaModel = buildAreaModel(state.scopeRows, state.neighborhoods, {measure: state.measure});
  // The panel's province list and the legend read the model of the filters just chosen, not of the last map update.
  state.provinceModel = provinceModelNow();
  const s = summarize(state.rows, state.data.centers);

  // Keep the panel honest: drop a store/venue that left the filtered scope.
  const fallback = () => (feature ? {mode: 'neighborhood', id: areaKey(feature), venue: ''} : overviewPanel());
  if (state.panel.mode === 'store' && !state.scopeRows.some(r => r.id === state.panel.id)) { state.panel = fallback(); state.history = []; }
  if (state.panel.mode === 'venue' && !state.scopeRows.some(r => (state.panel.id && r.mallId === state.panel.id) || (!state.panel.id && r.venue === state.panel.venue))) { state.panel = fallback(); state.history = []; }
  if (state.panel.mode === 'neighborhood' && !feature) state.panel = overviewPanel();
  if (feature && state.panel.mode === 'overview') state.panel = {mode: 'neighborhood', id: areaKey(feature), venue: ''};
  if (state.panel.mode !== 'store') { state.selectedId = ''; state.pins?.select(''); state.popup?.remove(); state.popup = null; }
  else state.selectedId = state.panel.id;

  $('result-count').textContent = num(s.records);
  $('filter-count').textContent = activeFilterCount(f) ? String(activeFilterCount(f)) : '';
  $('filter-chips').innerHTML = renderFilterChips(f, {cohort: Object.fromEntries(cohortOptions(state.data.rows).map(o => [o.value, o.label])), channel: CHANNELS, province: Object.fromEntries(PROVINCES.map(p => [p.en, p.th])), neighborhood: Object.fromEntries(state.neighborhoods.features.map(a => [areaKey(a), a.properties.name]))});
  renderPanel(s);
  renderLegend();
  updatePins();
  if (state.loaded) {
    updateSpatialLayers();
    if (fit) fitMap();
    // Leaving or entering venue level without a fit (e.g. back from a venue): ease to the level's preset.
    else if (state.lastPreset && cameraPreset() !== state.lastPreset) {
      const f = selectedNeighborhood();
      if (f && state.panel.mode === 'neighborhood') fitArea(f); else applyPreset(state.map, cameraPreset(), {animate: animate()});
    }
    state.lastPreset = cameraPreset();
  }
  drawChart();
  renderTable();
  saveURL();
  announce(`พบ ${num(s.records)} รายการ ${num(s.brands)} แบรนด์`);
}

/** Focused rows get full detail; the rest of the scope becomes quiet context dots. */
/** Rows that belong to the venue being looked at (same membership rule as buildVenueProfile). */
function venueRows(rows, venue = currentVenue()) {
  if (!venue) return rows;
  return rows.filter(r => (venue.id ? r.mallId === venue.id : r.venue === venue.label));
}
/**
 * Rows that get full detail on the map. At venue level (owner decision 2026-10-22)
 * only the venue's own rows do: its host building is the only blue one, other
 * venues' buildings fall back to quiet massing and their pins to context dots.
 * The venue is read from the whole scope: most venues lie outside the three
 * neighbourhoods in focus, and an open venue is the focus itself.
 */
const detailRows = () => (venueLevel() ? venueRows(state.scopeRows) : state.rows);

function updatePins() {
  if (!state.pins) return;
  const focused = [...detailRows()];
  const selected = state.selectedId ? rowById(state.selectedId) : null;
  if (selected && !focused.some(r => r.id === selected.id)) focused.push(selected);
  const focusIds = new Set(focused.map(r => r.id));
  state.pins.update(focused, {contextRows: state.scopeRows.filter(r => !focusIds.has(r.id))});
  if (state.selectedId) state.pins.select(state.selectedId);
}

/* ---------- breadcrumb ---------- */
/**
 * The venue level (ศูนย์การค้า / สถานที่) of the open venue or store: id is the
 * CityMETER Shopping Center id when the venue is a matched center, else '' with
 * the plain venue label. `point` is the venue's representative point (center
 * coordinates, else the first member row with a point) — the ย่าน crumb is decided
 * by point-in-polygon on it, never by name.
 */
function currentVenue() {
  const {mode, id, venue} = state.panel;
  if (mode === 'venue') {
    const c = state.data.centers.find(x => x.id === id) || null;
    const member = state.scopeRows.find(r => (id && r.mallId === id) || (!id && r.venue === venue)) || null;
    const label = c?.name || venue || member?.venue || '';
    if (!label) return null;
    const point = Number.isFinite(c?.latitude) && Number.isFinite(c?.longitude) ? c : (member && hasPoint(member) ? member : null);
    return {id: id || '', label, province: member?.province || '', point};
  }
  if (mode === 'store') {
    const r = rowById(id);
    if (!r) return null;
    const c = r.mallId ? state.data.centers.find(x => x.id === r.mallId) || null : null;
    const label = c?.name || r.venue || '';
    if (!label) return null;
    const point = Number.isFinite(c?.latitude) && Number.isFinite(c?.longitude) ? c : (hasPoint(r) ? r : null);
    return {id: r.mallId || '', label, province: r.province || '', point};
  }
  return null;
}
/** True when the camera is looking at one venue (venue mode, or a store inside a venue). */
const venueLevel = () => state.panel.mode === 'venue' || (state.panel.mode === 'store' && Boolean(currentVenue()));

function renderCrumbs() {
  const venue = currentVenue();
  const area = selectedNeighborhood() || (venue?.point ? assignNeighborhood(venue.point, state.neighborhoods) : null);
  const crumbs = buildBreadcrumb({area, provinceName: $('province').value, venue});
  $('crumbs').innerHTML = renderBreadcrumb(crumbs);
  // Tab title: what the view shows, then the product, ≤ 60 characters (LDS FAVICON-01, js/shell/title.js).
  const r = state.panel.mode === 'store' ? rowById(state.panel.id) : null;
  document.title = pageTitle(r ? r.name || [r.brand, r.venue].filter(Boolean).join(' ')
    : state.panel.mode === 'venue' && venue ? venue.label : `${DATASET.nounTh} ${crumbs[crumbs.length - 1].label}`);
  return crumbs;
}

/* ---------- the area's context over time (js/trend-view.js) ---------- */
/** TH, or the code of the province the reader chose. */
const trendPlace = () => trendAt(provinceByName($('province').value)?.code || '');
function ensureTrend(at) {
  const file = contextFile(at);
  if (state.trend.docs.has(file) || state.trend.failed.has(file) || state.trend.loading.has(file)) return;
  state.trend.loading.add(file);
  fetchJSON(file).then(json => {
    const doc = contextDoc(json);
    if (!validTrend(doc)) throw new Error(`Invalid trend file ${file}`);
    state.trend.docs.set(file, doc);
  }).catch(error => {
    state.trend.failed.add(file);
    partial('trend');
    console.warn('Area context unavailable', error);
  }).finally(() => {
    state.trend.loading.delete(file);
    if (state.panel.mode === 'overview') renderPanel();
  });
}
function trendCtx() {
  const at = trendPlace(), doc = state.trend.docs.get(contextFile(at));
  if (!doc) { ensureTrend(at); return {html: '', source: ''}; }
  const nameOf = a => (a === 'TH' ? (LANG === 'en' ? 'Thailand' : 'ทั้งประเทศ') : (LANG === 'en' ? provinceByCode(a)?.en : provinceByCode(a)?.th) || a);
  return {html: trendBlocks(doc, at, {chip: state.trend.chip, nameOf, lang: LANG}), source: trendSource(doc, LANG)};
}

/* ---------- panel ---------- */
function renderPanel(summary = summarize(state.rows, state.data.centers)) {
  const view = $('panel-view');
  const mode = state.panel.mode;
  renderCrumbs();
  syncEyeToggle();
  let html = '';
  if (mode === 'neighborhood') html = renderNeighborhood(buildNeighborhoodProfile(state.scopeRows, areaById(state.panel.id), state.neighborhoods, state.data.centers, SEGMENT_LIST));
  else if (mode === 'venue') html = renderVenue(buildVenueProfile(state.scopeRows, {mallId: state.panel.id, venue: state.panel.venue, centers: state.data.centers, geojson: state.neighborhoods}));
  else if (mode === 'store') html = renderStore(buildStoreDetail(rowById(state.panel.id), {rows: state.scopeRows, all: state.data.rows, geojson: state.neighborhoods, centers: state.data.centers}));
  if (!html) {
    const insight = summarizeAreaInsight(focusMode() === 'explicit' ? state.rows : state.baseRows, state.neighborhoods);
    const overview = buildOverviewInsights(state.baseRows, state.neighborhoods, SEGMENT_LIST);
    const outlets = oneBrand() ? summarizeOutletInsight(state.baseRows, state.neighborhoods) : null;
    const frames = $('province').value ? [] : state.provinceModel?.provinces || [];
    html = renderOverview({trend: trendCtx(), insight, outlets, brand: state.brand, overview, summary, register: summarize(state.baseRows, state.data.centers), measure: state.measure, cohort: $('cohort').value,
      focusMode: focusMode(), areaModel: state.areaModel, asOf: state.data.meta?.asOf || '', readOn: state.data.meta?.readOn || '', venues: overview.areaCount ? [] : rankVenues(state.rows, state.data.centers),
      provinces: frames.filter(p => p.value > 0).sort((a, b) => b.value - a.value || b.pos - a.pos), zeroProvinces: frames.filter(p => p.value === 0).sort((a, b) => a.name.localeCompare(b.name, 'th'))});
    renderMapAha(insight, outlets);
  } else {
    $('map-aha').hidden = true;
  }
  view.innerHTML = html;
  view.dataset.mode = mode;
  const key = `${mode}:${state.panel.id}:${state.panel.venue}:${$('province').value}`;
  if (key !== renderPanel.lastKey) $('panel').scrollTop = 0;
  renderPanel.lastKey = key;
}

function renderMapAha(insight, outlets = null) {
  const el = $('map-aha');
  if (!insight.areas.length && !outlets) { el.hidden = true; return; }
  const mode = focusMode();
  el.hidden = $('panel').classList.contains('is-open');
  const crumb = `<p class="map-aha-crumb">${esc(breadcrumbText(buildBreadcrumb({area: null, provinceName: $('province').value})))}</p>`;
  // One brand left: the card says where its outlets are, never “100% of brands” (js/area-insight.js).
  const w = outlets ? outletWords(outlets) : null, mark = brandLogoMarkup(state.brand, {className: 'aha-logo', decorative: false});
  const finding = w ? `<h2>${w.lead ? `${num(w.lead)}${w.of ? ` จาก ${num(w.of)}` : ''} ` : ''}${headline(w)}</h2><p>${outlets.areas.length ? outlets.areas.map(a => `<span>${esc(a.name)}</span> <span class="data-number">${num(a.pos)}</span>`).join(' · ') : esc(w.under || state.brand)}</p>`
    : `<h2>${num(Math.round(insight.share))}% ของแบรนด์อยู่ใน ${num(insight.areas.length)} ย่าน</h2><p>${insight.areas.map(a => esc(a.name)).join(' · ')}</p>`;
  el.innerHTML = mode === 'explicit' && insight.areas.length
    ? `<div>${crumb}<h2>กำลังสำรวจ ${num(insight.areas.length)} ย่าน</h2><p>${w ? '' : `${num(insight.brands)} แบรนด์ · `}${num(insight.pos)} ${state.measure.rows}</p></div><button type="button" class="btn" data-action="clear-focus">ดูทุกย่าน</button>`
    : `<div${w && mark ? ' class="has-logo"' : ''}>${w ? mark : ''}<div>${crumb}${finding}</div></div>${!insight.areas.length || (w && chanceTop(insight, state.areaModel?.areas)) ? '' : mode === 'auto'
      ? '<button type="button" class="btn" data-action="clear-focus">ดูทุกย่าน</button>'
      : '<button type="button" class="btn primary" data-action="explore-top">โฟกัส</button>'}`;
}

function pushHistory() { state.history.push({...state.panel}); if (state.history.length > 20) state.history.shift(); }

function goBack() {
  // Every addressed level is a browser history entry (citymeter-shell): go up the way the browser's button does. A
  // venue without a host id has no address of its own, so its step back stays in the panel's own history.
  if (!(state.panel.mode === 'venue' && !state.panel.id) && nav.canGoBack()) { nav.back(); return; }
  const previous = state.history.pop();
  const leavingArea = state.panel.mode === 'neighborhood';
  if (!previous || previous.mode === 'overview') {
    $('neighborhood').value = '';
    state.panel = overviewPanel();
    update({fit: leavingArea});
    return;
  }
  if (previous.mode === 'neighborhood') $('neighborhood').value = previous.id;
  else if (leavingArea) $('neighborhood').value = '';
  state.panel = previous;
  update();
}

function selectNeighborhood(id, {fromMap = false} = {}) {
  const feature = areaById(id);
  if (!feature) return;
  if (state.panel.mode !== 'neighborhood' || state.panel.id !== id) pushHistory();
  $('neighborhood').value = id;
  state.focusAreaIds = [];
  state.panel = {mode: 'neighborhood', id, venue: ''};
  update();
  if (!fromMap) openMobilePanel();
  if (state.loaded) fitArea(feature);
}

function selectStore(id, {fly = true, showPopup = false, fromPin = false} = {}) {
  const r = rowById(id);
  if (!r) return;
  if (state.panel.mode !== 'store') pushHistory();
  state.panel = {mode: 'store', id, venue: ''};
  state.selectedId = id;
  state.pins?.select(id);
  renderPanel();
  saveURL();
  if (state.loaded) { updatePins(); updateSpatialLayers(); }
  if (hasPoint(r) && state.loaded) {
    // A pin click keeps the camera unless the level's preset changed (e.g. model → eye when the store is inside a venue): then re-frame on the store.
    if (fly || cameraPreset() !== state.lastPreset) framePoint(state.map, [r.longitude, r.latitude], {preset: cameraPreset(), zoom: 16, offset: sheetOffset(), animate: animate()});
    state.lastPreset = cameraPreset();
    state.popup?.remove(); state.popup = null;
    if (showPopup && !mobilePortrait()) {
      const wrap = document.createElement('div'), h = document.createElement('h3'), p = document.createElement('p');
      wrap.innerHTML = brandLogoMarkup(r.brand, {className: 'popup-logo'});
      h.textContent = r.brand;
      p.textContent = r.name || r.venue;
      const status = describeStatus(r), s = document.createElement('p');
      s.className = 'small';
      s.textContent = [status.label, isUnverified(r) ? UNVERIFIED_LABEL : ''].filter(Boolean).join(' · ');
      wrap.append(h, p, s);
      state.popup = new maplibregl.Popup({maxWidth: '280px', offset: 14, closeButton: true}).setLngLat([r.longitude, r.latitude]).setDOMContent(wrap).addTo(state.map);
    }
  }
  if (!fromPin || mobilePortrait()) openMobilePanel();
  announce(`เลือก ${r.brand} ${r.name || r.venue}`);
}

function selectVenue(mallId, venue) {
  pushHistory();
  state.panel = {mode: 'venue', id: mallId || '', venue: venue || ''};
  state.selectedId = '';
  state.pins?.select('');
  renderPanel();
  saveURL();
  if (state.loaded) { updatePins(); updateSpatialLayers(); }
  const profile = buildVenueProfile(state.scopeRows, {mallId, venue, centers: state.data.centers, geojson: state.neighborhoods});
  if (state.loaded) { frameVenue(profile); state.lastPreset = cameraPreset(); }
  openMobilePanel();
}

/**
 * Frame the venue: its host building(s) when the data layer has them — every
 * footprint vertex AND every roof vertex (vertex + display height) inside the
 * padded viewport, so the whole solid is in the frame; a very tall tower may
 * push the camera out by at most one zoom level beyond the footprint fit so the
 * pins stay readable (the x-ray keeps the mass visible either way). Else the
 * venue point.
 */
function frameVenue(profile, {animate: anim = animate(), instant = false} = {}) {
  const map = state.map, preset = cameraPreset();
  const targets = venueTargets(state.buildings?.displayedFeatures() || []);
  const id = `${state.panel.id}|${state.panel.venue}`;
  state.framed = {id, targets: targets.length, moved: false, refits: state.framed?.id === id ? state.framed.refits : 0};
  if (targets.length && preset !== 'plan' && !mobilePortrait()) {
    const ground = targets.flatMap(t => t.ring.map(([lng, lat]) => [lng, lat, 0]));
    const roof = targets.flatMap(t => t.ring.map(([lng, lat]) => [lng, lat, t.height]));
    const bounds = ground.reduce((b, p) => b.extend([p[0], p[1]]), new maplibregl.LngLatBounds([ground[0][0], ground[0][1]], [ground[0][0], ground[0][1]]));
    const h = map.getContainer().clientHeight;
    const padding = {top: Math.round(h * (preset === 'eye' ? 0.12 : 0.1)), bottom: 48, left: 48, right: 48};
    const foot = fitPitched(map, bounds, {preset, points: ground, padding, maxZoom: 17.6, minZoom: 14.5, apply: false});
    const minZoom = Math.max(14.5, (foot?.zoom ?? 17.6) - 1);
    fitPitched(map, bounds, {preset, points: [...ground, ...roof], padding, maxZoom: 17.6, minZoom, animate: anim && !instant});
    return;
  }
  if (profile && Number.isFinite(profile.latitude)) framePoint(map, [profile.longitude, profile.latitude], {preset, zoom: 16, offset: sheetOffset(), animate: anim && !instant});
}

/** Focus the top three areas of the current scope (auto mode; URL stays clean). */
function exploreTop() {
  state.autoFocus = true;
  // With one brand nothing is in focus by itself, so the press names the areas (?focus=a,b,c).
  state.focusAreaIds = oneBrand() ? summarizeAreaInsight(state.baseRows, state.neighborhoods).areaIds : [];
  update({fit: true});
  closeMobilePanel();
}
/** Show every area with detail (no quiet context) — ?areas=all. */
function clearFocus() { state.autoFocus = false; state.focusAreaIds = []; update({fit: true}); }

/** Drill down into a province frame: the จังหวัด filter, overview panel, camera on the province's rows. */
function selectProvince(code) {
  const name = provinceNameFrom(code);
  if (!name || ![...$('province').options].some(o => o.value === name)) return;
  $('province').value = name;
  $('neighborhood').value = '';
  state.focusAreaIds = [];
  state.panel = overviewPanel();
  state.history = [];
  update({fit: true});
  announce(`จังหวัด${provinceByName(name)?.th || name}`);
}

function resetToOverview({fit = true} = {}) {
  state.focusAreaIds = [];
  state.panel = overviewPanel();
  state.history = [];
  update({fit});
}

function clearFilter(key) {
  if (key === 'all') { $('filters').reset(); $('cohort').value = DEFAULT_COHORT; resetToOverview(); return; }
  if (key === 'neighborhood') { $('neighborhood').value = ''; resetToOverview(); return; }
  $(key).value = key === 'cohort' ? DEFAULT_COHORT : '';
  update({fit: key !== 'search'});
}

function onPanelAction(event) {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const {action, id, value} = target.dataset;
  switch (action) {
    case 'select-area': selectNeighborhood(id); break;
    case 'select-store': selectStore(id); break;
    case 'select-venue': selectVenue(id, value); break;
    case 'filter-cohort': $('cohort').value = value; resetToOverview(); break;
    case 'search-brand': $('search').value = value; $('neighborhood').value = ''; resetToOverview(); $('search').focus({preventScroll: true}); break;
    case 'back': goBack(); break;
    case 'explore-top': exploreTop(); break;
    case 'clear-focus': clearFocus(); break;
    case 'open-charts': openInsights(true); closeMobilePanel(); break;
    case 'open-table': $('results').hidden = false; closeMobilePanel(); $('toggle-table').focus({preventScroll: true}); break;
    case 'clear-filter': clearFilter(id); break;
    case 'crumb-country': $('province').value = ''; $('neighborhood').value = ''; resetToOverview(); break;
    case 'crumb-province': { const name = provinceNameFrom(id); if ([...$('province').options].some(o => o.value === name)) $('province').value = name; $('neighborhood').value = ''; resetToOverview(); break; }
    case 'select-province': selectProvince(id); break;
    case 'crumb-zone': selectNeighborhood(id); break;
    case 'crumb-site': selectVenue(id, value); break;
    case 'crumb-expand': { const ol = target.closest('.crumbs'); ol.classList.add('is-expanded'); target.setAttribute('aria-expanded', 'true'); ol.querySelector('.crumb:not(.crumb-more)')?.focus({preventScroll: true}); break; }
    case 'toggle-3d': toggle3d(); break;
    default: break;
  }
}

/* ---------- legend ---------- */
/** Country/region zooms read the province frames; from PROVINCE_FILL_MAX_ZOOM the neighborhoods carry the scale. */
const provinceZoom = () => Boolean(state.provinceModel) && (state.map?.getZoom?.() ?? 12) < PROVINCE_FILL_MAX_ZOOM;
const oneBrand = () => state.measure.id === 'outlets';
function renderLegend() {
  const atProvince = provinceZoom();
  const model = atProvince ? state.provinceModel : state.areaModel;
  const steps = $('legend-steps');
  // The title says what the colours count: brands, or outlets while the filters leave one brand.
  const counted = state.measure.unit;
  $('legend-title').textContent = `${atProvince ? 'จังหวัด' : 'ย่าน'} · จำนวน${counted}`;
  const unit = atProvince ? 'จังหวัด' : 'ย่าน';
  if (!model || !model.classes?.levels?.length) { steps.innerHTML = `<span class="hint">ไม่มี${unit}ที่มี${counted}ในตัวกรองนี้</span>`; }
  else {
    steps.innerHTML = rampLegendHTML(model.classes, {zero: model.zeroCount > 0, zeroTitle: `${unit}ในชุดนี้ที่ไม่พบ${counted}ในตัวกรองนี้`});
    $('legend-areas').title = `${oneBrand() ? 'สาขา' : 'แบรนด์ไม่ซ้ำ'}ต่อ${unit} · ${model.classes.steps} ระดับสีตามลำดับค่า ${num(model.classes.min)}–${num(model.classes.max)} · นอกขอบเขต${unit}ไม่ระบายสี · สีเดียวกันทั้งสองธีม`;
  }
  document.querySelector('.map-panel').classList.toggle('is-3d', state.view3d);
  document.querySelector('.map-panel').classList.toggle('is-province-zoom', atProvince);
}

/* ---------- charts ---------- */
let chartDispose = null;
function drawChart() {
  if (!state.data) return;
  chartDispose?.(); chartDispose = null;
  for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-selected', String(b.dataset.view === state.view));
  $('chart').setAttribute('aria-labelledby', 'tab-' + state.view);
  const narrowed = selectedNeighborhood() || state.focusIds.length;
  $('chart-scope').textContent = `${num(state.scopeRows.filter(isAdditive).length)} ${state.measure.rows}ในตัวกรอง${narrowed ? ' · ทุกย่าน' : ''}`;
  if ($('insight-content').hidden) return;
  chartDispose = renderInsightChart({elementId: 'chart', view: state.view, rows: state.scopeRows, segments: SEGMENT_LIST, neighborhoods: state.neighborhoods, theme: theme(), selectedAreaId: areaKey(selectedNeighborhood()), measure: state.measure}, selection => {
    if (selection.type === 'resetAreas') { $('neighborhood').value = ''; resetToOverview(); return; }
    if (selection.type === 'neighborhood') selectNeighborhood(selection.id, {fromMap: true});
  });
}

function openInsights(open) {
  $('insight-content').hidden = !open;
  $('insights').classList.toggle('is-collapsed', !open);
  $('toggle-insights').setAttribute('aria-expanded', String(open));
  $('toggle-insights').textContent = open ? 'ย่อกราฟ' : 'เปิดกราฟ';
  requestAnimationFrame(() => { syncBottomPanel(); drawChart(); });
}

function syncBottomPanel() {
  document.documentElement.style.setProperty('--bottom-panel-height', `${$('insights').getBoundingClientRect().height}px`);
  state.pins?.layout();
  state.labels?.layout();
}

/* ---------- table ---------- */
function renderTable() {
  const pageSize = 25, start = state.page * pageSize, rs = state.tableRows.slice(start, start + pageSize);
  $('result-rows').innerHTML = rs.map(({row: r, part}) => {
    const area = assignNeighborhood(r, state.neighborhoods), status = describeStatus(r);
    return `<tr${part ? ' class="is-part"' : ''}><td><button type="button" class="row-name brand-row" data-id="${esc(r.id)}">${brandLogoMarkup(r.brand)}<span>${esc(r.brand)}</span></button><small>${esc(r.name)}</small></td>
      <td>${esc(r.venue || CHANNELS[r.channel] || '')}<small>${esc(provinceByName(r.province)?.th || r.province || 'ยังไม่ระบุจังหวัด')}</small></td>
      <td>${area ? esc(area.properties.name) : `<span class="hint">${hasPoint(r) ? 'นอกย่าน' : 'ไม่มีพิกัด'}</span>`}</td>
      <td>${statusPill(status)}${statusNotes(status).map(n => `<small>${esc(n)}</small>`).join('')}</td>
      <td><small class="data-number">${hasPoint(r) ? r.latitude.toFixed(5) + ', ' + r.longitude.toFixed(5) : 'ไม่มีพิกัด'}</small>${isUnverified(r) ? `<small>${esc(UNVERIFIED_LABEL)}</small>` : ''}</td>
      <td><div class="links">${sourceLink(r, 'source', 'รายการ', {brief: true})}${sourceLink(r, 'statusSource', 'สถานะ', {brief: true})}${sourceLink(r, 'coordinateSource', 'พิกัด', {brief: true})}</div></td></tr>`;
  }).join('') || '<tr><td colspan="6">ไม่พบรายการตามตัวกรอง</td></tr>';
  $('apart-note').hidden = !state.rows.some(r => !isAdditive(r));
  $('page-label').textContent = state.rows.length ? `${num(start + 1)}–${num(Math.min(start + pageSize, state.rows.length))} / ${num(state.rows.length)}` : '0 รายการ';
  $('prev-page').disabled = state.page === 0;
  $('next-page').disabled = start + pageSize >= state.rows.length;
  for (const b of $('result-rows').querySelectorAll('[data-id]')) b.onclick = () => { selectStore(b.dataset.id); $('panel').scrollTop = 0; };
}

/* ---------- map ---------- */
function cameraPadding() {
  const height = $('map').clientHeight, panel = $('insights').getBoundingClientRect().height;
  const edge = Math.min(48, Math.max(12, (height - panel) / 6));
  const mapTop = $('map').getBoundingClientRect().top, toolbar = document.querySelector('.map-toolbar').getBoundingClientRect();
  const aha = $('map-aha'), legend = $('map-legend');
  const chromeTop = !aha.hidden && aha.offsetHeight ? aha.getBoundingClientRect().top : legend.offsetHeight ? legend.getBoundingClientRect().top : null;
  let bottom = chromeTop != null ? height - (chromeTop - mapTop) + 12 : panel + edge;
  if (mobilePortrait() && $('panel').classList.contains('is-open')) bottom = Math.max(bottom, Math.round(window.innerHeight * 0.64) - (window.innerHeight - height - mapTop) + 8);
  return {top: Math.max(edge, toolbar.bottom - mapTop + 12), left: edge, right: edge, bottom: Math.min(height * 0.7, bottom)};
}

/**
 * Padding for pitched fits. The first view here frames three neighbourhoods that can lie 15 km apart (Luxury Brands'
 * three touched), so the near ones would land under the legend: the bottom edge stops above the legend and its status
 * chip, as cameraPadding does, and never takes more than half the map.
 */
function pitchedPadding() {
  const map = $('map').getBoundingClientRect(), toolbar = document.querySelector('.map-toolbar').getBoundingClientRect();
  const legend = $('map-legend'), status = $('map-status');
  const tops = [legend, status].filter(e => e && !e.hidden && e.offsetHeight).map(e => e.getBoundingClientRect().top - map.top);
  const chrome = tops.length ? map.height - Math.min(...tops) + 12 : 0;
  const bottom = Math.max(Math.round($('insights').getBoundingClientRect().height + 40), Math.round(chrome));
  return {top: Math.round(toolbar.bottom - map.top + 12), bottom: Math.min(Math.round(map.height * 0.5), bottom), left: 24, right: 24};
}

function vertices(features) {
  const out = [];
  const walk = v => { if (typeof v[0] === 'number') out.push(v); else v.forEach(walk); };
  for (const f of features) walk(f.geometry.coordinates);
  return out;
}

/**
 * Frame one neighborhood. On a phone with the sheet open only the strip above the
 * sheet is visible, so the fit is a flat plan there; the 3D preset is applied when
 * the sheet closes (closeMobilePanel → fitMap).
 */
function fitArea(feature, {instant = false} = {}) {
  const sheetOpen = mobilePortrait() && $('panel').classList.contains('is-open');
  const preset = sheetOpen ? 'plan' : cameraPreset();
  const pitched = preset !== 'plan' && !mobilePortrait();
  // Fill the frame with the area outline: zoom is only bounded by the outline vertices and the chrome padding.
  fitPitched(state.map, featureBounds(feature, maplibregl.LngLatBounds), {preset, padding: pitched ? pitchedPadding() : cameraPadding(), maxZoom: 17.5, animate: animate() && !instant, points: vertices([feature]), shift: mobilePortrait() ? -0.08 : null});
}

function fitMap({instant = false} = {}) {
  if (!state.loaded) return;
  const rs = state.rows.filter(hasPoint);
  const area = selectedNeighborhood();
  const b = area ? featureBounds(area, maplibregl.LngLatBounds) : new maplibregl.LngLatBounds();
  const focusFeatures = area ? [area] : state.neighborhoods.features.filter(f => state.focusIds.includes(areaKey(f)));
  if (!area) {
    if (!rs.length && !state.focusIds.length) return;
    for (const f of focusFeatures) featureBounds(f, maplibregl.LngLatBounds).toArray().forEach(p => b.extend(p));
    rs.forEach(r => b.extend([r.longitude, r.latitude]));
  }
  if (area) { fitArea(area, {instant}); return; }
  const wide = b.getNorth() - b.getSouth() > 0.3 || b.getEast() - b.getWest() > 0.3;
  const preset = wide ? 'plan' : cameraPreset();
  const pitched = preset !== 'plan' && !mobilePortrait();
  const points = focusFeatures.length && rs.every(r => assignNeighborhood(r, state.neighborhoods)) ? vertices(focusFeatures) : null;
  fitPitched(state.map, b, {preset, padding: pitched ? pitchedPadding() : cameraPadding(), maxZoom: 15, animate: animate() && !instant, points, shift: mobilePortrait() && !wide ? -0.12 : null});
}

/** Rows for the province frames: the current filters WITHOUT the province filter, so every frame keeps its own count. */
const provinceScopeRows = () => filterRows(state.data.rows, {...values(), province: '', neighborhoodIds: null});
const selectedProvinceCode = () => provinceByName($('province').value)?.code || '';
/** The province frames under the current filters (null without the outlines). */
function provinceModelNow() {
  try { return state.provinces?.features?.length ? buildProvinceModel(provinceScopeRows(), state.provinces, {measure: state.measure}) : null; } catch { return null; }
}

function updateSpatialLayers() {
  if (!state.loaded) return;
  const feature = selectedNeighborhood();
  const code = selectedProvinceCode();
  const pm = state.provinceLayers?.update({rows: provinceScopeRows(), selectedCode: code, visible: true, measure: state.measure}) || null;
  state.provinceModel = pm;
  // An area at zero under the filters gets no label (map-layers.js labelItems); the selected one keeps its own.
  state.provinceLabels?.update(pm ? pm.provinces : [], {selectedId: code, visible: true, measure: state.measure, LngLatBounds: maplibregl.LngLatBounds});
  if (pm) renderLegend();
  state.buildings?.update({rows: detailRows(), enabled: true, theme: theme()});
  state.campus?.update({venues: campusVenues()});
  const selectedId = areaKey(feature);
  const model = state.areaLayers?.update({rows: state.scopeRows, selectedId, visible: state.showNeighborhoods, focusIds: state.focusIds, measure: state.measure});
  state.labels?.update(model ? model.areas : [], {selectedId, visible: state.showNeighborhoods, measure: state.measure, LngLatBounds: maplibregl.LngLatBounds});
  const focusFeatures = feature ? [feature] : state.focusIds.map(areaById).filter(Boolean);
  const hostFeatures = state.buildings?.displayedFeatures() || [];
  // City-tier fade anchors: the focused areas (or every area when nothing is focused) — far from them the city fades out.
  const anchorFeatures = focusFeatures.length ? focusFeatures : state.neighborhoods.features;
  state.massing?.update({
    regions: focusFeatures.flatMap(outerRings),
    hosts: hostFeatures.flatMap(f => (f._ring ? [f._ring] : outerRings(f))),
    anchors: anchorFeatures.map(f => featureBounds(f, maplibregl.LngLatBounds).getCenter().toArray()),
    enabled: true, city: state.view3d, zoom: state.map.getZoom(), latitude: state.map.getCenter().lat,
  })?.catch(e => console.warn('Massing', e));
  // Venue-level two-point view: surroundings very quiet, buildings hiding the venue see-through.
  state.massing?.setScene(cameraPreset() === 'eye' ? 'eye' : 'default', venueTargets(hostFeatures));
  // Venue x-ray: the venue's own solid is always drawn on top in 3D (never hidden by massing).
  const hostColors = () => { const s = getComputedStyle(document.documentElement); return {fill: s.getPropertyValue('--map-active-layer').trim(), stroke: s.getPropertyValue('--map-selected-stroke').trim()}; };
  state.xray?.update(venueLevel() ? venueHostFeatures(hostFeatures).filter(f => f.properties?.render_as === 'extrusion') : [], {colors: hostColors()});
  state.xray?.setEnabled(state.view3d);
  state.pins?.layout();
}

const asList = value => Array.isArray(value) ? value : (typeof value === 'string' ? (() => { try { const x = JSON.parse(value); return Array.isArray(x) ? x : []; } catch { return []; } })() : []);
/** Host building features (footprint + parts) of the venue being looked at. */
function venueHostFeatures(hostFeatures) {
  const v = currentVenue();
  if (!v) return [];
  return hostFeatures.filter(f => (v.id && asList(f.properties?.mall_ids).includes(v.id)) || asList(f.properties?.venue_names).includes(v.label));
}
/** The malls of the rows on view, one entry each, at the mall's own point: what js/shell/venue-campus.js looks for. */
function campusVenues() {
  const out = new Map(), centers = new Map(state.data.centers.map(c => [c.id, c]));
  for (const r of detailRows()) {
    if (!r.mallId) continue;
    const seen = out.get(r.mallId);
    if (seen) { seen.rowIds.push(r.id); continue; }
    const c = centers.get(r.mallId), at = Number.isFinite(c?.latitude) && Number.isFinite(c?.longitude) ? c : hasPoint(r) ? r : null;
    if (at) out.set(r.mallId, {id: r.mallId, siteId: c?.externalId || r.mallId, label: c?.name || r.venue || '', lon: at.longitude, lat: at.latitude,
      province: c?.provinceCode || provinceByName(r.province)?.code || '', rowIds: [r.id]});
  }
  return [...out.values()];
}
/** The campus of the open venue arrived after the camera did: frame it again, unless the reader has moved the map. */
function refitVenue() {
  const f = state.framed;
  if (state.panel.mode !== 'venue' || !f || f.id !== `${state.panel.id}|${state.panel.venue}` || f.moved || f.refits >= 2) return;
  const n = venueTargets(state.buildings?.displayedFeatures() || []).length;
  if (n === f.targets) return;
  f.refits++;
  frameVenue(buildVenueProfile(state.scopeRows, {mallId: state.panel.id, venue: state.panel.venue, centers: state.data.centers, geojson: state.neighborhoods}));
}
/** Host building rings (+ display height) of the venue being looked at — the occlusion and framing targets. */
function venueTargets(hostFeatures) {
  return venueHostFeatures(hostFeatures).flatMap(f => outerRings(f).map(ring => ({ring, height: Number(f.properties?.display_height_m) || 3})));
}

function installSpatialLayers() {
  const map = state.map;
  state.loaded = true;
  const palette = basemapPalette(theme());
  state.provinceLayers = state.provinces?.features?.length ? installProvinceLayers(map, state.provinces, {onSelect: code => selectProvince(code)}) : null;
  state.areaLayers = installNeighborhoodLayers(map, state.neighborhoods, {onSelect: id => selectNeighborhood(id, {fromMap: true})});
  // Draw order is depth order in MapLibre's 3D pass: the host (data) layer is installed first and the
  // massing tiers are inserted BEFORE it, so a translucent context building can never cut the venue away.
  state.buildings = installVenueBuildings(map, state.buildingData, {
    rows: state.rows, enabled: true, theme: theme(), beforeId: MASSING_BEFORE,
    onSelect: selection => {
      const rs = selection.rows || [];
      if (!rs.length) return;
      if (rs.length === 1) selectStore(rs[0].id, {fly: false, showPopup: true, fromPin: true});
      else selectVenue(rs[0].mallId, rs[0].venue);
    },
  });
  state.massing = installMassing(map, {
    beforeId: map.getLayer(HOST_LAYERS.extrusion) ? HOST_LAYERS.extrusion : MASSING_BEFORE, colors: {quiet: palette.massingQuiet, focus: palette.massingFocus, ground: palette.ground},
    tileUrl: t => (state.tileTemplate ? state.tileTemplate.replace('{z}', t.z).replace('{x}', t.x).replace('{y}', t.y) : ''),
    // Applied results (also zoom-triggered rebuilds) → status line and the dev hook.
    onResult: result => { state.massingResult = result; $('map-status').dataset.massing = `${result.features || 0}`; },
  });
  // The venue x-ray is the last 3D layer: always on top of host, massing and occluders.
  try { state.xray = installVenueXray(map, {beforeId: MASSING_BEFORE}); }
  catch (e) { state.xray = null; console.warn('Venue x-ray unavailable', e); }
  // A mall's whole campus: the buildings of its checked site, found in the tiles the map already reads (js/shell/venue-campus.js).
  state.campus?.dispose();
  state.campus = installVenueCampus(map, {
    fetchJSON, onError: e => console.warn('Venue sites unavailable', e?.message || e),
    onChange: ({features}) => { state.buildings?.setCampusFeatures(features); updateSpatialLayers(); refitVenue(); },
  });
  // The solid is clickable everywhere it is drawn: MapLibre's own fill-extrusion query only finds a
  // tall building near its footprint or along the camera ray, so the x-ray hit-tests its own triangles.
  map.on('click', e => {
    if (e.originalEvent?.__citymeterVenueBuildingHandled || !state.xray?.hitTest([e.point.x, e.point.y])) return;
    const v = currentVenue();
    if (!v) return;
    e.originalEvent.__citymeterVenueBuildingHandled = true;
    if (state.panel.mode !== 'venue') selectVenue(v.id, v.label);
  });
  map.on('mousemove', e => {
    const over = Boolean(state.xray?.hitTest([e.point.x, e.point.y]));
    if (over) { map.getCanvas().style.cursor = 'pointer'; state.xrayHover = true; }
    else if (state.xrayHover) { state.xrayHover = false; if (!map.queryRenderedFeatures(e.point, {layers: [HOST_LAYERS.extrusion].filter(id => map.getLayer(id))}).length) map.getCanvas().style.cursor = ''; }
  });
  updateSpatialLayers();
  if (!state.initialCameraDone) {
    state.initialCameraDone = true;
    frameFirst();
  }
}

/** The first view: the linked store or venue, otherwise the overview. */
function frameFirstView() {
  if (state.panel.mode === 'store') { const r = rowById(state.panel.id); if (r && hasPoint(r)) framePoint(state.map, [r.longitude, r.latitude], {preset: cameraPreset(), zoom: 16, offset: sheetOffset(), animate: false}); }
  else if (state.panel.mode === 'venue') { const p = buildVenueProfile(state.scopeRows, {mallId: state.panel.id, venue: state.panel.venue, centers: state.data.centers, geojson: state.neighborhoods}); frameVenue(p, {instant: true}); }
  else fitMap({instant: true});
}

/**
 * The first view is framed when the map loads, often before the map's attribution has its text. On a phone the key
 * and the finding then rise above the attribution (trackAttribution) and can stand over the lowest framed areas: on
 * citymeter.pages.dev in Chrome on 2026-11-12 (release 0.7.1) Silom's label lay 21 px under the finding at 320 × 568
 * until the map was first moved (Camera Shops, the same code: Siam's, 11 px at 393 × 659). So while nobody has touched
 * the page and the camera stands where the first frame left it, the first view is framed again for where the cards now
 * begin (reframeFirst, called by trackAttribution), at most three times. A frame that pulls out by more than half a
 * zoom level is not kept: on a short screen the strip between the toolbar and the cards can be too low for the fit.
 */
function frameFirst() {
  frameFirstView();
  state.firstFrame = mobilePortrait() && state.map ? {camera: cameraOf(state.map), top: cardsTop(), left: 3} : null;
  if (!state.firstFrame) return;
  const touched = () => { state.firstFrame = null; };
  for (const type of ['pointerdown', 'keydown', 'wheel']) window.addEventListener(type, touched, {capture: true, once: true, passive: true});
}

function reframeFirst() {
  const first = state.firstFrame;
  if (!first || !state.map || !mobilePortrait()) return;
  const top = cardsTop();
  if (top == null || first.top == null || Math.abs(top - first.top) < 2) return;
  const before = cameraOf(state.map);
  if (!sameCamera(before, first.camera) || first.left <= 0) { state.firstFrame = null; return; }
  frameFirstView();
  if (state.map.getZoom() < before.zoom - 0.5) { state.map.jumpTo(before); state.firstFrame = null; return; }
  state.firstFrame = {camera: cameraOf(state.map), top, left: first.left - 1};
}

/** Where the cards over the map begin: the finding's top, or the key's while the finding is out of the way (as cameraPadding reads it). */
function cardsTop() {
  const aha = $('map-aha'), legend = $('map-legend');
  if (aha && !aha.hidden && aha.offsetHeight) return Math.round(aha.getBoundingClientRect().top);
  return legend?.offsetHeight ? Math.round(legend.getBoundingClientRect().top) : null;
}
const cameraOf = map => ({center: map.getCenter().toArray(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch(), padding: map.getPadding()});
const sameCamera = (a, b) => ['zoom', 'bearing', 'pitch'].every(k => Math.abs(a[k] - b[k]) < 1e-6) && a.center.every((v, i) => Math.abs(v - b.center[i]) < 1e-9);

/**
 * The map's attribution (OpenStreetMap, OpenMapTiles, CityMETER) must stay readable (owner 2026-11-12 00:36, the look
 * on a phone; the other demos have kept the attribution clear this way before). On a phone:
 * - the live heights of the attribution and of the key are --attrib-height and --legend-height on .map-panel;
 * - where the key would stand over the attribution — open on load until the map is first moved, or folded to its
 *   button on a narrow screen — the key and the finding stand above it (.is-key-lifted);
 * - where the strip of map between the toolbar and the tray cannot hold the finding, the key and the attribution
 *   together (the chart open), the finding gives way (.is-crowded): the panel states it too;
 * - while the first view stands untouched, it is framed again for where the cards now begin (reframeFirst);
 * - the area labels are placed again for where the cards and the credit now stand, clear of both.
 * Measured once a frame, outside the observer's own callback: hiding the finding changes a size it observes.
 */
function trackAttribution(map) {
  const panel = map.getContainer().closest('.map-panel');
  if (!panel || typeof ResizeObserver !== 'function') return null;
  const attribution = map.getContainer().querySelector('.maplibregl-ctrl-attrib');
  const legend = $('map-legend'), aha = $('map-aha'), tray = $('insights'), toolbar = panel.querySelector('.map-toolbar');
  let ahaHeight = 0, frame = 0;
  const set = () => {
    frame = 0;
    const phone = mobilePortrait();
    const a = attribution?.getClientRects().length ? attribution.getBoundingClientRect() : null;
    const k = legend?.getClientRects().length ? legend.getBoundingClientRect() : null;
    const attribHeight = a ? Math.ceil(a.height) : 0, legendHeight = k ? Math.ceil(k.height) : 0;
    panel.style.setProperty('--attrib-height', `${attribHeight}px`);
    panel.style.setProperty('--legend-height', `${legendHeight}px`);
    const lifted = phone && Boolean(a && k) && k.right > a.left - 4;        // side by side they need no lift
    panel.classList.toggle('is-key-lifted', lifted);
    if (aha && tray && toolbar) {
      if (aha.offsetHeight) ahaHeight = aha.offsetHeight;                    // kept while the finding is out of the way
      const room = tray.getBoundingClientRect().top - toolbar.getBoundingClientRect().bottom;
      const need = 8 + ahaHeight + 8 + legendHeight + (lifted ? attribHeight + 14 : 8);
      panel.classList.toggle('is-crowded', phone && ahaHeight > 0 && need > room);
    }
    reframeFirst();
    state.labels?.layout();
    state.provinceLabels?.layout();
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(set); };
  const observer = new ResizeObserver(schedule);
  for (const element of [attribution, legend, aha, tray, toolbar]) if (element) observer.observe(element);
  window.addEventListener('resize', schedule);
  set();
  return observer;
}

function initMap() {
  if (!window.maplibregl) throw new Error('Map library is unavailable');
  try {
    state.mapTheme = theme();
    state.map = new maplibregl.Map({container: 'map', pixelRatio: budgetPixelRatio(mapBudget()), maxTileCacheZoomLevels: mapBudget().cacheZoomLevels, center: BANGKOK.center, zoom: BANGKOK.zoom, pitch: 0, maxPitch: 85, attributionControl: {compact: true}, style: buildMapStyle(state.mapTheme)});
    state.map.addControl(new maplibregl.NavigationControl({showCompass: true, visualizePitch: true}), 'top-right');
    state.attribObserver = trackAttribution(state.map);
    state.labels = installNeighborhoodLabels(state.map, $('map'), {onSelect: id => selectNeighborhood(id, {fromMap: true}), reservedBottom: bottomSpace});
    state.provinceLabels = installAreaLabels(state.map, $('map'), {className: 'province-label', hostId: 'province-labels', hostLabel: 'จังหวัดบนแผนที่', minZoom: 0, maxZoom: () => (state.focusIds.length ? PROVINCE_FILL_MAX_ZOOM : PROVINCE_LABEL_MAX_ZOOM), verb: 'กดเพื่อดูจังหวัด', detailZoomClass: false, onSelect: code => selectProvince(code), reservedBottom: bottomSpace});
    state.map.on('zoomend', () => { if (state.loaded) renderLegend(); });
    state.pins = installStorePins(state.map, $('map'), {
      reservedBottom: bottomSpace,
      labelBoxes: () => state.labels?.boxes() || [],
      onSelect: r => selectStore(r.id, {fly: false, showPopup: true, fromPin: true}),
      onLayout: stats => {
        // One number for the reader; how many marks and context dots were placed is in the overlay's data attributes (js/pins.js).
        const text = `${num(stats.visiblePins)} รายการบนแผนที่`;
        if (state.statusText !== text) { $('map-status').textContent = text; state.statusText = text; }
      },
    });
    updatePins();
    state.map.on('style.load', installSpatialLayers);
    state.map.on('movestart', e => { if (e.originalEvent && state.framed) state.framed.moved = true; });
    state.map.on('error', e => console.warn('Map resource', e.error?.message || e));
    // A lost WebGL context (a phone under memory pressure): say so and reload once, lean (js/shell/maplibre-guard.js).
    reloadOnContextLoss(state.map);
    // The same TileJSON MapLibre reads gives the tile template for the focus massing decoder.
    fetch(TILEJSON_URL).then(r => r.json()).then(j => { state.tileTemplate = j.tiles?.[0] || ''; if (state.loaded) updateSpatialLayers(); }).catch(e => { partial('basemap'); console.warn('TileJSON', e); });
  } catch (e) {
    state.loaded = false; state.initialCameraDone = false; state.firstFrame = null;
    for (const cleanup of [() => state.pins?.dispose(), () => state.labels?.dispose(), () => state.provinceLabels?.dispose(), () => state.campus?.dispose(), () => state.xray?.dispose(), () => state.buildings?.dispose(), () => state.massing?.dispose(), () => state.map?.remove()]) { try { cleanup(); } catch (err) { console.warn('Map cleanup', err); } }
    state.map = null; state.pins = null; state.labels = null; state.provinceLabels = null; state.buildings = null; state.massing = null; state.xray = null; state.campus = null; state.areaLayers = null; state.provinceLayers = null; state.provinceModel = null;
    throw e;
  }
}

async function startMap() {
  const el = $('map-failure');
  try { await loadMapLibrary(); el.hidden = true; initMap(); }
  catch (e) {
    el.hidden = false;
    el.innerHTML = `<p>โหลดแผนที่ไม่สำเร็จ ข้อมูล ตาราง และกราฟยังใช้งานได้</p><p class="hint">${esc(e.message || '')}</p><button type="button" class="btn">ลองโหลดแผนที่ใหม่</button>`;
    el.querySelector('button').onclick = event => { event.target.disabled = true; startMap(); };
    console.warn(e);
  }
}

/** 3D ↔ 2D: massing and hosts follow; the camera eases to the matching preset at the current centre/zoom. */
function toggle3d() {
  state.view3d = !state.view3d;
  $('toggle-3d').setAttribute('aria-pressed', String(state.view3d));
  syncEyeToggle();
  renderLegend();
  renderPanel();
  updateSpatialLayers();
  if (state.map) { applyPreset(state.map, cameraPreset(), {animate: animate()}); state.lastPreset = cameraPreset(); }
  saveURL();
}

function toggleTwoPoint() {
  state.twoPoint = !state.twoPoint;
  syncEyeToggle();
  if (state.map && state.view3d) {
    if (state.panel.mode === 'venue') frameVenue(buildVenueProfile(state.scopeRows, {mallId: state.panel.id, venue: state.panel.venue, centers: state.data.centers, geojson: state.neighborhoods}));
    else applyPreset(state.map, cameraPreset(), {animate: animate()});
    state.lastPreset = cameraPreset();
  }
  updateSpatialLayers();
  saveURL();
}
/** มุมสถาปนิก is a venue-level camera: pressed by default there, unavailable elsewhere and in 2D. */
function syncEyeToggle() {
  const b = $('toggle-eye');
  b.setAttribute('aria-pressed', String(state.twoPoint));
  b.disabled = !state.view3d || !venueLevel();
}

/* ---------- mobile sheet ---------- */
function openMobilePanel() {
  if (!mobilePortrait()) return;
  $('panel').classList.add('is-open');
  $('mobile-panel').setAttribute('aria-expanded', 'true');
  $('map-aha').hidden = true;
}
function closeMobilePanel() {
  const wasOpen = $('panel').classList.contains('is-open');
  $('panel').classList.remove('is-open');
  $('mobile-panel').setAttribute('aria-expanded', 'false');
  if (mobilePortrait()) {
    $('mobile-panel').focus({preventScroll: true});
    if (state.panel.mode === 'overview') renderPanel();
    // The sheet covered most of the map: re-frame the selected area with the full screen (3D preset when on).
    else if (wasOpen && state.panel.mode === 'neighborhood' && state.loaded) { const f = selectedNeighborhood(); if (f) fitArea(f); }
    else if (wasOpen && state.loaded && state.panel.mode === 'venue') frameVenue(buildVenueProfile(state.scopeRows, {mallId: state.panel.id, venue: state.panel.venue, centers: state.data.centers, geojson: state.neighborhoods}));
    else if (wasOpen && state.loaded && state.panel.mode === 'store') { const r = rowById(state.panel.id); if (r && hasPoint(r)) framePoint(state.map, [r.longitude, r.latitude], {preset: cameraPreset(), zoom: 16, animate: animate()}); }
    updateSpatialLayers();
  }
}

/* ---------- data loading ---------- */
function validOptionalFeatureCollection(value, kind) {
  if (value?.type !== 'FeatureCollection' || !Array.isArray(value.features)) return false;
  const position = p => Array.isArray(p) && p.length >= 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
  const ring = r => Array.isArray(r) && r.length >= 4 && r.every(position) && r[0][0] === r.at(-1)[0] && r[0][1] === r.at(-1)[1];
  const polygon = p => Array.isArray(p) && p.length > 0 && p.every(ring);
  return value.features.every(f => {
    const p = f?.properties, g = f?.geometry;
    if (f?.type !== 'Feature' || !p || typeof p !== 'object' || Array.isArray(p)) return false;
    if (!(g?.type === 'Polygon' ? polygon(g.coordinates) : g?.type === 'MultiPolygon' && Array.isArray(g.coordinates) && g.coordinates.length > 0 && g.coordinates.every(polygon))) return false;
    if (kind === 'neighborhood') { const id = f.id || p.id; return typeof id === 'string' && !!id.trim() && typeof p.name === 'string' && !!p.name.trim(); }
    if (kind === 'province') { const code = f.id || p.code; return typeof code === 'string' && !!provinceByCode(code) && typeof p.name === 'string' && !!p.name.trim(); }
    return p.outlet_ids == null || (Array.isArray(p.outlet_ids) && p.outlet_ids.every(id => typeof id === 'string'));
  });
}

// citymeter-shell 0.7.1 (2026-12-13): right after a release a large file can take tens of seconds to arrive, so each
// data file may take at least 90 s before the page gives up on it; the launch card then reloads the page once.
const DATA_WAIT_MS = 90000;
async function fetchJSON(resource) {
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), DATA_WAIT_MS);
  try {
    const r = await fetch(resource, {signal: controller.signal, cache: 'no-cache'});
    if (!r.ok) { const e = new Error('โหลดข้อมูลไม่สำเร็จ'); e.status = r.status; throw e; }
    return await r.json();
  } catch (e) { e.resource = resource; e.phase = 'data'; throw e; }
  finally { clearTimeout(timer); }
}

function options(id, items, labels = {}) {
  const s = $(id);
  for (const v of [...new Set(items)].filter(Boolean).sort((a, b) => String(labels[a] || a).localeCompare(String(labels[b] || b), 'th'))) {
    const o = document.createElement('option'); o.value = v; o.textContent = labels[v] || v; s.append(o);
  }
}

function restoreFromURL() {
  const p = nav.read();
  for (const f of FIELDS) if (p.has(f)) $(f).value = f === 'province' ? (provinceNameFrom(p.get(f)) || p.get(f)) : p.get(f);
  if (!$('cohort').value) $('cohort').value = DEFAULT_COHORT;
  if (['centers', 'mix', 'compare'].includes(p.get('view'))) state.view = p.get('view');
  const areas = p.get('areas') || '';
  if (areas === 'all') { state.autoFocus = false; state.focusAreaIds = []; }
  else state.focusAreaIds = [...new Set(areas.split(','))].filter(id => areaById(id)).slice(0, 3);
  state.view3d = p.get('view3d') !== '0';
  state.twoPoint = p.get('cam') !== 'model'; // venue-level two-point view is on by default; legacy cam=eye also means on
  // Legacy `mall` parameter: narrow to that center's venue label when it exists.
  const mall = state.data.centers.find(c => c.id === p.get('mall'));
  if (mall && [...$('venue').options].some(o => o.value === mall.name)) $('venue').value = mall.name;
  if (p.get('store') && rowById(p.get('store'))) state.panel = {mode: 'store', id: p.get('store'), venue: ''};
  else if (p.get('place')) { const c = state.data.centers.find(x => x.id === p.get('place')); if (c) state.panel = {mode: 'venue', id: c.id, venue: c.name}; }
}

/** Frame what a restored address opened (browser back / forward): the venue's building or point, the store's point. */
function frameOpen() {
  if (state.panel.mode === 'venue') frameVenue(buildVenueProfile(state.scopeRows, {mallId: state.panel.id, venue: state.panel.venue, centers: state.data.centers, geojson: state.neighborhoods}));
  else { const r = rowById(state.panel.id); if (r && hasPoint(r)) framePoint(state.map, [r.longitude, r.latitude], {preset: cameraPreset(), zoom: 16, offset: sheetOffset(), animate: animate()}); }
  state.lastPreset = cameraPreset();
}

/** Browser back / forward (citymeter-shell): show the level the restored address names. */
function restoreFromHistory() {
  for (const f of FIELDS) $(f).value = '';
  Object.assign(state, {view: 'centers', focusAreaIds: [], autoFocus: true, panel: overviewPanel(), history: []});
  state.popup?.remove(); state.popup = null;
  restoreFromURL();
  $('toggle-3d').setAttribute('aria-pressed', String(state.view3d));
  const open = state.panel.mode === 'venue' || state.panel.mode === 'store';
  update({fit: !open});
  if (open && state.loaded) frameOpen();
}

function wireEvents() {
  $('panel-view').addEventListener('click', event => {
    const chip = event.target.closest('#ctx-trend [data-trend-chip]');
    if (!chip) return;
    state.trend.chip = chip.dataset.trendChip;
    renderPanel();
    document.querySelector(`#ctx-trend [data-trend-chip="${CSS.escape(state.trend.chip)}"]`)?.focus({preventScroll: true});
  });
  let timer;
  for (const f of FIELDS) $(f).addEventListener(f === 'search' ? 'input' : 'change', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      state.focusAreaIds = [];
      state.history = [];
      const feature = selectedNeighborhood();
      state.panel = feature ? {mode: 'neighborhood', id: areaKey(feature), venue: ''} : overviewPanel();
      update({fit: f !== 'search'});
    }, f === 'search' ? 180 : 0);
  });
  $('filters').addEventListener('reset', () => setTimeout(() => { $('cohort').value = DEFAULT_COHORT; resetToOverview(); }, 0));
  $('panel-view').addEventListener('click', onPanelAction);
  $('filter-chips').addEventListener('click', onPanelAction);
  $('map-aha').addEventListener('click', onPanelAction);
  $('crumbs').addEventListener('click', onPanelAction);

  const tabs = [...document.querySelectorAll('[data-view]')];
  tabs.forEach((b, i) => {
    b.onclick = () => { state.view = b.dataset.view; drawChart(); saveURL(); };
    b.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const j = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[j].focus(); tabs[j].click();
    });
  });

  $('fit-map').onclick = () => { if (selectedNeighborhood() || state.rows.some(hasPoint)) fitMap(); };
  $('bangkok-map').onclick = () => { if (state.map) applyPreset(state.map, state.view3d ? 'city' : 'plan', {center: BANGKOK.center, zoom: BANGKOK.zoom, animate: animate()}); };
  $('toggle-3d').onclick = toggle3d;
  $('toggle-eye').onclick = toggleTwoPoint;
  $('toggle-neighborhoods').onclick = () => { state.showNeighborhoods = !state.showNeighborhoods; $('toggle-neighborhoods').setAttribute('aria-pressed', String(state.showNeighborhoods)); updateSpatialLayers(); };
  $('mobile-panel').onclick = () => { $('panel').classList.contains('is-open') ? closeMobilePanel() : openMobilePanel(); };
  $('close-mobile-panel').onclick = closeMobilePanel;
  document.querySelector('.skip').onclick = () => { openMobilePanel(); $('dataset-title').focus(); };
  $('toggle-insights').onclick = () => openInsights($('insight-content').hidden);
  if (typeof ResizeObserver === 'function') new ResizeObserver(syncBottomPanel).observe($('insights')); else window.addEventListener('resize', syncBottomPanel);
  $('open-table').onclick = () => { $('results').hidden = false; closeMobilePanel(); $('toggle-table').focus(); };
  $('toggle-table').onclick = () => { $('results').hidden = true; $('open-table').focus(); };
  $('prev-page').onclick = () => { state.page--; renderTable(); };
  $('next-page').onclick = () => { state.page++; renderTable(); };
  $('theme').onchange = applyTheme;
  const colorMedia = matchMedia('(prefers-color-scheme: dark)');
  const onColorChange = () => { if ($('theme').value === 'auto') applyTheme(); };
  if (colorMedia.addEventListener) colorMedia.addEventListener('change', onColorChange); else colorMedia.addListener(onColorChange);
  matchMedia('(max-width: 760px) and (orientation: portrait)').addEventListener?.('change', () => { if (!mobilePortrait()) $('panel').classList.remove('is-open'); renderPanel(); });
}

/**
 * A part of the data that did not load is said on the page (citymeter-shell 0.6.0, js/shell/launch.js
 * `citymeter:partial`): what is missing and what that does to the result on screen, with a reload that keeps the
 * address. The words live here, by file: [Thai name, Thai effect, English name, English effect].
 */
const PARTIAL = {
  'data/provinces.geojson': ['กรอบจังหวัด', 'แผนที่ไม่แสดงขอบจังหวัด', 'Province outlines', 'The map shows no province outlines'],
  'basemap': ['แผนที่ฐาน', 'ถนน แหล่งน้ำ และอาคารพื้นหลังอาจไม่แสดง ข้อมูลในแผงและตารางยังใช้ได้', 'Basemap', 'Roads, water and background buildings may be missing; the panel and the table still work'],
  'trend': ['กราฟบริบทของพื้นที่', 'ไม่แสดงกราฟบริบทของพื้นที่ ตัวเลขร้านและแผนที่ยังใช้ได้', 'Area context chart', 'The area context chart is not shown; the shop figures and the map still work'],
  'data/brand-logos.json': ['โลโก้แบรนด์', 'แสดงชื่อแทนโลโก้', 'Brand logos', 'Names are shown instead of logos'],
  'data/venue-logos.json': ['โลโก้สถานที่', 'แสดงชื่อแทนโลโก้', 'Venue logos', 'Names are shown instead of logos'],
  'data/venue-buildings.geojson': ['อาคารของสถานที่', 'สถานที่ไม่แสดงเป็นอาคารบนแผนที่', 'Venue buildings', 'Venues are not drawn as buildings on the map'],
  'data/neighborhoods.geojson': ['ขอบเขตย่าน', 'ผลไม่ได้แบ่งตามย่าน มุมมองเริ่มต้นจึงต่างจากปกติ', 'Neighbourhood outlines', 'Results are not divided by neighbourhood, so the opening view differs'],
};
function partial(key) {
  const words = PARTIAL[key];
  if (!words || typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('citymeter:partial', {detail: {id: key, label: words[0], effect: words[1], labelEn: words[2], effectEn: words[3]}}));
}

async function init() {
  try {
    const resources = ['data/shops.json', 'data/neighborhoods.geojson', 'data/venue-buildings.geojson', 'data/brand-logos.json', 'data/provinces.geojson', 'data/venue-logos.json'];
    const results = await Promise.allSettled(resources.map(fetchJSON));
    if (results[0].status === 'rejected') throw results[0].reason;
    state.data = results[0].value;
    for (const [index, kind] of [[1, 'neighborhood'], [2, 'building'], [4, 'province']]) {
      if (results[index].status === 'fulfilled' && !validOptionalFeatureCollection(results[index].value, kind)) {
        const error = new Error('Invalid optional polygon FeatureCollection');
        error.resource = resources[index]; error.phase = 'data-schema';
        results[index] = {status: 'rejected', reason: error};
        console.warn('Optional dataset unavailable', error);
      }
    }
    // A file that did not load is said on the page (citymeter-shell 0.6.0).
    resources.forEach((r, i) => { if (results[i].status === 'rejected') partial(r); });
    state.neighborhoods = results[1].status === 'fulfilled' ? results[1].value : {type: 'FeatureCollection', features: []};
    state.buildingData = results[2].status === 'fulfilled' ? results[2].value : {type: 'FeatureCollection', features: []};
    state.provinces = results[4].status === 'fulfilled' ? results[4].value : {type: 'FeatureCollection', features: []};
    const coverage = configureBrandLogos(results[3].status === 'fulfilled' ? results[3].value : {brands: []}, state.data.rows);
    // Not every brand has a mark the research register collected (DATA_METHOD.md): its name stands alone. Only a registry
    // problem is worth a console warning.
    if (!coverage.configured || coverage.invalidCatalog?.length || coverage.ambiguousBrands?.length) console.warn('Brand logo registry', coverage);
    // Venue logos are optional identity support: a missing or invalid registry only means no venue logos.
    const venueLogos = configureVenueLogos(results[5].status === 'fulfilled' ? results[5].value : {assets: []});
    if (!venueLogos.complete) console.warn('Venue logo registry', venueLogos);

    // The English page learns the data's own names before any option or panel shows them.
    registerDataNames(state.data, state.provinces, state.neighborhoods);
    $('cohort').replaceChildren(...cohortOptions(state.data.rows).map(({value, label}) => { const o = document.createElement('option'); o.value = value; o.textContent = label; return o; }));
    $('cohort').value = DEFAULT_COHORT;
    $('legend-unverified').hidden = !state.data.rows.some(isUnverified);
    options('segment', Object.keys(SEGMENTS), SEGMENTS);
    options('channel', state.data.rows.map(r => r.channel), CHANNELS);
    options('province', state.data.rows.map(r => r.province), Object.fromEntries(PROVINCES.map(p => [p.en, p.th])));
    options('venue', state.data.rows.map(r => r.venue));
    for (const f of [...state.neighborhoods.features].sort((a, b) => String(a.properties.name).localeCompare(String(b.properties.name), 'th'))) { const o = document.createElement('option'); o.value = areaKey(f); o.textContent = f.properties.name; $('neighborhood').append(o); }
    $('category-items').innerHTML = Object.entries(SEGMENTS).map(([, name], i) => `<span><i class="category-swatch category-${i + 1}" aria-hidden="true"></i>${esc(name)}</span>`).join('');

    restoreFromURL();
    $('toggle-3d').setAttribute('aria-pressed', String(state.view3d));
    syncEyeToggle();
    try { $('theme').value = localStorage.getItem(THEME_KEY) || 'auto'; } catch {}
    applyTheme();
    wireEvents();
    update();
    if (state.panel.mode !== 'overview') openMobilePanel();
    window.dispatchEvent(new CustomEvent('citymeter:ready'));
    startMap();
  } catch (e) {
    window.dispatchEvent(new CustomEvent('citymeter:load-error', {detail: {message: `โหลดข้อมูล${DATASET.nounTh}ไม่สำเร็จ กรุณาลองอีกครั้ง`, resource: e.resource, status: e.status, phase: e.phase || 'startup', diagnostic: e.message}}));
    console.error(e);
  }
}

// Developer hook for live tuning in a browser console (not an API; may change without notice).
window.__citymeter = {state, get map() { return state.map; }, update, fitMap, updateSpatialLayers, applyPreset: (name, opts) => state.map && applyPreset(state.map, name, opts), fitPitched: (b, opts) => state.map && fitPitched(state.map, b, opts), cameraPadding, buildMapStyle};

init();
