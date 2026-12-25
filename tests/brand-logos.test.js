/**
 * Brand marks: identity by SHA-256 and brand id, renditions that are what the manifest says, the party a mark belongs to
 * said out loud, and coverage that adds up (data/brand-logos.json, assets/brand-logos*.svg, assets/brand-logos-manifest.json;
 * scripts/build-brand-logos.py).
 */
import test, {beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync, readFileSync, readdirSync, statSync} from 'node:fs';
import {BRAND_LOGO_ROLES, brandLogoMarkup, configureBrandLogos, getBrandLogo, logoCoverage} from '../js/brand-logos.js';
import {summarizeOutletInsight} from '../js/area-insight.js';
import {MEASURES, isAdditive, summarize} from '../js/model.js';
import {buildStoreDetail} from '../js/profile-model.js';
import {renderOverview, renderStore} from '../js/panel.js';

const at = rel => new URL(`../${rel}`, import.meta.url);
const json = rel => JSON.parse(readFileSync(at(rel), 'utf8'));
const sha256 = data => createHash('sha256').update(data).digest('hex');
const catalog = json('data/brand-logos.json'), manifest = json('assets/brand-logos-manifest.json'), data = json('data/shops.json');
const {coverage, sprites} = catalog.meta;
const symbolsOf = file => new Map([...readFileSync(at(file), 'utf8').matchAll(/<symbol id="([^"]+)"[^>]*>(.*?)<\/symbol>/gs)].map(m => [m[1], m[2]]));
const symbols = new Map(sprites.flatMap(s => [...symbolsOf(s.url)].map(([id, body]) => [`${s.url}#${id}`, body])));
const inputOf = new Map(manifest.inputs.flatMap(x => x.brands.map(b => [b.id, {...x, role: b.role}])));
beforeEach(() => configureBrandLogos(catalog, data.rows));

test('every record passes the registry rules, and the coverage is the registry\'s own', () => {
  const c = configureBrandLogos(catalog, data.rows);
  assert.deepEqual(c.invalidCatalog, []);
  assert.deepEqual(c.ambiguousBrands, []);
  assert.equal(c.catalogBrands, catalog.brands.length);
  assert.equal(catalog.brands.length, coverage.marksShown);
  assert.equal(c.totalBrands, coverage.brandsOnPage);
  assert.equal(c.matchedBrands, coverage.marksShown);
  assert.equal(c.ownMarks, coverage.ownMark);
  assert.equal(coverage.ownMark + coverage.otherPartyMark, coverage.marksShown);
  const notShown = Object.values(coverage.notShown).reduce((a, b) => a + b, 0);
  assert.equal(coverage.marksShown + notShown + coverage.brandsWithoutRegisterRow, coverage.brandsOnPage, 'every brand of the page has a mark or a reason');
  assert.deepEqual(manifest.coverage, coverage);
});

test('a brand has the mark its own id was given, never another brand\'s', () => {
  const ids = new Set(data.rows.map(r => r.brandId));
  for (const b of catalog.brands) assert.ok(ids.has(b.id), `${b.id} is a brand of the page`);
  for (const r of data.rows) {
    const logo = getBrandLogo(r.brand);
    if (logo) assert.equal(logo.id, r.brandId, `${r.id} ${r.brand}`);
  }
  for (const x of manifest.notShown) assert.ok(!catalog.brands.some(b => b.id === x.id), `${x.id}: ${x.reason}, so nothing shows`);
  assert.equal(getBrandLogo('no such brand of this register'), null, 'a name is never matched by likeness');
});

test('the bytes in the sprite are the rendition the manifest records of the file the register records', () => {
  for (const b of catalog.brands) {
    const body = symbols.get(`${b.file}#${b.spriteId}`), input = inputOf.get(b.id);
    assert.ok(body, `${b.id}: its symbol is in ${b.file}`);
    assert.ok(input, `${b.id}: an input of the manifest`);
    assert.equal(b.sourceSHA256, input.originalSHA256, `${b.id}: the register's file`);
    const image = body.match(/href="data:([a-z/+-]+);base64,([^"]+)"/);
    assert.equal(image[1], b.mime);
    const bytes = Buffer.from(image[2], 'base64');
    assert.equal(sha256(bytes), b.renditionSHA256, `${b.id}: the bytes delivered`);
    assert.equal(input.renditionSHA256, b.renditionSHA256);
    assert.equal(bytes.length, input.renditionBytes);
    if (input.rendition === 'original') assert.equal(b.renditionSHA256, b.sourceSHA256, `${b.id}: carried as it is`);
    if (b.mime !== 'image/svg+xml') assert.ok(Math.max(b.width, b.height) <= 160, `${b.id}: at most 160 px`);
    const [left, top, right, bottom] = input.shownBox || [0, 0, input.originalWidth, input.originalHeight], shown = {width: right - left, height: bottom - top};
    assert.ok(left >= 0 && top >= 0 && right <= input.originalWidth + 0.02 && bottom <= input.originalHeight + 0.02, `${b.id}: what is shown lies inside the original`);
    if (b.mime !== 'image/svg+xml' && input.originalMime !== 'image/svg+xml') assert.ok(b.width <= shown.width && b.height <= shown.height, `${b.id}: never enlarged`);
    if (b.mime !== 'image/svg+xml') assert.ok(Math.abs(b.width / b.height - shown.width / shown.height) <= shown.width / shown.height * (1.5 / Math.min(b.width, b.height)), `${b.id}: same proportions`);
    const seen = body.match(/viewBox="([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+)" preserveAspectRatio="xMidYMid meet" overflow="hidden"><image x="0" y="0" width="([\d.]+)" height="([\d.]+)"/).slice(1).map(Number);
    if (input.shownBox && input.rendition === 'original') assert.deepEqual(seen, [left, top, b.width, b.height, input.originalWidth, input.originalHeight], `${b.id}: a vector keeps every byte and is seen through the box`);
    else assert.deepEqual(seen, [0, 0, b.width, b.height, b.width, b.height], `${b.id}: the whole rendition is seen`);
    if (b.mime === 'image/svg+xml') assert.doesNotMatch(bytes.toString('utf8'), /<script|<foreignObject|(?:href|src)\s*=\s*["']https?:/i, `${b.id}: an SVG that reaches for nothing`);
    assert.match(body, new RegExp(`<rect width="320" height="160" fill="${b.background}"/>`), `${b.id}: its plate`);
  }
});

test('a margin is left out only when it is wide, and the manifest says so', () => {
  const fit = (w, h) => Math.min(296 / w, 136 / h);      // the frame of a symbol
  for (const x of manifest.inputs.filter(input => input.shownBox)) {
    const [left, top, right, bottom] = x.shownBox;
    assert.ok(right > left && bottom > top, x.originalSHA256);
    assert.ok(fit(right - left, bottom - top) >= 1.45 * fit(x.originalWidth, x.originalHeight), `${x.originalSHA256}: the mark stands at least half as large again`);
  }
  for (const x of manifest.notShown.filter(entry => entry.reason === 'picture_shows_contact')) {
    assert.ok(json('scripts/dataset.json').logos.pictureShowsContact.includes(x.sha256), x.id);
    assert.ok(!manifest.inputs.some(input => input.originalSHA256 === x.sha256), `${x.id}: a picture with a telephone number is in no published file`);
  }
});

test('the sprite files are the ones the registry names, within the budget', () => {
  assert.deepEqual(readdirSync(at('assets')).filter(f => /^brand-logos.*\.svg$/.test(f)).map(f => `assets/${f}`).sort(), sprites.map(s => s.url).sort());
  for (const s of sprites) {
    const bytes = readFileSync(at(s.url));
    assert.equal(sha256(bytes), s.sha256); assert.equal(s.revision, s.sha256.slice(0, 12)); assert.equal(bytes.length, s.bytes);
    assert.ok(bytes.length < 2_500_000, `${s.url}: ${bytes.length} bytes`);
    assert.doesNotMatch(bytes.toString('utf8').replace(/base64,[^"]+/g, ''), /https?:\/\/(?!www\.w3\.org)/, 'a sprite reaches for nothing');
  }
  if (!catalog.brands.length) assert.ok(!existsSync(at('assets/brand-logos.svg')), 'no mark, no sprite');
  assert.ok(statSync(at('assets/brand-logos-manifest.json')).size > 0);
});

test('a mark that is not the brand\'s own says whose it is, in the panel and by its accessible name', () => {
  for (const b of catalog.brands) {
    const own = ['brand', 'brand_lockup'].includes(b.role), logo = getBrandLogo(b.name), html = brandLogoMarkup(b.name, {decorative: false});
    assert.ok(Object.hasOwn(BRAND_LOGO_ROLES, b.role), `${b.id} ${b.role}`);
    assert.equal(Boolean(logo.roleLabel), !own, b.id);
    assert.ok(b.altTh.includes(b.name) && b.altEn.includes(b.name), `${b.id}: names the brand`);
    if (own) assert.equal(b.altTh, `โลโก้ ${b.name}${b.role === 'brand_lockup' ? ' ฉบับที่มีชื่อสถานที่' : ''}`);
    else { assert.notEqual(b.altTh, `โลโก้ ${b.name}`); assert.match(b.altTh, /แหล่งอื่น|ใช้แทนโลโก้|เครื่องหมายเดิม/, b.id); }
    assert.match(html, /role="img" aria-label="/);
    assert.match(html, new RegExp(`href="${b.file.replace(/[.]/g, '\\.')}\\?v=[a-f0-9]{12}#${b.spriteId}"`));
    assert.match(brandLogoMarkup(b.name), /aria-hidden="true"/, 'beside the written name it is decoration');
  }
  const other = catalog.brands.find(b => !['brand', 'brand_lockup'].includes(b.role));
  if (other) {
    const row = data.rows.find(r => r.brandId === other.id);
    assert.ok(renderStore(buildStoreDetail(row, {rows: data.rows, all: data.rows})).includes(BRAND_LOGO_ROLES[other.role]), 'the listing\'s panel says it');
  }
});

test('the filters leave one brand: its mark and its name head the panel', () => {
  const marked = catalog.brands.map(b => data.rows.filter(r => r.brandId === b.id)).filter(rows => rows.some(isAdditive)).sort((a, b) => b.length - a.length)[0];
  if (!marked) return;
  const rows = marked, brand = rows[0].brand;
  const html = renderOverview({insight: {areas: [], brands: 0, totalBrands: 1, share: 0, pos: 0, totalPos: 0}, outlets: summarizeOutletInsight(rows, null), brand, measure: MEASURES.outlets,
    overview: {ranking: [], areaCount: 0, outsidePos: 0, mostExclusive: null}, summary: summarize(rows, []), asOf: data.meta.asOf});
  const head = html.match(/<section class="brand-head has-logo".*?<\/section>/s)?.[0] || '';
  assert.ok(head.includes(getBrandLogo(brand).spriteId) && head.includes('<h2>'), 'the mark stands beside the name');
});

test('only public pages are named as a mark\'s source: no workspace link, no file id, no contact page', () => {
  for (const b of catalog.brands) {
    if (b.sourceURL) {
      assert.match(b.sourceURL, /^https:\/\//, b.id);
      assert.doesNotMatch(new URL(b.sourceURL).hostname, /(^|\.)(google\.[a-z.]+|googleusercontent\.com|goo\.gl|line\.me|lin\.ee)$/, b.id);
      assert.equal(getBrandLogo(b.name).sourceURL, new URL(b.sourceURL).href, `${b.id}: the page shows it`);
    }
    assert.ok(!(b.sourceURL && b.sourceSite), `${b.id}: a withheld page is named by its site only`);
    assert.equal(b.assetURL, undefined, `${b.id}: the address of the file is not published`);
  }
  for (const rel of ['data/brand-logos.json', 'assets/brand-logos-manifest.json']) assert.doesNotMatch(readFileSync(at(rel), 'utf8'), /drive\.google|docs\.google|googleusercontent|["'](?=[A-Za-z0-9_-]*[A-Z])(?=[A-Za-z0-9_-]*[a-z])1[A-Za-z0-9_-]{32,43}["']/, rel);
});

test('a bad record never shows a wrong mark', () => {
  const good = {id: 'B-1', name: 'One', role: 'brand', spriteId: 'logo-aaaa-s', file: 'assets/brand-logos.svg', sourceSHA256: 'a'.repeat(64), renditionSHA256: 'b'.repeat(64), mime: 'image/png', width: 100, height: 50};
  const meta = {sprites: [{url: 'assets/brand-logos.svg', revision: 'c'.repeat(12)}]};
  const issues = brands => configureBrandLogos({meta, brands}, []).invalidCatalog.map(x => x.reason);
  assert.deepEqual(issues([good]), []);
  assert.deepEqual(issues([{...good, sourceSHA256: 'x'}, {...good, id: 'B-2', role: 'unknown'}, {...good, id: 'B-3', file: 'https://example.org/x.svg'}, {...good, id: 'B-4', spriteId: '"><script>'}]), Array(4).fill('invalid_record'));
  assert.deepEqual(issues([good, {...good, name: 'Two'}]), ['duplicate_identity']);
  assert.deepEqual(issues([{...good, file: 'assets/brand-logos-2.svg'}]), ['sprite_not_listed']);
  configureBrandLogos({meta, brands: [good, {...good, id: 'B-2'}]}, []);
  assert.equal(getBrandLogo('One'), null, 'a name two brand ids share gets no mark');
  assert.equal(configureBrandLogos(null, data.rows).configured, false);
  assert.equal(brandLogoMarkup(data.rows[0].brand), '', 'without a registry the name stands alone');
  assert.equal(logoCoverage(['One']).matchedBrands, 0);
});
