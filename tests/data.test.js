/**
 * The built data against the research master's export and the page's own vocabulary (docs/new-demo/STARTER.md §6), and the
 * rule of release 0.2.0: every listing of the register is in the default view with its status; duplicates and parts of a
 * listed place are shown and enter no total; a point the master has not selected or checked says so; nothing is published
 * that the page does not read; every code a row carries has its words.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {filterRows, summarize, pointFeatures, toCSV, hasPoint, isAdditive, isUnverified, safeURL, isClosed, cohortOptions, cohortLabel, COHORTS, DEFAULT_COHORT, SEGMENTS, SEGMENT_SHORT, CHANNELS, EVIDENCE, REVIEW_REASONS, PROVINCES, provinceByName} from '../js/model.js';
import {buildProvinceModel} from '../js/provinces.js';
import {buildAreaModel} from '../js/map-layers.js';
import {buildStoreDetail, buildVenueProfile, describeGeometry, describeStatus, withParts, APART_LABEL, UNVERIFIED_LABEL} from '../js/profile-model.js';
import {pinWords} from '../js/pins.js';
import {registerLine, renderOverview, renderStore, sourceLink, statusNotes} from '../js/panel.js';
import {DATASET, THEME_KEY, CONTEXT} from '../js/dataset.js';

const read = rel => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const data = JSON.parse(read('data/shops.json'));
const report = JSON.parse(read('data/build-report.json'));
const config = JSON.parse(read('scripts/dataset.json'));
const neighborhoods = JSON.parse(read('data/neighborhoods.geojson')), provinces = JSON.parse(read('data/provinces.geojson'));
const KEYS = Object.keys(SEGMENTS);
const STATUSES = new Set(['source_listed_not_field_verified', 'historical_current_status_unresolved', 'source_listed_temporary_format_dates_unconfirmed', 'announced_not_open', 'temporarily_closed', 'permanently closed']);
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);

const rows = [
  {id: 'a', brand: 'A', name: 'A Fashion Island', venue: 'One', mallId: 'm1', segment: KEYS[0], cohort: 'listed', province: 'Bangkok', district: 'คันนายาว', latitude: 13.74, longitude: 100.53},
  {id: 'b', brand: 'A', venue: 'One', mallId: 'm1', segment: KEYS[0], cohort: 'listed', province: 'Bangkok', latitude: 13.74, longitude: 100.53},
  {id: 'c', brand: 'B', venue: '', segment: KEYS.at(-1), cohort: 'listed', province: 'Chiang Mai', latitude: 18.79, longitude: 98.98, placed: 'unverified'},
  {id: 'd', brand: 'C', venue: 'Old', segment: KEYS.at(-1), cohort: 'review', review: 'held', province: '', latitude: null, longitude: null},
  {id: 'e', brand: 'A', name: 'A part of a', venue: 'One', mallId: 'm1', segment: KEYS[0], cohort: 'review', review: 'nested', nonAdditive: true, parentId: 'a', province: 'Bangkok', latitude: 13.74, longitude: 100.53},
];

test('the default view shows every listing; the count rule, the waiting ones, each reason and “no province” are one choice away', () => {
  assert.equal(DEFAULT_COHORT, 'all');
  assert.deepEqual(Object.keys(COHORTS), ['all', 'listed', 'review', 'noprovince']);
  assert.deepEqual(filterRows(rows).map(r => r.id), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(filterRows(rows, {cohort: 'listed'}).map(r => r.id), ['a', 'b', 'c']);
  assert.deepEqual(filterRows(rows, {cohort: 'review'}).map(r => r.id), ['d', 'e']);
  assert.deepEqual(filterRows(rows, {cohort: 'review:nested'}).map(r => r.id), ['e']);
  assert.deepEqual(filterRows(rows, {cohort: 'noprovince'}).map(r => r.id), ['d']);
  assert.deepEqual(cohortOptions(rows).map(o => o.value), ['all', 'listed', 'review', 'noprovince', 'review:held', 'review:nested']);
  for (const {value, label} of cohortOptions(data.rows)) { assert.ok(label && label === cohortLabel(value), value); assert.ok(filterRows(data.rows, {cohort: value}).length > 0, `${value} leaves rows`); }
});

test('the built data keeps every row of the export, and the default view holds every one of them', () => {
  const {meta} = data;
  assert.equal(data.rows.length, meta.records);
  assert.equal(meta.records + sum(report.counts.skipped || {}), meta.master.rows, 'every row of the export is in the file or named as skipped');
  assert.equal(filterRows(data.rows).length, meta.records, 'nothing sits behind a switch');
  assert.equal(filterRows(data.rows, {cohort: 'listed'}).length, meta.listed);
  assert.equal(filterRows(data.rows, {cohort: 'review'}).length, meta.review);
  assert.equal(filterRows(data.rows, {cohort: 'noprovince'}).length, meta.noProvince);
  assert.equal(meta.listed + meta.review, meta.records);
  assert.equal(meta.withProvince + meta.noProvince, meta.records);
  assert.ok(meta.listed > 0, 'the count rule accepts rows');
  assert.equal(new Set(data.rows.map(r => r.id)).size, data.rows.length, 'one row per listing id');
  assert.equal(report.masterExportSha256, meta.master.exportSha256);
  assert.match(meta.master.exportSha256, /^[0-9a-f]{64}$/);
  assert.match(meta.readOn, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(meta.unit, {th: 'รายการในทะเบียนวิจัย', en: 'listing in the research register'});
  assert.equal(meta.registryId, config.registryId);
  assert.equal(meta.productId, DATASET.key);
  const ids = new Set(data.rows.map(r => r.id));
  for (const r of data.rows) {
    assert.ok(SEGMENTS[r.segment], `${r.id} segment ${r.segment}`);
    assert.ok(CHANNELS[r.channel], `${r.id} channel ${r.channel}`);
    assert.ok(EVIDENCE[r.evidence], `${r.id} evidence ${r.evidence}`);
    assert.ok(STATUSES.has(r.status), `${r.id} status ${r.status}`);
    assert.ok(r.brand && r.brandId, `${r.id} has a brand`);
    assert.ok(!r.province || provinceByName(r.province), `${r.id} province ${r.province}`);
    if (r.cohort === 'listed') { assert.ok(r.province, `${r.id}: a counted row names its province`); assert.equal(r.review, ''); assert.ok(!isClosed(r)); assert.ok(isAdditive(r) || r.parentId, `${r.id}: a counted row enters totals, unless it names another row as its record`); }
    else assert.ok(REVIEW_REASONS[r.review], `${r.id} review ${r.review}`);
    if (['duplicate', 'nested'].includes(r.review)) assert.ok(!isAdditive(r), `${r.id}: a ${r.review} row enters no total`);
    if (r.parentId) { assert.ok(ids.has(r.parentId) && r.parentId !== r.id, `${r.id}: its parent is in the file`); assert.ok(!isAdditive(r), r.id); }
    if (hasPoint(r)) {
      assert.ok(r.longitude > 97 && r.longitude < 106 && r.latitude > 5 && r.latitude < 21, `${r.id} lies in Thailand`);
      assert.ok(['own', 'host', 'venue', 'unverified'].includes(r.placed), `${r.id} placed ${r.placed}`);
      assert.ok(r.province, `${r.id}: a point is drawn only in the row's own province`);
      if (r.placed === 'unverified') assert.notEqual(r.provinceFrom, 'point', `${r.id}: an unverified point never gives the province`);
    } else assert.equal(r.placed, '', `${r.id}: no point, no kind`);
    for (const field of ['phone', 'telephone', 'address', 'email', 'notes']) assert.equal(r[field], undefined, `${r.id} carries no ${field}`);
    assert.ok(['', 'venue', 'venue_named', 'point', 'address'].includes(r.provinceFrom), `${r.id} provinceFrom ${r.provinceFrom}`);
    if (r.provinceFrom) assert.ok(r.province, `${r.id}: a basis without a province`);
    assert.doesNotMatch(r.name, /,[^,]*,[^,]*(?<!\d)[1-9]\d{4}\s*$/, `${r.id}: an address stands in for the name`);
    assert.ok(r.name, `${r.id} has a name`);
    for (const field of ['geometryRole', 'geometryStatus', 'sourceType']) assert.doesNotMatch(String(r[field] || ''), /\s\S+\s\S+\s\S+\s/, `${r.id} ${field} is a word of the master's vocabulary, not a sentence`);
    for (const field of ['source', 'statusSource', 'coordinateSource']) {
      assert.ok(!r[field] || (r[field].startsWith('https://') && !/(docs|drive|sheets)\.google\.com/.test(r[field])), `${r.id} ${field}`);
      assert.ok(!(r[field] && r[`${field}Site`]), `${r.id} ${field}: a site's name stands in place of a link, never beside one`);
      assert.equal(Boolean(r[`${field}Site`]), Boolean(r[`${field}Withheld`]), `${r.id} ${field}: a withheld link names its site and the reason`);
    }
  }
  assert.equal(sum(report.provinceFrom), meta.records, 'every row says where its province comes from');
  assert.equal(report.provinceFrom.none || 0, meta.noProvince);
  assert.equal(PROVINCES.length, 77);
});

test('area totals and brand counts leave out duplicates and parts of a listed place, and nothing else', () => {
  const {meta} = data, all = filterRows(data.rows), counted = all.filter(isAdditive);
  const s = summarize(all, data.centers);
  assert.equal(all.length - counted.length, meta.nonAdditive);
  assert.deepEqual([s.records, s.listed, s.pos, s.apart, s.noProvince], [meta.records, meta.listed, counted.length, meta.nonAdditive, counted.filter(r => !r.province).length]);
  assert.equal(s.brands, meta.brands);
  const pm = buildProvinceModel(all, provinces), am = buildAreaModel(all, neighborhoods);
  assert.equal(pm.provinces.reduce((n, p) => n + p.pos, 0), counted.filter(r => r.province).length, 'the provinces add up to the listings with a province that enter totals');
  assert.equal(pm.provinces.reduce((n, p) => n + p.pos, 0), meta.inTotals);
  assert.equal(am.areas.reduce((n, a) => n + a.pos, 0), counted.filter(r => r.areaId).length);
  // the fixture: “e” is a part of “a”
  assert.deepEqual([summarize(rows, [{id: 'm1', name: 'One'}]).pos, summarize(rows, []).records, summarize(rows, []).apart], [4, 5, 1]);
  assert.equal(buildProvinceModel(rows, provinces).provinces.find(p => p.code === 'BKK').pos, 2);
});

test('a duplicate or a part is shown beside the listing it belongs to, with its label', () => {
  assert.deepEqual(withParts([rows[4], rows[0], rows[2]]).map(x => [x.row.id, x.part]), [['a', false], ['e', true], ['c', false]]);
  assert.deepEqual(withParts(data.rows).map(x => x.row.id).sort(), data.rows.map(r => r.id).sort(), 'ordering loses no listing');
  const part = describeStatus(rows[4]);
  assert.deepEqual([part.label, part.counted, part.apart], ['ส่วนย่อย', false, true]);
  assert.ok(statusNotes(part).includes(APART_LABEL));
  const venue = buildVenueProfile(rows, {mallId: 'm1', centers: [{id: 'm1', name: 'One', kind: 'mall'}]});
  assert.deepEqual([venue.records, venue.pos, venue.apart, venue.rows.length], [3, 2, 1, 3]);
  const parent = buildStoreDetail(rows[0], {rows, all: rows}), child = buildStoreDetail(rows[4], {rows: [], all: rows});
  assert.deepEqual(parent.parts.map(r => r.id), ['e']);
  assert.equal(child.parent.id, 'a', 'the parent is found whatever the filter');
  assert.match(renderStore(child), /รายการหลักของรายการนี้/);
});

test('every listing says its status: it passes the count rule, or it waits with the reason', () => {
  for (const r of data.rows) {
    const s = describeStatus(r);
    assert.equal(s.counted, r.cohort === 'listed', r.id);
    if (s.counted) { assert.equal(s.label, 'ผ่านเกณฑ์นับ'); assert.equal(s.reason, ''); }
    else { assert.ok(['รอตรวจ', 'รายการซ้ำ', 'ส่วนย่อย', 'ปิดถาวร'].includes(s.label), `${r.id} ${s.label}`); assert.equal(s.reason, REVIEW_REASONS[r.review], r.id); }
    assert.equal(s.apart, !isAdditive(r));
    assert.doesNotMatch(`${s.label} ${s.reason} ${s.state}`, /เปิดอยู่|เปิดให้บริการ|ยืนยันแล้ว|ทางการว่าเปิด/, `${r.id}: never read as open or confirmed`);
  }
});

test('the headline gives both numbers in the register\'s own unit, and no wording reads as a census', () => {
  const line = registerLine(summarize(data.rows, []));
  const format = n => new Intl.NumberFormat('th-TH', {maximumFractionDigits: 0}).format(n);
  assert.ok(line.includes(`${format(data.meta.records)}</strong> <span>รายการในทะเบียนวิจัย`), 'N listings in the research register');
  assert.ok(line.includes(`${format(data.meta.listed)}</span> <span>ผ่านเกณฑ์นับของชีต`), 'M of them pass the sheet\'s count rule');
  const html = read('index.html');
  const description = html.match(/<meta name="description" content="([^"]*)"/)[1];
  assert.match(description, /ในทะเบียนวิจัย/);
  assert.doesNotMatch(description.replace('3 มิติ', ''), /\d/, 'no count in the description');
  const text = renderOverview({insight: {areas: [], brands: 0, totalBrands: 0, share: 0, pos: 0, totalPos: 0}, overview: {ranking: [], areaCount: 0, outsidePos: 0, mostExclusive: null}, summary: summarize(data.rows, []), asOf: data.meta.asOf, readOn: data.meta.readOn});
  assert.match(text, /อ่านชีต \d+ \S+ \d{4}/, 'the page states the day the sheet was read');
  assert.doesNotMatch(text, new RegExp(`(ไทย|ประเทศไทย|ทั่วประเทศ)มี${DATASET.nounTh}`));
});

test('a point the register has not selected or checked carries the unverified cue; a reference point says it is one', () => {
  const unverified = data.rows.filter(isUnverified);
  assert.equal(unverified.length, data.meta.placedBy.unverified || 0);
  for (const r of [...unverified, rows[2]]) {
    assert.ok(pinWords(r).endsWith(UNVERIFIED_LABEL), `${r.id}: the pin says it`);
    assert.equal(describeGeometry(r).label, UNVERIFIED_LABEL, r.id);
  }
  for (const r of data.rows.filter(x => hasPoint(x) && !isUnverified(x))) assert.ok(!pinWords(r).includes(UNVERIFIED_LABEL), r.id);
  for (const r of data.rows.filter(x => x.placed === 'venue')) assert.match(describeGeometry(r).label, /^จุดอ้างอิง/, r.id);
  assert.match(renderStore(buildStoreDetail(rows[2], {rows, all: rows})), new RegExp(UNVERIFIED_LABEL));
  const css = read('styles.css');
  assert.match(css, /\.store-pin\.is-unverified \.pin-dot \{[^}]*border: 2px solid var\(--pin-fill\)/, 'a hollow ring in the group\'s own colour');
  assert.doesNotMatch(css.match(/\.store-pin\.is-unverified[^}]*\}/g).join(' '), /opacity/, 'no opacity on a data colour');
  assert.ok(read('index.html').includes('id="legend-unverified"') && read('js/pins.js').includes("' is-unverified'"));
});

test('a listing stands in a venue only by a confirmed link, and then nothing about its place is left open', () => {
  const centers = new Map(data.centers.map(c => [c.id, c])), linked = data.rows.filter(r => r.mallId);
  assert.equal(linked.length, data.meta.inVenues);
  assert.equal(linked.filter(r => r.cohort === 'listed').length, data.meta.listedInVenues);
  assert.deepEqual([report.venueLinks.listings, report.venueLinks.passTheCountRule, report.venueLinks.confirmedByTheRosterReview], [data.meta.inVenues, data.meta.listedInVenues, data.meta.inVenuesByReview]);
  const accepted = new Set((config.venueLinks || []).flatMap(l => l.ok || []));
  if (accepted.size) for (const word of Object.keys(report.venueLinks.words.confirmed)) assert.ok(accepted.has(word), `${word}: a word the config accepts`);
  for (const word of [...accepted]) assert.doesNotMatch(word, /^(candidate|candidate_.*(requires|not_selected|only)|exact_name_candidate|source_supported_candidate|unresolved)$/, `${word}: a candidate links nothing`);
  const shared = config.sameOutletLinks?.links || {}, taken = report.venueLinks.fromTheRegisterThatSharesTheOutlet;
  for (const {id, venue} of taken) { assert.equal(venue, shared[id]); assert.equal(data.rows.find(r => r.id === id).mallId, venue, `${id}: the mall the sibling register confirms`); }
  assert.match(read('DATA_METHOD.md'), new RegExp(`เกิน ${report.venueLinks.farMeansMoreThanKm} กม\\. วาดที่จุดอ้างอิงของศูนย์`), 'the method says where such a listing is drawn');
  const far = report.venueLinks.farMeansMoreThanKm;
  for (const r of linked) {
    const c = centers.get(r.mallId);
    if (hasPoint(r) && c.latitude !== null) assert.ok(111.2 * Math.hypot(r.latitude - c.latitude, (r.longitude - c.longitude) * Math.cos(c.latitude * Math.PI / 180)) <= far + 0.01, `${r.id}: its pin stands at its mall`);
    assert.ok(c, `${r.id}: its venue is in the file`);
    assert.equal(r.venue, c.name, r.id);
    assert.equal(r.channel, c.kind, `${r.id}: the kind of place is the venue's`);
    assert.notEqual(r.channel, 'unclassified', r.id);
    assert.ok(r.province, `${r.id}: a venue gives its listing a province`);
    if (r.placed === 'venue') assert.deepEqual([r.latitude, r.longitude], [c.latitude, c.longitude].map(v => Math.round(v * 1e6) / 1e6), `${r.id}: on the venue's reference point`);
    const html = renderStore(buildStoreDetail(r, {rows: linked, all: linked, centers: data.centers}));
    assert.ok(!html.includes(CHANNELS.unclassified), `${r.id}: a confirmed mall is never read as open`);
    if (r.placed === 'venue') assert.ok(html.includes(describeGeometry(r).label), `${r.id}: the reference point is worded as one`);
  }
  assert.equal(CHANNELS.unclassified, 'ยังไม่ผูกกับศูนย์หรือสถานที่', 'a listing without a confirmed link says that, and no more');
});

test('a withheld source link shows the site and the reason, never a dead link', () => {
  const html = sourceLink({sourceSite: 'example.org', sourceWithheld: 'telephone'}, 'source', 'หลักฐาน');
  assert.match(html, /example\.org/); assert.match(html, /ชื่อเว็บไซต์ของแหล่งที่ทะเบียนอ้าง/); assert.match(html, /ไม่แสดงลิงก์ เพราะที่อยู่ของหน้านั้นมีข้อมูลติดต่อ/);
  assert.doesNotMatch(html, /<a /);
  assert.match(sourceLink({source: 'https://example.org/x'}, 'source', 'หลักฐาน'), /<a [^>]*href="https:\/\/example\.org\/x"/);
  assert.equal(sourceLink({}, 'source', 'หลักฐาน'), '');
});

test('the groups of the page: at most six, each with its short label, each named by the config', () => {
  assert.ok(KEYS.length >= 1 && KEYS.length <= 6);
  assert.deepEqual(KEYS, config.segments.map(s => s.key));
  for (const k of KEYS) assert.ok(SEGMENT_SHORT[k], `short label of ${k}`);
  const counted = data.rows.filter(isAdditive).reduce((m, r) => m.set(r.segment, (m.get(r.segment) || 0) + 1), new Map());
  assert.deepEqual(Object.fromEntries(counted), report.segments);
});

test('the change log names this release first, with the listings it holds', () => {
  const log = read('CHANGELOG.md'), {version} = JSON.parse(read('package.json'));
  assert.equal(log.match(/^## (\d+\.\d+\.\d+) — \d{4}-\d{2}-\d{2}$/m)[1], version);
  assert.ok(log.includes(`${data.meta.records.toLocaleString('en-US')} listings, ${data.meta.listed.toLocaleString('en-US')} pass the count rule`));
});

test('a source kept by somebody else is never read as the brand\'s own', () => {
  for (const r of data.rows) if (r.evidence === 'official_source_listed') assert.doesNotMatch(r.sourceType, /^secondary|_secondary$|independent_publisher|third_party|aggregator|mirror|unverified|interview|booking_or_tourism/, `${r.id} ${r.sourceType}`);
});

test('identity: the dataset module, the page and the data agree', () => {
  const html = read('index.html');
  assert.equal((html.match(/data-theme-key="([^"]*)"/) || [])[1], THEME_KEY);
  assert.equal((html.match(/data-name="([^"]*)"/) || [])[1], DATASET.nameEn);
  assert.equal(data.meta.datasetTh, DATASET.nameTh);
  assert.ok(html.includes(DATASET.repository));
  assert.ok(['pack', 'file'].includes(CONTEXT.kind) && CONTEXT.measure && CONTEXT.th && CONTEXT.en);
});

test('brand counts differ from listing counts and a listing without a point stays in the denominator', () => {
  const s = summarize(rows, [{id: 'm1', name: 'One'}]);
  assert.equal(s.pos, 4);
  assert.equal(s.brands, 3);
  assert.equal(s.mapped, 3);
  assert.equal(s.centers[0].brands, 1);
  assert.equal(s.centers[0].pos, 2);
  assert.equal(hasPoint(rows[3]), false);
});

test('each placed listing owns one feature even when brand, venue and coordinates coincide', () => {
  const source = rows.slice(0, 4).map(row => Object.freeze({...row}));
  const original = JSON.stringify(source);
  const f = pointFeatures(Object.freeze(source));
  assert.deepEqual(f.features.map(feature => feature.id), ['a', 'b', 'c']);
  assert.deepEqual(f.features[0].geometry.coordinates, f.features[1].geometry.coordinates);
  assert.equal(JSON.stringify(source), original, 'feature generation never moves or mutates a coordinate');
});

test('search reads brand, listing, venue, province (English and Thai) and district; filters intersect', () => {
  assert.deepEqual(filterRows(rows, {search: 'fashion'}).map(r => r.id), ['a']);
  assert.deepEqual(filterRows(rows, {search: 'เชียงใหม่'}).map(r => r.id), ['c']);
  assert.deepEqual(filterRows(rows, {search: 'คันนายาว'}).map(r => r.id), ['a']);
  assert.deepEqual(filterRows(rows, {neighborhoodIds: new Set(['b', 'c', 'd']), search: 'A', mallId: 'm1'}).map(r => r.id), ['b']);
  assert.deepEqual(filterRows(rows, {cohort: 'listed', segment: KEYS.at(-1)}).map(r => r.id), ['c']);
  assert.deepEqual(filterRows(rows, {neighborhoodIds: new Set()}), []);
  assert.deepEqual(filterRows(rows, {cohort: 'listed', mallIds: new Set(['m1'])}).map(r => r.id), ['a', 'b']);
});

test('public links and CSV stay safe', () => {
  assert.equal(safeURL('javascript:alert(1)'), '');
  assert.equal(safeURL('https://example.com'), 'https://example.com/');
  assert.ok(toCSV([{brand: '=1+1', name: 'A,"B"'}]).includes('"\'=1+1"'));
  assert.ok(toCSV([{name: 'A,"B"'}]).includes('"A,""B"""'));
});

test('a brand id of the master reads one name, so a brand is counted once', () => {
  const names = new Map();
  for (const r of data.rows) {
    if (/^(own|name):/.test(r.brandId)) continue;
    if (!names.has(r.brandId)) names.set(r.brandId, new Set());
    names.get(r.brandId).add(r.brand);
  }
  for (const [id, set] of names) assert.equal(set.size, 1, `${id} reads ${[...set].join(' / ')}`);
  for (const some of [data.rows.filter(isAdditive), data.rows.filter(r => r.cohort === 'listed')]) {
    assert.equal(new Set(some.map(r => r.brand)).size, new Set(some.map(r => r.brandId)).size, 'brands by name equal brands by id');
  }
  assert.equal(data.meta.brands, new Set(data.rows.filter(isAdditive).map(r => r.brandId)).size);
  assert.equal(data.meta.listedBrands, new Set(data.rows.filter(r => r.cohort === 'listed').map(r => r.brandId)).size);
});
