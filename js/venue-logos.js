/**
 * Venue (host) logos — identity support for the venue panel, venue lists and listing details. Registry:
 * data/venue-logos.json (scripts/build-venue-logos.py: the marks CityMETER · Shopping Center publishes, matched by venue
 * id only). The marks stand as symbols in assets/venue-logos.svg.
 *
 * Rules: the venue name stays the record of identity; a logo never changes a row, a venue label, a coordinate or a
 * status. Lookup goes by the venue id; nothing is matched by a name. Shared banners (department store, chain) and
 * parent-complex marks keep their role so the page can say so. Collecting the files is not a trademark licence.
 */
const SPRITE_FILE = /^assets\/venue-logos(?:-\d+)?\.svg$/;
const MIME_TYPES = new Set(['image/svg+xml', 'image/png', 'image/jpeg', 'image/webp']);
export const ROLE_LABELS = Object.freeze({
  venue_specific: '', parent_complex: 'โลโก้โครงการแม่', shared_department_store_banner: 'โลโก้ห้างสรรพสินค้าในเครือ', shared_chain_banner: 'โลโก้เครือ', none: '',
});
let assets = new Map(), byCenter = new Map(), sprites = new Map(), meta = {}, configured = false;

/** The part of the 320 × 160 symbol the artwork stands in (the same frame as the brand marks). */
function presentationOf(width, height) {
  const ratio = width / height, artWidth = Math.min(296, 136 * ratio), artHeight = Math.min(136, 296 / ratio);
  return Object.freeze({x: 160 - artWidth / 2 - 4, y: 80 - artHeight / 2 - 4, width: artWidth + 8, height: artHeight + 8});
}

function approvedAsset(item) {
  if (!item || typeof item !== 'object' || !/^VL-[a-f0-9]{16}$/.test(item.key || '') || !SPRITE_FILE.test(item.file || '') || !/^vlogo-[a-z0-9_-]+$/.test(item.spriteId || '')) return null;
  const width = Number(item.width), height = Number(item.height);
  if (!MIME_TYPES.has(item.mime) || !/^[a-f0-9]{64}$/.test(item.sourceSHA256 || '') || !/^[a-f0-9]{64}$/.test(item.renditionSHA256 || '') || !(width > 0) || !(height > 0)) return null;
  const presentation = presentationOf(width, height);
  return Object.freeze({key: item.key, file: item.file, spriteId: item.spriteId, mime: item.mime, width, height, presentation, displayRatio: presentation.width / presentation.height,
    sourceSHA256: item.sourceSHA256, background: /^#[0-9A-Fa-f]{6}$/.test(item.background || '') ? item.background : '#E5E9E6',
    sourcePage: typeof item.sourcePage === 'string' ? item.sourcePage : ''});
}

/** Load the registry; returns coverage figures and rejected records (never throws on a bad catalog). */
export function configureVenueLogos(catalog) {
  assets = new Map(); byCenter = new Map(); sprites = new Map(); meta = {};
  const issues = [];
  if (!Array.isArray(catalog?.assets)) issues.push({reason: 'invalid_catalog'});
  for (const s of Array.isArray(catalog?.meta?.sprites) ? catalog.meta.sprites : []) {
    if (SPRITE_FILE.test(s?.url || '') && /^[a-f0-9]{12}$/.test(s?.revision || '')) sprites.set(s.url, s.revision);
    else issues.push({reason: 'invalid_sprite', url: String(s?.url || '')});
  }
  for (const item of Array.isArray(catalog?.assets) ? catalog.assets : []) {
    const a = approvedAsset(item);
    if (a && sprites.has(a.file)) assets.set(a.key, a); else issues.push({reason: 'invalid_asset', key: item?.key});
  }
  for (const c of Array.isArray(catalog?.centers) ? catalog.centers : []) {
    if (typeof c?.id === 'string' && c.id && c.key && assets.has(c.key)) byCenter.set(c.id, {key: c.key, role: c.role || 'venue_specific', name: c.name || ''});
    else issues.push({reason: 'invalid_center', id: c?.id});
  }
  meta = catalog?.meta && typeof catalog.meta === 'object' ? catalog.meta : {};
  configured = true;
  return {assets: assets.size, centers: byCenter.size, issues, complete: issues.length === 0};
}

/** The logo for a venue id; null when the family has none. */
export function getVenueLogo({mallId = ''} = {}) {
  if (!configured) return null;
  const link = mallId ? byCenter.get(mallId) : null;
  const asset = link && assets.get(link.key);
  return asset ? {...asset, role: link.role, roleLabel: ROLE_LABELS[link.role] ?? '', altTh: `โลโก้ ${link.name}`} : null;
}

/**
 * Markup: a backplate box with the mark (decorative unless `decorative: false`).
 * `size` sm (list rows, 28 px tall) | md (listing facts, 36 px) | lg (venue heading, 56 px).
 */
export function venueLogoMarkup(ref, {className = '', size = 'sm', decorative = true} = {}) {
  const logo = getVenueLogo(ref);
  if (!logo) return '';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const role = logo.roleLabel ? ` data-role="${esc(logo.role)}" title="${esc(logo.roleLabel)}"` : ` data-role="${esc(logo.role)}"`;
  const box = logo.presentation, viewBox = [box.x, box.y, box.width, box.height].map(n => Number(n.toFixed(3))).join(' ');
  const accessible = decorative ? 'aria-hidden="true"' : `role="img" aria-label="${esc(logo.altTh)}"`;
  return `<span class="venue-logo venue-logo-${esc(size)}${className ? ' ' + esc(className) : ''}" style="--venue-logo-bg:${esc(logo.background)};--logo-ratio:${logo.displayRatio.toFixed(4)}"${role}><svg viewBox="${viewBox}" ${accessible} focusable="false"><use width="320" height="160" href="${logo.file}?v=${sprites.get(logo.file)}#${logo.spriteId}"></use></svg></span>`;
}

export function venueLogoMeta() { return {...meta, count: assets.size}; }
