/**
 * Analytical scale used by the neighbourhood layer, the province frames, the ranking bars and the mix matrix.
 *
 * Family: LDS 0.9.7 `count` (sequential, totals — not a rate or density), copied exactly from the approved source
 * (machine.analyticalScales.scales[scaleId="count"] of Landometer-Design-System-v0.9.7.md, scaleVersion
 * 4ff5c1fb…80). DATAVIZ-02/03: the approved light 41-sample LUT is consumed unchanged on both themes; nothing is
 * interpolated here.
 *
 * All 41 samples (owner standing rule “Color scale ขอให้ใช้ 41 scales ตาม LDS เสมอ”; the rank method CityMETER ·
 * Shopping Center set on 2026-10-25 and CityMETER · Commercial District uses, montri-th/commercialdistrict
 * js/scales.js `buildRamp`): the colour of a value is the LUT sample of its rank among the measured nonzero values
 * being read (the neighbourhoods, provinces or matrix cells on screen). Equal values share one sample; the highest
 * value closes the ramp; the map, the legend, the lists and the charts read the same `levels`. Zero is a measured
 * fact (sample 0 + the zero outline, EVID-05 `measured_zero`), never a level; an area outside the defined set is
 * `out_of_scope` and gets no data colour; a missing value is `no_data`, never zero.
 */
export const COUNT_SCALE = Object.freeze({
  scaleId: 'count',
  kind: 'sequential',
  unit: 'แบรนด์',
  labelTh: 'จำนวนรวม',
  anchors: Object.freeze(['#F4F0E7', '#7DBAC0', '#213E70']),
  lut: Object.freeze([
    '#F4F0E7', '#EEEDE5', '#E8EBE3', '#E3E8E1', '#DDE5DF', '#D7E3DD', '#D1E0DB', '#CBDDD9',
    '#C5DAD7', '#C0D8D6', '#BAD5D4', '#B4D2D2', '#AED0D0', '#A8CDCE', '#A2CACC', '#9CC8CA',
    '#96C5C8', '#90C2C6', '#8ABFC4', '#83BDC2', '#7DBAC0', '#78B3BC', '#73ADB8', '#6EA7B4',
    '#69A0B0', '#649AAC', '#5F93A8', '#5A8DA4', '#5587A0', '#50809C', '#4C7A98', '#477494',
    '#436E90', '#3E688C', '#3A6288', '#355C84', '#315680', '#2D507C', '#294A78', '#254474',
    '#213E70',
  ]),
  noData: '#D5DAD6',
  zeroOutline: '#7D877F',
  scaleVersion: '4ff5c1fb4be71ecd13c48685b38371b528bcd4ce369ce964a75354c2eb4d0980',
  themePolicy: 'identical-light-values-on-both-themes',
});

export const RAMP_STEPS = 41;
const NUMBER = new Intl.NumberFormat('th-TH', {maximumFractionDigits: 0});

/** WCAG relative-luminance contrast ratio (ink choice and tests). */
export function contrastRatio(hexA, hexB) {
  const lum = hex => {
    const c = hex.replace('#', '');
    const [r, g, b] = [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [a, b] = [lum(hexA), lum(hexB)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Label ink on a fill: the foundation text pair that reaches the higher contrast. */
export function inkFor(fill) {
  const dark = '#182327', light = '#FFFFFF';
  return contrastRatio(fill, dark) >= contrastRatio(fill, light) ? dark : light;
}

/** Numbers set directly on a data fill need 4.5:1; the few mid samples that reach it with neither ink get a plate. */
export const needsPlate = fill => contrastRatio(fill, inkFor(fill)) < 4.5;

/**
 * The 41-sample rank ramp of one reading. `values` are the measured counts of every unit being read (measured zeros
 * included: they are facts, not levels). Returns {levels, ticks, min, max, zero, …}.
 */
export function buildCountClasses(values, {unit = COUNT_SCALE.unit} = {}) {
  const measured = (Array.isArray(values) ? values : []).filter(x => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  const distinct = [];
  for (const v of measured) {
    const last = distinct.at(-1);
    if (last && last.value === v) last.n++;
    else distinct.push({value: v, n: 1});
  }
  const total = measured.length;
  let below = 0;
  const mid = distinct.map(d => { const p = (below + d.n / 2) / total; below += d.n; return p; });
  const span = mid.length > 1 ? mid.at(-1) - mid[0] : 0;
  const levels = distinct.map((d, j) => {
    const index = span > 0 ? Math.round(((mid[j] - mid[0]) / span) * (RAMP_STEPS - 1)) : RAMP_STEPS - 1;
    const fill = COUNT_SCALE.lut[index];
    return {value: d.value, units: d.n, index, fill, ink: inkFor(fill)};
  });
  return {
    scaleId: COUNT_SCALE.scaleId, scaleVersion: COUNT_SCALE.scaleVersion, unit, method: 'rank', steps: RAMP_STEPS, lut: COUNT_SCALE.lut,
    min: total ? measured[0] : 0, max: total ? measured.at(-1) : 0, levels,
    levelCount: new Set(levels.map(l => l.index)).size, ticks: rampTicks(levels),
    zero: {fill: COUNT_SCALE.lut[0], ink: inkFor(COUNT_SCALE.lut[0]), outline: COUNT_SCALE.zeroOutline, label: '0'},
  };
}

/** Width a legend ramp is laid out for (px) and the width of a tick label (12 px tabular figures). */
export const RAMP_MIN_WIDTH = 204;
const tickWidth = label => [...String(label)].reduce((w, c) => w + (/\d/.test(c) ? 6.8 : /[.,]/.test(c) ? 3.3 : 7.2), 0);

/**
 * Legend ticks: the lowest and highest values plus the values nearest samples 10, 20 and 30, each at its own sample;
 * a tick that would touch its neighbour is dropped, the highest always stays.
 */
export function rampTicks(levels, {widthPx = RAMP_MIN_WIDTH, gapPx = 5} = {}) {
  if (!levels.length) return [];
  const picks = [];
  for (const target of [0, 10, 20, 30, 40]) {
    let best = levels[0];
    for (const l of levels) if (Math.abs(l.index - target) < Math.abs(best.index - target)) best = l;
    if (!picks.includes(best)) picks.push(best);
  }
  const top = levels.at(-1);
  if (!picks.includes(top)) picks.push(top);
  const perSample = widthPx / RAMP_STEPS;
  const box = t => {
    const x = (t.index + 0.5) * perSample, w = tickWidth(NUMBER.format(t.value));
    const edge = t.index <= 2 ? 'start' : t.index >= RAMP_STEPS - 3 ? 'end' : 'mid';
    return edge === 'start' ? [x - 2, x - 2 + w] : edge === 'end' ? [x + 2 - w, x + 2] : [x - w / 2, x + w / 2];
  };
  const fits = (a, b) => b.index - a.index >= 8 && box(a)[1] + gapPx <= box(b)[0];
  const kept = [];
  for (const l of picks.sort((a, b) => a.index - b.index)) {
    if (l === top) {
      while (kept.length > 1 && !fits(kept.at(-1), l)) kept.pop();
      if (kept.length === 1 && kept[0] !== l && !fits(kept[0], l) && kept[0].index !== l.index) kept.pop();
      if (!kept.includes(l)) kept.push(l);
      continue;
    }
    if (!kept.length || fits(kept.at(-1), l)) kept.push(l);
  }
  return kept.map(l => ({index: l.index, value: l.value, label: NUMBER.format(l.value)}));
}

/** The level that holds `value`: the highest level whose value is ≤ value (levels ascend). */
function levelOf(value, levels) {
  let lo = 0, hi = levels.length - 1, found = levels[0];
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (levels[m].value <= value) { found = levels[m]; lo = m + 1; } else hi = m - 1;
  }
  return found;
}

/**
 * Resolve one value to its EVID-05 state and visual treatment.
 *  measured: finite > 0 → the LUT sample of its level · measured_zero: 0 → sample 0 + zero outline
 *  no_data: the no-data ground (never zero) · out_of_scope: nothing drawn
 */
export function classify(value, model, state = 'measured') {
  if (state === 'out_of_scope') return {state, fill: null, ink: null, label: 'นอกขอบเขตข้อมูล'};
  if (state === 'no_data' || value == null || !Number.isFinite(value)) return {state: 'no_data', fill: COUNT_SCALE.noData, ink: null, label: 'ไม่มีข้อมูล'};
  if (value <= 0) return {state: 'measured_zero', fill: model.zero.fill, ink: model.zero.ink, outline: model.zero.outline, label: '0'};
  if (!model?.levels?.length) { const top = COUNT_SCALE.lut[40]; return {state: 'measured', fill: top, ink: inkFor(top), label: NUMBER.format(value), index: 40, plate: needsPlate(top)}; }
  const level = levelOf(value, model.levels);
  return {state: 'measured', fill: level.fill, ink: level.ink, label: NUMBER.format(value), index: level.index, plate: needsPlate(level.fill)};
}

const escHTML = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/**
 * Legend markup for a ramp: all 41 samples in order (the scale itself), ticks at the samples their values take, and
 * the zero swatch when zero occurs (`zeroTitle` says what zero means). The accessible name states the method, the
 * range and the unit in text.
 */
export function rampLegendHTML(model, {zero = false, zeroTitle = '', unknown = '', unit = model?.unit || COUNT_SCALE.unit} = {}) {
  if (!model?.levels?.length) return '';
  const cells = model.lut.map((c, i) => `<i style="background:${c}" data-step="${i}"></i>`).join('');
  const edge = i => (i <= 2 ? ' is-start' : i >= model.steps - 3 ? ' is-end' : '');
  const ticks = model.ticks.map(t => `<span class="ramp-tick${edge(t.index)}" style="left:${(((t.index + 0.5) / model.steps) * 100).toFixed(2)}%">${escHTML(t.label)}</span>`).join('');
  const name = `${model.steps} ระดับสีตามลำดับค่า ต่ำสุด ${NUMBER.format(model.min)} สูงสุด ${NUMBER.format(model.max)} ${unit}`;
  const zeroSwatch = zero ? `<span class="legend-step ramp-zero"${zeroTitle ? ` title="${escHTML(zeroTitle)}"` : ''}><i class="legend-zero" style="background:${model.zero.fill}" aria-hidden="true"></i>0</span>` : '';
  // An area nobody can call empty (js/shell/subareas.js): hatched on the map, and never “0” in the key.
  const unknownSwatch = unknown ? `<span class="legend-step ramp-zero"><i class="legend-unknown" aria-hidden="true"></i>${escHTML(unknown)}</span>` : '';
  return `<span class="legend-ramp" role="img" aria-label="${escHTML(name)}"><span class="ramp-bar" aria-hidden="true">${cells}</span><span class="ramp-ticks" aria-hidden="true">${ticks}</span></span>${zeroSwatch}${unknownSwatch}`;
}
