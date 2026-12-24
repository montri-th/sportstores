/**
 * Brand marks (data/brand-logos.json, built by scripts/build-brand-logos.py from the research master): the mark the
 * research collected for a brand, shown to identify it on pins, lists and details. The name stays the record of
 * identity; a mark never changes a row. Lookup goes by the brand's name exactly as data/shops.json writes it (one name
 * per brand id), never by a likeness.
 *
 * Marks stand as symbols in SVG sprite files (assets/brand-logos.svg, then -2.svg …); each entry names its own file, and
 * brands that share one artwork share one symbol. A mark that is not the brand's own (a parent's, a group's banner, one
 * collected from a retailer, a past mark) keeps its role, and its accessible name says whose mark it is. Collecting a
 * file is not a trademark licence.
 */
const SPRITE_FILE = /^assets\/brand-logos(?:-\d+)?\.svg$/;
const MIME_TYPES = new Set(['image/svg+xml', 'image/png', 'image/jpeg', 'image/webp']);
/** What a mark is when it is not the brand's own; '' for the brand's own mark. */
export const BRAND_LOGO_ROLES = Object.freeze({
  brand: '', brand_lockup: '', brand_other_source: 'โลโก้จากร้านค้าหรือแหล่งอื่น', shared_banner: 'เครื่องหมายร่วมของเครือ',
  parent: 'เครื่องหมายของสถานที่แม่', historical: 'เครื่องหมายเดิม',
});
let registry = new Map(), byId = new Map(), ambiguous = new Set(), issues = [], configured = false, sprites = new Map();

export function normalizeBrandLabel(value) {
  return typeof value === 'string' ? value.normalize('NFKC').trim().toLocaleLowerCase('en-US')
    .replace(/[‘’]/g, "'").replace(/[‐‑]/g, '-').replace(/\s+/g, ' ') : '';
}

function publicSourceURL(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value), host = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' || url.username || url.password || !host.includes('.') ||
      /(^|\.)(localhost|local|internal|test|invalid)$/.test(host) ||
      /(^|\.)(google\.[a-z.]{2,6}|googleusercontent\.com|goo\.gl|page\.line\.me|line\.me|lin\.ee)$/.test(host) ||
      /^[\d.]+$/.test(host) || host.includes(':')) return null;
    return url.href;
  } catch { return null; }
}

/** The part of the 320 × 160 symbol the artwork stands in, so a wide mark and a tall one both fill their box. */
function presentationOf(width, height) {
  const ratio = width / height, artWidth = Math.min(296, 136 * ratio), artHeight = Math.min(136, 296 / ratio);
  return Object.freeze({x: 160 - artWidth / 2 - 8, y: 80 - artHeight / 2 - 8, width: artWidth + 16, height: artHeight + 16});
}

function approvedRecord(item) {
  if (!item || typeof item !== 'object' || typeof item.name !== 'string' || !item.name.trim() ||
    !/^[\w.-]+$/.test(item.id || '') || !/^logo-[a-z0-9_-]+$/.test(item.spriteId || '') || !SPRITE_FILE.test(item.file || '')) return null;
  const width = Number(item.width), height = Number(item.height);
  if (!/^[a-f0-9]{64}$/.test(item.sourceSHA256 || '') || !/^[a-f0-9]{64}$/.test(item.renditionSHA256 || '') ||
    !MIME_TYPES.has(item.mime) || !(width > 0) || !(height > 0) || !Object.hasOwn(BRAND_LOGO_ROLES, item.role || '')) return null;
  const presentation = presentationOf(width, height);
  return Object.freeze({
    id: item.id, name: item.name.trim(), role: item.role, roleLabel: BRAND_LOGO_ROLES[item.role], markOf: typeof item.markOf === 'string' ? item.markOf : '',
    spriteId: item.spriteId, file: item.file, sourceSHA256: item.sourceSHA256, renditionSHA256: item.renditionSHA256,
    mime: item.mime, width, height, presentation, displayRatio: presentation.width / presentation.height,
    background: /^#[0-9a-f]{6}$/i.test(item.background || '') ? item.background : null,
    sourceURL: publicSourceURL(item.sourceURL) || '', sourceSite: typeof item.sourceSite === 'string' ? item.sourceSite : '',
    altTh: typeof item.altTh === 'string' ? item.altTh : '', altEn: typeof item.altEn === 'string' ? item.altEn : '',
  });
}

/** Load the registry; returns the coverage over `rows` (never throws on a bad catalog). */
export function configureBrandLogos(catalog, rows = []) {
  const keys = new Map(), ids = new Map(), conflicts = new Set(), failures = [], revisions = new Map();
  if (!Array.isArray(catalog?.brands)) failures.push({reason: 'invalid_catalog'});
  for (const s of Array.isArray(catalog?.meta?.sprites) ? catalog.meta.sprites : []) {
    if (SPRITE_FILE.test(s?.url || '') && /^[a-f0-9]{12}$/.test(s?.revision || '')) revisions.set(s.url, s.revision);
    else failures.push({reason: 'invalid_sprite', url: String(s?.url || '')});
  }
  for (const item of Array.isArray(catalog?.brands) ? catalog.brands : []) {
    const record = approvedRecord(item);
    if (!record || !revisions.has(record.file)) { failures.push({id: String(item?.id || ''), name: String(item?.name || ''), reason: record ? 'sprite_not_listed' : 'invalid_record'}); continue; }
    if (ids.has(record.id)) { failures.push({id: record.id, name: record.name, reason: 'duplicate_identity'}); continue; }
    ids.set(record.id, record);
    const key = normalizeBrandLabel(record.name);
    if (conflicts.has(key)) continue;
    if (keys.has(key)) { keys.delete(key); conflicts.add(key); } else keys.set(key, record);
  }
  registry = keys; byId = ids; ambiguous = conflicts; issues = failures; sprites = revisions; configured = Array.isArray(catalog?.brands);
  return logoCoverage(rows);
}

export function getBrandLogo(brand) {
  const key = normalizeBrandLabel(brand);
  return key && !ambiguous.has(key) ? registry.get(key) || null : null;
}

const escapeMarkup = value => String(value).replace(/[&<>"']/g, character => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[character]));

export function brandLogoMarkup(brand, {className = '', decorative = true} = {}) {
  const logo = getBrandLogo(brand);
  if (!logo) return '';
  const classes = escapeMarkup(['brand-logo', typeof className === 'string' ? className.trim() : ''].filter(Boolean).join(' '));
  const accessible = decorative ? 'aria-hidden="true"' : `role="img" aria-label="${escapeMarkup(logo.altTh || logo.name)}"`;
  const box = logo.presentation, viewBox = [box.x, box.y, box.width, box.height].map(n => Number(n.toFixed(3))).join(' ');
  return `<svg class="${classes}" viewBox="${viewBox}" style="--logo-ratio:${logo.displayRatio.toFixed(4)};--logo-backing:${logo.background || '#FFFFFF'}" data-role="${escapeMarkup(logo.role)}" ${accessible} focusable="false"><use width="320" height="160" href="${logo.file}?v=${sprites.get(logo.file)}#${logo.spriteId}"></use></svg>`;
}

/** Coverage over the rows of the page: brands and rows with a mark, and whatever is wrong with the registry. */
export function logoCoverage(rows = []) {
  const values = Array.isArray(rows) ? rows : [];
  const labels = [...new Set(values.map(row => typeof row === 'string' ? row : row?.brand).filter(label => typeof label === 'string' && label.trim()))];
  const missingBrands = labels.filter(label => !getBrandLogo(label));
  const matchedRows = values.filter(row => getBrandLogo(typeof row === 'string' ? row : row?.brand)).length;
  return {configured, sprites: sprites.size, totalRows: values.length, matchedRows, missingRows: values.length - matchedRows,
    totalBrands: labels.length, matchedBrands: labels.length - missingBrands.length, missingBrands, catalogBrands: byId.size,
    ownMarks: [...byId.values()].filter(r => !r.roleLabel).length,
    ambiguousBrands: labels.filter(label => ambiguous.has(normalizeBrandLabel(label))), invalidCatalog: issues.map(issue => ({...issue})),
    complete: configured && !issues.length && !ambiguous.size && !missingBrands.length && matchedRows === values.length};
}
