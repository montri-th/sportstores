/**
 * A shop in a mall shows the mall's whole campus: the page hands the malls of the rows on view to the shared finder
 * (js/shell/venue-campus.js), draws what it finds beside the published footprints, and frames it once it is there.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {installVenueBuildings} from '../js/buildings.js';
import {campusFeatures} from '../js/shell/venue-campus.js';

const text = rel => fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const square = (lon, lat, d = 0.0002) => [[lon - d, lat - d], [lon + d, lat - d], [lon + d, lat + d], [lon - d, lat + d], [lon - d, lat - d]];
const found = (lon, lat, k = 0) => ({type: 'Feature', geometry: {type: 'Polygon', coordinates: [square(lon, lat)]}, _ring: square(lon, lat),
  properties: {site_point: k, match_method: k ? 'site' : 'inside', render_as: 'extrusion', height_m: 12, base_m: 0, display_height_m: 12.4, display_base_m: 0, height_status: 'basemap_render_height'}});
/** The few calls buildings.js makes on a map. */
function fakeMap() {
  const sources = new Map(), layers = new Set();
  return {data: id => sources.get(id)?.data, addSource: (id, s) => sources.set(id, {data: s.data, setData(d) { this.data = d; }}), getSource: id => sources.get(id),
    addLayer: l => layers.add(l.id), getLayer: id => layers.has(id), getZoom: () => 16, setLayoutProperty() {}, setPaintProperty() {}, on() {}, off() {}, removeLayer: id => layers.delete(id), removeSource: id => sources.delete(id), getCanvas: () => ({style: {}}), sources};
}
const rows = [{id: 'a1', brand: 'A', venue: 'Mall One', mallId: 'M1'}, {id: 'b1', brand: 'B', venue: 'Mall One', mallId: 'M1'}, {id: 'c1', brand: 'C', venue: 'Street', mallId: ''}];
const venue = {id: 'M1', label: 'Mall One', rowIds: ['a1', 'b1']};

test('the found campus is drawn for the mall of the rows on view, and leaves with them', () => {
  const map = fakeMap(), layer = installVenueBuildings(map, {type: 'FeatureCollection', features: []}, {rows});
  assert.equal(layer.displayedFeatures().length, 0, 'before the finder answers nothing is drawn');
  layer.setCampusFeatures(campusFeatures(venue, [found(100.68, 13.64, 0), found(100.681, 13.641, 1), found(100.682, 13.642, 2)]));
  const drawn = layer.displayedFeatures();
  assert.equal(drawn.length, 3, 'every building of the campus');
  assert.ok(drawn.every(f => f.properties.render_as === 'extrusion' && f.properties.mall_ids[0] === 'M1' && f.properties.selected_pos === 2 && f.properties.selected_brands === 2));
  assert.equal(layer.getCoverage().campusVenues, 1); assert.deepEqual(layer.getCoverage().unmatchedRowIds, ['c1']);
  const source = [...map.sources.values()][0].data.features;
  assert.ok(source.every(f => !('_ring' in f)), 'the working ring is not handed to the map');
  layer.update({rows: rows.filter(r => r.id === 'c1')});
  assert.equal(layer.displayedFeatures().length, 0, 'no row of the mall on view: no campus');
});

test('a published footprint keeps its place: a found building inside it is not drawn twice, the others join it', () => {
  const host = {type: 'Feature', geometry: {type: 'Polygon', coordinates: [square(100.68, 13.64, 0.0004)]},
    properties: {host_id: 'H1', outlet_ids: ['a1', 'b1'], mall_ids: ['M1'], venue_names: ['Mall One'], render_as: 'extrusion', height_m: 20, display_height_m: 20, display_base_m: 0, height_status: 'source_height'}};
  const layer = installVenueBuildings(fakeMap(), {type: 'FeatureCollection', features: [host]}, {rows});
  layer.setCampusFeatures(campusFeatures(venue, [found(100.68, 13.64, 0), found(100.6801, 13.6401, 1), found(100.683, 13.643, 2)]));
  assert.deepEqual(layer.displayedFeatures().map(f => f.properties.host_id), ['H1', 'campus:M1:2']);
  // A basemap outline that spans two malls: the published footprint stands for the mall, not what its point happens to stand in.
  layer.setCampusFeatures(campusFeatures(venue, [found(100.685, 13.645, 0)]));
  assert.deepEqual(layer.displayedFeatures().map(f => f.properties.host_id), ['H1']);
});

test('the page asks for the campus of every mall on view, at the mall’s own point and with its id in the site file', () => {
  const app = text('js/app.js');
  assert.match(app, /state\.campus = installVenueCampus\(map, \{\n    fetchJSON,/);
  assert.match(app, /state\.campus\?\.update\(\{venues: campusVenues\(\)\}\);/);
  assert.match(app, /siteId: c\?\.externalId \|\| r\.mallId/);
  assert.match(app, /onChange: \(\{features\}\) => \{ state\.buildings\?\.setCampusFeatures\(features\); updateBuildings\(\); syncBuildingLine\(\); refitOpen\(\); \}/);
  assert.match(app, /hosts: \w+\.flatMap\(f => \(f\._ring \? \[f\._ring\] : outerRings\(f\)\)\)/, 'the grey context leaves out the campus, not a neighbour that shares a wall');
  assert.match(app, /const detailRows = \(\) => \(venueLevel\(\) \? venueRows\(state\.scopeRows\) : state\.rows\);/, 'an open mall shows its own shops and buildings also outside the areas in focus');
  assert.match(text('index.html'), /"\.\/js\/shell\/venue-campus\.js": "\.\/js\/shell\/venue-campus\.js\?v=/);
});

test('an open listing that stands alone is looked at as one in a mall is: the eye-angle camera, quiet surroundings, its own building as the target', () => {
  const app = text('js/app.js');
  assert.match(app, /const aloneOpen = \(\) => state\.panel\.mode === 'store' && standsAlone\(rowById\(state\.panel\.id\)\);/);
  assert.match(app, /twoPoint: state\.twoPoint && \(venueLevel\(\) \|\| aloneOpen\(\)\) && !sheetOpen\(\)/, 'the same preset rule for both kinds of open place');
  assert.match(app, /setScene\(cameraPreset\(\) === 'eye' \? 'eye' : 'default', aloneOpen\(\) \? solidsOf\(openBuildings\(\)\) : venueTargets\(hostFeatures\)\)/, 'buildings in front of the lone building turn see-through');
  assert.match(app, /b\.disabled = !state\.view3d \|\| !\(venueLevel\(\) \|\| aloneOpen\(\)\);/, 'the eye-angle control works for a lone listing');
  assert.match(app, /else if \(aloneOpen\(\)\) frameStore\(rowById\(state\.panel\.id\)\);/, 'switching the angle frames the building again');
  assert.match(app, /const litRows = \(\) => \(aloneOpen\(\) \? \[\] : detailRows\(\)\);/, 'no mall is lit beside it');
  assert.match(app, /zoom: alone \? 17 : LOOK\.open\.zoom, exact: first,/, 'a listing in a mall opened after it is seen with its neighbourhood again');
  assert.match(app, /const STORE_SIDE = 0\.2;/); assert.match(app, /side: preset === 'eye' \? STORE_SIDE : 0/, 'a large building leaves room for the street round it');
});
