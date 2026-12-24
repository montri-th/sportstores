/**
 * The built data against the research master's export and the page's own vocabulary (docs/new-demo/STARTER.md §6):
 * the page's count is the rows of the export that pass the master's count rule; nothing is published that the page
 * does not read; every code a row carries has its words.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {filterRows, summarize, pointFeatures, toCSV, hasPoint, safeURL, isClosed, COHORTS, DEFAULT_COHORT, SEGMENTS, SEGMENT_SHORT, CHANNELS, EVIDENCE, REVIEW_REASONS, PROVINCES, provinceByName} from '../js/model.js';
import {DATASET, THEME_KEY, CONTEXT} from '../js/dataset.js';

const read = rel => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const data = JSON.parse(read('data/shops.json'));
const report = JSON.parse(read('data/build-report.json'));
const config = JSON.parse(read('scripts/dataset.json'));
const KEYS = Object.keys(SEGMENTS);
const STATUSES = new Set(['source_listed_not_field_verified', 'historical_current_status_unresolved', 'source_listed_temporary_format_dates_unconfirmed', 'announced_not_open', 'temporarily_closed', 'permanently closed']);

const rows = [
  {id: 'a', brand: 'A', name: 'A Fashion Island', venue: 'One', mallId: 'm1', segment: KEYS[0], cohort: 'listed', province: 'Bangkok', district: 'คันนายาว', latitude: 13.74, longitude: 100.53},
  {id: 'b', brand: 'A', venue: 'One', mallId: 'm1', segment: KEYS[0], cohort: 'listed', province: 'Bangkok', latitude: 13.74, longitude: 100.53},
  {id: 'c', brand: 'B', venue: '', segment: KEYS.at(-1), cohort: 'listed', province: 'Chiang Mai', latitude: 18.79, longitude: 98.98},
  {id: 'd', brand: 'C', venue: 'Old', segment: KEYS.at(-1), cohort: 'review', review: 'no_province', province: '', latitude: null, longitude: null},
];

test('the default reading is the rows the master counts; review rows stay in "all" and in their own cohort', () => {
  assert.equal(DEFAULT_COHORT, 'listed');
  assert.deepEqual(Object.keys(COHORTS), ['listed', 'all', 'review']);
  assert.deepEqual(filterRows(rows).map(r => r.id), ['a', 'b', 'c']);
  assert.equal(filterRows(rows, {cohort: 'all'}).length, 4);
  assert.deepEqual(filterRows(rows, {cohort: 'review'}).map(r => r.id), ['d']);
});

test('the built data keeps every row of the export, and the page counts what the master counts', () => {
  const {meta} = data;
  assert.equal(data.rows.length, meta.records);
  assert.equal(meta.records + Object.values(report.counts.skipped || {}).reduce((a, b) => a + b, 0), meta.master.rows, 'every row of the export is in the file or named as skipped');
  assert.equal(filterRows(data.rows).length, meta.listed);
  assert.equal(filterRows(data.rows, {cohort: 'review'}).length, meta.review);
  assert.equal(meta.listed + meta.review, meta.records);
  assert.ok(meta.listed > 0, 'the count rule accepts rows');
  assert.equal(new Set(data.rows.map(r => r.id)).size, data.rows.length, 'one row per outlet id');
  assert.equal(report.masterExportSha256, meta.master.exportSha256);
  assert.match(meta.master.exportSha256, /^[0-9a-f]{64}$/);
  assert.equal(meta.registryId, config.registryId);
  assert.equal(meta.productId, DATASET.key);
  for (const r of data.rows) {
    assert.ok(SEGMENTS[r.segment], `${r.id} segment ${r.segment}`);
    assert.ok(CHANNELS[r.channel], `${r.id} channel ${r.channel}`);
    assert.ok(EVIDENCE[r.evidence], `${r.id} evidence ${r.evidence}`);
    assert.ok(STATUSES.has(r.status), `${r.id} status ${r.status}`);
    assert.ok(r.brand && r.brandId, `${r.id} has a brand`);
    assert.ok(!r.province || provinceByName(r.province), `${r.id} province ${r.province}`);
    if (r.cohort === 'listed') { assert.ok(r.province, `${r.id}: a counted row names its province`); assert.equal(r.review, ''); assert.ok(!isClosed(r)); }
    else assert.ok(REVIEW_REASONS[r.review], `${r.id} review ${r.review}`);
    if (hasPoint(r)) {
      assert.ok(r.longitude > 97 && r.longitude < 106 && r.latitude > 5 && r.latitude < 21, `${r.id} lies in Thailand`);
      assert.ok(['own', 'host', 'venue'].includes(r.placed), `${r.id} placed ${r.placed}`);
    } else assert.equal(r.placed, '', `${r.id}: no point, no kind`);
    for (const field of ['phone', 'telephone', 'address', 'email', 'notes']) assert.equal(r[field], undefined, `${r.id} carries no ${field}`);
    assert.ok(['', 'venue', 'venue_named', 'point', 'address'].includes(r.provinceFrom), `${r.id} provinceFrom ${r.provinceFrom}`);
    if (r.provinceFrom) assert.ok(r.province, `${r.id}: a basis without a province`);
    assert.doesNotMatch(r.name, /,[^,]*,[^,]*(?<!\d)[1-9]\d{4}\s*$/, `${r.id}: an address stands in for the name`);
    assert.ok(r.name, `${r.id} has a name`);
    for (const field of ['name', 'unitFloor']) assert.doesNotMatch(String(r[field] || ''), /(?<!\d)(?:\+66|0)\d{1,2}[\s\-.]?\d{3}[\s\-.]?\d{3,4}(?!\d)/, `${r.id} ${field} carries no telephone number`);
    for (const field of ['source', 'statusSource', 'coordinateSource']) assert.ok(!r[field] || (r[field].startsWith('https://') && !/(docs|drive|sheets)\.google\.com/.test(r[field])), `${r.id} ${field}`);
  }
  assert.deepEqual(Object.values(report.provinceFrom).reduce((a, b) => a + b, 0) - (report.provinceFrom.none || 0) >= meta.listed, true, 'every counted row has a province and its basis');
  assert.equal(PROVINCES.length, 77);
});

test('the groups of the page: at most six, each with its short label, each named by the config', () => {
  assert.ok(KEYS.length >= 1 && KEYS.length <= 6);
  assert.deepEqual(KEYS, config.segments.map(s => s.key));
  for (const k of KEYS) assert.ok(SEGMENT_SHORT[k], `short label of ${k}`);
  const counted = filterRows(data.rows).reduce((m, r) => m.set(r.segment, (m.get(r.segment) || 0) + 1), new Map());
  assert.deepEqual(Object.fromEntries(counted), report.segments);
});

test('identity: the dataset module, the page and the data agree', () => {
  const html = read('index.html');
  assert.equal((html.match(/data-theme-key="([^"]*)"/) || [])[1], THEME_KEY);
  assert.equal((html.match(/data-name="([^"]*)"/) || [])[1], DATASET.nameEn);
  assert.equal(data.meta.datasetTh, DATASET.nameTh);
  assert.ok(html.includes(DATASET.repository));
  assert.ok(['pack', 'file'].includes(CONTEXT.kind) && CONTEXT.measure && CONTEXT.th && CONTEXT.en);
});

test('brand counts differ from outlet counts and an outlet without a point stays in the denominator', () => {
  const s = summarize(rows, [{id: 'm1', name: 'One'}]);
  assert.equal(s.pos, 4);
  assert.equal(s.brands, 3);
  assert.equal(s.mapped, 3);
  assert.equal(s.centers[0].brands, 1);
  assert.equal(s.centers[0].pos, 2);
  assert.equal(hasPoint(rows[3]), false);
});

test('each placed outlet owns one feature even when brand, venue and coordinates coincide', () => {
  const source = rows.map(row => Object.freeze({...row}));
  const original = JSON.stringify(source);
  const f = pointFeatures(Object.freeze(source));
  assert.deepEqual(f.features.map(feature => feature.id), ['a', 'b', 'c']);
  assert.deepEqual(f.features[0].geometry.coordinates, f.features[1].geometry.coordinates);
  assert.equal(JSON.stringify(source), original, 'feature generation never moves or mutates a coordinate');
});

test('search reads brand, outlet, venue, province (English and Thai) and district; filters intersect', () => {
  assert.deepEqual(filterRows(rows, {search: 'fashion'}).map(r => r.id), ['a']);
  assert.deepEqual(filterRows(rows, {search: 'เชียงใหม่'}).map(r => r.id), ['c']);
  assert.deepEqual(filterRows(rows, {search: 'คันนายาว'}).map(r => r.id), ['a']);
  assert.deepEqual(filterRows(rows, {cohort: 'all', neighborhoodIds: new Set(['b', 'c', 'd']), search: 'A', mallId: 'm1'}).map(r => r.id), ['b']);
  assert.deepEqual(filterRows(rows, {segment: KEYS.at(-1)}).map(r => r.id), ['c']);
  assert.deepEqual(filterRows(rows, {cohort: 'all', neighborhoodIds: new Set()}), []);
  assert.deepEqual(filterRows(rows, {mallIds: new Set(['m1'])}).map(r => r.id), ['a', 'b']);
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
  const listed = data.rows.filter(r => r.cohort === 'listed');
  assert.equal(new Set(listed.map(r => r.brand)).size, new Set(listed.map(r => r.brandId)).size, 'brands by name equal brands by id');
  assert.equal(data.meta.listedBrands, new Set(listed.map(r => r.brandId)).size);
});
