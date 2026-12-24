/**
 * Pure view models for the reading panel: neighborhood profile, store detail,
 * brand presence and the overview insights. No DOM, no map. Every function
 * works on the committed selected rows the app already filtered, and uses the
 * same frozen neighborhood assignment as the map and charts.
 *
 * Counting rules (shared with chart-model.js):
 * - "brands" = Set of distinct brand labels; repeated listings of one brand count once
 * - "pos" = number of listings that enter totals: a duplicate or a part of a listed place is shown, never added
 * - "records" = every listing shown; "listed" = those that pass the master's count rule
 * - exclusive/shared compare ALL assigned neighborhoods in the selection, never a top-N
 */
import {SEGMENTS, CHANNELS, VENUE_KINDS, REVIEW_REASONS, EVIDENCE, hasPoint, isAdditive, isClosed, isUnverified} from './model.js';
import {assignNeighborhood, summarizeNeighborhoods} from './neighborhoods.js';
import {buildNeighborhoodChartModel} from './chart-model.js';

const text = value => String(value ?? '').trim();
const areaId = feature => feature?.properties?.id ?? feature?.id;
const uniq = values => [...new Set(values.filter(Boolean))];
export const UNVERIFIED_LABEL = 'ตำแหน่งยังไม่ยืนยัน';
/** Said beside a listing that is shown and not added into an area total or a brand count. */
export const APART_LABEL = 'ไม่รวมในยอดพื้นที่';

/**
 * Thai reading of where a row's point comes from (scripts/build-data.py `placed` + the master's geometry_role); never
 * upgrades precision. own = the source's own point · host = the host complex point the master records · venue = the
 * point of the CityMETER retail venue the listing names (owner rule of 2026-11-29: a reference, not the shop) ·
 * unverified = a point the master records without having selected or checked it.
 */
export function describeGeometry(row = {}) {
  const role = text(row.geometryRole), placed = text(row.placed), status = text(row.geometryStatus);
  if (!hasPoint(row)) {
    const why = /held|conflict|quarantin|reject/.test(status) ? 'ทะเบียนวิจัยพักจุดนี้ไว้ จึงไม่แสดง' : /viewport/.test(status) ? 'แหล่งให้แค่กึ่งกลางหน้าแผนที่ ไม่ใช่จุดร้าน'
      : 'ยังไม่มีจุดที่ใช้ได้';
    return {level: 'none', label: 'ยังไม่มีพิกัด', note: `${why} · รายการยังอยู่ในตารางและจำนวนของจังหวัด`};
  }
  if (placed === 'unverified') return {level: 'unverified', label: UNVERIFIED_LABEL, note: 'ทะเบียนวิจัยบันทึกจุดนี้ไว้ แต่ยังไม่ได้เลือกหรือตรวจ'};
  if (placed === 'venue') return {level: 'venue', label: 'จุดอ้างอิงของสถานที่ที่รายการระบุ', note: 'ใช้จุดของศูนย์หรือสถานที่ ไม่ใช่ตำแหน่งร้านหรือทางเข้า'};
  if (placed === 'host' || /host_complex|host_building|landlord_indoor/.test(role)) return {level: 'host', label: 'จุดอ้างอิงของสถานที่ที่ตั้ง', note: 'ไม่ใช่ประตูร้านหรือชั้นที่ตั้ง'};
  if (/^official_retailer_locator_point$|retailer_published|official_locator/.test(role)) {
    return {level: 'official', label: 'จุดร้านจากแหล่งทางการของร้าน', note: /unverified_precision/.test(role) ? 'ความละเอียดของจุดยังไม่ยืนยัน' : 'ตำแหน่งตามที่ร้านเผยแพร่ ยังไม่ได้ลงพื้นที่'};
  }
  if (/association|contact_point|contact_location/.test(role)) return {level: 'provider', label: 'จุดติดต่อตามทำเนียบสมาชิก', note: 'ยังไม่ยืนยันว่าเป็นหน้าร้าน'};
  if (/^osm_|openstreetmap/.test(role)) return {level: 'provider', label: 'จุดสถานที่จาก OpenStreetMap', note: 'ชื่อตรงกับรายการ ไม่ใช่ทางเข้า'};
  if (/manufacturer/.test(role)) return {level: 'official', label: 'จุดร้านตามรายชื่อผู้ผลิต', note: 'ตำแหน่งตามที่ผู้ผลิตเผยแพร่ ยังไม่ได้ลงพื้นที่'};
  if (/google|provider|source_map/.test(role)) return {level: 'provider', label: 'จุดร้านจากแผนที่ออนไลน์ที่แหล่งอ้างถึง', note: 'ชื่อและที่อยู่ตรงกับรายการ ยังไม่ได้ลงพื้นที่'};
  return {level: 'provider', label: 'จุดร้านตามแหล่งข้อมูล', note: 'ยังไม่ได้ลงพื้นที่'};
}

/** What the source says about the shop itself, when it says more than “a source lists it”. */
const SOURCE_STATES = Object.freeze({
  'permanently closed': 'แหล่งระบุว่าปิดแล้ว',
  temporarily_closed: 'แหล่งระบุว่าปิดชั่วคราว',
  announced_not_open: 'แหล่งประกาศว่าจะเปิด ยังไม่ยืนยันว่าเปิดแล้ว',
  historical_current_status_unresolved: 'หลักฐานเก่า ยังไม่พบหลักฐานปัจจุบัน',
  source_listed_temporary_format_dates_unconfirmed: 'แหล่งระบุว่าเป็นร้านชั่วคราว วันที่ยังไม่ยืนยัน',
});

/**
 * A listing's status as the research register states it: it passes the sheet's count rule, or it waits for a check — with
 * the reason. `state` = what the source says about the shop itself (closed, announced, temporary), when it says more than
 * “listed”. A source that still lists a shop is never read as “open”.
 */
export function describeStatus(row = {}) {
  const state = SOURCE_STATES[row.status] || '', apart = !isAdditive(row);
  if (row.cohort !== 'review') {
    return {tone: 'listed', label: 'ผ่านเกณฑ์นับ', reason: '', state, counted: true, apart,
      detail: `${EVIDENCE[row.evidence] || 'แหล่งข้อมูล'}ยังระบุรายการนี้ · ยังไม่ได้ลงพื้นที่`};
  }
  const reason = REVIEW_REASONS[row.review] || 'ทะเบียนวิจัยยังไม่นับ';
  const closed = isClosed(row) || row.review === 'closed';
  const label = row.review === 'duplicate' ? 'รายการซ้ำ' : row.review === 'nested' ? 'ส่วนย่อย' : closed ? 'ปิดถาวร' : 'รอตรวจ';
  // The reason already says it for a closed, an announced and a past listing.
  return {tone: closed ? 'closed' : 'pending', label, reason, state: ['closed', 'planned', 'historical'].includes(row.review) ? '' : state, counted: false, apart, detail: reason};
}

/** Listings in reading order: by brand, each part or duplicate right after the listing it belongs to. `part` marks those. */
export function withParts(rows = []) {
  const ids = new Set(rows.map(r => r.id)), parts = new Map(), out = [];
  for (const r of rows) if (r.parentId && ids.has(r.parentId) && r.parentId !== r.id) { if (!parts.has(r.parentId)) parts.set(r.parentId, []); parts.get(r.parentId).push(r); }
  const placed = new Set();
  const put = (r, part) => { if (placed.has(r.id)) return; placed.add(r.id); out.push({row: r, part}); for (const c of parts.get(r.id) || []) put(c, true); };
  for (const r of rows) if (!(r.parentId && ids.has(r.parentId) && r.parentId !== r.id)) put(r, false);
  for (const r of rows) put(r, false);      // a parent that names its own part as parent: nothing is lost
  return out;
}

/**
 * Overview insights for the Aha block.
 * Returns the top-three area summary plus one "exclusivity" finding computed
 * against all assigned neighborhoods of the selection.
 */
export function buildOverviewInsights(rows = [], geojson, segments = []) {
  const model = buildNeighborhoodChartModel(rows, geojson, segments);
  const byExclusive = [...model.areas].sort((a, b) => b.exclusiveBrands - a.exclusiveBrands || b.brands - a.brands || a.name.localeCompare(b.name));
  const mostExclusive = byExclusive[0] && byExclusive[0].exclusiveBrands > 0 ? byExclusive[0] : null;
  return {
    areaCount: model.areaCount,
    totalPos: model.totalPos,
    totalBrands: model.totalBrands,
    assignedPos: model.assignedPos,
    outsidePos: model.outsidePos,
    ranking: model.areas,
    mostExclusive: mostExclusive ? {id: mostExclusive.id, name: mostExclusive.name, exclusiveBrands: mostExclusive.exclusiveBrands, brands: mostExclusive.brands} : null,
  };
}

/**
 * Full profile of one defined neighborhood within the selected rows.
 * `allRows` are the committed selection (before any single-area focus) so the
 * exclusive/shared comparison keeps the whole selection as its reference.
 */
export function buildNeighborhoodProfile(allRows = [], feature, geojson, centers = [], segments = []) {
  if (!feature) return null;
  const id = areaId(feature), p = feature.properties || {};
  const model = buildNeighborhoodChartModel(allRows, geojson, segments);
  const area = model.areas.find(a => a.id === id);
  const shown = allRows.filter(r => hasPoint(r) && areaId(assignNeighborhood(r, geojson)) === id);
  const members = shown.filter(isAdditive);
  const brandAreas = new Map();
  for (const other of model.areas) for (const brand of other.brandNames) {
    if (!brandAreas.has(brand)) brandAreas.set(brand, []);
    brandAreas.get(brand).push({id: other.id, name: other.name});
  }
  const brandNames = uniq(members.map(r => text(r.brand))).sort((a, b) => a.localeCompare(b));
  const exclusive = brandNames.filter(b => (brandAreas.get(b) || []).length === 1);
  const shared = brandNames.filter(b => (brandAreas.get(b) || []).length > 1).map(b => ({
    brand: b,
    elsewhere: (brandAreas.get(b) || []).filter(a => a.id !== id).map(a => a.name),
  }));
  // Outlets often stand on the street: a row with no venue is counted as such, never as a nameless venue.
  const venueMap = new Map();
  for (const r of members) {
    if (!r.mallId && !text(r.venue)) continue;
    const key = r.mallId || `venue:${text(r.venue)}`;
    if (!venueMap.has(key)) venueMap.set(key, {key, mallId: r.mallId || '', name: text(r.venue), rows: []});
    venueMap.get(key).rows.push(r);
  }
  const venues = [...venueMap.values()].map(v => {
    const center = centers.find(c => c.id === v.mallId) || null;
    return {
      key: v.key, mallId: v.mallId, name: center?.name || v.name, nameEn: center?.nameEn || '',
      type: VENUE_KINDS[center?.kind] || '', pos: v.rows.length, brands: uniq(v.rows.map(r => text(r.brand))).length,
      latitude: center?.latitude ?? v.rows.find(hasPoint)?.latitude ?? null,
      longitude: center?.longitude ?? v.rows.find(hasPoint)?.longitude ?? null,
      source: center?.source || '', rowIds: v.rows.map(r => r.id),
    };
  }).sort((a, b) => b.brands - a.brands || b.pos - a.pos || a.name.localeCompare(b.name));
  const segmentMix = Object.entries(SEGMENTS).map(([sid, name], i) => {
    const rs = members.filter(r => r.segment === sid);
    return {id: sid, name, index: i + 1, brands: uniq(rs.map(r => text(r.brand))).length, pos: rs.length};
  }).filter(s => s.pos > 0).sort((a, b) => b.brands - a.brands || b.pos - a.pos);
  const channels = Object.entries(CHANNELS).map(([cid, name]) => ({id: cid, name, pos: members.filter(r => r.channel === cid).length})).filter(c => c.pos > 0).sort((a, b) => b.pos - a.pos);
  const closed = members.filter(isClosed).length;
  return {
    id, name: p.name || p.nameTh || id, nameEn: p.nameEn || '', status: p.status || '', confidence: p.confidence || '',
    definition: p.definition || '', edges: p.edges || null, sourceURLs: Array.isArray(p.sourceURLs) ? p.sourceURLs : [],
    checkedOn: p.checkedOn || '', boundaryType: p.boundaryType || '', provinceCode: p.provinceCode || '',
    areaM2: Number.isFinite(p.areaM2) ? p.areaM2 : null, nameStatus: p.nameStatus || '', aliases: Array.isArray(p.aliases) ? p.aliases : [],
    pos: members.length, records: shown.length, listed: shown.filter(r => r.cohort === 'listed').length, apart: shown.length - members.length,
    brands: brandNames.length, brandNames, exclusive, shared, venues, segmentMix, channels, closed,
    outsideVenues: members.filter(r => !r.mallId && !text(r.venue)).length,
    rank: area ? model.areas.indexOf(area) + 1 : null, areaCount: model.areaCount, totalBrands: model.totalBrands,
    rowIds: members.map(r => r.id),
  };
}

/** Where else a brand appears inside the selected rows (for the store detail). */
export function buildBrandPresence(rows = [], brand, geojson) {
  const key = text(brand).toLocaleLowerCase();
  const stores = rows.filter(r => isAdditive(r) && text(r.brand).toLocaleLowerCase() === key);
  const areas = uniq(stores.map(r => assignNeighborhood(r, geojson)?.properties?.name || ''));
  return {brand: text(brand), pos: stores.length, venues: uniq(stores.map(r => r.mallId || text(r.venue)).filter(Boolean)).length, areas, stores};
}

/** Detail model for a single listing. `all` = every listing of the register, so its parent and its parts are found whatever the filter. */
export function buildStoreDetail(row, {rows = [], all = rows, geojson, centers = []} = {}) {
  if (!row) return null;
  const area = assignNeighborhood(row, geojson);
  const center = centers.find(c => c.id === row.mallId) || null;
  const siblings = rows.filter(r => r.id !== row.id && hasPoint(r) && hasPoint(row) && Math.abs(r.latitude - row.latitude) < 1e-9 && Math.abs(r.longitude - row.longitude) < 1e-9);
  return {
    row, area: area ? {id: areaId(area), name: area.properties?.name || ''} : null, center,
    status: describeStatus(row), geometry: describeGeometry(row), unverified: isUnverified(row),
    parent: row.parentId ? all.find(r => r.id === row.parentId) || null : null, parts: all.filter(r => r.parentId === row.id && r.id !== row.id),
    segment: SEGMENTS[row.segment] || row.segment || '', channel: CHANNELS[row.channel] || row.channel || '',
    evidence: EVIDENCE[row.evidence] || '',
    presence: buildBrandPresence(rows, row.brand, geojson),
    coLocated: siblings.length,
  };
}

/** Venue (shopping center / host) summary within the selection. */
export function buildVenueProfile(rows = [], {mallId = '', venue = '', centers = [], geojson} = {}) {
  const shown = rows.filter(r => (mallId && r.mallId === mallId) || (!mallId && text(r.venue) === text(venue)));
  if (!shown.length) return null;
  const members = shown.filter(isAdditive);
  const center = centers.find(c => c.id === mallId) || null;
  const area = assignNeighborhood(shown.find(hasPoint) || {}, geojson);
  const segmentMix = Object.entries(SEGMENTS).map(([sid, name], i) => {
    const rs = members.filter(r => r.segment === sid);
    return {id: sid, name, index: i + 1, brands: uniq(rs.map(r => text(r.brand))).length, pos: rs.length};
  }).filter(s => s.pos > 0).sort((a, b) => b.brands - a.brands || b.pos - a.pos);
  return {
    mallId, name: center?.name || text(shown[0].venue), nameEn: center?.nameEn || '', type: VENUE_KINDS[center?.kind] || '',
    externalId: center?.externalId || '', source: center?.source || '',
    province: text(shown[0].province), area: area ? {id: areaId(area), name: area.properties?.name || ''} : null,
    pos: members.length, records: shown.length, listed: shown.filter(r => r.cohort === 'listed').length, apart: shown.length - members.length,
    brands: uniq(members.map(r => text(r.brand))).length, segmentMix,
    rows: [...shown].sort((a, b) => text(a.brand).localeCompare(text(b.brand)) || Number(!isAdditive(a)) - Number(!isAdditive(b))),
    latitude: center?.latitude ?? shown.find(hasPoint)?.latitude ?? null,
    longitude: center?.longitude ?? shown.find(hasPoint)?.longitude ?? null,
  };
}

/** Venues (matched centers or plain venue labels) ranked by distinct brands within the selection. */
export function rankVenues(rows = [], centers = []) {
  const groups = new Map();
  for (const r of rows) {
    if (!isAdditive(r) || (!r.mallId && !text(r.venue))) continue;
    const key = r.mallId || `venue:${text(r.venue)}`;
    if (!groups.has(key)) groups.set(key, {key, mallId: r.mallId || '', venue: text(r.venue), rows: []});
    groups.get(key).rows.push(r);
  }
  return [...groups.values()].map(g => {
    const center = centers.find(c => c.id === g.mallId) || null;
    return {key: g.key, mallId: g.mallId, name: center?.name || g.venue, venue: g.venue, type: VENUE_KINDS[center?.kind] || '', province: text(g.rows[0].province),
      brands: uniq(g.rows.map(r => text(r.brand))).length, pos: g.rows.length};
  }).sort((a, b) => b.brands - a.brands || b.pos - a.pos || a.name.localeCompare(b.name));
}

/** Rows of a neighborhood inside the selection (same assignment as the map). */
export function neighborhoodMembers(rows = [], feature, geojson) {
  if (!feature) return [];
  const id = areaId(feature);
  return rows.filter(r => hasPoint(r) && areaId(assignNeighborhood(r, geojson)) === id);
}

export {summarizeNeighborhoods};
