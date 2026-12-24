/**
 * Sport Stores · the area's context over time: one series CityMETER · Administrative Area publishes on the same Pages
 * site, read with the shared trend module (citymeter-shell, js/shell/trend.js) the way every demo reads a series.
 * Context for the area, never a figure about a shop, a brand or their customers. No file is read from production.
 *
 * Which series is this dataset's choice (js/dataset.js CONTEXT):
 *   kind `pack`  one pack per province (`population-pack/<CODE>.json`, citymeter-trend-pack/1) holding the country, the
 *                province and its districts for five measures of people in the civil register; `TH.json` holds the
 *                country alone. This view takes one measure out of the pack.
 *   kind `file`  one file for every province (`<file>.json`, citymeter-trend/1), with or without a line for the country.
 * Shown on the country and on a province (this demo's areas), each against the area above it, under a heading that
 * names it the area's context. The panel's foot line names the file's source (`trendSource`).
 */
import {summaryText, chartHtml, badgeHtml, tableHtml, chipsHtml, chipsOf, direction, dateLabel, isMeasured, trendFromPack, TREND_SCHEMA} from './shell/trend.js';
import {CONTEXT} from './dataset.js';

/**
 * Where Administrative Area publishes its trend files, relative to this page as every data fetch is: the demos stand
 * side by side on the CityMETER Pages site and on GitHub Pages.
 */
export const CONTEXT_BASE = '../administrativearea/data/trend/';
/** The series this view reads. */
export const MEASURE = Object.freeze({id: CONTEXT.measure});

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/** The trend address of the page's selection: the province code the reader chose, else the country. */
export const trendAt = (provinceCode = '') => provinceCode || 'TH';
/** The file a place reads from. */
export const contextFile = (at, context = CONTEXT) => (context.kind === 'pack'
  ? `${CONTEXT_BASE}population-pack/${!at || at === 'TH' ? 'TH' : String(at).split('/')[0]}.json`
  : `${CONTEXT_BASE}${context.file}`);
/** The trend document of a fetched file: a pack gives its measure, a single file is the document. */
export const contextDoc = (json, context = CONTEXT) => (context.kind === 'pack' ? trendFromPack(json, context.measure) : json);

/** A file is usable when it is the contract and names the measure this view expects. */
export const validTrend = (doc, id = MEASURE.id) => doc?.schema === TREND_SCHEMA && doc.measure?.id === id && Boolean(doc.areas) && typeof doc.areas === 'object';

/** Ten years where the area's latest definition holds ten, else every period. */
export function defaultChip(doc, at) {
  return chipsOf(doc, at).includes('10y') ? '10y' : 'all';
}
const chipFor = (doc, at, chip) => (chip && chipsOf(doc, at).includes(chip) ? chip : defaultChip(doc, at));

/**
 * The reading of one place with the module's pieces. Empty when the file holds no measured period for the place (the
 * section is then left out, never drawn empty).
 */
export function trendBlocks(doc, at, {chip = '', t = '', nameOf = a => a, lang = 'th', id = MEASURE.id} = {}) {
  if (!at || !validTrend(doc, id) || !(doc.areas[at] || []).some(p => isMeasured(p[2]))) return '';
  const e = lang === 'en';
  const c = chipFor(doc, at, chip);
  const question = e ? doc.display?.questionEn : doc.display?.question;
  return `<div class="trend" data-schema="${TREND_SCHEMA}" data-measure="${esc(doc.measure.id)}" data-scale="${esc(doc.display?.scale || 'landometer-series-10-v8')}">`
    + (question ? `<p class="trend-question">${esc(question)}</p>` : '')
    + `<p class="trend-summary">${esc(summaryText(doc, at, {chip: c, lang, nameOf}))}</p>`
    + chartHtml(doc, at, {chip: c, lang, nameOf, t})
    + badgeHtml(direction(doc, at, {chip: c}), {lang})
    + `<details class="trend-table-fold"><summary>${e ? 'Show as a table' : 'ดูเป็นตาราง'}</summary>${tableHtml(doc, at, {chip: c, lang, nameOf})}</details>`
    + chipsHtml(doc, at, {chip: c, lang})
    + '</div>';
}

/** The file's source as one part of the panel's foot line, in the page's language (with the date it was read). */
export function trendSource(doc, lang = 'th', context = CONTEXT) {
  const read = dateLabel(doc.source.retrievedAt, lang);
  return lang === 'en'
    ? `${context.en}: ${context.sourceEn} via CityMETER Administrative Area, read ${read}`
    : `${context.th}: ${context.sourceTh} ผ่าน CityMETER Administrative Area อ่าน ${read}`;
}
