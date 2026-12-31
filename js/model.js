/**
 * Dataset vocabulary, shared filter and summary helpers.
 *
 * Rows are listings of the research master (data/shops.json, scripts/build-data.py): one record the master holds from a
 * source — not a field-verified shopfront. Every listing is shown with its status (release 0.2.0, at the owner's
 * request). Nothing in this module mutates a row; filters return new arrays, and summaries count distinct brands
 * separately from listings.
 */

import {SEGMENTS as DATASET_SEGMENTS, SEGMENT_SHORT as DATASET_SEGMENT_SHORT} from './dataset.js';

/**
 * Groups of the page, built from the research master's own values (scripts/dataset.json `segments`, js/dataset.js).
 * Order is the stable categorical series assignment (series.01–.06). Thai is the source text; the English page
 * translates it (js/lang-en.js).
 */
export const SEGMENTS = DATASET_SEGMENTS;

/** Short Thai labels for dense surfaces (matrix columns, chips). */
export const SEGMENT_SHORT = DATASET_SEGMENT_SHORT;

/**
 * Where the outlet sits (built by scripts/build-data.py): the kind of CityMETER retail venue the master links it to
 * (the Shopping Center demo's venue groups), a department-store counter, or not stated by the source.
 */
export const CHANNELS = Object.freeze({
  mall: 'ในศูนย์การค้า',
  community: 'ในคอมมูนิตี้มอลล์',
  hoststore: 'ในไฮเปอร์มาร์เก็ต/ซูเปอร์มาร์เก็ต',
  market: 'ในตลาด',
  outlet: 'ในเอาท์เล็ต',
  component: 'ในพื้นที่ค้าปลีกของโครงการ',
  fuel: 'ในสถานีบริการ',
  other: 'ในสถานที่อื่น',
  department_counter: 'เคาน์เตอร์ในห้าง',
  // Said of every row without a confirmed venue: the source may name a place that nobody has matched yet, or none.
  unclassified: 'ยังไม่ผูกกับศูนย์หรือสถานที่',
});

/** Venue kinds (centers[].kind) for the venue panel. */
export const VENUE_KINDS = Object.freeze({
  mall: 'ศูนย์การค้า', community: 'คอมมูนิตี้มอลล์', hoststore: 'ไฮเปอร์มาร์เก็ตและซูเปอร์มาร์เก็ตที่มีร้านเช่า', market: 'ตลาด',
  outlet: 'เอาท์เล็ต', component: 'พื้นที่ค้าปลีกในโครงการ', fuel: 'สถานีบริการน้ำมันและจุดพักรถ', other: 'สถานที่',
});

/**
 * Which listings a view reads. `all` — every listing of the register — is the default (at the owner's request). `listed`
 * passes the master's own count rule (scripts/dataset.json `listed`, data/shops.json meta.countRule); `review` holds the
 * listings it keeps out of that count, each with its reason; `review:<reason>` is one of those reasons and `noprovince`
 * the listings the register names no province for.
 */
export const COHORTS = Object.freeze({
  all: 'ทุกรายการในทะเบียนวิจัย',
  listed: 'ผ่านเกณฑ์นับของชีต',
  review: 'รอตรวจหรือไม่นับ',
  noprovince: 'ยังไม่ระบุจังหวัด',
});
export const DEFAULT_COHORT = 'all';

/** Why a row is in the review cohort (scripts/build-data.py `review`: the master's own word, read into these kinds). */
export const REVIEW_REASONS = Object.freeze({
  no_province: 'ทะเบียนวิจัยยังไม่ระบุจังหวัด',
  closed: 'แหล่งระบุว่าปิดแล้ว',
  held: 'ทะเบียนวิจัยพักไว้รอตรวจ',
  duplicate: 'ซ้ำกับอีกรายการ ไม่นับเพิ่ม',
  nested: 'ส่วนย่อยของสถานที่ที่นับแล้ว',
  scope: 'อยู่นอกขอบเขต หรือรอตัดสินขอบเขต',
  planned: 'ประกาศเปิด ยังไม่นับ',
  historical: 'รายการในอดีต ไม่นับเป็นปัจจุบัน',
  partner: 'จุดของพันธมิตร ไม่ใช่หน้าร้าน',
  not_counted: 'ทะเบียนวิจัยยังไม่นับ',
});

/** The choices of the “which listings” filter for these rows: the four above, then each reason that occurs. */
export function cohortOptions(rows = []) {
  const reasons = Object.keys(REVIEW_REASONS).filter(k => k !== 'no_province' && rows.some(r => r.cohort === 'review' && r.review === k));
  const base = Object.keys(COHORTS).filter(k => k !== 'noprovince' || rows.some(r => !r.province));
  return [...base, ...reasons.map(k => `review:${k}`)].map(value => ({value, label: cohortLabel(value)}));
}
export const cohortLabel = value => COHORTS[value] || (String(value).startsWith('review:') ? REVIEW_REASONS[String(value).slice(7)] : '') || '';

/**
 * A listing that enters area totals and brand counts. A listing the master marks as a duplicate of another one, or as a
 * part of a listed place, is shown with that label and stays out of every total: it would count a place twice.
 */
export const isAdditive = r => !r?.nonAdditive;
/** The register records the listing's point without having selected or checked it. */
export const isUnverified = r => r?.placed === 'unverified';

/**
 * What an area measure counts (at the owner's request). Brands — and, when the filters leave exactly one brand, that
 * brand's outlets: a map that says “1” in every province answers nothing. One measure drives the labels, the colours, the
 * legend, the lists, the charts and the first finding of a view, and each of them says which unit it counts.
 */
export const MEASURES = Object.freeze({
  brands: Object.freeze({id: 'brands', field: 'brands', unit: 'แบรนด์', other: 'pos', otherUnit: 'รายการ', rows: 'รายการ'}),
  outlets: Object.freeze({id: 'outlets', field: 'pos', unit: 'สาขา', other: 'brands', otherUnit: 'แบรนด์', rows: 'สาขา'}),
  // The provinces of a country view whose finding is about provinces (js/area-insight.js summarizeProvinceInsight): the map and the list count what the finding counts.
  listings: Object.freeze({id: 'listings', field: 'pos', unit: 'รายการ', other: 'brands', otherUnit: 'แบรนด์', rows: 'รายการ'}),
});
export const measureOf = (rows = [], places = false) => ((places && rows.some(isAdditive)) || new Set(rows.filter(isAdditive).map(r => r.brand)).size === 1 ? MEASURES.outlets : MEASURES.brands);

/** Evidence of a listing (02_STORES evidence_status). */
export const EVIDENCE = Object.freeze({
  official_source_listed: 'แหล่งทางการของแบรนด์หรือผู้ให้บริการ',
  registry_listed: 'ทะเบียนของหน่วยงานกำกับ',
  member_directory_listed: 'ทำเนียบสมาชิกของสมาคม',
  manufacturer_stockist_listed: 'รายชื่อตัวแทนของผู้ผลิต',
  host_directory_listed: 'รายชื่อร้านของศูนย์การค้า',
  partner_directory_listed: 'รายชื่อร้านค้าของพันธมิตร',
  other_source_listed: 'แหล่งข้อมูลที่ทะเบียนวิจัยอ้าง',
  historical_source_listed: 'หลักฐานเก่า',
});

/**
 * The 77 provinces, keyed by the code CityMETER production uses in its drill-down path (/v3/citymeter/{code}); `th`
 * and `en` are the names of the production outlines (data/provinces.geojson, from montri-th/commercialdistrict). `en`
 * is the value stored in each row's `province` field; `th` is the label.
 */
export const PROVINCES = Object.freeze([
  {code: 'ACR', th: 'อำนาจเจริญ', en: 'Amnat Charoen'},
  {code: 'ATG', th: 'อ่างทอง', en: 'Ang Thong'},
  {code: 'BKK', th: 'กรุงเทพมหานคร', en: 'Bangkok'},
  {code: 'BKN', th: 'บึงกาฬ', en: 'Bueng Kan'},
  {code: 'BRM', th: 'บุรีรัมย์', en: 'Buri Ram'},
  {code: 'CCO', th: 'ฉะเชิงเทรา', en: 'Chachoengsao'},
  {code: 'CNT', th: 'ชัยนาท', en: 'Chai Nat'},
  {code: 'CPM', th: 'ชัยภูมิ', en: 'Chaiyaphum'},
  {code: 'CTI', th: 'จันทบุรี', en: 'Chanthaburi'},
  {code: 'CMI', th: 'เชียงใหม่', en: 'Chiang Mai'},
  {code: 'CRI', th: 'เชียงราย', en: 'Chiang Rai'},
  {code: 'CBI', th: 'ชลบุรี', en: 'Chon Buri'},
  {code: 'CPN', th: 'ชุมพร', en: 'Chumphon'},
  {code: 'KSN', th: 'กาฬสินธุ์', en: 'Kalasin'},
  {code: 'KPT', th: 'กำแพงเพชร', en: 'Kamphaeng Phet'},
  {code: 'KRI', th: 'กาญจนบุรี', en: 'Kanchanaburi'},
  {code: 'KKN', th: 'ขอนแก่น', en: 'Khon Kaen'},
  {code: 'KBI', th: 'กระบี่', en: 'Krabi'},
  {code: 'LPG', th: 'ลำปาง', en: 'Lampang'},
  {code: 'LPN', th: 'ลำพูน', en: 'Lamphun'},
  {code: 'LEI', th: 'เลย', en: 'Loei'},
  {code: 'LRI', th: 'ลพบุรี', en: 'Lop Buri'},
  {code: 'MSN', th: 'แม่ฮ่องสอน', en: 'Mae Hong Son'},
  {code: 'MKM', th: 'มหาสารคาม', en: 'Maha Sarakham'},
  {code: 'MDH', th: 'มุกดาหาร', en: 'Mukdahan'},
  {code: 'NYK', th: 'นครนายก', en: 'Nakhon Nayok'},
  {code: 'NPT', th: 'นครปฐม', en: 'Nakhon Pathom'},
  {code: 'NPM', th: 'นครพนม', en: 'Nakhon Phanom'},
  {code: 'NMA', th: 'นครราชสีมา', en: 'Nakhon Ratchasima'},
  {code: 'NSN', th: 'นครสวรรค์', en: 'Nakhon Sawan'},
  {code: 'NST', th: 'นครศรีธรรมราช', en: 'Nakhon Si Thammarat'},
  {code: 'NAN', th: 'น่าน', en: 'Nan'},
  {code: 'NWT', th: 'นราธิวาส', en: 'Narathiwat'},
  {code: 'NBP', th: 'หนองบัวลำภู', en: 'Nong Bua Lam Phu'},
  {code: 'NKI', th: 'หนองคาย', en: 'Nong Khai'},
  {code: 'NBI', th: 'นนทบุรี', en: 'Nonthaburi'},
  {code: 'PTE', th: 'ปทุมธานี', en: 'Pathum Thani'},
  {code: 'PTN', th: 'ปัตตานี', en: 'Pattani'},
  {code: 'PNA', th: 'พังงา', en: 'Phangnga'},
  {code: 'PLG', th: 'พัทลุง', en: 'Phatthalung'},
  {code: 'PYO', th: 'พะเยา', en: 'Phayao'},
  {code: 'PNB', th: 'เพชรบูรณ์', en: 'Phetchabun'},
  {code: 'PBI', th: 'เพชรบุรี', en: 'Phetchaburi'},
  {code: 'PCT', th: 'พิจิตร', en: 'Phichit'},
  {code: 'PLK', th: 'พิษณุโลก', en: 'Phitsanulok'},
  {code: 'AYA', th: 'พระนครศรีอยุธยา', en: 'Phra Nakhon Si Ayutthaya'},
  {code: 'PRE', th: 'แพร่', en: 'Phrae'},
  {code: 'PKT', th: 'ภูเก็ต', en: 'Phuket'},
  {code: 'PRI', th: 'ปราจีนบุรี', en: 'Prachin Buri'},
  {code: 'PKN', th: 'ประจวบคีรีขันธ์', en: 'Prachuap Khiri Khan'},
  {code: 'RNG', th: 'ระนอง', en: 'Ranong'},
  {code: 'RBR', th: 'ราชบุรี', en: 'Ratchaburi'},
  {code: 'RYG', th: 'ระยอง', en: 'Rayong'},
  {code: 'RET', th: 'ร้อยเอ็ด', en: 'Roi Et'},
  {code: 'SKW', th: 'สระแก้ว', en: 'Sa Kaeo'},
  {code: 'SNK', th: 'สกลนคร', en: 'Sakon Nakhon'},
  {code: 'SPK', th: 'สมุทรปราการ', en: 'Samut Prakan'},
  {code: 'SKN', th: 'สมุทรสาคร', en: 'Samut Sakhon'},
  {code: 'SKM', th: 'สมุทรสงคราม', en: 'Samut Songkhram'},
  {code: 'SRI', th: 'สระบุรี', en: 'Saraburi'},
  {code: 'STN', th: 'สตูล', en: 'Satun'},
  {code: 'SSK', th: 'ศรีสะเกษ', en: 'Si Sa Ket'},
  {code: 'SBR', th: 'สิงห์บุรี', en: 'Sing Buri'},
  {code: 'SKA', th: 'สงขลา', en: 'Songkhla'},
  {code: 'STI', th: 'สุโขทัย', en: 'Sukhothai'},
  {code: 'SPB', th: 'สุพรรณบุรี', en: 'Suphan Buri'},
  {code: 'SNI', th: 'สุราษฎร์ธานี', en: 'Surat Thani'},
  {code: 'SRN', th: 'สุรินทร์', en: 'Surin'},
  {code: 'TAK', th: 'ตาก', en: 'Tak'},
  {code: 'TRG', th: 'ตรัง', en: 'Trang'},
  {code: 'TRT', th: 'ตราด', en: 'Trat'},
  {code: 'UBN', th: 'อุบลราชธานี', en: 'Ubon Ratchathani'},
  {code: 'UDN', th: 'อุดรธานี', en: 'Udon Thani'},
  {code: 'UTI', th: 'อุทัยธานี', en: 'Uthai Thani'},
  {code: 'UTT', th: 'อุตรดิตถ์', en: 'Uttaradit'},
  {code: 'YLA', th: 'ยะลา', en: 'Yala'},
  {code: 'YST', th: 'ยโสธร', en: 'Yasothon'},
]);
export const provinceByCode = code => PROVINCES.find(p => p.code === String(code || '').toUpperCase()) || null;
export const provinceByName = en => PROVINCES.find(p => p.en === en || p.th === en) || null;
/** Accept a production code (BKK) or a dataset name (Bangkok); returns the dataset name or ''. */
export const provinceNameFrom = value => (provinceByCode(value) || provinceByName(value))?.en || '';

/** A usable coordinate inside Thailand's bounding box. */
export const hasPoint = r => Number.isFinite(r?.latitude) && Number.isFinite(r?.longitude) &&
  r.latitude >= 5 && r.latitude <= 21 && r.longitude >= 97 && r.longitude <= 106;

/** The master's source says the shop has closed: the listing stays, with that status. */
export const isClosed = r => r?.status === 'permanently closed';

/**
 * Shared filter used by map, counters, charts, panel and table. The default shows every listing; the ones that pass the
 * master's count rule, the ones that wait and each reason are one choice away (COHORTS).
 */
export function filterRows(rows, f = {}) {
  const q = (f.search || '').trim().toLocaleLowerCase();
  const cohort = f.cohort || DEFAULT_COHORT, reason = cohort.startsWith('review:') ? cohort.slice(7) : '';
  return rows.filter(r => {
    if (reason ? r.cohort !== 'review' || r.review !== reason : cohort === 'noprovince' ? r.province : cohort !== 'all' && r.cohort !== cohort) return false;
    if (f.segment && r.segment !== f.segment) return false;
    if (f.brand && r.brandId !== f.brand && r.brand !== f.brand) return false;
    if (f.owner && r.owner !== f.owner) return false;
    if (f.province && r.province !== f.province) return false;
    if (f.channel && r.channel !== f.channel) return false;
    if (f.venue && r.venue !== f.venue) return false;
    if (f.mallId && r.mallId !== f.mallId) return false;
    if (f.mallIds && !f.mallIds.has(r.mallId)) return false;
    if (f.neighborhoodIds && !f.neighborhoodIds.has(r.id)) return false;
    if (!q) return true;
    const th = provinceByName(r.province)?.th || '';
    return [r.brand, r.name, r.venue, r.province, th, r.district].some(v => (v || '').toLocaleLowerCase().includes(q));
  });
}

/**
 * Counts for the selection. `records` = every listing shown; `listed` = those that pass the master's count rule. Totals —
 * `brands`, `pos`, `mapped`, venues and groups — leave out duplicates and parts of a listed place (`apart` of them).
 */
export function summarize(all, shoppingCenters) {
  const rows = all.filter(isAdditive);
  const grouped = new Map();
  for (const r of rows) {
    if (!r.mallId) continue;
    if (!grouped.has(r.mallId)) grouped.set(r.mallId, []);
    grouped.get(r.mallId).push(r);
  }
  const centers = shoppingCenters.filter(c => grouped.has(c.id)).map(c => {
    const rs = grouped.get(c.id);
    return {...c, brands: new Set(rs.map(r => r.brand)).size, pos: rs.length, venue: rs[0].venue, segments: [...new Set(rs.map(r => r.segment))]};
  }).sort((a, b) => b.brands - a.brands || b.pos - a.pos || a.name.localeCompare(b.name));
  const segments = Object.entries(SEGMENTS).map(([id, name]) => ({id, name, count: rows.filter(r => r.segment === id).length})).filter(r => r.count);
  return {brands: new Set(rows.map(r => r.brand)).size, pos: rows.length, mapped: rows.filter(hasPoint).length, centers, segments,
    records: all.length, listed: all.filter(r => r.cohort === 'listed').length, apart: all.length - rows.length, noProvince: rows.filter(r => !r.province).length};
}

/** Retained compatibility model: top three venues (the pre-neighbourhood Aha). */
export function summarizeFirstInsight(rows = [], shoppingCenters = []) {
  const selected = Array.isArray(rows) ? rows : [], hosts = Array.isArray(shoppingCenters) ? shoppingCenters : [];
  const summary = summarize(selected, hosts), centers = summary.centers.slice(0, 3);
  const centerIds = centers.map(center => center.id), ids = new Set(centerIds);
  const topRows = selected.filter(row => ids.has(row.mallId));
  // A brand present in several venues contributes once to the coverage numerator.
  const brands = new Set(topRows.map(row => row.brand)).size, totalBrands = summary.brands;
  return {centers, centerIds, brands, totalBrands, share: totalBrands ? (brands / totalBrands) * 100 : 0, pos: topRows.length, totalPos: selected.length};
}

/**
 * One GeoJSON point feature per placed row. Co-location never merges rows and never changes the coordinate; screen
 * displacement lives in pins.js.
 */
export function pointFeatures(rows) {
  return {
    type: 'FeatureCollection',
    features: rows.filter(hasPoint).map(r => ({
      type: 'Feature', id: r.id,
      geometry: {type: 'Point', coordinates: [r.longitude, r.latitude]},
      properties: {id: r.id, brand: r.brand, venue: r.venue, closed: isClosed(r) ? 1 : 0},
    })),
  };
}

export const safeURL = value => {
  try { const u = new URL(value); return u.protocol === 'https:' && !/(^|\.)github(usercontent)?\.com$/.test(u.hostname) ? u.href : ''; }
  catch { return ''; }
};

/** Retained for tests and scripted exports; there is no CSV control in the UI. */
export function toCSV(rows) {
  const headers = ['id', 'brand', 'brandId', 'name', 'venue', 'mallId', 'province', 'district', 'segment', 'channel', 'cohort', 'review', 'nonAdditive', 'status', 'evidence', 'latitude', 'longitude', 'placed', 'geometryRole', 'areaId', 'source', 'checkedOn'];
  const quote = v => { const s = v == null ? '' : String(v); return '"' + (/^[=+@\-]/.test(s) ? "'" + s : s).replaceAll('"', '""') + '"'; };
  return '\uFEFF' + [headers, ...rows.map(r => headers.map(h => r[h]))].map(a => a.map(quote).join(',')).join('\r\n');
}

/**
 * A district the way an address writes it: เขต in Bangkok, อ. elsewhere (the source's own prefix wins when it gives one). A
 * name in Latin letters stands as the source writes it, without its prefix.
 */
export function districtWords(row = {}) {
  const source = String(row.district || '').trim(), name = source.replace(/^(?:อำเภอ|อ\.|เขต|A\.|Amphoe\s|Khet\s)\s*/i, '').trim();
  if (!name) return '';
  if (!/[ก-ฺเ-๎]/.test(name)) return name;
  const own = /^เขต/.test(source) ? 'เขต' : /^(?:อำเภอ|อ\.)/.test(source) ? 'อ.' : '';
  return `${own || (row.province === 'Bangkok' ? 'เขต' : 'อ.')}${name}`;
}
