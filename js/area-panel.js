/**
 * The panel of จังหวัด → เขต/อำเภอ → แขวง/ตำบล (release 0.3.0): the first finding of a level, its ranked list and the view
 * of an open district or subdistrict, as HTML strings. Pure: no DOM access, no map.
 *
 * Bilingual here (`lang`): the names come in both languages from the outlines' own file (citymeter-shell
 * js/shell/subareas.js), so these sentences are written in the page's language and never go through its dictionary.
 * Units: a listing of the research register, or one brand's outlet when the filters leave one brand (js/model.js MEASURES).
 */
import {DATASET, CONTEXT} from './dataset.js';
import {provinceByCode} from './model.js';
import {SHARE_MIN, levelFinding} from './area-level.js';
import {brandHead, esc, heading, metricTile, outletRow, registerLine, segmentBars} from './panel.js';
import {brandLogoMarkup} from './brand-logos.js';
import {getVenueLogo, venueLogoMarkup} from './venue-logos.js';
import {areaName, boundaryText, levelWord, shareText, subareaHead, subareaListHtml} from './shell/subareas.js';

const FORMAT = {th: new Intl.NumberFormat('th-TH', {maximumFractionDigits: 0}), en: new Intl.NumberFormat('en-US', {maximumFractionDigits: 0})};
const isEn = lang => lang === 'en';
const count = (n, lang) => FORMAT[isEn(lang) ? 'en' : 'th'].format(n);
const many = (n, one, more = `${one}s`) => (n === 1 ? one : more);
/** The page's unit (js/model.js MEASURES rows) in its language. */
export const unitWord = (unit, lang, n = 2) => (isEn(lang) ? (unit === 'สาขา' ? many(n, 'outlet') : many(n, 'listing')) : unit);
/** What the shares are shares of: the dataset's own noun, or the outlets of the one brand left. */
const wholeWord = (unit, lang) => (unit === 'สาขา' ? unitWord(unit, lang) : isEn(lang) ? DATASET.nounEn : DATASET.nounTh);
const provinceName = (code, lang) => { const p = provinceByCode(code); return p ? (isEn(lang) ? p.en : p.th) : ''; };
/** The area a level divides: its open district, else the province. */
const placeName = (level, lang) => (level.above ? areaName(level.above, lang) : provinceName(level.province, lang));

/**
 * The first finding of a level in words: {number, text, under, areas}. `number` opens the line (“42%”, “6 จาก 8”), '' when
 * the sentence needs none; `areas` are named under it. Under SHARE_MIN listings the fraction stands for the percentage.
 */
export function levelWords(level, lang = 'th') {
  const f = levelFinding(level), en = isEn(lang), place = placeName(level, lang), k = f.areas.length, unit = level.unit, below = levelWord(level.level, level.province, lang);
  const areas = n => (en ? many(n, below) : below), units = n => unitWord(unit, lang, n), whole = wholeWord(unit, lang), c = n => count(n, lang);
  if (f.kind === 'none') return {number: '', text: en ? `No ${unitWord(unit, lang)} in ${place} under this filter` : `ไม่พบ${unit}ใน${place}ตามตัวกรองนี้`, under: '', areas: []};
  if (f.kind === 'lost') return {number: c(f.n), text: en ? `${units(f.n)} in ${place} without a known ${below}` : `${unit}ใน${place}ยังไม่ระบุ${below}`, under: '', areas: []};
  if (f.kind === 'spread') return {number: c(f.n), text: en ? `${units(f.n)} in ${place} are spread over ${c(f.held)} ${areas(f.held)}` : `${unit}ใน${place}กระจายอยู่ใน ${c(f.held)} ${below}`,
    under: en ? `At most ${c(f.most)} ${units(f.most)} in one ${below}` : `มากที่สุด${below}ละ ${c(f.most)} ${unit}`, areas: []};
  const named = f.areas.map(({area, n}) => ({code: area.code, name: areaName(area, lang), short: en ? areaName(area, lang) : area.name, thai: en && !area.nameEn, n}));
  if (f.n === f.total) return {number: c(f.total), text: en ? `${units(f.total)} in ${place}, ${f.total === 1 ? '' : 'all '}in ${k === 1 ? `one ${below}` : `${c(k)} ${areas(k)}`}` : `${unit}ใน${place}${f.total === 1 ? '' : 'ทั้งหมด'}อยู่ใน${k === 1 ? `${below}เดียว` : ` ${c(k)} ${below}`}`, under: '', areas: named};
  if (f.total < SHARE_MIN) return {number: en ? `${c(f.n)} of ${c(f.total)}` : `${c(f.n)} จาก ${c(f.total)}`, text: en ? `${units(f.total)} in ${place} are in ${k === 1 ? `one ${below}` : `${c(k)} ${areas(k)}`}` : `${unit}ใน${place}อยู่ใน${k === 1 ? `${below}เดียว` : ` ${c(k)} ${below}`}`, under: '', areas: named};
  return {number: shareText(f.n, f.total, lang), text: en ? `of the ${whole} found in ${place} are in ${k === 1 ? `one ${below}` : `these ${c(k)} ${areas(k)}`}` : `ของ${whole}ที่พบใน${place}อยู่ใน${k === 1 ? `${below}เดียว` : ` ${c(k)} ${below}นี้`}`,
    under: en ? `${c(f.n)} of ${c(f.total)} ${units(f.total)}` : `${c(f.n)} จาก ${c(f.total)} ${unit}`, areas: named};
}

/** A share said beside another one: a decimal under ten per cent, where whole numbers would make two areas look alike. */
const finer = (share, lang) => (share >= 0.1 && share < 9.95 ? `${new Intl.NumberFormat(isEn(lang) ? 'en-US' : 'th-TH', {maximumFractionDigits: 1}).format(share)}%` : shareText(share, 100, lang));
/** Beside a share of the listings: the same areas' share of the province's people, from the page's context series. '' without one. */
export function peopleWords(people, lang = 'th') {
  if (!people) return '';
  const share = finer(people.share, lang), what = isEn(lang) ? CONTEXT.en[0].toLowerCase() + CONTEXT.en.slice(1) : CONTEXT.th;
  return isEn(lang) ? `against ${share} of the province’s ${what}` : `เทียบกับ ${share} ของ${what}ทั้งจังหวัด`;
}

const areaButton = (a, action) => `<button type="button" class="link-button" data-action="${action}" data-id="${esc(a.code)}"${a.thai ? ' lang="th"' : ''}>${esc(a.short)}</button> <strong class="data-number">`;
/** The finding of a level as the panel's first block. `people`: the share of people its named areas hold (`peopleShare`); `actions`: buttons. */
export function levelFindingHtml(level, {lang = 'th', people = null, actions = ''} = {}) {
  const w = levelWords(level, lang), en = isEn(lang), action = level.level === 'S' ? 'select-subarea' : 'select-district', beside = w.number.endsWith('%') ? peopleWords(people, lang) : '';
  return `<section class="aha is-level" aria-label="${en ? 'Finding' : 'ข้อค้นพบ'}"><p class="eyebrow">${en ? 'First finding' : 'ข้อค้นพบแรก'}</p>
      <h2>${w.number ? `<span class="aha-number data-number">${esc(w.number)}</span>` : ''}<span class="aha-headline">${esc(w.text)}</span></h2>
      ${w.areas.length || w.under ? `<p class="aha-copy">${w.areas.map(a => `${areaButton(a, action)}${count(a.n, lang)}</strong>`).join(' · ')}${w.areas.length && w.under ? '<br>' : ''}${esc(w.under)}</p>` : ''}
      ${beside ? `<p class="aha-secondary">${esc(beside)}</p>` : ''}
      ${actions ? `<div class="aha-actions">${actions}</div>` : ''}</section>`;
}
/** The same finding for the card on the map: a heading and one line. */
export function levelCardHtml(level, lang = 'th') {
  const w = levelWords(level, lang);
  return `<h2>${esc([w.number, w.text].filter(Boolean).join(' '))}</h2><p>${w.areas.length ? w.areas.map(a => `<span${a.thai ? ' lang="th"' : ''}>${esc(a.short)}</span> <span class="data-number">${count(a.n, lang)}</span>`).join(' · ') : esc(w.under)}</p>`;
}

/** While the outlines of a province are on their way: the place of the finding, without a number. */
export function levelLoadingHtml(province, lang = 'th') {
  const en = isEn(lang);
  return `<section class="aha is-level" aria-busy="true"><p class="eyebrow">${en ? 'First finding' : 'ข้อค้นพบแรก'}</p><p class="aha-copy">${en ? `Reading the districts of ${esc(provinceName(province, lang))}` : `กำลังอ่านขอบเขต${levelWord('D', province)}ใน${esc(provinceName(province, lang))}`}</p></section>`;
}

/** The ranked list of a level (the districts of the province, or the subdistricts of the open district). */
export const levelListHtml = (level, {lang = 'th', selected = ''} = {}) => subareaListHtml({areas: level.areas, countOf: level.n, total: level.total, unplaced: level.unplaced, colorOf: level.colorOf, unit: unitWord(level.unit, lang), lang,
  action: level.level === 'S' ? 'select-subarea' : 'select-district', selected, id: level.level === 'S' ? 'subdistricts' : 'districts',
  title: isEn(lang) ? `${levelWord(level.level, '', 'en').replace(/^./, c => c.toUpperCase())}s of ${placeName(level, lang)}` : `${levelWord(level.level, level.province)}ใน${placeName(level, lang)}`});

/* ---------- an open district or subdistrict ---------- */

/** What an open subdistrict says first: its share of the district, its rank there, and the brands with most listings in it. */
export function subareaWords(p, lang = 'th') {
  const en = isEn(lang), word = levelWord('S', p.province, lang), c = n => count(n, lang), district = areaName(p.above, lang), unit = p.unit;
  if (!p.n) return {number: '', text: p.lost ? (en ? `No ${unitWord(unit, lang)} placed in this ${word} yet` : `ยังไม่พบ${unit}ที่ระบุ${word}นี้ได้`) : en ? `No ${unitWord(unit, lang)} in this ${word} under this filter` : `ไม่พบ${unit}ใน${word}นี้ตามตัวกรองนี้`,
    under: p.lost ? (en ? `${c(p.lost)} ${unitWord(unit, lang, p.lost)} of ${district} ${many(p.lost, 'has', 'have')} no known ${word}` : `อีก ${c(p.lost)} ${unit}ของ${district}ยังไม่ระบุ${word}`) : ''};
  const rank = p.of > 1 ? (en ? `${p.tied ? 'joint ' : ''}rank ${c(p.rank)} of ${c(p.of)} ${many(p.of, word)}` : `${p.tied ? 'ร่วมอันดับ' : 'อันดับ'} ${c(p.rank)} จาก ${c(p.of)} ${word}`) : '';
  if (p.total < SHARE_MIN) return {number: en ? `${c(p.n)} of ${c(p.total)}` : `${c(p.n)} จาก ${c(p.total)}`, text: en ? `${unitWord(unit, lang, p.total)} in ${district} ${many(p.total, 'is', 'are')} in this ${word}` : `${unit}ใน${district}อยู่ใน${word}นี้`, under: rank};
  return {number: shareText(p.n, p.total, lang), text: en ? `of the ${wholeWord(unit, lang)} found in ${district} are in this ${word}` : `ของ${wholeWord(unit, lang)}ที่พบใน${district}อยู่ใน${word}นี้`, under: [`${c(p.n)} ${en ? 'of' : 'จาก'} ${c(p.total)} ${unitWord(unit, lang, p.total)}`, rank].join(' · ')};
}
/** The brands that lead an area, at most three and never cut inside a tie; '' when they say nothing (one brand, or a brand each). */
export function topBrandWords(p, lang = 'th') {
  if (p.brands.length < 2 || !p.topBrands.length || p.topBrands[0].pos < 2) return '';
  return `${isEn(lang) ? 'Most listings:' : 'แบรนด์ที่มีมากที่สุด:'} ${p.topBrands.map(b => `${b.name} ${count(b.pos, lang)}`).join(' · ')}`;
}
function subareaFinding(p, lang) {
  const w = subareaWords(p, lang), en = isEn(lang), brands = topBrandWords(p, lang);
  return `<section class="aha is-level" aria-label="${en ? 'Finding' : 'ข้อค้นพบ'}"><p class="eyebrow">${en ? 'First finding' : 'ข้อค้นพบแรก'}</p>
      <h2>${w.number ? `<span class="aha-number data-number">${esc(w.number)}</span>` : ''}<span class="aha-headline">${esc(w.text)}</span></h2>
      ${w.under ? `<p class="aha-copy">${esc(w.under)}</p>` : ''}${brands ? `<p class="aha-secondary">${esc(brands)}</p>` : ''}</section>`;
}
/** The card on the map of an open area. */
export function areaCardHtml(p, lang = 'th') {
  if (p.level) return levelCardHtml(p.level, lang);
  const w = subareaWords(p, lang);
  return `<h2>${esc([w.number, w.text].filter(Boolean).join(' '))}</h2><p>${esc(topBrandWords(p, lang) || w.under)}</p>`;
}

const BRANDS_SHOWN = 12, ROWS_SHOWN = 12, VENUES_SHOWN = 8;
/**
 * The view of an open district or subdistrict. `profile`: js/area-level.js buildAreaProfile; `brand`: the one brand the
 * filters leave; `people`: the district's share of its province's people; `venues`: its malls and venues
 * (js/profile-model.js rankVenues); `hoods`: the registry neighbourhoods its listings stand in ([{id, name, n}]); `trend`:
 * the district's context series; `foot`: the data part of the provenance line.
 */
export function renderArea({profile: p, lang = 'th', brand = '', people = null, venues = [], hoods = [], trend = {html: '', source: ''}, foot = ''}) {
  if (!p) return '';
  const en = isEn(lang), {area} = p, sub = area.level === 'S', word = levelWord(area.level, p.province, lang), c = n => count(n, lang), units = n => unitWord(p.unit, lang, n), province = provinceName(p.province, lang);
  const section = (kind, title, side, body) => `<section class="panel-section"><div class="section-heading">${heading(kind, title)}${side ? `<span class="hint">${side}</span>` : ''}</div>${body}</section>`;
  const beside = !sub && p.n && p.total >= SHARE_MIN && people ? `<p class="aha-secondary">${esc(en ? `This district holds ${finer(p.share, lang)} of the ${wholeWord(p.unit, lang)} found in the province, ${peopleWords(people, lang)}` : `${word}นี้มี ${finer(p.share, lang)} ของ${wholeWord(p.unit, lang)}ที่พบในจังหวัด ${peopleWords(people, lang)}`)}</p>` : '';
  const finding = sub ? subareaFinding(p, lang) : levelFindingHtml(p.level, {lang}).replace('</section>', `${beside}</section>`);
  const metrics = p.n ? `<div class="metrics compact">${metricTile(p.brands.length, en ? many(p.brands.length, 'brand') : 'แบรนด์', 'brand')}${metricTile(venues.length, en ? many(venues.length, 'venue') : 'สถานที่', 'venue')}${sub ? '' : metricTile(p.finding.held, en ? many(p.finding.held, levelWord('S', p.province, lang)) : levelWord('S', p.province), 'area')}</div>` : '';
  const brands = !brand && p.brands.length ? section('brand', en ? `Brands in this ${word}` : `แบรนด์ใน${word}นี้`, `${c(p.brands.length)} ${en ? many(p.brands.length, 'brand') : 'แบรนด์'}`,
    `<ul class="area-brands">${p.brands.slice(0, BRANDS_SHOWN).map(b => `<li><button type="button" class="area-brand" data-action="search-brand" data-value="${esc(b.brand)}" aria-label="${esc(`${b.brand} ${c(b.n)} ${units(b.n)}, ${shareText(b.n, p.n, lang)}`)}">${brandLogoMarkup(b.brand)}<span class="area-brand-name">${esc(b.brand)}<small>${shareText(b.n, p.n, lang)}</small></span><span class="data-number">${c(b.n)}</span></button></li>`).join('')}</ul>
      ${p.brands.length > BRANDS_SHOWN ? `<p class="hint">${en ? `+ ${c(p.brands.length - BRANDS_SHOWN)} more brands` : `+ อีก ${c(p.brands.length - BRANDS_SHOWN)} แบรนด์`}</p>` : ''}`) : '';
  const segments = p.segments.length > 1 ? section('segment', en ? 'Shop groups' : 'กลุ่มร้าน', en ? 'brands / listings' : 'แบรนด์ / รายการ', segmentBars(p.segments)) : '';
  const places = venues.length ? section('venue', en ? `Venues in this ${word}` : `สถานที่ใน${word}นี้`, `${c(venues.length)} ${en ? many(venues.length, 'place') : 'แห่ง'}`,
    `<ul class="venue-list">${venues.slice(0, VENUES_SHOWN).map(v => `<li><button type="button" class="venue-row${getVenueLogo({mallId: v.mallId}) ? ' has-logo' : ''}" data-action="select-venue" data-id="${esc(v.mallId)}" data-value="${esc(v.venue)}" aria-label="${esc(v.name)} ${c(v.pos)} ${units(v.pos)}">${venueLogoMarkup({mallId: v.mallId}, {size: 'sm'})}<span class="venue-name">${esc(v.name)}<small>${esc(v.type || 'สถานที่')}</small></span><span class="venue-count data-number">${c(v.pos)}<small>${units(v.pos)}</small></span></button></li>`).join('')}</ul>
      ${venues.length > VENUES_SHOWN ? `<p class="hint">${en ? `+ ${c(venues.length - VENUES_SHOWN)} more in the table` : `+ อีก ${c(venues.length - VENUES_SHOWN)} แห่งในตาราง`}</p>` : ''}`) : '';
  const near = hoods.length ? section('area', en ? `Neighbourhoods in this ${word}` : `ย่านใน${word}นี้`, `${c(hoods.length)} ${en ? many(hoods.length, 'neighbourhood') : 'ย่าน'}`,
    `<p class="subtle">${hoods.slice(0, 8).map(h => `<button type="button" class="link-button" data-action="select-area" data-id="${esc(h.id)}">${esc(h.name)}</button> <span class="data-number">${c(h.n)}</span>`).join(' · ')}${hoods.length > 8 ? ` · ${en ? `${c(hoods.length - 8)} more` : `อีก ${c(hoods.length - 8)} ย่าน`}` : ''}</p>`) : '';
  const rows = p.shown.length ? section('store', en ? `Listings in this ${word}` : `รายการใน${word}นี้`, c(p.shown.length),
    `<ul class="outlet-list">${p.shown.slice(0, ROWS_SHOWN).map(row => outletRow({row})).join('')}</ul><div class="detail-actions"><button type="button" class="btn" data-action="open-table">${p.shown.length > ROWS_SHOWN ? (en ? `See all ${c(p.shown.length)} in the table` : `ดูทั้ง ${c(p.shown.length)} รายการในตาราง`) : en ? 'See them in the table' : 'ดูในตาราง'}</button></div>`) : '';
  const context = trend.html ? `<section class="panel-section" id="ctx-trend" aria-labelledby="ctx-trend-title"><div class="section-heading">${heading('area', en ? 'Area context' : 'บริบทของพื้นที่', 'ctx-trend-title')}<span class="hint">${en ? 'not customers' : 'ไม่ใช่จำนวนลูกค้า'}</span></div>${trend.html}</section>` : '';
  const boundary = boundaryText(area, {district: p.above, provinceName: province, lang});
  return `<section class="detail-head"><button type="button" class="btn quiet back" data-action="back">${en ? 'Back' : 'กลับ'}</button>
      ${subareaHead({area, district: p.above, provinceName: province, n: p.n, total: p.total, unit: unitWord(p.unit, lang, p.n), lang, rank: p.of > 1 ? p.rank : 0, of: p.of})}</section>
    ${brandHead(brand)}${p.records > p.listed || p.apart ? registerLine(p, {press: false}) : ''}${finding}${metrics}${sub ? '' : levelListHtml(p.level, {lang})}${brands}${segments}${places}${near}${rows}${context}
    <p class="hint panel-foot"><span>${esc(boundary)}</span>${foot ? ` · <span>${foot}</span>` : ''}${trend.html && trend.source ? ` · <span class="trend-source">${esc(trend.source)}</span>` : ''}</p>`;
}

/* ---------- the whole country, when the brands gather in no three neighbourhoods ---------- */

/** The finding of js/area-insight.js summarizeProvinceInsight in words, as `levelWords` gives a level's. */
export function provinceWords(p, lang = 'th') {
  const en = isEn(lang), k = count(p.areas.length, lang);
  return {number: shareText(p.pos, p.total, lang), text: en ? `of the ${DATASET.nounEn} found are in these ${k} provinces` : `ของ${DATASET.nounTh}ที่พบอยู่ใน ${k} จังหวัดนี้`,
    under: en ? `${count(p.pos, lang)} of ${count(p.total, lang)} listings` : `${count(p.pos, lang)} จาก ${count(p.total, lang)} รายการ`, areas: p.areas.map(a => ({code: a.id, short: en ? a.nameEn : a.name, n: a.pos}))};
}
/** `insight`: the three neighbourhoods with most brands (summarizeAreaInsight), said under it: why they are not the finding. */
export function provinceFindingHtml(p, insight, {lang = 'th', actions = ''} = {}) {
  const w = provinceWords(p, lang), en = isEn(lang), hoods = count(insight.areas.length, lang), share = shareText(insight.brands, insight.totalBrands, lang);
  return `<section class="aha is-level" aria-label="${en ? 'Finding' : 'ข้อค้นพบ'}"><p class="eyebrow">${en ? 'First finding' : 'ข้อค้นพบแรก'}</p>
      <h2><span class="aha-number data-number">${esc(w.number)}</span><span class="aha-headline">${esc(w.text)}</span></h2>
      <p class="aha-copy">${w.areas.map(a => `${areaButton(a, 'select-province')}${count(a.n, lang)}</strong>`).join(' · ')}<br>${esc(w.under)}</p>
      <p class="aha-secondary">${esc(en ? `The ${hoods} neighbourhoods with most brands hold ${share} of the brands` : `${hoods} ย่านที่มีแบรนด์มากที่สุดรวมกันมี ${share} ของแบรนด์`)}</p>
      <div class="aha-actions">${actions}</div></section>`;
}
export function provinceCardHtml(p, lang = 'th') {
  const w = provinceWords(p, lang);
  return `<h2>${esc(`${w.number} ${w.text}`)}</h2><p>${w.areas.map(a => `<span>${esc(a.short)}</span> <span class="data-number">${count(a.n, lang)}</span>`).join(' · ')}</p>`;
}
