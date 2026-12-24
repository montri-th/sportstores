// One chrome read per animation frame (frame-geometry.js): the labels and the pins share it instead of forcing a
// layout each (Optical Shops 0.1.0, CPU profile 2026-12-09).
import test from 'node:test';
import assert from 'node:assert/strict';
import {frameChrome, CHROME_SELECTOR} from '../js/frame-geometry.js';

const rect = (left, top, width, height) => ({left, top, right: left + width, bottom: top + height, width, height});
function fakePage() {
  let reads = 0;
  const el = (selectors, r) => ({offsetWidth: r.width, offsetHeight: r.height, matches: s => s.split(',').map(x => x.trim()).some(x => selectors.includes(x)), getBoundingClientRect: () => { reads++; return r; }});
  const items = [el(['.map-legend'], rect(10, 700, 380, 120)), el(['.map-toolbar button'], rect(10, 60, 80, 40)), {offsetWidth: 0, offsetHeight: 0, matches: () => true, getBoundingClientRect: () => { reads++; return rect(0, 0, 0, 0); }}];
  const container = {clientWidth: 1000, clientHeight: 800, getBoundingClientRect: () => { reads++; return rect(0, 48, 1000, 800); }};
  const panel = {querySelectorAll: s => { assert.equal(s, CHROME_SELECTOR); return items; }};
  return {panel, container, reads: () => reads};
}

test('one read per frame: the same timestamp reuses the boxes, a new frame reads again', () => {
  const page = fakePage();
  const a = frameChrome(page.panel, page.container, 1000);
  const after = page.reads();
  const b = frameChrome(page.panel, page.container, 1000);
  assert.equal(a, b);
  assert.equal(page.reads(), after, 'no second geometry read in the same frame');
  frameChrome(page.panel, page.container, 1016);
  assert.ok(page.reads() > after);
  assert.notEqual(frameChrome(page.panel, page.container), frameChrome(page.panel, page.container), 'without a timestamp it always reads');
});

test('boxes are relative to the map container, grown by the padding, and hidden chrome is left out', () => {
  const g = frameChrome(fakePage().panel, fakePage().container, 2000);
  assert.deepEqual(g.boxes('.map-legend', 4), [{left: 6, right: 394, top: 648, bottom: 776}]);
  assert.equal(g.boxes('.map-toolbar button, .map-legend', 3).length, 2);
  assert.equal(g.width, 1000);
  assert.equal(g.height, 800);
  let calls = 0;
  const reserved = () => { calls++; return 52; };
  assert.equal(g.once(reserved), 52);
  assert.equal(g.once(reserved), 52);
  assert.equal(calls, 1, 'a reserved-space reader runs once per frame');
});
