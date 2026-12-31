/**
 * จังหวัด → เขต/อำเภอ → แขวง/ตำบล and the building of a pin (release 0.3.0): where each listing is counted, what a view says
 * first, the panel in both languages, the address, and the wiring to the shared modules.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MEASURES, filterRows, isAdditive, provinceByName} from '../js/model.js';
import {DATASET} from '../js/dataset.js';
import {districtNames, statedDistrict, placeListings, listingsIn, buildLevel, levelFinding, buildAreaProfile, brandMix, peopleShare, SHARE_MIN} from '../js/area-level.js';
import {levelWords, levelFindingHtml, levelListHtml, renderArea, subareaWords, topBrandWords, peopleWords, provinceWords, levelLoadingHtml} from '../js/area-panel.js';
import {summarizeAreaInsight, summarizeProvinceInsight, PROVINCE_SHARE_MIN, WEAK_SHARE} from '../js/area-insight.js';
import {buildBreadcrumb, breadcrumbText} from '../js/breadcrumb.js';
import {renderStore} from '../js/panel.js';
import {buildStoreDetail} from '../js/profile-model.js';
import {rampLegendHTML} from '../js/scales.js';
import {createSubareaStore, provinceOfCode} from '../js/shell/subareas.js';
import {createCodec} from '../js/shell/url.js';

const read = rel => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8'), json = rel => JSON.parse(read(rel));
const data = json('data/shops.json'), neighborhoods = json('data/neighborhoods.geojson'), app = read('js/app.js');
const THAI = /[ก-ฺเ-๎]/, text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/* Four squares of 0.01 degree side by side: two subdistricts in each of two districts of Bangkok (names and codes are real, shapes are not). */
const square = i => [[[10050000 + i * 1000, 1370000, 1000, 0, 0, 1000, -1000, 0, 0, -1000]]];
const FILE = {schema: 'citymeter-subdistricts/1', province: 'BKK', retrievedOn: '2026-12-01',
  units: [['103901', 'คลองเตยเหนือ', 'Khlong Toei Nuea', 2e6, 100.505, 13.705, square(0)], ['103902', 'คลองตันเหนือ', 'Khlong Tan Nuea', 7e6, 100.515, 13.705, square(1)],
    ['104701', 'บางนา', '', 6e6, 100.525, 13.705, square(2)], ['104702', 'บางนาเหนือ', 'Bang Na Nuea', 6e6, 100.535, 13.705, square(3)]],
  districts: [['1039', 'วัฒนา', 'Vadhana', 9e6, 100.51, 13.705], ['1047', 'บางนา', 'Bang Na', 12e6, 100.53, 13.705]]};
const outlines = async () => { const store = createSubareaStore({fetchJSON: async () => FILE}); await store.ensure('BKK'); return store; };
const segment = data.rows[0].segment;
let k = 0;
const row = (brand, i, district = '', more = {}) => ({id: `r${++k}`, brand, brandId: brand, name: `${brand} ${k}`, venue: '', mallId: '', province: 'Bangkok', district, segment, cohort: 'listed', placed: i == null ? '' : 'own', ...(i == null ? {} : {longitude: 100.505 + i * 0.01, latitude: 13.705}), ...more});
/** Bangkok under the filters: `rows`, the open district. */
const scene = async (rows, district = '', unit = 'รายการ') => { const store = await outlines(), places = placeListings(rows, store, 'BKK'); return {store, places, rows, level: buildLevel(rows, {store, places, province: 'BKK', district, unit}), over: buildLevel(rows, {store, places, province: 'BKK', unit})}; };
const profileOf = (s, code) => buildAreaProfile({area: s.store.find(code), rows: s.rows, places: s.places, level: s.level, overProvince: s.over});

test('a district is read from its official name only: Thai, English, with or without its word, and “เมือง” for the capital', () => {
  const names = districtNames([{code: '4001', name: 'เมืองขอนแก่น', nameEn: 'Mueang Khon Kaen'}, {code: '4005', name: 'ชุมแพ', nameEn: 'Chum Phae'}], 'ขอนแก่น');
  const read = district => statedDistrict({district}, names);
  assert.deepEqual(['อำเภอชุมแพ', 'อ.ชุมแพ', 'ชุมแพ', 'CHUM PHAE', 'เมือง', 'อ.เมือง', 'A.Mueang', 'อำเภอเมืองขอนแก่น'].map(read), ['4005', '4005', '4005', '4005', '4001', '4001', '4001', '4001']);
  assert.deepEqual(['ชุมแพร', 'Muang', 'ต.ในเมือง', '', 'Chumphae'].map(read), ['', '', '', '', ''], 'a near spelling is not a name');
});

test('where a listing is counted: the district it states, else its point; a point elsewhere moves nothing; an unverified point places nothing', async () => {
  const rows = [row('A', 0, 'เขตวัฒนา'), row('A', 1), row('A', 3, 'วัฒนา'), row('A', null, 'บางนา'), row('A', 0, '', {placed: 'unverified'}), row('A', null)];
  const {places, level, over} = await scene(rows, '1039');
  assert.deepEqual(rows.map(r => { const p = places.get(r.id); return [p.district, p.sub, p.why]; }),
    [['1039', '103901', 'point'], ['1039', '103902', 'point'], ['1039', '', 'conflict'], ['1047', '', 'no_point'], ['', '', 'no_point'], ['', '', 'no_point']]);
  assert.deepEqual([over.total, over.n('1039'), over.n('1047'), over.lost], [6, 3, 1, 2]);
  assert.deepEqual([level.total, level.n('103901'), level.n('103902'), level.lost, level.unplaced.conflict], [3, 1, 1, 1, 1], 'the one whose point lies in another district stays in its own, without a subdistrict');
  assert.equal(listingsIn(rows, places, '1039').length, 3); assert.equal(listingsIn(rows, places, '103902').length, 1); assert.equal(listingsIn(rows, places, '').length, 6);
});

test('a level counts listings that enter totals, and every one of them is in an area or named as lost', async () => {
  const rows = [row('A', 0), row('A', 0, '', {nonAdditive: true}), row('B', 1), row('B', 2), row('C', null)], {level, over, places} = await scene(rows, '1039');
  assert.deepEqual([over.total, over.n('1039'), over.n('1047'), over.lost], [4, 2, 1, 1]);
  for (const l of [level, over]) assert.equal([...l.counts.values()].reduce((a, b) => a + b, 0) + l.lost, l.total);
  assert.equal(over.classes.unit, 'รายการ'); assert.ok(over.colorOf('1039') && over.colorOf('1039') !== over.colorOf('1047'));
  assert.equal(listingsIn(rows, places, '1039').length, 3, 'a duplicate is shown, and not counted');
  assert.equal(buildLevel([], {store: createSubareaStore({fetchJSON: async () => FILE}), places: new Map(), province: 'BKK'}), null, 'no outlines, no level');
});

test('the register’s own listings: every row of a province is in exactly one place, and the districts add up to the province', async () => {
  const store = await outlines(), rows = data.rows.filter(r => r.province === 'Bangkok'), places = placeListings(data.rows, store, 'BKK'), level = buildLevel(rows, {store, places, province: 'BKK'});
  assert.equal(places.size, rows.length);
  assert.equal([...level.counts.values()].reduce((a, b) => a + b, 0) + level.lost, rows.filter(isAdditive).length);
});

test('the first finding: where the listings gather, never cut inside a tie; a fraction under ten; what is lost is said', async () => {
  const many = (brand, i, n) => Array.from({length: n}, () => row(brand, i));
  const at = async (rows, d = '1039', unit) => { const s = await scene(rows, d, unit); return {f: levelFinding(s.level), th: levelWords(s.level), en: levelWords(s.level, 'en')}; };
  const lead = await at([...many('A', 0, 9), ...many('B', 1, 3)]);
  assert.equal(lead.f.kind, 'lead'); assert.deepEqual([lead.th.number, lead.th.areas.map(a => [a.short, a.n])], ['75%', [['คลองเตยเหนือ', 9]]]);
  assert.equal(lead.th.text, `ของ${DATASET.nounTh}ที่พบในเขตวัฒนาอยู่ในแขวงเดียว`); assert.equal(lead.th.under, '9 จาก 12 รายการ');
  assert.equal(lead.en.text, `of the ${DATASET.nounEn} found in Vadhana are in one subdistrict`); assert.equal(lead.en.under, '9 of 12 listings');
  const few = await at([...many('A', 0, 3), ...many('B', 1, 1)]);
  assert.deepEqual([few.th.number, few.th.text, few.en.number], ['3 จาก 4', 'รายการในเขตวัฒนาอยู่ในแขวงเดียว', '3 of 4']); assert.ok(few.f.total < SHARE_MIN);
  const both = await at([...many('A', 0, 2), ...many('B', 1, 2)]);
  assert.deepEqual([both.f.kind, both.th.number, both.th.text], ['lead', '4', 'รายการในเขตวัฒนาทั้งหมดอยู่ใน 2 แขวง'], 'two equal areas are named together');
  const lost = await at([row('A', null, 'วัฒนา'), row('B', 3, 'วัฒนา')]);
  assert.deepEqual([lost.f.kind, lost.th.number, lost.th.text], ['lost', '2', 'รายการในเขตวัฒนายังไม่ระบุแขวง']);
  const none = await at([row('A', 2)]);
  assert.deepEqual([none.f.kind, none.th.text], ['none', 'ไม่พบรายการในเขตวัฒนาตามตัวกรองนี้']);
  const outlets = await at([...many('A', 0, 9), ...many('A', 1, 3)], '1039', 'สาขา');
  assert.equal(outlets.th.text, 'ของสาขาที่พบในเขตวัฒนาอยู่ในแขวงเดียว'); assert.match(outlets.en.text, /^of the outlets found/);
  for (const w of [lead, few, both, lost, none, outlets]) assert.doesNotMatch(JSON.stringify([w.en.number, w.en.text, w.en.under]), THAI);
});

test('the share of people: the newest month that the province and each district have, nothing for another kind of series', () => {
  const doc = {measure: {id: 'population'}, areas: {BKK: [['2026-10', 100, 'measured'], ['2026-11', 200, 'measured'], ['2026-12', 300, 'projected']], 'BKK/D/1039': [['2026-10', 10, 'measured'], ['2026-11', 30, 'measured']], 'BKK/D/1047': [['2026-10', 5, 'measured']]}};
  assert.deepEqual(peopleShare(doc, 'BKK', ['1039']), {share: 15, month: '2026-11', people: 30});
  assert.deepEqual(peopleShare(doc, 'BKK', ['1039', '1047']), {share: 15, month: '2026-10', people: 15}, 'one month for all of them');
  assert.equal(peopleShare(doc, 'BKK', ['1050']), null); assert.equal(peopleShare(doc, 'BKK', []), null); assert.equal(peopleShare({...doc, measure: {id: 'vehicles-new'}}, 'BKK', ['1039']), null);
  assert.equal(peopleShare(null, 'BKK', ['1039']), null); assert.equal(peopleWords(null), '');
  assert.match(peopleWords({share: 1.55, people: 3}), /^เทียบกับ 1\.6% ของ/); assert.match(peopleWords({share: 15, people: 3}, 'en'), /^against 15% of the province’s /);
});

test('an open district and an open subdistrict say their share, their brands, their listings and their boundary, in Thai and in English', async () => {
  const rows = [...Array.from({length: 8}, () => row('Alpha', 0)), ...Array.from({length: 3}, () => row('Beta', 0)), row('Gamma', 1), row('Gamma', 3, 'วัฒนา'), row('Delta', 2)], s = await scene(rows, '1039');
  const district = profileOf(s, '1039'), sub = profileOf(s, '103901'), empty = profileOf(await scene([row('A', 0), row('A', null, 'วัฒนา')], '1039'), '103902');
  assert.deepEqual([district.n, district.total, district.rank, district.of, district.records], [13, 14, 1, 2, 13]); assert.deepEqual([sub.n, sub.total, sub.rank, sub.of], [11, 13, 1, 2]);
  assert.deepEqual(brandMix(rows).map(b => [b.brand, b.n]), [['Alpha', 8], ['Beta', 3], ['Gamma', 2], ['Delta', 1]]);
  const th = renderArea({profile: district, foot: 'FOOT'}), en = renderArea({profile: district, lang: 'en'});
  assert.match(text(th), /เขตวัฒนา .* 13 รายการ .* 93% ของจังหวัด/); assert.match(text(th), /แขวงในเขตวัฒนา 2\/2 แขวง 1 คลองเตยเหนือ/); assert.match(text(th), /ไม่ระบุแขวง 1 รายการ พิกัดอยู่คนละเขต 1/);
  for (const brand of ['Alpha', 'Beta', 'Gamma']) assert.ok(th.includes(`data-action="search-brand" data-value="${brand}"`), brand); assert.ok(!th.includes('data-value="Delta"'), 'a brand of another district is not named');
  assert.match(text(th), /ขอบเขตเขต: วัฒนา กรุงเทพมหานคร, CityMETER · FOOT$/); assert.match(th, /data-action="select-subarea" data-id="103901"/);
  assert.match(text(en), /District boundary: Vadhana, Bangkok, CityMETER$/);
  const inside = renderArea({profile: sub}), insideEn = renderArea({profile: sub, lang: 'en'});
  assert.match(text(inside), /85% ของ.*ที่พบในเขตวัฒนาอยู่ในแขวงนี้ 11 จาก 13 รายการ · อันดับ 1 จาก 2 แขวง/); assert.equal(topBrandWords(sub), 'แบรนด์ที่มีมากที่สุด: Alpha 8'); assert.match(inside, /data-action="select-district" data-id="1039"/);
  assert.match(text(inside), /ขอบเขตแขวง: คลองเตยเหนือ เขตวัฒนา กรุงเทพมหานคร, CityMETER$/); assert.doesNotMatch(inside, /subarea-list/, 'a subdistrict holds no smaller area');
  assert.equal(subareaWords(empty).text, 'ยังไม่พบรายการที่ระบุแขวงนี้ได้'); assert.match(subareaWords(empty).under, /อีก 1 รายการของเขตวัฒนายังไม่ระบุแขวง/); assert.match(subareaWords(empty, 'en').under, /^1 listing of Vadhana has no known subdistrict$/);
  for (const html of [en, insideEn, levelLoadingHtml('BKK', 'en'), levelFindingHtml(s.level, {lang: 'en'}), levelListHtml(s.level, {lang: 'en'})]) {
    // Thai is left only where a name has no English, or stands beside its English; both are marked. Group names and the register line go through the page's dictionary.
    const left = html.replace(/<(\w+)[^>]*lang="th"[^>]*>[^<]*<\/\1>/g, '').replace(/<section class="panel-section"><div class="section-heading"><h3>.*?Shop groups.*?<\/section>/s, '').replace(/<div class="register-line">.*?<\/div>/s, '').replace(/<li><button type="button" class="brand-row".*?<\/li>/gs, '').replace(/ (?:aria-label|title)="[^"]*"/g, '');
    assert.doesNotMatch(text(left), THAI);
  }
});

test('the country: provinces lead the finding only when the brands gather in no three neighbourhoods, and no tie is cut', () => {
  const insight = summarizeAreaInsight(data.rows, neighborhoods), p = summarizeProvinceInsight(insight, data.rows);
  if (insight.share >= WEAK_SHARE) assert.equal(p, null, 'three neighbourhoods say it');
  if (p) {
    const by = new Map(); for (const r of data.rows.filter(isAdditive)) if (r.province) by.set(provinceByName(r.province).th, (by.get(provinceByName(r.province).th) || 0) + 1);
    const top = [...by.values()].sort((a, b) => b - a);
    assert.deepEqual(p.areas.map(a => a.pos), top.slice(0, 3)); assert.ok(top[3] < top[2]); assert.equal(p.pos, top[0] + top[1] + top[2]); assert.equal(p.total, data.rows.filter(isAdditive).length);
    assert.match(provinceWords(p).text, /^ของ.*ที่พบอยู่ใน 3 จังหวัดนี้$/); assert.doesNotMatch(provinceWords(p, 'en').text, THAI);
  }
  const weak = {areas: [{}], totalBrands: 40, share: 5}, rows = (...n) => n.flatMap((c, i) => Array.from({length: c}, (_, j) => ({id: `${i}-${j}`, brand: 'x', province: ['Bangkok', 'Chon Buri', 'Phuket', 'Krabi', 'Trang'][i]})));
  assert.equal(summarizeProvinceInsight(weak, rows(9, 5, 3, 3)), null, 'a province is not named while another with the same number is left out');
  assert.equal(summarizeProvinceInsight(weak, rows(9, 5, 4)), null, `fewer than ${PROVINCE_SHARE_MIN} listings`);
  assert.deepEqual(summarizeProvinceInsight(weak, rows(9, 5, 4, 3)).areas.map(a => a.id), ['BKK', 'CBI', 'PKT']);
  assert.equal(summarizeProvinceInsight({...weak, share: WEAK_SHARE}, rows(9, 5, 4, 3)), null);
  assert.equal(MEASURES.listings.field, 'pos', 'the map then counts what the finding counts');
});

test('the address of a district and a subdistrict: the official code, its province from the code, and the crumbs above it', async () => {
  const setup = app.match(/createCodec\(\{([\s\S]*?)\}\), \{onPop/)[1];
  assert.match(setup, /levels: \['P', 'D', 'S'\], place: \{province: 'province', D: 'district', S: 'sub'\}, provinceOf: provinceOfCode/);
  const codec = createCodec({dataset: 'x', levels: ['P', 'D', 'S'], place: {province: 'province', D: 'district', S: 'sub'}, provinceOf: provinceOfCode, items: {store: 'store'}, filters: ['search']});
  for (const [own, at] of [[{district: '1039'}, 'BKK/D/1039'], [{sub: '103902'}, 'BKK/S/103902'], [{sub: '103902', store: 'S1', search: 'q'}, 'BKK/S/103902']]) {
    const out = codec.encode(new URLSearchParams(own)); assert.equal(out.get('at'), at); assert.equal(out.has('f.province'), false);
    assert.deepEqual(Object.fromEntries(codec.decode(out).own), own);
  }
  const store = await outlines(), district = store.find('1039'), sub = store.find('103902');
  assert.equal(breadcrumbText(buildBreadcrumb({provinceName: 'Bangkok', district, sub})), 'ประเทศไทย › กรุงเทพมหานคร › เขตวัฒนา › แขวงคลองตันเหนือ');
  const crumbs = buildBreadcrumb({provinceName: 'Bangkok', district, area: {id: 'N1', properties: {name: 'ย่าน'}}, venue: {id: 'V1', label: 'Mall', province: 'Bangkok'}});
  assert.deepEqual(crumbs.map(c => c.level), ['country', 'province', 'area', 'site'], 'a neighbourhood is never written under a district'); assert.match(crumbs[2].href, /BKK\/D\/1039/);
});

test('the page wires the shared modules: outlines one province at a time, one source of pins, the building of every pin', () => {
  assert.match(app, /createSubareaStore\(\{fetchJSON: outlineJSON, onLoad: onOutlines, onError: onOutlinesFailed\}\)/); assert.match(app, /const AREA_WAIT_MS = 8000;/);
  assert.match(app, /installPlaceBuildings\(map, \{\n    fetchJSON, beforeId: MASSING_BEFORE/); assert.doesNotMatch(app, /reachM/, 'the shared reach of 25 m');
  assert.match(app, /const LIT_MIN_ZOOM = LIT_ZOOM, LIT_MAX = matchMedia\('\(max-width: 760px\)'\)\.matches \? LIT_PHONE : LIT_MOST;/); assert.match(app, /const standsAlone = r => Boolean\(r\) && !r\.mallId && hasPoint\(r\);/);
  assert.ok(app.indexOf('state.placeBuildings = installPlaceBuildings') < app.indexOf('state.xray = installVenueXray'), 'the x-ray of the open building is the last 3D layer');
  const html = read('index.html');
  for (const m of ['js/area-level.js', 'js/area-panel.js', 'js/shell/subareas.js']) assert.match(html, new RegExp(`"\\./${m.replace(/\./g, '\\.')}": "\\./${m.replace(/\./g, '\\.')}\\?v=`));
  assert.match(html, /<link rel="stylesheet" href="subareas\.css\?v=/);
  assert.match(rampLegendHTML({levels: [1], lut: ['#fff'], ticks: [], steps: 1, min: 1, max: 1}, {unknown: 'ยังไม่ทราบ'}), /legend-unknown.*ยังไม่ทราบ/);
});

test('the card of a listing says which building is its own, and links the areas it stands in', () => {
  const r = data.rows.find(x => x.province && Number.isFinite(x.latitude)), d = buildStoreDetail(r, {rows: data.rows, all: data.rows, geojson: neighborhoods, centers: data.centers});
  const html = renderStore(d, {building: 'อาคารที่หมุดตั้งอยู่', place: '<b>PLACE</b>'});
  assert.match(html, /<dt>อาคาร<\/dt><dd id="store-building" aria-live="polite">อาคารที่หมุดตั้งอยู่<\/dd>/); assert.ok(html.includes('<b>PLACE</b>'));
  assert.ok(html.includes(`data-action="select-province" data-id="${provinceByName(r.province).code}"`)); assert.doesNotMatch(renderStore(d), /store-building/, 'a listing without a point has no building');
  assert.match(renderStore(d, {building: 'x', lang: 'en'}), /<dt>Building<\/dt>/);
});

test('filters inside an area count the same rows as the whole page: the rows of an area are a part of the filtered rows', async () => {
  const store = await outlines(), places = placeListings(data.rows, store, 'BKK');
  for (const f of [{}, {cohort: 'listed'}, {segment}]) { const rows = filterRows(data.rows, {...f, province: 'Bangkok'}), inside = listingsIn(rows, places, '1039'); assert.ok(inside.every(r => rows.includes(r))); assert.ok(inside.length <= rows.length); }
});
