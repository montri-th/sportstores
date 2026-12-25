/**
 * Venue marks: what CityMETER · Shopping Center publishes, matched by venue id only, delivered as symbols of
 * assets/venue-logos.svg (data/venue-logos.json, scripts/build-venue-logos.py).
 */
import test, {beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import {ROLE_LABELS, configureVenueLogos, getVenueLogo, venueLogoMarkup} from '../js/venue-logos.js';
import {configureBrandLogos, getBrandLogo} from '../js/brand-logos.js';
import {buildStoreDetail} from '../js/profile-model.js';
import {renderStore} from '../js/panel.js';

const at = rel => new URL(`../${rel}`, import.meta.url);
const json = rel => JSON.parse(readFileSync(at(rel), 'utf8'));
const sha256 = data => createHash('sha256').update(data).digest('hex');
const catalog = json('data/venue-logos.json'), data = json('data/shops.json');
const centers = new Map(data.centers.map(c => [c.id, c]));
beforeEach(() => configureVenueLogos(catalog));

test('every record passes the registry rules and every link is a venue of the page', () => {
  const c = configureVenueLogos(catalog);
  assert.deepEqual(c.issues, []);
  assert.deepEqual(catalog.issues, []);
  assert.equal(c.assets, catalog.meta.count);
  assert.equal(c.centers, catalog.meta.centersWithLogo);
  assert.equal(catalog.meta.centers, data.centers.length);
  for (const x of catalog.centers) {
    assert.ok(centers.has(x.id), x.id);
    assert.ok(centers.get(x.id).externalId, `${x.id}: linked by the retail venue id`);
    assert.equal(x.name, centers.get(x.id).name);
    assert.ok(Object.hasOwn(ROLE_LABELS, x.role), x.role);
  }
});

test('the bytes in the sprite are the rendition the registry records', () => {
  const bodies = new Map(catalog.meta.sprites.flatMap(s => {
    const bytes = readFileSync(at(s.url));
    assert.equal(sha256(bytes), s.sha256); assert.equal(s.revision, s.sha256.slice(0, 12)); assert.ok(bytes.length < 2_500_000);
    return [...bytes.toString('utf8').matchAll(/<symbol id="([^"]+)"[^>]*>(.*?)<\/symbol>/gs)].map(m => [`${s.url}#${m[1]}`, m[2]]);
  }));
  for (const a of catalog.assets) {
    const body = bodies.get(`${a.file}#${a.spriteId}`), image = body?.match(/href="data:([a-z/+-]+);base64,([^"]+)"/);
    assert.ok(image, a.key);
    assert.equal(image[1], a.mime);
    assert.equal(sha256(Buffer.from(image[2], 'base64')), a.renditionSHA256, a.key);
    assert.equal(a.key, `VL-${a.sourceSHA256.slice(0, 16)}`);
    if (a.mime !== 'image/svg+xml') assert.ok(Math.max(a.width, a.height) <= 160, a.key);
    if (a.shownBox) { const [left, top, right, bottom] = a.shownBox; assert.ok(left >= 0 && top >= 0 && right <= a.originalWidth + 0.02 && bottom <= a.originalHeight + 0.02 && right > left && bottom > top, `${a.key}: the box lies inside the original`); }
    if (a.sourcePage) { assert.match(a.sourcePage, /^https:\/\//); assert.doesNotMatch(new URL(a.sourcePage).hostname, /(^|\.)(google\.[a-z.]+|googleusercontent\.com|goo\.gl|line\.me|lin\.ee)$/, a.key); }
    assert.equal(a.assetURL, undefined, `${a.key}: the address of the file is not published`);
  }
  assert.equal(bodies.size, catalog.assets.length);
  if (!catalog.assets.length) assert.ok(!existsSync(at('assets/venue-logos.svg')), 'no mark, no sprite');
  assert.ok(!existsSync(at('assets/venue-logos')), 'no separate logo files: they would not fit the portal\'s file budget');
});

test('a venue without a mark shows its name; nothing is matched by a name', () => {
  assert.equal(getVenueLogo({mallId: ''}), null);
  assert.equal(getVenueLogo({mallId: 'SC-0', venue: catalog.centers[0]?.name || 'x'}), null, 'the name alone finds nothing');
  assert.equal(venueLogoMarkup({mallId: 'SC-0'}), '');
  for (const x of catalog.centers) {
    const html = venueLogoMarkup({mallId: x.id}, {size: 'lg', decorative: false}), logo = getVenueLogo({mallId: x.id});
    assert.match(html, /role="img" aria-label="โลโก้ /);
    assert.ok(html.includes(`#${logo.spriteId}"`));
    assert.equal(logo.roleLabel !== '', x.role !== 'venue_specific', `${x.id}: a shared mark says so`);
  }
  assert.equal(configureVenueLogos(null).complete, false);
  assert.equal(getVenueLogo({mallId: catalog.centers[0]?.id || 'x'}), null, 'without a registry no mark shows');
});

test('a listing shows its venue\'s mark whether or not its brand has one', () => {
  const show = r => renderStore(buildStoreDetail(r, {rows: data.rows, all: data.rows, geojson: null, centers: data.centers}));
  const marked = data.rows.filter(r => getVenueLogo({mallId: r.mallId}));
  if (!marked.length) return;
  const brandLogos = json('data/brand-logos.json');
  configureBrandLogos(brandLogos, data.rows);
  const bare = marked.find(r => !getBrandLogo(r.brand)), both = marked.find(r => getBrandLogo(r.brand));
  for (const r of [bare, both].filter(Boolean)) {
    const html = show(r), fact = html.match(/<dd class="fact-venue">(.*?)<\/dd>/s)[1];
    assert.ok(fact.includes(`#${getVenueLogo({mallId: r.mallId}).spriteId}"`), `${r.id}: the venue mark stands by the venue`);
    assert.equal(/detail-logo/.test(html), Boolean(getBrandLogo(r.brand)), r.id);
  }
  configureBrandLogos(null, data.rows);
  assert.ok(show(marked[0]).includes('venue-logo-md'), 'also when no brand mark could be loaded');
  configureBrandLogos(brandLogos, data.rows);
});
