/**
 * Publication hygiene: the research sheet stays internal. No sheet, document, deck or Drive file id may stand in the
 * tree, in a link or bare, and no spreadsheet file either; a source is named by its title, tab, export date and SHA-256
 * (data/shops.json `meta.master`). The repository's own files (the shared shell apart, which is the family's) name no
 * production API address and none of the words kept for internal work. No published file carries a telephone number, an
 * e-mail address or a LINE account — in the text of a link either, read the way the address bar shows it
 * (percent-decoded). A source whose link would carry one is named by its site only (scripts/contact_rule.py).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join, relative} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SKIP = new Set(['.git', 'node_modules', 'evidence', 'dist', '.handoff-stage', '.cache']);
const LINK = /(?:docs\.google\.com\/(?:spreadsheets|document|presentation)\/d\/|drive\.google\.com\/(?:file\/d\/|drive\/folders\/|open\?id=))[A-Za-z0-9_-]{20,}/;
const bareId = text => [...text.matchAll(/['"`](1[A-Za-z0-9_-]{32,43})['"`]/g)].some(m => /[A-Z]/.test(m[1]) && /[a-z]/.test(m[1]));
// Built from pieces so this file does not hold the words it looks for.
const WORDS = ['lando' + 'meter\\.com/api', 'city' + 'meter-pages-deploy', 'sso-city' + 'meter', 'yo' + 'lk'];
const INTERNAL = new RegExp([...WORDS, 'mon' + 'tri(?!-th)'].join('|'), 'i');
// A source's own words (a road, a branch) may hold a name that is also a person's: the rows are checked for the other words only.
const INTERNAL_IN_ROWS = new RegExp(WORDS.join('|'), 'i');
const TEXT = /\.(js|mjs|json|geojson|md|html|css|py|txt|svg|webmanifest)$/;

// Thai telephone numbers, the forms scripts/contact_rule.py refuses (LINK_PHONE, LINK_PHONE_END): with separators anywhere
// in a text; without separators only at the end of a link's path, of a query value or of its fragment.
const SEP = '[-\\s.\\u2010-\\u2015]', EDGE = '(?<![0-9A-Za-z])';
const PHONE_ANYWHERE = new RegExp([
  `${EDGE}\\(?02\\)?${SEP}\\d{3}${SEP}\\d{4}(?!\\d)`,
  `${EDGE}\\(?0[3-9]\\d\\)?${SEP}\\d{3}${SEP}\\d{3,4}(?!\\d)`,
  `${EDGE}0${SEP}\\d{4}${SEP}\\d{4}(?!\\d)`,
  `${EDGE}0[689]${SEP}\\d{4}${SEP}\\d{4}(?!\\d)`,
  `${EDGE}(?:02${SEP}\\d{7}|0[3-9]\\d${SEP}\\d{6,7})(?!\\d)`,
  `\\+66${SEP}?\\d{1,2}(?:${SEP}?\\d{3,4}){2}(?!\\d)`,
  '\\+66\\d{8,9}(?!\\d)',
  '(?<![A-Za-z])[Tt][Ee][Ll]:\\+?[\\d\\-]{6,}',
].join('|'));
const PHONE_AT_END = new RegExp(`${EDGE}(?:0[2-9]\\d{7,8}|66[2-9]\\d{7,8})(?=/?$|\\.[A-Za-z]{2,5}$)`);
const LINK_IN_TEXT = /https?:\/\/[^\s"'<>\\)\]}]+/g;
const LINE_HOST = /(^|\.)(line\.me|lin\.ee|line\.naver\.jp)$/, LINE_IN_TEXT = /(?:line\.me|lin\.ee)\//i;
const HANDLE = /\/@(?!-?\d+\.\d+,)[^/?#]+/, EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;
const PERSON = /^https?:\/\/(?:[^/?#]+\.)?linkedin\.com\/in\//i;          // a person's own page is that person's account
const thaiDigits = s => s.replace(/[๐-๙]/g, d => String('๐๑๒๓๔๕๖๗๘๙'.indexOf(d)));
/** A text as the address bar shows it: percent-decoded (three rounds, run by run), Thai digits as ASCII digits, zero-width characters removed. */
function decoded(text) {
  let s = text;
  for (let i = 0; i < 3; i++) {
    const d = s.replace(/(?:%[0-9A-Fa-f]{2})+/g, run => { try { return decodeURIComponent(run); } catch { return run; } });
    if (d === s) break;
    s = d;
  }
  return thaiDigits(s).replace(/[\u200b\u200c\u200d\u2060\ufeff]/g, '');
}
const phoneIn = text => PHONE_ANYWHERE.exec(thaiDigits(text)) || PHONE_ANYWHERE.exec(decoded(text));
const afterHost = link => decoded(link.replace(/^https?:\/\/[^/?#]+/, ''));
const phoneAtLinkEnd = link => afterHost(link).split(/[?#&=]/).map(piece => PHONE_AT_END.exec(piece)).find(Boolean);
const hostOf = link => link.replace(/^https?:\/\//, '').split(/[/?#]/)[0].toLowerCase();
/** What a published link's own text gives away, or ''. */
const contactIn = link => (phoneIn(link) || phoneAtLinkEnd(link) ? 'telephone' : EMAIL.test(afterHost(link)) ? 'email' : LINE_HOST.test(hostOf(link)) || LINE_IN_TEXT.test(afterHost(link)) ? 'line_id' : HANDLE.test(afterHost(link).split(/[?#]/)[0]) || PERSON.test(link) ? 'account_handle' : '');

function files(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, out); else out.push(p);
  }
  return out;
}
const rel = p => relative(ROOT, p).split('\\').join('/');
const shared = r => r.startsWith('js/shell/') || r.startsWith('assets/lds/');   // the family's shared bytes
/** The published text files, with the pictures inside a sprite left out (base64 is not text). */
const texts = () => files(ROOT).map(p => [rel(p), p]).filter(([r, p]) => TEXT.test(r) && statSync(p).size <= 20e6)
  .map(([r, p]) => [r, readFileSync(p, 'utf8').replace(/;base64,[A-Za-z0-9+/=]+/g, ';base64,')]);

test('no sheet, document or Drive file id and no spreadsheet file in the tree', () => {
  for (const p of files(ROOT)) assert.ok(!/\.(xlsx|xls|ods|csv)$/i.test(rel(p)), `${rel(p)}: no spreadsheet file`);
  for (const [r, text] of texts()) {
    assert.ok(!LINK.test(text), `${r}: a link with a Google file id`);
    assert.ok(!bareId(text), `${r}: a bare Google file id`);
  }
});

test('the patterns catch an id and pass a placeholder or a hash', () => {
  assert.ok(LINK.test(`https://docs.google.com/spreadsheets/d/1${'aB_'.repeat(14)}/edit`));
  assert.ok(!LINK.test('https://drive.google.com/file/d/private/view'));
  assert.ok(bareId(`'1${'aB_'.repeat(14)}x'`));
  assert.ok(!bareId(`'${'0f'.repeat(32)}'`));
});

test('the repository’s own files name no production API address and no internal word', () => {
  for (const [r, text] of texts()) {
    if (shared(r) || r === 'tests/shell.test.js') continue;
    const hit = text.match(['data/shops.json', 'data/build-report.json', 'data/brand-logos.json'].includes(r) ? INTERNAL_IN_ROWS : INTERNAL);
    assert.ok(!hit, `${r}: ${hit?.[0]}`);
  }
});

test('the data names its master without a link', () => {
  const {meta} = JSON.parse(readFileSync(join(ROOT, 'data/shops.json'), 'utf8'));
  assert.equal(meta.master.url, undefined);
  for (const k of ['title', 'tab', 'exportSha256', 'exportedOn', 'rows']) assert.ok(meta.master[k], k);
  assert.doesNotMatch(readFileSync(join(ROOT, 'data/build-report.json'), 'utf8'), /\/home\/|\/Users\/|[A-Z]:\\\\/, 'no path of the machine that built the data');
});

test('no telephone number, e-mail address or LINE account in any published file, in the text of a link either', () => {
  for (const [r, text] of texts()) {
    if (r === 'tests/shell.test.js' || shared(r)) continue;
    const phone = phoneIn(text);
    assert.ok(!phone, `${r}: a telephone number (${phone?.[0].replace(/\d/g, '#')})`);
    // The rule's own files name the LINE hosts they refuse; everything a reader sees names none.
    if (!r.startsWith('tests/') && !r.startsWith('scripts/') && !r.startsWith('js/')) {
      const plain = decoded(text), mail = plain.match(EMAIL);
      assert.ok(!mail, `${r}: an e-mail address (${mail?.[0].replace(/\w/g, '·')})`);
      assert.doesNotMatch(plain, LINE_IN_TEXT, `${r}: a LINE address`);
    }
    if (r.startsWith('tests/')) continue;
    for (const link of text.match(LINK_IN_TEXT) || []) {
      const why = /unpkg\.com\/|\$\{/.test(link) ? '' : contactIn(link);
      assert.equal(why, '', `${r}: a link to ${hostOf(link)} carries a contact detail`);
    }
  }
});

test('a mark says nothing but its drawing: no folder of somebody\'s computer, no address, no script in a vector file of the sprites', () => {
  for (const p of files(join(ROOT, 'assets')).filter(p => /-logos(?:-\d+)?\.svg$/.test(p))) {
    for (const [, body] of readFileSync(p, 'utf8').matchAll(/data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)/g)) {
      const drawing = Buffer.from(body, 'base64').toString('utf8').replace(/;base64,[A-Za-z0-9+/=]+/g, ';base64,');
      const words = drawing.replace(/<[^!][^>]*>/g, ' ');   // what stands between the tags and in comments; the rest is geometry
      assert.doesNotMatch(drawing, /sodipodi:doc|export-filename|[A-Za-z]:\\[^"'<>]{2}|\/(?:Users|home)\/|file:\/\//i, `${rel(p)}: a folder or a file name`);
      assert.doesNotMatch(drawing, /<script|\son[a-z]+\s*=|<foreignObject/i, `${rel(p)}: something that runs`);
      assert.ok(!phoneIn(words) && !EMAIL.test(drawing), `${rel(p)}: a contact detail`);
    }
  }
});

test('the patterns catch the Thai telephone forms, encoded ones too, and pass ids, dates, hashes and coordinates', () => {
  const d = (n, digit = '0') => digit.repeat(n);   // digits are made here, so that this file holds no number of its own
  const mobile = `08${d(1, '1')}-${d(3)}-${d(4)}`, bangkok = `02-${d(3)}-${d(4)}`, province = `05${d(1, '3')}-${d(3)}-${d(3)}`;
  const forms = [mobile, bangkok, province, mobile.replaceAll('-', ' '), `0-2${d(3)}-${d(4)}`, `08-1${d(3)}-${d(4)}`, `081-${d(7)}`, `02-${d(7)}`,
    `+66 81 ${d(3)} ${d(4)}`, `+6681${d(7)}`, `(02) ${d(3)} ${d(4)}`, thaiDigits(mobile).replace(/0/g, '๐')];
  for (const n of forms) assert.ok(phoneIn(`ร้าน ${n}`), n.replace(/[\d๐-๙]/g, '#'));
  const name = encodeURIComponent('ร้านค้า'), at = String.fromCharCode(64);
  for (const link of [`https://example.org/${name}-${mobile}`, `https://example.org/${name}_12-${bangkok}`, `https://example.org/x?q=${mobile.replaceAll('-', '%20')}`, `https://example.org/x?q=${mobile.replaceAll('-', '%252D')}`,
    `https://example.org/${name}-08${d(8)}`, `https://example.org/x?tel=08${d(8)}&y=1`, `https://example.org/p/66${d(1, '8')}${d(8)}.html`]) assert.equal(contactIn(link), 'telephone', link.replace(/\d/g, '#'));
  assert.equal(contactIn(`https://example.org/contact?to=shop${at}example.org`), 'email');
  assert.equal(contactIn(`https://page.line${'.me'}/abc`), 'line_id');
  assert.equal(contactIn(`https://example.org/share?u=https%3A%2F%2Flin${'.ee'}%2Fabc`), 'line_id');
  assert.equal(contactIn(`https://example.org/${at}someone/video/1`), 'account_handle');
  for (const ok of [`https://example.org/newsdetail/00${d(8, '5')}`, `https://example.org/p/A00${d(6, '1')}`, `https://maps.example.org/place/x/${at}13.7563,100.5018,17z`, 'https://example.org/branch/12']) assert.equal(contactIn(ok), '', ok);
  for (const ok of ['2026-12-14T07:24:57+00:00', '0001-4000-8000-0000', 'SC-000256', '13.86080, 100.70917', 'id=3175:2024-04-24-08-35-55', '806ea784cfe90ba335bed1f6bff202776bfa69e167f7c7bd265c4054cd798693', '65,627,487', '1440×900'])
    assert.ok(!phoneIn(ok), ok);
});

test('a link whose own text carries a contact detail is withheld: the row names the site only, and the report never the link', () => {
  const {rows, meta} = JSON.parse(readFileSync(join(ROOT, 'data/shops.json'), 'utf8')), byReason = {};
  for (const r of rows) for (const field of ['source', 'statusSource', 'coordinateSource']) {
    if (r[field]) assert.equal(contactIn(r[field]), '', `${r.id} ${field}`);
    const site = r[`${field}Site`], why = r[`${field}Withheld`];
    if (!why) continue;
    assert.ok(['telephone', 'email', 'line_id', 'account_handle'].includes(why), `${r.id} ${why}`);
    assert.match(site, /^[a-z0-9.-]+$/, r.id);
    byReason[why] = (byReason[why] || 0) + 1;
  }
  for (const r of rows) for (const field of ['brand', 'name', 'venue', 'district', 'unitFloor', 'group', 'format']) {
    const text = String(r[field] || '');
    assert.ok(!phoneIn(text) && !EMAIL.test(decoded(text)) && !LINE_IN_TEXT.test(decoded(text)), `${r.id} ${field}: a contact detail in a displayed text`);
  }
  const report = JSON.parse(readFileSync(join(ROOT, 'data/build-report.json'), 'utf8')).sourceLinksWithheld;
  assert.deepEqual(report.byReason, byReason);
  assert.equal(report.links, Object.values(byReason).reduce((a, b) => a + b, 0));
  assert.deepEqual(meta.sourceLinksWithheld && typeof meta.sourceLinksWithheld, 'object');
  assert.doesNotMatch(JSON.stringify(report), /https?:/, 'the report names ids and sites, never the link');
});
