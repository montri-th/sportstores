/**
 * Reading panel views as HTML strings. Pure: no DOM access, no map.
 *
 * Every actionable element carries data-action (and data-id / data-value) and
 * the app binds one delegated click handler. Actions:
 *   select-area · select-store · select-venue · search-brand · back
 *   explore-top · clear-focus · open-charts · open-table · clear-filter · select-province · filter-cohort ·
 *   select-district · select-subarea (the views of a district and a subdistrict: js/area-panel.js)
 *
 * Copy is Thai, short and natural (Luxury Brands owner instruction 2026-10-22, kept here: no caveats on screen —
 * provenance lives in the data section, help and docs). Units: แบรนด์ = distinct brand labels (a chain, or one
 * independent shop under its own name), รายการ = one listing in the research register (รายการในทะเบียนวิจัย), สาขา = the
 * listings of one brand when the filters leave only that brand (js/model.js MEASURES), สถานที่ = a CityMETER retail
 * venue, ย่าน = a neighbourhood of the CityMETER central neighbourhood registry. Missing is never zero.
 * Every listing is shown with its status: ผ่านเกณฑ์นับ (it passes the sheet's count rule) or รอตรวจ with the reason.
 * Metric tiles and section headings carry pictograms (Material Symbols Rounded
 * subset, js/navigation.js PICTOGRAM_CONTRACT) so labels can stay one word; the
 * text is the meaning, the pictogram is decorative.
 */
import {DATASET} from './dataset.js';
import {DEFAULT_COHORT, MEASURES, SEGMENTS, SEGMENT_SHORT, districtWords, hasPoint, provinceByName} from './model.js';
import {APART_LABEL, UNVERIFIED_LABEL, describeStatus, withParts} from './profile-model.js';
import {chanceTop} from './area-insight.js';
import {brandLogoMarkup, getBrandLogo} from './brand-logos.js';
import {venueLogoMarkup, getVenueLogo} from './venue-logos.js';

const NUMBER = new Intl.NumberFormat('th-TH', {maximumFractionDigits: 0});
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
export const num = n => NUMBER.format(n);
/** Where this dataset's ย่าน come from (shown on the ย่าน panel next to the boundary). */
const methodLink = label => `<a class="source-link" href="DATA_METHOD.md" target="_blank" rel="noopener">${esc(label)}</a>`;
/** The same neighbourhood in CityMETER · Commercial District (the registry's own demo): the address the CityMETER
 * Pages site rewrites to its own origin when it assembles the demos. */
const COMMERCIAL_DISTRICT = 'https://montri-th.github.io/commercialdistrict/';
/** The same venue in CityMETER · Shopping Center (01_VENUES ids only). */
const SHOPPING_CENTER = 'https://montri-th.github.io/shoppingcenter/';
const provinceTh = name => provinceByName(name)?.th || name || '';
const safeURL = value => { try { const u = new URL(value); return u.protocol === 'https:' && !/(^|\.)github(usercontent)?\.com$/.test(u.hostname) ? u.href : ''; } catch { return ''; } };
const SEGMENT_ORDER = Object.keys(SEGMENTS);
const segIndex = id => Math.max(0, SEGMENT_ORDER.indexOf(id) + 1);

export function link(url, label, cls = 'source-link') {
  const u = safeURL(url);
  return u ? `<a class="${cls}" href="${esc(u)}" target="_blank" rel="noopener">${esc(label)}</a>` : '';
}

export function thaiDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return iso || '';
  const [y, m, d] = iso.split('-').map(Number);
  const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  return `${d} ${months[m - 1]} ${y + 543}`;
}

export function statusPill(status) {
  if (!status) return '';
  return `<span class="status-pill tone-${esc(status.tone)}" title="${esc(status.detail)}">${esc(status.label)}</span>`;
}
/** The reason beside a pill, what the source says of the shop, and that a duplicate or a part enters no total. */
export const statusNotes = status => [status?.reason, status?.state, status?.apart ? APART_LABEL : ''].filter(Boolean);

/**
 * A source link — or, where the page's own address carries a telephone number, an e-mail address, a LINE account or a
 * personal account, the site's name and why no link is shown (scripts/contact_rule.py).
 */
export function sourceLink(row, field, label, {brief = false} = {}) {
  const site = row?.[`${field}Site`];
  if (row?.[field]) return link(row[field], label);
  if (!site) return '';
  const name = `<span title="ชื่อเว็บไซต์ของแหล่งที่ทะเบียนอ้าง"><span class="source-site" translate="no">${esc(site)}</span></span>`;
  return brief ? `${name}<small>ไม่แสดงลิงก์</small>` : `<span class="source-withheld">${name} <span class="hint">ชื่อเว็บไซต์ของแหล่งที่ทะเบียนอ้าง</span><br><span class="hint">ไม่แสดงลิงก์ เพราะที่อยู่ของหน้านั้นมีข้อมูลติดต่อ</span></span>`;
}

/**
 * Both numbers, side by side: the listings of the research register under the current filters, and how many of them pass
 * the sheet's count rule (one press away). Duplicates and parts of a listed place are named, because no total adds them.
 */
export function registerLine({records = 0, listed = 0, apart = 0}, {cohort = DEFAULT_COHORT, press = true} = {}) {
  if (!records) return '';
  const waiting = records - listed, all = !cohort || cohort === DEFAULT_COHORT;
  const go = (value, html) => (press && all ? `<button type="button" class="link-button" data-action="filter-cohort" data-value="${value}">${html}</button>` : `<span>${html}</span>`);
  return `<div class="register-line"><p><strong class="data-number">${num(records)}</strong> <span>รายการในทะเบียนวิจัย</span></p>
    <p class="register-split">${go('listed', `<span class="data-number">${num(listed)}</span> <span>ผ่านเกณฑ์นับของชีต</span>`)}${waiting ? ` · ${go('review', `<span class="data-number">${num(waiting)}</span> <span>รอตรวจหรือไม่นับ</span>`)}` : ''}</p>
    ${apart ? `<p class="hint">รายการซ้ำและส่วนย่อย ${num(apart)} รายการแสดงไว้ แต่ไม่รวมในยอดพื้นที่</p>` : ''}</div>`;
}

/**
 * Metric tile with a pictogram (brand = diamond, store = storefront, venue = shopping
 * bag, area = map, province = city, exclusive = star). The pictogram
 * is decorative; the one-word label carries the meaning. Pictograms are a test
 * exception to LDS nav-7 approved by the owner 2026-10-22 (js/navigation.js PICTOGRAM_CONTRACT).
 */
export function metricTile(value, label, kind = '') {
  return `<div class="metric${kind ? ` metric-${kind}` : ''}"><i class="metric-symbol pictogram pic-${esc(kind || 'plain')}" aria-hidden="true"></i><strong class="data-number">${num(value)}</strong><span>${esc(label)}</span></div>`;
}
/** Section heading with a pictogram. */
export const heading = (kind, text, id = '') => `<h3${id ? ` id="${esc(id)}"` : ''}><i class="pictogram pic-${esc(kind)}" aria-hidden="true"></i>${esc(text)}</h3>`;

export function segmentBars(segmentMix) {
  if (!segmentMix.length) return '<p class="hint">ไม่มี</p>';
  const max = Math.max(1, ...segmentMix.map(s => s.brands));
  return `<ul class="mix-list" aria-label="กลุ่มร้าน (แบรนด์ / รายการ)">${segmentMix.map(s => `
    <li><span class="mix-label"><i class="category-swatch category-${s.index}" aria-hidden="true"></i>${esc(s.name)}</span>
      <span class="mix-track" aria-hidden="true"><span class="mix-fill category-${s.index}" style="width:${Math.max(3, Math.round((s.brands / max) * 100))}%"></span></span>
      <span class="mix-value data-number" aria-label="${num(s.brands)} แบรนด์ ${num(s.pos)} รายการ" title="${num(s.brands)} แบรนด์ · ${num(s.pos)} รายการ">${num(s.brands)}<small>/${num(s.pos)}</small></span></li>`).join('')}</ul>`;
}

/* ---------- Overview ---------- */

/** The brand the filters leave: its mark, its name and, when the mark is another party's, whose mark it is. */
export function brandHead(brand) {
  if (!brand) return '';
  const logo = getBrandLogo(brand);
  return `<section class="brand-head${logo ? ' has-logo' : ''}" aria-label="แบรนด์ในตัวกรองนี้">${logo ? brandLogoMarkup(brand, {className: 'head-logo', decorative: false}) : ''}
    <div><p class="eyebrow">แบรนด์ในตัวกรองนี้</p><h2>${esc(brand)}</h2>${logo?.roleLabel ? `<p class="hint">${esc(logo.roleLabel)}</p>` : ''}</div></section>`;
}

const NO_PROVINCE = 'ทะเบียนวิจัยยังไม่ระบุจังหวัด';
const OUTLET_AREAS = {province: {noun: 'จังหวัด', action: 'select-province'}, neighborhood: {noun: 'ย่าน', action: 'select-area'}};
/**
 * The first finding when one brand is left, in words (js/area-insight.js summarizeOutletInsight): the number it opens
 * with, what that number is out of, the statement, and the line under it when no area is named.
 */
export function outletWords(o) {
  const noun = OUTLET_AREAS[o.level].noun, within = o.level === 'neighborhood' ? `ใน${o.province?.name || ''}` : '';
  switch (o.kind) {
    // The place is an element of its own, so that a line never breaks inside its name.
    case 'one': return {lead: 0, of: 0, text: `สาขาเดียวในตัวกรองนี้${o.venue ? 'อยู่ที่' : o.province ? 'อยู่ใน' : ''}`, place: o.venue || o.province?.name || '',
      under: !o.province ? NO_PROVINCE : o.venue ? o.province.name : ''};
    case 'list': return {lead: o.total, of: 0, text: 'สาขาในตัวกรองนี้', under: ''};
    case 'place': return {lead: o.total, of: 0, text: o.province ? `สาขาอยู่ใน${o.province.name}` : 'สาขา ทะเบียนวิจัยยังไม่ระบุจังหวัด', under: ''};
    case 'all': return {lead: o.total, of: 0, text: `สาขา${within}ทั้งหมดอยู่ใน ${num(o.areas.length)} ${noun}`, under: ''};
    case 'spread': return {lead: o.pos, of: o.pos === o.total ? 0 : o.total, text: `สาขา${within}กระจายอยู่ใน ${num(o.areaCount)} ${noun}`, under: `${o.even ? '' : 'มากที่สุด'}${noun}ละ ${num(o.most)} สาขา`};
    default: return {lead: o.pos, of: o.total, text: `สาขา${within}อยู่ใน ${num(o.areas.length)} ${noun}`, under: ''};
  }
}
/** The same finding as one sentence: “19 จาก 32 สาขาอยู่ใน 2 จังหวัด: กรุงเทพมหานคร 13 · ชลบุรี 6”. */
export function outletSentence(o) {
  if (!o) return '';
  const w = outletWords(o), areas = o.areas.map(a => `${a.name} ${num(a.pos)}`).join(' · ');
  if (o.kind === 'one') return [[w.text, w.place].filter(Boolean).join(' '), w.under].filter(Boolean).join(' · ');
  const rest = o.kind === 'list' ? o.rows.map(r => r.name || r.venue || provinceTh(r.province)).join(' · ') : ['all', 'share'].includes(o.kind) ? areas : w.under;
  return `${num(w.lead)}${w.of ? ` จาก ${num(w.of)}` : ''} ${w.text}${rest ? `: ${rest}` : ''}`;
}
/** The statement of a finding, with the place it names (one outlet) kept whole. */
export const headline = w => `${esc(w.text)}${w.place ? ` <span class="aha-place">${esc(w.place)}</span>` : ''}`;
function outletFinding(o, actions) {
  const w = outletWords(o), area = OUTLET_AREAS[o.level];
  const named = ['all', 'share'].includes(o.kind) ? `<p class="aha-copy">${o.areas.map(a => `<button type="button" class="link-button" data-action="${area.action}" data-id="${esc(a.id)}">${esc(a.name)}</button> <strong class="data-number">${num(a.pos)}</strong>`).join(' · ')}</p>` : '';
  const list = ['one', 'list'].includes(o.kind) ? `<ul class="outlet-list">${o.rows.map(row => outletRow({row, place: o.kind === 'list'})).join('')}</ul>` : '';
  // Under ten outlets the fraction itself is the share; a percentage would only look more exact than it is.
  const share = o.kind === 'share' && o.total >= 10 ? `<p class="aha-secondary"><span class="data-number">${num(Math.round(o.share))}%</span> ของสาขาในตัวกรองนี้</p>` : '';
  return `<section class="aha is-outlets" aria-label="ข้อค้นพบ"><p class="eyebrow">ข้อค้นพบแรก</p>
      <h2>${w.lead ? `<span class="aha-number data-number">${num(w.lead)}${w.of ? `<small> จาก ${num(w.of)}</small>` : ''}</span>` : ''}<span class="aha-headline">${headline(w)}</span></h2>
      ${named}${w.under ? `<p class="aha-copy">${esc(w.under)}</p>` : ''}${list}${share}
      <div class="aha-actions">${actions}</div></section>`;
}

/** Both counts of an area: the measure's own first, the other one small beside it. */
const both = (x, m) => `${num(x[m.field])}<small>${m.unit} · ${num(x[m.other])} ${m.otherUnit}</small>`;
const bothWords = (x, m) => `${num(x[m.field])} ${m.unit} ${num(x[m.other])} ${m.otherUnit}`;

/** Where a listing is, in a list: its venue (unless its own name says it) and its province. */
const placeWords = r => [r.venue && !(r.name || r.venue).includes(r.venue) ? r.venue : '', provinceTh(r.province) || 'ยังไม่ระบุจังหวัด'].filter(Boolean).map(v => `<span>${esc(v)}</span>`).join(' · ');

/** One listing in a list: mark, brand, name, its place when asked for — and its status when it waits for a check or enters no total. */
export function outletRow({row: r, part = false, place = false}) {
  const status = describeStatus(r);
  const notes = status.counted ? [status.apart ? APART_LABEL : ''].filter(Boolean) : [status.label, ['duplicate', 'nested'].includes(r.review) ? '' : status.reason, status.apart ? APART_LABEL : ''].filter(Boolean);
  return `<li${part ? ' class="is-part"' : ''}><button type="button" class="brand-row" data-action="select-store" data-id="${esc(r.id)}">${brandLogoMarkup(r.brand)}<span><strong>${esc(r.brand)}</strong><br><span class="small muted">${esc(r.name || r.venue)}</span>${place ? `<br><span class="small muted">${placeWords(r)}</span>` : ''}${notes.length ? `<br><span class="small row-status">${notes.map(n => `<span>${esc(n)}</span>`).join(' · ')}</span>` : ''}</span></button></li>`;
}

/** The data part of the provenance line: dataset · source · date. The boundary follows it on every view. */
export const dataFoot = ({asOf = '', readOn = ''} = {}) => [esc(DATASET.footName), esc(DATASET.sourceTh), `ข้อมูล ${esc(thaiDate(asOf))}`, readOn ? `อ่านชีต ${esc(thaiDate(readOn))}` : ''].filter(Boolean).join(' · ');

/**
 * focusMode: 'auto' (default — the top areas carry the detail, the rest is quiet),
 * 'explicit' (user-chosen areas) or 'none' (every area in detail).
 * `measure` says what the area totals count (js/model.js MEASURES); `outlets` is the finding when one brand is left.
 * `finding(actions)`: the finding of the view when it is about provinces or districts (js/area-panel.js); `areaList`: the ranked
 * districts of the province, with `boundary`, the outlines' part of the provenance line.
 */
export function renderOverview({trend = {html: '', source: ''}, insight, outlets = null, finding = null, areaList = '', boundary = '', brand = '', company = '', overview, summary, register = summary, measure = MEASURES.brands, provinceMeasure = measure, cohort = DEFAULT_COHORT, focusMode = 'auto', focused, areaModel, asOf, readOn = '', venues = [], provinces = [], zeroProvinces = []}) {
  const unplaced = summary.pos - summary.mapped;
  const count = insight.areas.length;
  const share = insight.totalBrands ? Math.round(insight.share) : 0;
  const names = insight.areas.map(a => a.name);
  const mode = focused === true ? 'explicit' : focusMode;
  const one = measure.id === 'outlets';
  const tied = one && chanceTop(insight, areaModel?.areas);
  const toggle = !count || (tied && mode === 'none') ? '' : mode === 'auto'
    ? `<button type="button" data-action="clear-focus" class="btn">ดูทุกย่าน</button>`
    : `<button type="button" data-action="explore-top" class="btn primary">โฟกัส ${num(count)} ย่านนี้</button>`;
  // Beside a finding about provinces or districts the button says which neighbourhoods it means.
  const hoods = !count ? '' : `<button type="button" data-action="explore-top" class="btn">ดู ${num(count)} ย่านที่มีแบรนด์มากที่สุด</button>`;
  const clear = '<button type="button" data-action="clear-filter" data-id="all" class="btn quiet">ล้างตัวกรอง</button>';
  let aha;
  if (!register.records) {
    aha = `<section class="aha" aria-label="ข้อค้นพบ"><p class="eyebrow">ข้อค้นพบแรก</p><h2>ไม่พบรายการตามตัวกรองนี้</h2>
      <div class="aha-actions"><button type="button" data-action="clear-filter" data-id="all" class="btn">ล้างตัวกรอง</button></div></section>`;
  } else if (!register.pos) {
    aha = `<section class="aha" aria-label="ข้อค้นพบ"><p class="eyebrow">ข้อค้นพบแรก</p><h2>เหลือเฉพาะรายการซ้ำหรือส่วนย่อย ${num(register.records)} รายการ</h2>
      <p class="aha-copy">เป็นสถานที่เดียวกับรายการอื่น จึงแสดงไว้แต่ไม่รวมในยอดพื้นที่</p>
      <div class="aha-actions"><button type="button" data-action="open-table" class="btn">ดูรายการ</button>${clear}</div></section>`;
  } else if (mode === 'explicit' && count) {
    aha = `<section class="aha is-focused" aria-label="ข้อค้นพบ"><p class="eyebrow">กำลังสำรวจ ${num(count)} ย่าน</p>
      <h2>${names.map(n => `<span>${esc(n)}</span>`).join(' · ')}</h2>
      <p class="aha-copy">${one ? '' : `<strong class="data-number">${num(insight.brands)}</strong> แบรนด์ · `}<strong class="data-number">${num(insight.pos)}</strong> ${measure.rows}</p>
      <div class="aha-actions"><button type="button" data-action="clear-focus" class="btn">ดูทุกย่าน</button><button type="button" data-action="open-charts" class="btn quiet">เปรียบเทียบย่าน</button></div></section>`;
  } else if (finding) {
    aha = finding(`${hoods}<button type="button" data-action="open-table" class="btn${hoods ? ' quiet' : ''}">ดูรายการ</button>`);
  } else if (one && outlets) {
    aha = outletFinding(outlets, `${toggle}<button type="button" data-action="open-table" class="btn${toggle ? ' quiet' : ''}">ดูรายการ</button>`);
  } else if (!count) {
    const top = venues.slice(0, 3);
    aha = `<section class="aha" aria-label="ข้อค้นพบ"><p class="eyebrow">ข้อค้นพบแรก</p><h2>${num(summary.pos)} รายการอยู่นอก ${num(areaModel?.areas.length || 0)} ย่านที่นิยามไว้</h2>${top.length ? `<p class="aha-copy">สถานที่ที่มีแบรนด์มากที่สุด: ${top.map(c => `<strong>${esc(c.name)}</strong> <span class="data-number">${num(c.brands)}</span>`).join(' · ')}</p>` : ''}
      <div class="aha-actions"><button type="button" data-action="open-table" class="btn">ดูรายการ</button>${clear}</div></section>`;
  } else {
    aha = `<section class="aha${mode === 'auto' ? ' is-auto' : ''}" aria-label="ข้อค้นพบ"><p class="eyebrow">ข้อค้นพบแรก</p>
      <h2><span class="aha-number data-number">${num(share)}%</span><span class="aha-headline">ของแบรนด์อยู่ใน ${num(count)} ย่านนี้</span></h2>
      <p class="aha-copy">${names.map(n => `<button type="button" class="link-button" data-action="select-area" data-id="${esc(insight.areas[names.indexOf(n)].id)}">${esc(n)}</button>`).join(' · ')}<br><strong class="data-number">${num(insight.brands)}</strong> จาก ${num(insight.totalBrands)} แบรนด์ · <strong class="data-number">${num(insight.pos)}</strong> จาก ${num(insight.totalPos)} รายการ</p>
      ${overview.mostExclusive ? `<p class="aha-secondary">แบรนด์เฉพาะย่านมากที่สุด: <button type="button" class="link-button" data-action="select-area" data-id="${esc(overview.mostExclusive.id)}">${esc(overview.mostExclusive.name)}</button> <span class="data-number">${num(overview.mostExclusive.exclusiveBrands)}</span>/${num(overview.mostExclusive.brands)}</p>` : ''}
      <div class="aha-actions">${toggle}<button type="button" data-action="open-charts" class="btn quiet">เปรียบเทียบย่าน</button></div></section>`;
  }
  const ranking = overview.ranking.slice(0, 10);
  const max = Math.max(1, ...ranking.map(a => a[measure.field]));
  const rankList = ranking.length ? `<section class="panel-section" aria-labelledby="rank-title">
    <div class="section-heading">${heading('area', one ? 'ย่านเรียงตามสาขา' : 'ย่านเรียงตามแบรนด์', 'rank-title')}<span class="hint">${num(overview.areaCount)} ย่าน</span></div>
    <ol class="rank-list">${ranking.map((a, i) => {
      const cls = areaModel?.areas.find(x => x.id === a.id);
      return `<li><button type="button" class="rank-row" data-action="select-area" data-id="${esc(a.id)}" aria-label="อันดับ ${i + 1} ${esc(a.name)} ${bothWords(a, measure)}">
        <span class="rank-index data-number" aria-hidden="true">${i + 1}</span>
        <span class="rank-name">${esc(a.name)}<small>${num(a[measure.other])} ${measure.otherUnit}${!one && a.exclusiveBrands ? ` · เฉพาะย่าน ${num(a.exclusiveBrands)}` : ''}</small></span>
        <span class="rank-track" aria-hidden="true"><span class="rank-fill" style="width:${Math.max(3, Math.round((a[measure.field] / max) * 100))}%;background:${cls?.fill || 'var(--scale-count-3)'}"></span></span>
        <span class="rank-value data-number" aria-hidden="true">${num(a[measure.field])}</span></button></li>`;
    }).join('')}</ol>
    ${overview.outsidePos ? `<p class="hint">อีก ${num(overview.outsidePos)} ${measure.rows}อยู่นอกย่านที่นิยามไว้</p>` : ''}
  </section>` : (venues.length ? `<section class="panel-section" aria-labelledby="venue-rank-title">
    <div class="section-heading">${heading('venue', one ? 'สถานที่เรียงตามสาขา' : 'สถานที่เรียงตามแบรนด์', 'venue-rank-title')}<span class="hint">${num(venues.length)} แห่ง</span></div>
    <ul class="venue-list">${venues.slice(0, 10).map(c => `<li><button type="button" class="venue-row${getVenueLogo({mallId: c.mallId}) ? ' has-logo' : ''}" data-action="select-venue" data-id="${esc(c.mallId)}" data-value="${esc(c.venue)}" aria-label="${esc(c.name)} ${bothWords(c, measure)}">${venueLogoMarkup({mallId: c.mallId}, {size: 'sm'})}<span class="venue-name">${esc(c.name)}<small>${esc(c.type || provinceTh(c.province) || 'สถานที่')}</small></span><span class="venue-count data-number">${num(c[measure.field])}<small>${measure.unit}</small></span></button></li>`).join('')}</ul>
  </section>` : '');
  // Country level: the provinces that hold brands (or the brand's outlets), each a drill-down (the map shows them as
  // frames), and the provinces at zero by name — the map writes no “0”.
  const provinceList = provinces.length ? `<section class="panel-section" aria-labelledby="province-title">
    <div class="section-heading">${heading('province', one ? 'จังหวัดที่มีสาขา' : `จังหวัดที่มี${DATASET.nounTh}`, 'province-title')}<span class="hint">${num(provinces.length)} จังหวัด</span></div>
    <ul class="province-list">${provinces.slice(0, 20).map(p => `<li><button type="button" class="province-row" data-action="select-province" data-id="${esc(p.code)}" aria-label="${esc(p.name)} ${bothWords(p, provinceMeasure)} กดเพื่อดูจังหวัด"><i class="province-swatch" style="background:${esc(p.fill)}" aria-hidden="true"></i><span class="province-name">${esc(p.name)}</span><span class="province-count data-number">${both(p, provinceMeasure)}</span></button></li>`).join('')}</ul>
    ${provinces.length > 20 ? `<p class="hint">อีก ${num(provinces.length - 20)} จังหวัด กดกรอบบนแผนที่หรือเลือกในตัวกรอง</p>` : ''}
    ${zeroProvinces.length ? `<details class="zero-areas"><summary>ไม่พบในตัวกรองนี้ ${num(zeroProvinces.length)} จังหวัด</summary><p class="hint">${zeroProvinces.map(p => `<span>${esc(p.name)}</span>`).join(' · ')}</p></details>` : ''}
  </section>` : '';
  const narrowed = mode !== 'none' && count > 0 && summary.pos !== insight.totalPos;
  const metrics = `<section class="metrics" aria-label="${narrowed ? 'ตัวเลขของย่านที่โฟกัส' : 'ตัวเลขรวมของข้อมูลที่เลือก'}">
    ${metricTile(summary.brands, `แบรนด์${narrowed ? ' ในโฟกัส' : ''}`, 'brand')}
    ${metricTile(summary.pos, `${measure.rows}${narrowed ? ' ในโฟกัส' : ''}`, 'store')}
    ${metricTile(summary.centers.length, 'สถานที่', 'venue')}
    ${metricTile(overview.areaCount, 'ย่าน', 'area')}
  </section>`;
  // The area's context (js/trend-view.js): people or activity of the area over time — never a figure about a shop or its customers.
  const context = trend.html ? `<section class="panel-section" id="ctx-trend" aria-labelledby="ctx-trend-title">
    <div class="section-heading">${heading('area', 'บริบทของพื้นที่', 'ctx-trend-title')}<span class="hint">ไม่ใช่จำนวนลูกค้า</span></div>${trend.html}</section>` : '';
  // One provenance line: dataset · source · date · boundary (and the context file's own source when it shows).
  const foot = [dataFoot({asOf, readOn}), esc(boundary), 'ย่านตามทะเบียนย่านกลาง CityMETER',
    unplaced ? `ไม่มีพิกัด ${num(unplaced)} รายการ` : '', register.noProvince ? `ยังไม่ระบุจังหวัด ${num(register.noProvince)} รายการ` : ''].filter(Boolean).join(' · ');
  return `${brandHead(brand)}${company}${registerLine(register, {cohort})}${aha}${register.pos ? `${metrics}${areaList}${provinceList}${rankList}` : ''}${context}<p class="hint panel-foot"><span>${foot}</span>${trend.html && trend.source ? ` · <span class="trend-source">${esc(trend.source)}</span>` : ''}</p>`;
}

/* ---------- Neighborhood profile ---------- */

export function renderNeighborhood(profile) {
  if (!profile) return '';
  const p = profile;
  const statusText = 'ร่างจากทะเบียน รอยืนยันในพื้นที่';
  const cdLink = `${COMMERCIAL_DISTRICT}?${new URLSearchParams({...(p.provinceCode ? {at: p.provinceCode} : {}), 'f.neighborhood': p.id})}`;
  const rai = Number.isFinite(p.areaM2) ? Math.round(p.areaM2 / 1600) : null;
  const outside = p.outsideVenues ? `<p class="hint">อีก ${num(p.outsideVenues)} รายการยังไม่ผูกกับศูนย์หรือสถานที่</p>` : '';
  const venues = p.venues.length ? `<section class="panel-section"><div class="section-heading">${heading('venue', 'สถานที่ในย่าน')}<span class="hint">${num(p.venues.length)} แห่ง</span></div>
    <ul class="venue-list">${p.venues.slice(0, 12).map(v => `<li><button type="button" class="venue-row${getVenueLogo({mallId: v.mallId}) ? ' has-logo' : ''}" data-action="select-venue" data-id="${esc(v.mallId)}" data-value="${esc(v.name)}" aria-label="${esc(v.name)} ${num(v.brands)} แบรนด์ ${num(v.pos)} รายการ">
      ${venueLogoMarkup({mallId: v.mallId}, {size: 'sm'})}<span class="venue-name">${esc(v.name)}<small>${esc(v.type || 'สถานที่')}</small></span>
      <span class="venue-count data-number">${num(v.brands)}<small>แบรนด์</small></span></button></li>`).join('')}</ul>
    ${p.venues.length > 12 ? `<p class="hint">+ อีก ${num(p.venues.length - 12)} แห่งในตาราง</p>` : ''}${outside}</section>` : (outside ? `<section class="panel-section"><div class="section-heading">${heading('venue', 'สถานที่ในย่าน')}<span class="hint">0 แห่ง</span></div>${outside}</section>` : '');
  const chips = (list, kind) => list.map(b => {
    const brand = typeof b === 'string' ? b : b.brand;
    const logo = getBrandLogo(brand);
    const title = typeof b === 'string' ? `${brand} — เฉพาะย่านนี้` : `${brand} — พบที่ ${b.elsewhere.join(', ')} ด้วย`;
    return `<li><button type="button" class="brand-chip chip-${kind}" data-action="search-brand" data-value="${esc(brand)}" title="${esc(title)}">${logo ? brandLogoMarkup(brand, {className: 'chip-logo'}) : ''}<span>${esc(brand)}</span></button></li>`;
  }).join('');
  const brands = `<section class="panel-section"><div class="section-heading">${heading('exclusive', 'แบรนด์เฉพาะย่านนี้')}<span class="hint">${num(p.exclusive.length)} จาก ${num(p.brands)}</span></div>
    ${p.exclusive.length ? `<ul class="chip-list">${chips(p.exclusive, 'exclusive')}</ul>` : '<p class="hint">ไม่มี — ทุกแบรนด์พบในย่านอื่นด้วย</p>'}
    <div class="section-heading"><h3>พบในย่านอื่นด้วย</h3><span class="hint">${num(p.shared.length)}</span></div>
    ${p.shared.length ? `<ul class="chip-list">${chips(p.shared, 'shared')}</ul>` : '<p class="hint">ไม่มี</p>'}</section>`;
  return `<section class="detail-head">
      <button type="button" class="btn quiet back" data-action="back">กลับ</button>
      <p class="eyebrow">ย่านจากทะเบียนย่านกลาง${p.rank ? ` · อันดับ ${num(p.rank)} จาก ${num(p.areaCount)}` : ''}</p>
      <h2>${esc(p.name)}</h2>${p.aliases.length ? `<p class="subtle">${esc(p.aliases.slice(0, 3).join(' · '))}</p>` : ''}
      ${registerLine(p, {press: false})}
      <div class="metrics compact">${metricTile(p.brands, 'แบรนด์', 'brand')}${metricTile(p.pos, 'รายการ', 'store')}${metricTile(p.venues.length, 'สถานที่', 'venue')}${metricTile(p.exclusive.length, 'เฉพาะย่าน', 'exclusive')}</div>

      <div class="detail-actions"><button type="button" class="btn" data-action="open-table">ดูรายการ</button><button type="button" class="btn quiet" data-action="open-charts">เปรียบเทียบย่าน</button></div>
    </section>
    <section class="panel-section"><div class="section-heading">${heading('segment', 'กลุ่มร้าน')}<span class="hint">แบรนด์ / รายการ</span></div>${segmentBars(p.segmentMix)}</section>
    ${venues}${brands}
    <section class="panel-section boundary"><div class="section-heading"><h3>ขอบเขตย่าน</h3><span class="hint">${esc(statusText)}</span></div>
      <p class="subtle">${esc(p.id)}${rai ? ` · ประมาณ ${num(rai)} ไร่` : ''}</p>
      <p class="hint">ย่านจากทะเบียนย่านกลาง CityMETER ไม่ใช่เขตปกครอง</p>
      <p class="links">${[link(cdLink, 'ดูย่านนี้ใน Commercial District'), methodLink('ที่มาของขอบเขต')].join(' ')}</p>
    </section>`;
}

/* ---------- Venue ---------- */

export function renderVenue(v) {
  if (!v) return '';
  const logo = getVenueLogo({mallId: v.mallId});
  return `<section class="detail-head venue${logo ? ' has-venue-logo' : ''}">
      <button type="button" class="btn quiet back" data-action="back">กลับ</button>
      ${logo ? venueLogoMarkup({mallId: v.mallId}, {size: 'lg', className: 'detail-venue-logo', decorative: false}) : ''}
      <p class="eyebrow">${esc(v.type || 'สถานที่')}${v.area ? ` · <button type="button" class="link-button" data-action="select-area" data-id="${esc(v.area.id)}">${esc(v.area.name)}</button>` : ''}${logo?.roleLabel ? ` · <span class="venue-logo-role">${esc(logo.roleLabel)}</span>` : ''}</p>
      <h2>${esc(v.name)}</h2>${v.nameEn ? `<p class="subtle venue-name-en" translate="no">${esc(v.nameEn)}</p>` : ''}<p class="subtle">${esc(provinceTh(v.province))}</p>
      ${registerLine(v, {press: false})}
      <div class="metrics compact">${metricTile(v.brands, 'แบรนด์', 'brand')}${metricTile(v.pos, 'รายการ', 'store')}</div>
      ${v.externalId || v.source ? `<p class="links">${v.externalId ? link(`${SHOPPING_CENTER}?e=${encodeURIComponent(`venue:${v.externalId}`)}`, 'ดูสถานที่นี้ใน Shopping Center') : ''} ${v.source ? link(v.source, 'ศูนย์การค้านี้ใน CityMETER') : ''}</p>` : ''}
    </section>
    <section class="panel-section"><div class="section-heading">${heading('segment', 'กลุ่มร้าน')}<span class="hint">แบรนด์ / รายการ</span></div>${segmentBars(v.segmentMix)}</section>
    <section class="panel-section"><div class="section-heading">${heading('store', 'รายการในสถานที่นี้')}<span class="hint">${num(v.rows.length)}</span></div><ul class="outlet-list">${withParts(v.rows).map(outletRow).join('')}</ul></section>`;
}

/* ---------- Store ---------- */

/** `building`: the line that says which building on the map is the listing's (js/app.js buildingLine); `place`: its subdistrict and district, when their outlines are read. */
export function renderStore(d, {building = null, place = '', lang = 'th'} = {}) {
  if (!d) return '';
  const r = d.row;
  const logo = getBrandLogo(r.brand);
  const others = d.presence.stores.filter(s => s.id !== r.id);
  const point = hasPoint(r) ? `<span class="data-number">${r.latitude.toFixed(6)}, ${r.longitude.toFixed(6)}</span><br><span class="hint" title="${esc(d.geometry.note)}">${esc(d.geometry.label)}${d.coLocated ? ` · ร่วมพิกัดกับอีก ${num(d.coLocated)} รายการ` : ''}</span>`
    : `${esc(d.geometry.label)}<br><span class="hint">${esc(d.geometry.note)}</span>`;
  const unit = String(r.unitFloor || '').replace(/^ชั้น\s*(?=\S)/, '');
  const province = provinceByName(r.province);
  const notes = statusNotes(d.status);
  const family = d.parent || d.parts.length ? `<section class="panel-section"><div class="section-heading">${heading('store', d.parent ? 'รายการหลักของรายการนี้' : 'ส่วนย่อยและรายการซ้ำ')}<span class="hint">${num(d.parent ? 1 : d.parts.length)} รายการ</span></div>
      <ul class="outlet-list">${(d.parent ? [d.parent] : d.parts.slice(0, 10)).map(row => outletRow({row, part: !d.parent})).join('')}</ul>${!d.parent && d.parts.length > 10 ? `<p class="hint">+ อีก ${num(d.parts.length - 10)} รายการ</p>` : ''}</section>` : '';
  // A site whose links are withheld is named once, however many of the three point to it.
  const sites = new Set();
  const sources = [['source', 'หลักฐาน'], ['statusSource', 'สถานะ'], ['coordinateSource', 'พิกัด']].map(([field, label]) => {
    const site = r[field] ? '' : r[`${field}Site`];
    if (site && sites.has(site)) return '';
    if (site) sites.add(site);
    return sourceLink(r, field, label);
  }).filter(Boolean);
  return `<section class="detail-head store">
      <button type="button" class="btn quiet back" data-action="back">กลับ</button>
      ${logo ? brandLogoMarkup(r.brand, {className: 'detail-logo', decorative: false}) : ''}
      <p class="eyebrow">${esc(d.segment)}${logo?.roleLabel ? ` · <span class="venue-logo-role">${esc(logo.roleLabel)}</span>` : ''}</p>
      <h2>${esc(r.brand)}</h2>
      <p class="subtle">${esc(r.name || r.venue)}</p>
      <p class="store-status">${statusPill(d.status)}${d.unverified ? `<span class="status-pill tone-pending">${esc(UNVERIFIED_LABEL)}</span>` : ''}</p>
      ${notes.length ? `<p class="hint status-notes">${notes.map(n => `<span>${esc(n)}</span>`).join(' · ')}</p>` : ''}
      <dl class="facts">
        <dt>สถานที่</dt><dd class="fact-venue">${r.venue ? venueLogoMarkup({mallId: r.mallId}, {size: 'md'}) : ''}<span>${r.venue ? (d.center ? `<button type="button" class="link-button" data-action="select-venue" data-id="${esc(r.mallId)}" data-value="${esc(r.venue)}">${esc(r.venue)}</button>` : esc(r.venue)) : esc(d.channel)}${unit ? ` · ชั้น/ยูนิต ${esc(unit)}` : ''}</span></dd>
        ${building == null ? '' : `<dt>${lang === 'en' ? 'Building' : 'อาคาร'}</dt><dd id="store-building" aria-live="polite">${esc(building)}</dd>`}
        <dt>พื้นที่</dt><dd>${[place || esc(districtWords(r)), province ? `<button type="button" class="link-button" data-action="select-province" data-id="${esc(province.code)}">${esc(province.th)}</button>` : esc(r.province || '')].filter(Boolean).join(' · ') || 'ยังไม่ระบุจังหวัด'}</dd>
        <dt>ย่าน</dt><dd>${d.area ? `<button type="button" class="link-button" data-action="select-area" data-id="${esc(d.area.id)}">${esc(d.area.name)}</button>` : hasPoint(r) ? 'นอกย่านในทะเบียน' : 'ยังไม่มีพิกัด'}</dd>
        <dt>แหล่ง</dt><dd>${esc(d.evidence || '—')}</dd>
        <dt>พิกัด</dt><dd>${point}</dd>
        <dt>ตรวจเมื่อ</dt><dd>${esc(thaiDate(r.checkedOn)) || '—'}</dd>
      </dl>
      <p class="links">${sources.join(' ')} ${logo?.sourceURL ? link(logo.sourceURL, 'โลโก้') : ''}</p>
    </section>
    ${family}
    <section class="panel-section"><div class="section-heading">${heading('store', `สาขาอื่นของ ${r.brand}`)}${others.length ? `<span class="hint">${num(others.length)} สาขา${d.presence.venues ? ` · ${num(d.presence.venues)} สถานที่` : ''}</span>` : ''}</div>
      ${others.length && d.presence.areas.length ? `<p class="subtle">${d.presence.areas.map(a => esc(a)).join(' · ')}</p>` : ''}
      ${others.length ? `<ul class="outlet-list">${others.slice(0, 10).map(s => `<li><button type="button" class="brand-row" data-action="select-store" data-id="${esc(s.id)}"><span><strong>${esc(s.venue || s.name)}</strong><br><span class="small muted">${s.venue ? `${esc(s.name || '')} · ` : ''}${esc(provinceTh(s.province) || 'ยังไม่ระบุจังหวัด')}</span></span></button></li>`).join('')}</ul>${others.length > 10 ? `<p class="hint">+ อีก ${num(others.length - 10)} สาขา</p>` : ''}` : '<p class="hint">ไม่พบสาขาอื่นในตัวกรองนี้</p>'}
      <div class="detail-actions"><button type="button" class="btn quiet" data-action="search-brand" data-value="${esc(r.brand)}">ดูเฉพาะแบรนด์นี้</button></div>
    </section>`;
}

/* ---------- Active filter chips ---------- */

export function renderFilterChips(values, labels) {
  const chips = [];
  const push = (key, text) => chips.push(`<li><button type="button" class="filter-chip" data-action="clear-filter" data-id="${esc(key)}" aria-label="ล้างตัวกรอง ${esc(text)}"><span>${esc(text)}</span><i aria-hidden="true">×</i></button></li>`);
  if (values.search) push('search', `ค้นหา “${values.search}”`);
  if (values.cohort && values.cohort !== DEFAULT_COHORT) push('cohort', labels.cohort[values.cohort] || values.cohort);
  if (values.brand) push('brand', labels.brand?.[values.brand] || values.brand);
  if (values.owner) push('owner', values.owner);
  if (labels.parent) chips.push(`<li><button type="button" class="filter-chip" data-action="open-group" data-value="${esc(labels.parent)}"><span>ทั้งกลุ่ม ${esc(labels.parent)}</span></button></li>`);
  if (values.segment) push('segment', SEGMENTS[values.segment] || values.segment);
  if (values.province) push('province', provinceTh(values.province));
  if (values.channel) push('channel', labels.channel[values.channel] || values.channel);
  if (values.venue) push('venue', values.venue);
  if (values.neighborhood) push('neighborhood', labels.neighborhood[values.neighborhood] || values.neighborhood);
  return chips.length ? `<ul class="filter-chips" aria-label="ตัวกรองที่ใช้อยู่">${chips.join('')}<li><button type="button" class="filter-chip clear-all" data-action="clear-filter" data-id="all">ล้างทั้งหมด</button></li></ul>` : '';
}

export {SEGMENT_SHORT, segIndex};
