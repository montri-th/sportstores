/**
 * Publication hygiene: the research sheet stays internal. No sheet, document, deck or Drive file id may stand in the
 * tree, in a link or bare, and no spreadsheet file either; a source is named by its title, tab, export date and SHA-256
 * (data/shops.json `meta.master`). The repository's own files (the shared shell apart, which is the family's) name no
 * production API address and none of the words kept for internal work.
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

function files(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, out); else out.push(p);
  }
  return out;
}

test('no sheet, document or Drive file id and no spreadsheet file in the tree', () => {
  for (const p of files(ROOT)) {
    const rel = relative(ROOT, p);
    assert.ok(!/\.(xlsx|xls|ods)$/i.test(rel), `${rel}: no spreadsheet file`);
    if (!/\.(js|mjs|json|geojson|md|html|css|py|txt|webmanifest)$/.test(rel) || statSync(p).size > 20e6) continue;
    const text = readFileSync(p, 'utf8');
    assert.ok(!LINK.test(text), `${rel}: a link with a Google file id`);
    assert.ok(!bareId(text), `${rel}: a bare Google file id`);
  }
});

test('the patterns catch an id and pass a placeholder or a hash', () => {
  assert.ok(LINK.test(`https://docs.google.com/spreadsheets/d/1${'aB_'.repeat(14)}/edit`));
  assert.ok(!LINK.test('https://drive.google.com/file/d/private/view'));
  assert.ok(bareId(`'1${'aB_'.repeat(14)}x'`));
  assert.ok(!bareId(`'${'0f'.repeat(32)}'`));
});

test('the repository’s own files name no production API address and no internal word', () => {
  for (const p of files(ROOT)) {
    const rel = relative(ROOT, p).split('\\').join('/');
    if (rel.startsWith('js/shell/') || rel === 'tests/shell.test.js' || rel.startsWith('assets/lds/')) continue;   // the family's shared bytes
    if (!/\.(js|mjs|json|geojson|md|html|css|py|txt|webmanifest)$/.test(rel) || statSync(p).size > 20e6) continue;
    const hit = readFileSync(p, 'utf8').match(rel === 'data/shops.json' ? INTERNAL_IN_ROWS : INTERNAL);
    assert.ok(!hit, `${rel}: ${hit?.[0]}`);
  }
});

test('the data names its master without a link', () => {
  const {meta} = JSON.parse(readFileSync(join(ROOT, 'data/shops.json'), 'utf8'));
  assert.equal(meta.master.url, undefined);
  for (const k of ['title', 'tab', 'exportSha256', 'exportedOn', 'rows']) assert.ok(meta.master[k], k);
});
