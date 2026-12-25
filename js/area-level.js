/**
 * จังหวัด → เขต/อำเภอ → แขวง/ตำบล in a demo of this kind (release 0.3.0; citymeter-shell js/shell/subareas.js).
 *
 * Pure: which district and subdistrict each listing is in, what an open area shows, and the first finding of each view.
 * The outlines are the family's (CityMETER · Administrative Area, one province at a time); without them the page stays at
 * province level, as before.
 *
 * Where a listing is: its own district field, when it is an official name of a district of its province (never a near
 * spelling), else the district its point stands in. Its subdistrict is the one its point stands in, when that lies in the
 * same district; a listing without a usable point, or with a point elsewhere, stays in its district as “ไม่ระบุแขวง/ตำบล”.
 * A point the register has not verified places nothing.
 * What these levels count: listings that enter totals (one brand's outlets when the filters leave one brand). Brands are
 * not added up here: a share of a district and a number per square kilometre are only true of listings.
 */
import {SEGMENTS, hasPoint, isAdditive, isUnverified, provinceByName} from './model.js';
import {buildCountClasses, classify} from './scales.js';
import {leadingGroups} from './area-insight.js';
import {assignSubareas} from './shell/subareas.js';

const text = v => String(v ?? '').trim();
const plain = v => text(v).replace(/^(?:อำเภอ|อ\.|เขต|A\.|Amphoe\s|Khet\s)\s*/i, '').trim();

/** The official names of a province's districts → their codes: Thai, English, and “เมือง” for the district of the capital. */
export function districtNames(districts = [], provinceTh = '') {
  const names = new Map();
  for (const d of districts) { names.set(d.name, d.code); if (d.nameEn) names.set(d.nameEn.toLowerCase(), d.code); }
  const capital = provinceTh && names.get(`เมือง${provinceTh}`);
  if (capital) for (const short of ['เมือง', 'mueang']) names.set(short, capital);
  return names;
}
/** The district a listing states, as a code: an exact official name, or ''. */
export const statedDistrict = (row, names) => { const name = plain(row.district); return name ? names.get(name) || names.get(name.toLowerCase()) || '' : ''; };

/** Where every listing of a province is: Map(row id → {district, sub, why}); '' for what nobody can say. */
export function placeListings(rows, store, province) {
  const own = rows.filter(r => provinceByName(r.province)?.code === province), names = districtNames(store.districtsOf(province), provinceByName(own[0]?.province)?.th);
  const {placeOf} = assignSubareas(own, store, {provinceOf: () => province, districtOf: r => statedDistrict(r, names), pointOf: r => (hasPoint(r) && !isUnverified(r) ? [r.longitude, r.latitude] : null)});
  return new Map(own.map(r => { const p = placeOf.get(r); return [r.id, {district: p.district, sub: p.code, why: p.why}]; }));
}

/** Is a listing in a district (4 digits) or a subdistrict (6 digits)? */
export const isIn = (row, places, code) => { const p = places.get(row.id); return Boolean(p) && (code.length === 6 ? p.sub === code : p.district === code); };
/** The listings of an open district or subdistrict; all of them when none is open. */
export const listingsIn = (rows, places, code) => (code ? rows.filter(r => isIn(r, places, code)) : rows);

/**
 * The areas of one level under the filters: the districts of a province, or the subdistricts of the open district.
 * {level: 'D' | 'S', areas, rows, total, counts: Map(code → listings), n(code), colorOf(code), classes, zeroCount,
 *  unplaced: {noPoint, outside, conflict}, lost, above (the open district, null for a province), province, unit}
 * `total` and the lists are listings that enter totals; `lost`: how many of them stand in no area of this level.
 */
export function buildLevel(rows, {store, places, province, district = '', unit = 'รายการ'} = {}) {
  const above = district ? store.find(district) : null, areas = above ? above.units : store.districtsOf(province);
  if (!areas.length) return null;
  const members = listingsIn(rows, places, district).filter(isAdditive), counts = new Map(areas.map(a => [a.code, 0])), unplaced = {noPoint: 0, outside: 0, conflict: 0};
  for (const r of members) {
    const p = places.get(r.id) || {why: 'no_point'}, code = above ? p.sub : p.district;
    if (counts.has(code)) counts.set(code, counts.get(code) + 1);
    else unplaced[p.why === 'conflict' ? 'conflict' : p.why === 'outside' ? 'outside' : 'noPoint']++;
  }
  const classes = buildCountClasses([...counts.values()], {unit}), n = code => counts.get(code) || 0;
  return {level: above ? 'S' : 'D', areas, rows: members, total: members.length, counts, n, colorOf: code => classify(n(code), classes).fill, classes, zeroCount: [...counts.values()].filter(v => !v).length,
    unplaced, lost: unplaced.noPoint + unplaced.outside + unplaced.conflict, above, province, unit};
}

/**
 * The part of its province's people that some of its districts hold, in the newest month measured for the province and for
 * each of them: {share, month, people}; null without one (js/trend-view.js: the packs of people hold districts).
 */
export function peopleShare(doc, province, districts) {
  if (!/^population/.test(doc?.measure?.id || '') || !districts.length) return null;
  const known = at => new Map((doc.areas?.[at] || []).filter(p => (p[2] === 'measured' || p[2] === 'preliminary') && p[1] > 0).map(p => [p[0], p[1]]));
  const whole = known(province), parts = districts.map(code => known(`${province}/D/${code}`));
  const month = [...whole.keys()].sort().reverse().find(m => parts.every(p => p.has(m)));
  if (!month) return null;
  const people = parts.reduce((sum, p) => sum + p.get(month), 0);
  return {share: (people / whole.get(month)) * 100, month, people};
}

/** Fewer listings than this: the fraction says it, a percentage would only look more exact. */
export const SHARE_MIN = 10;
/**
 * First finding of a level: where its listings gather. {kind, n, total, share, areas: [{area, n}], held (areas with a listing), of}
 *   none · lost (no listing has an area) · lead (at most three areas that hold most, never cut inside a tie) · spread (too
 *   many areas share the top number)
 */
export function levelFinding(level) {
  const held = level.areas.filter(a => level.n(a.code) > 0), base = {total: level.total, held: held.length, of: level.areas.length};
  if (!level.total) return {...base, kind: 'none', n: 0, areas: []};
  if (!held.length) return {...base, kind: 'lost', n: level.lost, areas: []};
  const lead = leadingGroups(held.map(a => ({id: a.code, name: a.name, pos: level.n(a.code), area: a})), level.total), n = lead.reduce((sum, g) => sum + g.pos, 0);
  if (!lead.length) return {...base, kind: 'spread', n: level.total - level.lost, most: Math.max(...held.map(a => level.n(a.code))), areas: []};
  return {...base, kind: 'lead', n, share: (n / level.total) * 100, areas: lead.map(g => ({area: g.area, n: g.pos}))};
}

/** Brands of some listings, the most listings first: [{brand, n}]. */
export function brandMix(rows) {
  const by = new Map();
  for (const r of rows) if (isAdditive(r)) by.set(r.brand, (by.get(r.brand) || 0) + 1);
  return [...by].map(([brand, n]) => ({brand, n})).sort((a, b) => b.n - a.n || a.brand.localeCompare(b.brand, 'th'));
}

/**
 * Everything the panel says of an open district or subdistrict. `rows`: the listings under the filters of the whole
 * province; `level`: the level inside the open district; `overProvince`: the level of its province.
 */
export function buildAreaProfile({area, rows, places, level, overProvince}) {
  if (!area) return null;
  const shown = listingsIn(rows, places, area.code), members = shown.filter(isAdditive), sub = area.level === 'S', base = sub ? level : overProvince;
  const order = [...base.areas].sort((a, b) => base.n(b.code) - base.n(a.code)), n = members.length, mix = brandMix(members);
  const segments = Object.entries(SEGMENTS).map(([id, name], i) => { const rs = members.filter(r => r.segment === id); return {id, name, index: i + 1, brands: new Set(rs.map(r => r.brand)).size, pos: rs.length}; }).filter(s => s.pos).sort((a, b) => b.brands - a.brands || b.pos - a.pos);
  return {
    area, above: sub ? level.above : null, province: area.province, shown, members, n, total: base.total, share: base.total ? (n / base.total) * 100 : 0, unit: base.unit,
    rank: n ? order.findIndex(a => base.n(a.code) === n) + 1 : 0, tied: n ? order.filter(a => base.n(a.code) === n).length > 1 : false, of: base.areas.length, lost: base.lost,
    records: shown.length, listed: shown.filter(r => r.cohort === 'listed').length, apart: shown.length - members.length,
    brands: mix, topBrands: leadingGroups(mix.map(b => ({id: b.brand, name: b.brand, pos: b.n})), n), segments, finding: sub ? null : levelFinding(level), level: sub ? null : level,
  };
}
