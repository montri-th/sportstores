/**
 * Breadcrumb — ประเทศไทย › จังหวัด › เขต/อำเภอ › แขวง/ตำบล, or ประเทศไทย › จังหวัด › ย่าน › สถานที่, through the shared shell
 * (js/shell/breadcrumb.js).
 *
 * The district and subdistrict crumbs (release 0.3.0) carry the official code and link the production page of their level;
 * an open venue follows them. A ย่าน is another way of dividing the province, so its crumb never stands under a district.
 *
 * The ย่าน level is a neighbourhood of the CityMETER central neighbourhood registry (the outlines CityMETER · Commercial
 * District publishes; data/neighborhoods.geojson), not a production Locale and not an administrative area, so its crumb
 * is a zone with no production link and the address keeps it as the filter `f.neighborhood` (the registry code, as
 * Commercial District writes it). Never invent a Locale or municipality id for it. The province crumb links
 * /v3/citymeter/{code}; production has no dataset of this kind yet (`d` in the address is this repository's proposal), so
 * the links carry no `d`.
 *
 * Fourth level: the venue — a CityMETER retail venue (01_VENUES id, else the CityMETER Shopping Center id;
 * data/shops.json centers[].id) — the last crumb, with no production link. Rules:
 *   - the ย่าน crumb appears when a neighbourhood is selected or when the venue's point lies inside an outline
 *     (point-in-polygon, never by name);
 *   - a venue outside every outline skips that level: ประเทศไทย › ภูเก็ต › Central Phuket;
 *   - a store is not a crumb (it is a record, not a container) — the panel heading names it;
 *   - with four crumbs on narrow screens the upper levels collapse behind “…”.
 */
import {provinceByName, provinceByCode} from './model.js';
import {buildBreadcrumb as shellBreadcrumb, renderBreadcrumb, breadcrumbText} from './shell/breadcrumb.js';
import {levelWord} from './shell/subareas.js';

/** Production carries no dataset of this kind yet: crumbs link the place alone (no `?d=`). */
const PRODUCTION_DATASET = '';
const shellProvince = code => { const p = provinceByCode(code); return p ? {code: p.code, th: p.th} : null; };

/**
 * Pure model. `area` is the selected or containing neighborhood feature (or null); `provinceName` is the dataset
 * province filter value (e.g. "Bangkok") or ''; `venue` is `{id, label, province}` for the open venue/store host (or
 * null); `district` and `sub` the open district and subdistrict ({code, name, province} of js/shell/subareas.js, or null).
 * Province precedence: the district's or the area's own province → the filter → the venue's province.
 */
export function buildBreadcrumb({area = null, provinceName = '', venue = null, district = null, sub = null} = {}) {
  const code = district?.province || provinceByCode(area?.properties?.provinceCode)?.code || provinceByName(provinceName)?.code
    || (venue?.province ? provinceByName(venue.province)?.code : '') || '';
  return shellBreadcrumb({
    province: code,
    area: district ? {id: district.code, name: district.name, province: code} : null,
    sub: sub ? {id: sub.code, name: sub.name, province: code} : null,
    zone: area && !district ? {id: area.id || area.properties.id, name: area.properties.name, province: code} : null,
    site: venue?.label ? {id: venue.id || '', name: venue.label, province: code} : null,
  }, {dataset: PRODUCTION_DATASET, provinceByCode: shellProvince, areaWord: p => levelWord('D', p), subWord: p => levelWord('S', p)});
}

export {renderBreadcrumb, breadcrumbText};
