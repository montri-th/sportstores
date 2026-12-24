// The count scale: LDS 0.9.7 `count`, all 41 samples by rank (owner standing rule: "Color scale ขอให้ใช้ 41 scales ตาม LDS
// เสมอ"), the same method CityMETER · Commercial District uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import {COUNT_SCALE, RAMP_STEPS, RAMP_MIN_WIDTH, buildCountClasses, classify, contrastRatio, inkFor, needsPlate, rampTicks, rampLegendHTML} from '../js/scales.js';

// machine.analyticalScales.scales[scaleId="count"].lut of Landometer-Design-System-v0.9.7.md, copied once here so an edit
// to js/scales.js cannot pass unnoticed.
const LDS_COUNT_LUT = [
  '#F4F0E7', '#EEEDE5', '#E8EBE3', '#E3E8E1', '#DDE5DF', '#D7E3DD', '#D1E0DB', '#CBDDD9',
  '#C5DAD7', '#C0D8D6', '#BAD5D4', '#B4D2D2', '#AED0D0', '#A8CDCE', '#A2CACC', '#9CC8CA',
  '#96C5C8', '#90C2C6', '#8ABFC4', '#83BDC2', '#7DBAC0', '#78B3BC', '#73ADB8', '#6EA7B4',
  '#69A0B0', '#649AAC', '#5F93A8', '#5A8DA4', '#5587A0', '#50809C', '#4C7A98', '#477494',
  '#436E90', '#3E688C', '#3A6288', '#355C84', '#315680', '#2D507C', '#294A78', '#254474',
  '#213E70',
];

test('the count family is the approved 41-sample LUT, unchanged, with its anchors at samples 0, 20 and 40', () => {
  assert.equal(RAMP_STEPS, 41);
  assert.deepEqual([...COUNT_SCALE.lut], LDS_COUNT_LUT);
  assert.deepEqual([...COUNT_SCALE.anchors], [LDS_COUNT_LUT[0], LDS_COUNT_LUT[20], LDS_COUNT_LUT[40]]);
  assert.equal(COUNT_SCALE.scaleId, 'count');
  assert.equal(COUNT_SCALE.themePolicy, 'identical-light-values-on-both-themes');
  assert.match(COUNT_SCALE.scaleVersion, /^4ff5c1fb[0-9a-f]{56}$/);
});

test('rank ramp: the lowest value takes sample 0, the highest sample 40, equal values share one sample, levels ascend', () => {
  const m = buildCountClasses([20, 16, 16, 13, 12, 1, 1, 1, 2, 0, 0]);
  assert.equal(m.method, 'rank');
  assert.equal(m.min, 1);
  assert.equal(m.max, 20);
  assert.deepEqual(m.levels.map(l => l.value), [1, 2, 12, 13, 16, 20]);
  assert.equal(m.levels[0].index, 0);
  assert.equal(m.levels.at(-1).index, 40);
  for (let i = 1; i < m.levels.length; i++) assert.ok(m.levels[i].index > m.levels[i - 1].index, 'a larger value never gets a lighter sample');
  for (const l of m.levels) assert.equal(l.fill, LDS_COUNT_LUT[l.index]);
  assert.equal(m.levels.find(l => l.value === 16).units, 2);
  assert.equal(m.levelCount, 6);
  // One distinct value closes the ramp on its darkest sample.
  assert.equal(buildCountClasses([7, 7]).levels[0].index, 40);
  assert.deepEqual(buildCountClasses([]).levels, []);
  assert.deepEqual(buildCountClasses([0, 0]).levels, [], 'zero is a measured fact, never a level');
});

test('classify keeps zero, missing and out-of-scope apart and reads the same level the legend shows', () => {
  const m = buildCountClasses([20, 16, 13, 1]);
  assert.equal(classify(20, m).fill, '#213E70');
  assert.equal(classify(1, m).fill, '#F4F0E7');
  const zero = classify(0, m);
  assert.equal(zero.state, 'measured_zero');
  assert.equal(zero.fill, LDS_COUNT_LUT[0]);
  assert.equal(zero.outline, COUNT_SCALE.zeroOutline);
  assert.equal(classify(null, m).state, 'no_data');
  assert.equal(classify(NaN, m).state, 'no_data');
  assert.equal(classify(null, m).fill, COUNT_SCALE.noData);
  assert.equal(classify(5, m, 'out_of_scope').fill, null);
  for (const l of m.levels) assert.equal(classify(l.value, m).fill, l.fill);
  // A value between two levels takes the lower level (levels are the values on screen; nothing is interpolated).
  assert.equal(classify(15, m).fill, classify(13, m).fill);
});

test('legend: all 41 samples in order, ticks at their own samples, never crowding, the highest always labelled', () => {
  const m = buildCountClasses([20, 16, 16, 13, 12, 9, 7, 5, 4, 3, 2, 2, 1, 1, 1]);
  const html = rampLegendHTML(m, {zero: true, zeroTitle: '0 = ไม่มีแบรนด์'});
  const cells = [...html.matchAll(/<i style="background:(#[0-9A-F]{6})" data-step="(\d+)"><\/i>/g)];
  assert.equal(cells.length, 41);
  assert.deepEqual(cells.map(c => c[1]), LDS_COUNT_LUT);
  assert.match(html, /aria-label="41 ระดับสีตามลำดับค่า ต่ำสุด 1 สูงสุด 20 แบรนด์"/);
  assert.match(html, /class="legend-step ramp-zero" title="0 = ไม่มีแบรนด์"/);
  const ticks = rampTicks(m.levels);
  assert.equal(ticks[0].value, 1);
  assert.equal(ticks.at(-1).value, 20);
  for (let i = 1; i < ticks.length; i++) assert.ok(ticks[i].index - ticks[i - 1].index >= 8, 'ticks keep 8 samples apart');
  assert.equal(RAMP_MIN_WIDTH, 204);
  assert.equal(rampLegendHTML(buildCountClasses([])), '');
});

test('numbers on a fill reach 4.5:1 with their ink, or sit on a plate', () => {
  for (const fill of LDS_COUNT_LUT) {
    const ratio = contrastRatio(fill, inkFor(fill));
    assert.ok(ratio >= 4.5 || needsPlate(fill), `${fill}: ${ratio.toFixed(2)}`);
    assert.equal(needsPlate(fill), ratio < 4.5);
  }
  assert.equal(inkFor('#213E70'), '#FFFFFF');
  assert.equal(inkFor('#F4F0E7'), '#182327');
  const m = buildCountClasses([11, 6, 1]);
  assert.equal(typeof classify(6, m).plate, 'boolean');
});
