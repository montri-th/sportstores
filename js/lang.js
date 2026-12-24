/**
 * Sport Stores · page language (citymeter-shell, js/shell/i18n.js). js/app.js imports this module first, so an English
 * page is translated before anything renders. The fixed words are in js/lang-en.js. Names come from the data's own
 * English and are never translated here (demo-platform-review §5.8): provinces from the CityMETER production outlines
 * (data/provinces.geojson nameEn), venues from the CityMETER retail venue registry (data/shops.json centers[].nameEn).
 * The central neighbourhood registry carries no English names, and most shop and brand names have only their own
 * spelling, so those names stay as the sources write them (keepThai).
 */
import {LANG, registerDictionary, registerNames, keepThai, startTranslation} from './shell/i18n.js';
import DEMO_EN from './lang-en.js';
import {districtWords} from './model.js';

const THAI = /[ก-ฺเ-๎]/;

if (LANG === 'en') {
  registerDictionary(DEMO_EN);
  startTranslation();
  // The English is a draft until reviewed (demo-platform-review §5.8): the help dialog says so.
  const note = () => {
    const intro = document.querySelector('.usage-dialog .help-intro');
    if (!intro || document.getElementById('draft-english-note')) return;
    const p = document.createElement('p');
    p.id = 'draft-english-note';
    p.className = 'help-intro';
    p.textContent = 'English is a draft translation from the Thai. Neighbourhood names have no English in the central registry, and shop and brand names stay as their sources write them. The product statement is in Thai.';
    intro.after(p);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', note, {once: true}); else note();
}

/** The names the data carries: those with an English name (provinces, venues), and those that stay Thai. Pure. */
export function dataNames(data, provinces, neighborhoods) {
  const english = [...(provinces?.features || []).map(f => [f.properties?.name, f.properties?.nameEn]).filter(([th, en]) => th && en),
    ...(data.centers || []).filter(c => c.nameEn && !THAI.test(c.nameEn)).map(c => [c.name, c.nameEn])];
  const thai = new Set();
  for (const c of data.centers || []) if (THAI.test(c.name || '') && !(c.nameEn && !THAI.test(c.nameEn))) thai.add(c.name);
  for (const r of data.rows || []) {
    for (const v of [r.brand, r.name, districtWords(r), r.unitFloor]) if (v && THAI.test(v)) thai.add(v);
  }
  for (const f of neighborhoods?.features || []) {
    for (const v of [f.properties?.name, ...(f.properties?.aliases || [])]) if (v && THAI.test(v)) thai.add(v);
  }
  return {english, thai: [...thai]};
}

/** Register the names the data carries (English page only). */
export function registerDataNames(data, provinces, neighborhoods) {
  if (LANG !== 'en' || !data) return;
  const {english, thai} = dataNames(data, provinces, neighborhoods);
  registerNames(english);
  keepThai(thai);
}
