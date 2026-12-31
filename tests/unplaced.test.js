/** An open record without a point of its own: the map shows the province it is in (js/app.js#frameStore, #frameProvinceOf). The page's own functions are read from js/app.js and run here. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const part = head => { const i = app.indexOf(`\n${head}`); assert.ok(i >= 0, `${head} stands in js/app.js`); return app.slice(i + 1, app.indexOf('\n}\n', i) + 3); };
/** What the camera is told for one record; the point of a record is not needed here. */
function told(r) {
  const calls = [], state = {map: 'map', provinces: 'outlines', framed: {id: 'store:before'}};
  const known = {Phuket: {code: 'PKT'}};
  new Function('state', 'hasPoint', 'provinceBounds', 'provinceByName', 'maplibregl', 'fitPitched', 'cameraPadding', 'animate', 'fitMap', 'r', `${part('function frameProvinceOf(')}${part('function frameStore(')}frameStore(r);`)(
    state, x => Number.isFinite(x.longitude), (all, code) => (code ? `${all}:${code}` : null), name => known[name], {}, (map, box, o) => calls.push([box, o.preset, o.maxZoom]), () => 24, () => false, () => calls.push(['overview']), r);
  assert.equal(state.framed, null, 'no building is waited for');
  return calls;
}

test('a record without a point shows the province it is in; without a province, the whole view', () => {
  assert.deepEqual(told({id: 'a', province: 'Phuket', longitude: null}), [['outlines:PKT', 'plan', 11]]);
  assert.deepEqual(told({id: 'b', province: '', longitude: null}), [['overview']]);
});

test('every way in does so: the list and the search box, the address, back and forward, and the closing sheet of a phone', () => {
  assert.doesNotMatch(app, /if \(r && hasPoint\(r\)\) frameStore\(/);
  assert.equal(app.match(/if \(r\) frameStore\(r/g).length, 3);
  assert.match(part('function selectStore('), /\} else if \(state\.loaded\) \{[^}]*if \(fly\) frameStore\(r\);/);
});
