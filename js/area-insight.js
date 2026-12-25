/**
 * First Aha: the top three fixed neighborhoods by distinct brands.
 *
 * Numerator = union of brand labels across the three areas (a brand spanning
 * two areas counts once). Denominator = distinct brands in the whole filtered
 * base, including rows outside every defined boundary. Snapshot values in the
 * handoff JSON are regression fixtures, never UI constants. Duplicates and parts
 * of a listed place stay out of both.
 *
 * When the filters leave one brand, “100% of brands” says nothing: the finding is
 * then about that brand's outlets (summarizeOutletInsight). When the brands do not
 * gather, the finding names provinces (summarizeProvinceInsight).
 */
import {hasPoint, isAdditive, provinceByName} from './model.js';
import {assignNeighborhood, summarizeNeighborhoods} from './neighborhoods.js';

const safeRows = rows => (Array.isArray(rows) ? rows : []);
const safeGeoJSON = geojson => (geojson?.type === 'FeatureCollection' && !Array.isArray(geojson.features) ? null : geojson);
const areaId = feature => feature?.properties?.id ?? feature?.id;

/** Intersect a selected row set with fixed neighborhoods, assigning each point once. */
export function filterAreaRows(rows, geojson, areaIdsSet) {
  if (!(areaIdsSet instanceof Set) || !areaIdsSet.size) return [];
  const boundaries = safeGeoJSON(geojson);
  return safeRows(rows).filter(row => {
    if (!hasPoint(row)) return false;
    const feature = assignNeighborhood(row, boundaries);
    return !!feature && areaIdsSet.has(areaId(feature));
  });
}

/** Top three neighborhoods by distinct brands within the supplied selection. */
export function summarizeAreaInsight(rows = [], geojson) {
  const selected = safeRows(rows).filter(isAdditive);
  const summaries = summarizeNeighborhoods(selected.filter(hasPoint), safeGeoJSON(geojson))
    .sort((a, b) => b.brands - a.brands || b.pos - a.pos || String(a.id).localeCompare(String(b.id)));
  const areas = summaries.slice(0, 3), areaIds = areas.map(area => area.id);
  // Fixed assignment makes these row sets disjoint; a brand can still span several areas.
  const members = areas.flatMap(area => area.rows);
  const brands = new Set(members.map(row => row.brand)).size;
  const totalBrands = new Set(selected.map(row => row.brand)).size;
  return {
    areas, areaIds, brands, totalBrands,
    share: totalBrands ? (brands / totalBrands) * 100 : 0,
    pos: members.length, totalPos: selected.length,
    assignedPos: summaries.reduce((sum, area) => sum + area.pos, 0),
  };
}

/** Below this share of the brands, three neighbourhoods say little about the selection (shops of one branch each, networks of the whole country). */
export const WEAK_SHARE = 25;
/** Fewer listings than this state no share of a province. */
export const PROVINCE_SHARE_MIN = 20;

/**
 * First finding of the whole country where the brands do not gather in three neighbourhoods (at the owner's request,
 * release 0.3.0): the three provinces with most listings and their share of all of them. `insight` = summarizeAreaInsight
 * of the same rows. Null where it would say nothing: the brands do gather, one brand is left, too few listings, or no three
 * provinces lead the rest (a province is never named while another with the same number is left out). Inside a province the
 * finding names districts instead (js/area-level.js).
 */
export function summarizeProvinceInsight(insight, rows = []) {
  if (!insight.areas.length || insight.totalBrands < 2 || insight.share >= WEAK_SHARE) return null;
  const counted = safeRows(rows).filter(isAdditive), groups = new Map();
  if (counted.length < PROVINCE_SHARE_MIN) return null;
  for (const r of counted) {
    const at = provinceByName(r.province);
    if (at) { const g = groups.get(at.code) || {id: at.code, name: at.th, nameEn: at.en, pos: 0}; g.pos++; groups.set(at.code, g); }
  }
  const sorted = [...groups.values()].sort((a, b) => b.pos - a.pos || a.name.localeCompare(b.name, 'th')), areas = sorted.slice(0, 3);
  if (sorted.length <= areas.length || sorted[areas.length].pos === areas.at(-1).pos) return null;
  const pos = areas.reduce((n, g) => n + g.pos, 0);
  return {areas, pos, total: counted.length, share: (pos / counted.length) * 100, provinceCount: sorted.length};
}

/**
 * One brand, and more neighbourhoods share the top number than the three the finding would name: “these three” would be a
 * chance pick, so no focus on them is offered. `areas` = the area model's areas (map-layers.js).
 */
export const chanceTop = (insight, areas = []) => insight.areas.length > 0 && areas.filter(a => a.pos >= insight.areas.at(-1).pos).length > insight.areas.length;

/** Below this many outlets no share is stated: the outlets are listed. */
export const OUTLET_SHARE_MIN = 3;

/**
 * The fewest leading groups (at most three) that hold at least half of `total`, never cut inside a tie — a group is not
 * named while another with the same number is left out. Empty when more than three groups share the top number.
 */
export function leadingGroups(groups, total) {
  const sorted = [...groups].sort((a, b) => b.pos - a.pos || String(a.name).localeCompare(String(b.name), 'th') || String(a.id).localeCompare(String(b.id)));
  let best = [];
  for (let k = 1; k <= Math.min(3, sorted.length); k++) {
    if (k < sorted.length && sorted[k - 1].pos === sorted[k].pos) continue;
    best = sorted.slice(0, k);
    if (best.reduce((sum, g) => sum + g.pos, 0) * 2 >= total) break;
  }
  return best;
}

/**
 * First finding when one brand is left (at the owner's request, release 0.2.0): where that brand's outlets are.
 * `kind`: one (a single outlet: its place is named — the venue when there is one, and the province — never a share) ·
 * list (two outlets — they are named with their places, no share) · share (`pos` of `total` outlets in the leading
 * areas) · all (every outlet is in the areas named) · spread (too many areas tie at the top: how many areas, and the
 * most any of them holds) · place (one province and no neighbourhood to tell them apart).
 * The areas are provinces; when the outlets share one province, its neighbourhoods. Outlets = the same rows the panel's
 * total counts.
 */
export function summarizeOutletInsight(rows = [], geojson) {
  const counted = safeRows(rows).filter(isAdditive), total = counted.length;
  if (!total) return null;
  const group = (list, idOf, nameOf) => {
    const map = new Map();
    for (const r of list) { const id = idOf(r); if (!id) continue; const g = map.get(id) || {id, name: nameOf(r), pos: 0}; g.pos++; map.set(id, g); }
    return [...map.values()];
  };
  const provinces = group(counted, r => provinceByName(r.province)?.code || '', r => provinceByName(r.province)?.th || '');
  const base = {brand: counted[0].brand, total, noProvince: counted.filter(r => !r.province).length};
  if (total < OUTLET_SHARE_MIN) return {...base, kind: total === 1 ? 'one' : 'list', rows: counted, areas: [], pos: total, level: 'province', areaCount: provinces.length, venue: total === 1 ? counted[0].venue || '' : '', province: provinces.length === 1 ? provinces[0] : null};
  let level = 'province', groups = provinces, province = null;
  if (provinces.length === 1) {
    province = provinces[0];
    const feature = r => assignNeighborhood(r, safeGeoJSON(geojson));
    const hoods = group(counted, r => String(areaId(feature(r)) ?? ''), r => feature(r)?.properties?.name || '');
    if (!hoods.length) return {...base, kind: 'place', level, areas: provinces, pos: province.pos, areaCount: 1, province};
    level = 'neighborhood'; groups = hoods;
  }
  if (!groups.length) return {...base, kind: 'place', level, areas: [], pos: 0, areaCount: 0, province};
  const areas = leadingGroups(groups, total), most = Math.max(...groups.map(g => g.pos));
  if (!areas.length) return {...base, kind: 'spread', level, areas: [], pos: groups.reduce((sum, g) => sum + g.pos, 0), areaCount: groups.length, most, even: groups.every(g => g.pos === most), province};
  const pos = areas.reduce((sum, g) => sum + g.pos, 0);
  return {...base, kind: pos === total ? 'all' : 'share', level, areas, pos, share: (pos / total) * 100, areaCount: groups.length, province};
}
