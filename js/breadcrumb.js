/**
 * Breadcrumb — ประเทศไทย › จังหวัด › ย่าน › สถานที่, through the shared shell (js/shell/breadcrumb.js).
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

/** Production carries no dataset of this kind yet: crumbs link the place alone (no `?d=`). */
const PRODUCTION_DATASET = '';
const shellProvince = code => { const p = provinceByCode(code); return p ? {code: p.code, th: p.th} : null; };

/**
 * Pure model. `area` is the selected or containing neighborhood feature (or null); `provinceName` is the dataset
 * province filter value (e.g. "Bangkok") or ''; `venue` is `{id, label, province}` for the open venue/store host (or
 * null). Province precedence: the area's own province (properties.provinceCode) → the filter → the venue's province.
 */
export function buildBreadcrumb({area = null, provinceName = '', venue = null} = {}) {
  const code = provinceByCode(area?.properties?.provinceCode)?.code || provinceByName(provinceName)?.code
    || (venue?.province ? provinceByName(venue.province)?.code : '') || '';
  return shellBreadcrumb({
    province: code,
    zone: area ? {id: area.id || area.properties.id, name: area.properties.name, province: code} : null,
    site: venue?.label ? {id: venue.id || '', name: venue.label, province: code} : null,
  }, {dataset: PRODUCTION_DATASET, provinceByCode: shellProvince});
}

export {renderBreadcrumb, breadcrumbText};
