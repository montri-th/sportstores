/**
 * The English page: every Thai string the page writes has its English, read from the page itself — the document, and the
 * panel views rendered from the built data. A name without an English source stays Thai and is registered as one.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {keepThai, registerDictionary, registerNames, translate} from '../js/shell/i18n.js';
import DEMO_EN from '../js/lang-en.js';
import {dataNames} from '../js/lang.js';
import {MEASURES, SEGMENTS, cohortOptions, districtWords, filterRows, isAdditive, isUnverified, measureOf, provinceByName, summarize} from '../js/model.js';
import {buildProvinceModel} from '../js/provinces.js';
import {buildAreaModel, labelWords} from '../js/map-layers.js';
import {summarizeAreaInsight, summarizeOutletInsight} from '../js/area-insight.js';
import {buildNeighborhoodProfile, buildOverviewInsights, buildStoreDetail, buildVenueProfile, rankVenues} from '../js/profile-model.js';
import {renderNeighborhood, renderOverview, renderStore, renderVenue, outletSentence} from '../js/panel.js';
import {provinceFindingHtml} from '../js/area-panel.js';
import {configureBrandLogos} from '../js/brand-logos.js';
import {configureVenueLogos} from '../js/venue-logos.js';
import {pinWords} from '../js/pins.js';

const read = rel => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8'), json = rel => JSON.parse(read(rel));
const data = json('data/shops.json'), provinces = json('data/provinces.geojson'), neighborhoods = json('data/neighborhoods.geojson');
const THAI = /[ก-ฺเ-๎]/;
const names = dataNames(data, provinces, neighborhoods);
registerDictionary(DEMO_EN); registerNames(names.english); keepThai(names.thai);
configureBrandLogos(json('data/brand-logos.json'), data.rows); configureVenueLogos(json('data/venue-logos.json'));

const decode = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
/** The Thai texts and the read attributes of a piece of markup, without the parts marked translate="no". */
function thaiTexts(html) {
  const shown = html.replace(/<(script|style|noscript)\b.*?<\/\1>/gs, '').replace(/<(\w+)[^>]*translate="no"[^>]*>[^<]*<\/\1>/g, '');
  const attributes = [...shown.matchAll(/\s(?:aria-label|title|placeholder|alt)="([^"]*)"/g)].map(m => m[1]);
  return [...new Set([...shown.replace(/<!--.*?-->/gs, '').split(/<[^>]+>/), ...attributes].map(s => decode(s).replace(/\s+/g, ' ').trim()).filter(s => THAI.test(s)))];
}
const missing = html => thaiTexts(html).filter(s => translate(s) == null);

test('no key of the dictionary is written twice', () => {
  const source = read('js/lang-en.js'), exact = source.slice(source.indexOf('  exact: {'), source.indexOf('\n  patterns: ['));
  const keys = [...exact.matchAll(/^ {4}(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"): /gm)].map(m => m[1] ?? m[2]);
  assert.ok(keys.length > 200);
  const seen = new Set(), twice = keys.filter(k => seen.size === seen.add(k).size);
  // A group of the dataset may share its word with a word of the page: then both must read the same.
  const values = new Map();
  for (const m of exact.matchAll(/^ {4}(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"): (.*),$/gm)) values.set(m[1] ?? m[2], [...(values.get(m[1] ?? m[2]) || []), m[3].replace(/^["']|["']$/g, '')]);
  assert.deepEqual(twice.filter(k => new Set(values.get(k)).size > 1), []);
  for (const [th, en] of Object.entries(DEMO_EN.exact)) assert.equal(typeof en, 'string', `${th}: a function reads an element, so it belongs in contexts`);
});

test('the document reads in English', () => {
  assert.deepEqual(missing(read('index.html').replace(/<li><strong>/g, '<li>').replace(/<title>.*?<\/title>/, '')), []);
  const description = read('index.html').match(/<meta name="description" content="([^"]*)"/)[1];
  assert.ok(translate(description), 'the description too');
});

test('the filter choices, the pins and the map labels read in English', () => {
  for (const {label} of cohortOptions(data.rows)) assert.ok(translate(label), label);
  for (const label of Object.values(SEGMENTS)) assert.ok(translate(label), label);
  const some = [...data.rows.filter(isUnverified).slice(0, 40), ...data.rows.filter(r => !isAdditive(r)).slice(0, 40), ...data.rows.filter(r => r.cohort === 'review').slice(0, 60), ...data.rows.slice(0, 60)];
  for (const r of some) { const words = pinWords(r); if (THAI.test(words)) assert.ok(translate(words), words); }
  const pm = buildProvinceModel(data.rows, provinces);
  for (const measure of Object.values(MEASURES)) for (const p of pm.provinces.slice(0, 5)) assert.ok(translate(labelWords({...p, value: p[measure.field]}, measure, 'กดเพื่อดูจังหวัด')), p.name);
});

test('the panel views read in English: the whole register, one brand, each cohort, a neighbourhood, a venue, listings of every kind', () => {
  const view = (rows, focusMode = 'none') => {
    const measure = measureOf(rows), pm = buildProvinceModel(rows, provinces, {measure}), insight = summarizeAreaInsight(rows, neighborhoods);
    const outlets = measure === MEASURES.outlets ? summarizeOutletInsight(rows, neighborhoods) : null;
    if (outlets) { const sentence = outletSentence(outlets).split(': ')[0]; assert.ok(translate(sentence), sentence); }
    return renderOverview({insight, outlets, brand: new Set(rows.map(r => r.brand)).size === 1 ? rows[0].brand : '', overview: buildOverviewInsights(rows, neighborhoods, []), summary: summarize(rows, data.centers), measure, focusMode,
      areaModel: buildAreaModel(rows, neighborhoods, {measure}), asOf: data.meta.asOf, readOn: data.meta.readOn, venues: rankVenues(rows, data.centers),
      provinces: pm.provinces.filter(p => p.value > 0), zeroProvinces: pm.provinces.filter(p => p.value === 0)});
  };
  const wrong = new Set();
  const look = html => missing(html).forEach(s => wrong.add(s));
  // The finding about provinces or districts is written in the page's language; what stands round it is translated.
  look(renderOverview({insight: summarizeAreaInsight(data.rows, neighborhoods), finding: actions => provinceFindingHtml({areas: [{id: 'BKK', name: 'กรุงเทพมหานคร', nameEn: 'Bangkok', pos: 3}], pos: 3, total: 9, share: 33.3}, summarizeAreaInsight(data.rows, neighborhoods), {lang: 'en', actions}), boundary: 'District outlines: CityMETER',
    overview: buildOverviewInsights(data.rows, neighborhoods, []), summary: summarize(data.rows, data.centers), provinceMeasure: MEASURES.listings, focusMode: 'none', areaModel: buildAreaModel(data.rows, neighborhoods), asOf: data.meta.asOf, provinces: buildProvinceModel(data.rows, provinces, {measure: MEASURES.listings}).provinces.filter(p => p.value > 0)}));
  look(view(data.rows)); look(view(data.rows, 'auto')); look(view(data.rows, 'explicit')); look(view([]));
  for (const {value} of cohortOptions(data.rows)) look(view(filterRows(data.rows, {cohort: value})));
  const brands = new Map();
  for (const r of data.rows) brands.set(r.brandId, [...(brands.get(r.brandId) || []), r]);
  const bySize = [...brands.values()].sort((a, b) => b.length - a.length);
  for (const rows of [...bySize.slice(0, 25), ...bySize.slice(-25)]) look(view(rows));
  const kinds = new Map();
  for (const r of data.rows) { const k = [r.cohort, r.review, r.status, r.placed, r.geometryRole, r.channel, r.evidence, Boolean(r.parentId), r.sourceWithheld].join('|'); if (!kinds.has(k)) kinds.set(k, r); }
  for (const r of [...kinds.values()].slice(0, 160)) look(renderStore(buildStoreDetail(r, {rows: data.rows, all: data.rows, geojson: neighborhoods, centers: data.centers})));
  for (const c of data.centers.slice(0, 25)) look(renderVenue(buildVenueProfile(data.rows, {mallId: c.id, venue: c.name, centers: data.centers, geojson: neighborhoods})));
  for (const f of neighborhoods.features.slice(0, 12)) look(renderNeighborhood(buildNeighborhoodProfile(data.rows, f, neighborhoods, data.centers, [])));
  assert.deepEqual([...wrong], []);
});

test('the marks read in English: whose mark it is, for every brand and venue that has one', () => {
  for (const b of json('data/brand-logos.json').brands) assert.ok(translate(b.altTh), b.altTh);
  for (const c of json('data/venue-logos.json').centers) assert.ok(translate(`โลโก้ ${c.name}`), c.name);
});

test('a district reads เขต in Bangkok and อ. elsewhere, and its province reads in English beside it', () => {
  assert.equal(districtWords({district: 'ปทุมวัน', province: 'Bangkok'}), 'เขตปทุมวัน');
  assert.equal(districtWords({district: 'เขตบางเขน', province: 'Bangkok'}), 'เขตบางเขน');
  assert.equal(districtWords({district: 'อำเภอเมือง', province: 'Khon Kaen'}), 'อ.เมือง');
  assert.equal(districtWords({district: 'A.Mueang', province: 'Khon Kaen'}), 'Mueang');
  assert.equal(districtWords({district: '', province: 'Khon Kaen'}), '');
  const withDistrict = data.rows.filter(r => r.district && THAI.test(r.district) && r.province);
  for (const r of withDistrict.slice(0, 200)) {
    const province = provinceByName(r.province), words = translate(`${districtWords(r)} · ${province.th}`);
    assert.equal(words, `${districtWords(r)} · ${province.en}`, r.id);
  }
});
