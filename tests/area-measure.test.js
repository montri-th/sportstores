/**
 * What an area measure counts, and which areas get a label (release 0.2.0, at the owner's request).
 *  - No area at zero under the filters has a label on the map; it keeps its colour, its place in the legend and in the list.
 *  - The filters leave one brand → labels, colours, legend, lists and the first finding count that brand's outlets, and each
 *    says so; two brands or more → brands.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MEASURES, measureOf, filterRows, isAdditive, provinceByName, summarize} from '../js/model.js';
import {PROVINCE_FILL_MAX_ZOOM, PROVINCE_LABEL_MAX_ZOOM, buildProvinceModel} from '../js/provinces.js';
import {FOCUS_LABEL_MIN_ZOOM, buildAreaModel, labelItems, labelWords} from '../js/map-layers.js';
import {rampLegendHTML} from '../js/scales.js';
import {leadingGroups, summarizeAreaInsight, summarizeOutletInsight, OUTLET_SHARE_MIN} from '../js/area-insight.js';
import {buildOverviewInsights} from '../js/profile-model.js';
import {outletSentence, renderOverview} from '../js/panel.js';
import DEMO_EN from '../js/lang-en.js';

const json = rel => JSON.parse(readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8'));
const data = json('data/shops.json'), provinces = json('data/provinces.geojson'), neighborhoods = json('data/neighborhoods.geojson');
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const num = n => new Intl.NumberFormat('th-TH', {maximumFractionDigits: 0}).format(n);
const byBrand = new Map();
for (const r of data.rows.filter(isAdditive)) byBrand.set(r.brand, [...(byBrand.get(r.brand) || []), r]);
const provincesOf = rows => new Set(rows.map(r => r.province).filter(Boolean)).size;
/** The brand with the most outlets that leaves some province at zero, and a second one. */
const [first, second] = [...byBrand].filter(([, rows]) => provincesOf(rows) < 77).sort((a, b) => b[1].length - a[1].length).map(([brand]) => brand);
const rowsOf = (...brands) => data.rows.filter(r => brands.includes(r.brand));

/** The overview the page renders for a set of rows, with nothing in focus (what app.js passes). */
function overview(rows) {
  const measure = measureOf(rows), pm = buildProvinceModel(rows, provinces, {measure}), am = buildAreaModel(rows, neighborhoods, {measure});
  const insight = summarizeAreaInsight(rows, neighborhoods), outlets = measure.id === 'outlets' ? summarizeOutletInsight(rows, neighborhoods) : null;
  const html = renderOverview({insight, outlets, brand: measure.id === 'outlets' ? rows[0].brand : '', overview: buildOverviewInsights(rows, neighborhoods, []), summary: summarize(rows, data.centers), measure, focusMode: 'none', areaModel: am,
    asOf: data.meta.asOf, provinces: pm.provinces.filter(p => p.value > 0).sort((a, b) => b.value - a.value), zeroProvinces: pm.provinces.filter(p => p.value === 0)});
  return {measure, pm, am, insight, outlets, html, text: html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ')};
}

test('an area at zero gets no label; the selected one keeps its own, first; zero stays in the model, the legend and the list', () => {
  const v = overview(rowsOf(first)), zero = v.pm.provinces.filter(p => p.value === 0);
  assert.ok(zero.length > 0 && v.pm.provinces.length === 77, 'the zero provinces are in the model');
  assert.equal(v.pm.zeroCount, zero.length);
  assert.ok(zero.every(p => p.state === 'measured_zero' && p.fill && p.outline), 'with their zero colour and outline');
  const labels = labelItems(v.pm.provinces);
  assert.ok(labels.length > 0 && labels.every(p => p.value > 0), 'no label reads zero');
  assert.deepEqual(labels.map(p => p.value), labels.map(p => p.value).sort((a, b) => b - a), 'the larger number first');
  const chosen = labelItems(v.pm.provinces, {selectedId: zero[0].id});
  assert.equal(chosen[0].id, zero[0].id, 'the selected area keeps its label at zero, and it is placed first');
  assert.ok(chosen.slice(1).every(p => p.value > 0));
  assert.match(rampLegendHTML(v.pm.classes, {zero: v.pm.zeroCount > 0}), /legend-zero/, 'the legend keeps its zero swatch');
  assert.ok(v.html.includes(`ไม่พบในตัวกรองนี้ ${num(zero.length)} จังหวัด`), 'the list says how many are at zero');
  for (const p of zero) assert.ok(v.html.includes(`<span>${p.name}</span>`), `${p.name} is named in the list`);
  const hoods = labelItems(v.am.areas);
  assert.ok(hoods.every(a => a.value > 0), 'nor does a neighbourhood at zero');
  const quiet = v.am.areas.find(a => a.value === 0);
  if (quiet) assert.ok(labelItems([{...quiet, inFocus: true}]).length === 1 && labelItems([quiet], {selectedId: quiet.id}).length === 1 && labelItems([quiet]).length === 0);
  assert.match(app, /provinceLabels\?\.update\(pm \? pm\.provinces\.filter\(p => !level \|\| p\.code !== code\) : \[\], \{selectedId: code/); assert.match(app, /labels\?\.update\(model \? model\.areas : \[\]/);
  assert.match(readFileSync(new URL('../js/map-layers.js', import.meta.url), 'utf8'), /for \(const a of labelItems\(areas, \{selectedId\}\)\)/, 'the label layer itself leaves zero out');
});

test('one brand left: labels, colours, legend, lists and the finding are on its outlets, and equal the row counts', () => {
  const rows = rowsOf(first), counted = rows.filter(isAdditive), v = overview(rows);
  assert.equal(v.measure, MEASURES.outlets);
  const expected = new Map();
  for (const r of counted) if (r.province) expected.set(r.province, (expected.get(r.province) || 0) + 1);
  for (const p of v.pm.provinces) {
    assert.equal(p.value, expected.get(p.nameEn) || 0, p.nameEn);
    assert.equal(p.value, p.pos);
    if (p.value) assert.ok(labelWords(p, v.measure, 'กดเพื่อดูจังหวัด').startsWith(`${p.name}: ${num(p.value)} สาขา, 1 แบรนด์`), 'the label says which unit it counts');
  }
  assert.equal(v.pm.provinces.reduce((n, p) => n + p.value, 0), summarize(rows, []).pos - summarize(rows, []).noProvince, 'the same rows the panel\'s total counts');
  assert.equal(v.pm.classes.max, Math.max(...expected.values()), 'the colour classes are on outlets');
  assert.equal(v.pm.classes.unit, 'สาขา');
  assert.match(rampLegendHTML(v.pm.classes), /สาขา"/, 'the legend\'s accessible name says outlets');
  for (const a of v.am.areas) assert.equal(a.value, counted.filter(r => r.areaId === a.id).length, a.id);
  assert.ok(v.text.includes(`${num(counted.length)}สาขา`), 'the tile counts outlets');
  assert.ok(app.includes("atProvince ? provinceMeasure().unit : state.measure.unit") && app.includes('`${unit} · จำนวน${counted}`'), 'the legend title is written from the measure');
});

test('two brands left: everything counts brands, as with all of them', () => {
  for (const rows of [rowsOf(first, second), data.rows]) {
    const v = overview(rows);
    assert.equal(v.measure, MEASURES.brands);
    for (const p of v.pm.provinces) assert.equal(p.value, new Set(rows.filter(r => isAdditive(r) && r.province === p.nameEn).map(r => r.brand)).size, p.nameEn);
    assert.equal(v.pm.classes.unit, 'แบรนด์');
    assert.equal(v.outlets, null);
    assert.ok(labelWords(v.pm.provinces.find(p => p.value > 0), v.measure, 'กดเพื่อดูจังหวัด').includes(' แบรนด์, '));
    assert.doesNotMatch(v.text, /สาขาอยู่ใน/);
  }
});

test('the finding of one brand: outlets in the leading areas, never “100% of brands”', () => {
  const rows = rowsOf(first), v = overview(rows), o = v.outlets;
  assert.equal(o.total, rows.filter(isAdditive).length);
  assert.doesNotMatch(v.text, /ของแบรนด์อยู่ใน|จาก 1 แบรนด์|100%/);
  assert.ok(v.text.includes(num(o.pos)) && v.text.includes('สาขา'), v.text.slice(0, 200));
  for (const a of o.areas) assert.ok(v.html.includes(`${a.name}</button> <strong class="data-number">${num(a.pos)}</strong>`), a.name);
  // every brand of the page: the sentence never names a share of one brand
  for (const [brand, list] of byBrand) {
    const own = summarizeOutletInsight(list, neighborhoods), sentence = outletSentence(own);
    assert.ok(sentence.includes('สาขา'), brand);
    assert.doesNotMatch(sentence, /%|แบรนด์/, brand);
    assert.equal(['one', 'list'].includes(own.kind), list.length < OUTLET_SHARE_MIN, `${brand}: ${list.length} outlets, ${own.kind}`);
    if (own.kind === 'share') assert.ok(own.pos < own.total && own.pos === own.areas.reduce((n, a) => n + a.pos, 0), brand);
  }
});

test('the leading areas: the fewest that hold half, at most three, never cut inside a tie', () => {
  const g = (...counts) => counts.map((pos, i) => ({id: `p${i}`, name: `p${i}`, pos}));
  const pick = (counts, total = counts.reduce((a, b) => a + b, 0)) => leadingGroups(g(...counts), total).map(x => x.pos);
  assert.deepEqual(pick([13, 5, 3, 2, 2, 2, 2, 1, 1]), [13, 5], '18 of 31 in two');
  assert.deepEqual(pick([9, 1, 1]), [9]);
  assert.deepEqual(pick([2, 2, 1]), [2, 2]);
  assert.deepEqual(pick([1, 1, 1]), [1, 1, 1]);
  assert.deepEqual(pick([1, 1, 1, 1]), [], 'four equal areas: no three of them are named');
  assert.deepEqual(pick([5, 4, 4, 4, 4]), [5], 'not two of four equal ones');
  assert.deepEqual(pick([10, 9, 8, 7, 6, 5]), [10, 9, 8]);
  const row = (id, province) => ({id, brand: 'A', name: id, province});
  const spread = summarizeOutletInsight(['Bangkok', 'Chiang Mai', 'Phuket', 'Krabi'].map((p, i) => row(`r${i}`, p)), neighborhoods);
  assert.equal(outletSentence(spread), '4 สาขากระจายอยู่ใน 4 จังหวัด: จังหวัดละ 1 สาขา');
  assert.equal(outletSentence(summarizeOutletInsight([...Array(13).fill('Bangkok'), ...Array(5).fill('Chon Buri'), ...Array(3).fill('Phuket'), ...['Krabi', 'Trang', 'Tak', 'Nan', 'Loei', 'Trat', 'Phrae', 'Surin', 'Yala', 'Satun']].map((p, i) => row(`r${i}`, p)), neighborhoods)),
    '18 จาก 31 สาขาอยู่ใน 2 จังหวัด: กรุงเทพมหานคร 13 · ชลบุรี 5');
  assert.equal(outletSentence(summarizeOutletInsight([row('One', 'Bangkok'), row('Two', 'Phuket')], neighborhoods)), '2 สาขาในตัวกรองนี้: One · Two', 'below three they are listed');
  assert.equal(summarizeOutletInsight([], neighborhoods), null);
});

test('one listing left: the finding names its place — the venue when there is one, and the province — and states no share', () => {
  const row = (venue, province) => ({id: 'x', brand: 'A', name: 'A one', venue, province});
  const words = r => outletSentence(summarizeOutletInsight([r], neighborhoods));
  assert.equal(words(row('Mall One', 'Phuket')), 'สาขาเดียวในตัวกรองนี้อยู่ที่ Mall One · ภูเก็ต');
  assert.equal(words(row('', 'Phuket')), 'สาขาเดียวในตัวกรองนี้อยู่ใน ภูเก็ต');
  assert.equal(words(row('', '')), 'สาขาเดียวในตัวกรองนี้ · ทะเบียนวิจัยยังไม่ระบุจังหวัด');
  assert.equal(words(row('Mall One', '')), 'สาขาเดียวในตัวกรองนี้อยู่ที่ Mall One · ทะเบียนวิจัยยังไม่ระบุจังหวัด');
  const singles = [...byBrand.values()].filter(list => list.length === 1).map(([r]) => r);
  const picks = [singles.find(r => r.venue), singles.find(r => !r.venue && r.province), singles.find(r => !r.province)].filter(Boolean);
  for (const r of picks.length ? picks : [data.rows.find(isAdditive)]) {
    const v = overview([r]), finding = v.html.slice(0, v.html.indexOf('</section>', v.html.indexOf('is-outlets'))).replace(/<[^>]+>/g, ' ');
    assert.equal(v.outlets.kind, 'one');
    assert.doesNotMatch(finding, /%|\d จาก \d/, r.id);
    const place = r.venue || provinceByName(r.province)?.th || 'ทะเบียนวิจัยยังไม่ระบุจังหวัด';
    assert.ok(finding.includes(place.replace(/&/g, '&amp;').replace(/'/g, '&#39;')), `${r.id}: ${place}`);
    assert.ok(v.html.includes(`data-action="select-store" data-id="${r.id}"`), 'and the listing opens from it');
  }
  assert.match(app, /w\.lead \? `\$\{num\(w\.lead\)\}/, 'the card on a phone says the same');
});

test('the labels change from provinces to neighbourhoods where the colours and the legend do', () => {
  assert.equal(FOCUS_LABEL_MIN_ZOOM, PROVINCE_FILL_MAX_ZOOM);
  assert.ok(PROVINCE_LABEL_MAX_ZOOM >= PROVINCE_FILL_MAX_ZOOM);
  assert.match(app, /maxZoom: \(\) => \(state\.focusIds\.length \? PROVINCE_FILL_MAX_ZOOM : PROVINCE_LABEL_MAX_ZOOM\)/);
  assert.match(app, /const provinceZoom = \(\) => .* < PROVINCE_FILL_MAX_ZOOM;/);
});

test('the line under the legend carries one number: the listings on the map', () => {
  assert.match(app, /const text = `\$\{num\(stats\.visiblePins\)\} รายการบนแผนที่`;/);
  assert.doesNotMatch(app, /โลโก้ \$\{num\(stats/, 'no count of marks: “0/250” reads as if there were none');
  assert.match(readFileSync(new URL('../js/pins.js', import.meta.url), 'utf8'), /visibleLogos: String\(labels\.size\)/, 'it stays in the overlay\'s data attributes');
});

test('the words for both units are there in Thai and English', () => {
  for (const [th, en] of [['จังหวัด · จำนวนแบรนด์', 'Provinces · brands'], ['จังหวัด · จำนวนสาขา', 'Provinces · outlets'], ['ย่าน · จำนวนแบรนด์', 'Neighbourhoods · brands'], ['ย่าน · จำนวนสาขา', 'Neighbourhoods · outlets']]) {
    assert.equal(DEMO_EN.exact[th], en);
  }
});
