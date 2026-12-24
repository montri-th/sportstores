/**
 * The area's context over time (docs/new-demo/STARTER.md §7): a series CityMETER · Administrative Area publishes, read
 * by relative URL with the shared trend module.
 *   file     the address of the page's selection (country or province) and the URL of its file · a file that is not the
 *            contract or names another measure is refused
 *   view     the block with the module's pieces · no block for a place the file does not hold · the source for the one
 *            foot line, in Thai and in English
 *   page     the overview carries the section under a heading that calls it the area's context, and one foot line
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CONTEXT_BASE, MEASURE, contextDoc, contextFile, trendAt, trendBlocks, trendSource, validTrend} from '../js/trend-view.js';
import {CONTEXT} from '../js/dataset.js';

const read = rel => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');
// A copy of the published file, cut to the country and one province (tests/fixtures/context-sample.json).
const sample = JSON.parse(read('tests/fixtures/context-sample.json'));
const doc = contextDoc(sample.json);
const PLACE = sample.province;
const nameOf = at => ({TH: 'ทั้งประเทศ', [PLACE]: sample.provinceTh}[at] || at);

test('the address of a selection and the URL of its file', () => {
  assert.equal(trendAt(''), 'TH');
  assert.equal(trendAt(PLACE), PLACE);
  assert.equal(CONTEXT_BASE, '../administrativearea/data/trend/');
  if (CONTEXT.kind === 'pack') {
    assert.equal(contextFile('TH'), '../administrativearea/data/trend/population-pack/TH.json');
    assert.equal(contextFile(PLACE), `../administrativearea/data/trend/population-pack/${PLACE}.json`);
    assert.equal(contextFile(`${PLACE}/D/0001`), `../administrativearea/data/trend/population-pack/${PLACE}.json`);
  } else {
    assert.equal(contextFile('TH'), `../administrativearea/data/trend/${CONTEXT.file}`);
    assert.equal(contextFile(PLACE), contextFile('TH'), 'one file for every province');
  }
  assert.equal(MEASURE.id, CONTEXT.measure);
  assert.ok(validTrend(doc), 'the sample is the contract and names the measure');
  assert.equal(validTrend({...doc, measure: {...doc.measure, id: 'another-measure'}}), false, 'another measure is refused');
  assert.equal(validTrend({...doc, schema: 'something-else/1'}), false, 'another schema is refused');
});

test('the block: the module’s pieces for a place the file holds, nothing for one it does not', () => {
  const html = trendBlocks(doc, PLACE, {nameOf});
  assert.match(html, /class="trend"/);
  assert.match(html, /data-trend-chip=/, 'the range chips');
  assert.match(text(html), new RegExp(sample.provinceTh));
  assert.doesNotMatch(text(html), /undefined|NaN|null/);
  assert.match(trendBlocks(doc, PLACE, {nameOf, lang: 'en'}), /Show as a table/);
  assert.equal(trendBlocks(doc, '', {nameOf}), '', 'no address, no section');
  assert.equal(trendBlocks(doc, 'ZZZ', {nameOf}), '', 'a place the file does not hold');
});

test('the source of the file for the one foot line, in both languages', () => {
  assert.ok(trendSource(doc).startsWith(`${CONTEXT.th}: ${CONTEXT.sourceTh} ผ่าน CityMETER Administrative Area อ่าน `));
  assert.ok(trendSource(doc, 'en').startsWith(`${CONTEXT.en}: ${CONTEXT.sourceEn} via CityMETER Administrative Area, read `));
});

test('the overview carries the section as the area’s context, and one provenance line', () => {
  const panel = read('js/panel.js');
  assert.match(panel, /id="ctx-trend"/);
  assert.match(panel, /บริบทของพื้นที่/);
  assert.match(panel, /ไม่ใช่จำนวนลูกค้า/);
  const overview = panel.slice(panel.indexOf('export function renderOverview'), panel.indexOf('export function renderNeighborhood'));
  assert.equal((overview.match(/class="hint panel-foot"/g) || []).length, 1, 'one foot line in the overview');
  const app = read('js/app.js');
  assert.match(app, /renderOverview\(\{trend: trendCtx\(\)/);
  assert.match(app, /'trend': \['กราฟบริบทของพื้นที่'/, 'a missing context file is said on the page');
  assert.match(read('index.html'), /trend\.css\?v=/);
});
