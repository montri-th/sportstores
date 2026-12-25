/**
 * Store pins: one HTML marker per mapped listing, never aggregated. A listing whose point the research register records
 * without having selected or checked it stands as a hollow ring in its group's colour (.is-unverified: “position not
 * verified”); a filled dot is a point the register selected, or the reference point of the place the listing stands in.
 *
 * Source coordinates are projected every frame; co-located points receive a
 * bounded screen-space slot near their own anchor (separatePins) and a leader
 * line joins the hovered/selected pin back to its source. Brand logos are an
 * optional label layer capped at MAX_LOGOS and placed only where they clear
 * every other pin, label and UI obstacle (placeBrandLogos). Hidden logos never
 * hide a pin: the category-coloured dot always remains.
 *
 * A pin whose building is drawn stands on that building's roof (`roofOf`, release 0.3.0; js/shell/venue-campus.js
 * installPlaceBuildings): the listing keeps its own point, and when the building is only the nearest one a line joins the two.
 */
import {hasPoint, isClosed, isUnverified, SEGMENTS} from './model.js';
import {describeStatus, UNVERIFIED_LABEL} from './profile-model.js';
import {brandLogoMarkup, getBrandLogo} from './brand-logos.js';
import {frameChrome} from './frame-geometry.js';
import {projectPoint} from './camera.js';

export const MAX_LOGOS = 250;
/** What a pin says: brand, listing, group — then its status when it waits for a check, and an unverified position. */
export function pinWords(row) {
  const status = describeStatus(row);
  return [row.brand, row.name || row.venue, SEGMENTS[row.segment] || 'ยังไม่ระบุประเภท', status.counted ? '' : status.label, isUnverified(row) ? UNVERIFIED_LABEL : ''].filter(Boolean).join(' · ');
}
/** Logos (and full-size pins) only from this zoom: the 3D overview stays calm. */
export const LOGO_MIN_ZOOM = 14;
const segmentIndex = new Map(Object.keys(SEGMENTS).map((id, i) => [id, i + 1]));
const intersects = (a, b, gap = 0) => a.left < b.right + gap && a.right > b.left - gap && a.top < b.bottom + gap && a.bottom > b.top - gap;
const inside = (p, b) => p.x >= b.left && p.x <= b.right && p.y >= b.top && p.y <= b.bottom;
const pointBox = (x, y, size) => ({left: x - size / 2, right: x + size / 2, top: y - size / 2, bottom: y + size / 2});

export const isSourceVisible = (point, bounds) => inside(point, bounds) && !(bounds.exclusions || []).some(b => inside(point, b));

/**
 * Compact display-only slots. A strict source-distance cap replaces any
 * viewport-wide fan. The caller supplies only unobscured source anchors.
 */
export function separatePins(points, bounds, spacing = 8, {minSpacing = 0.5, maxOffset = 36} = {}) {
  if (!points.length) return [];
  const sorted = [...points].sort((a, b) => a.id.localeCompare(b.id));
  for (let pitch = spacing; pitch >= minSpacing; pitch = pitch > 2 ? pitch - 1 : pitch / 2) {
    const offsets = [], used = new Map(), placed = [];
    const ring = Math.ceil(maxOffset / pitch);
    for (let dx = -ring; dx <= ring; dx++) for (let dy = -ring; dy <= ring; dy++) {
      const x = dx * pitch, y = dy * pitch, d = x * x + y * y;
      if (d <= maxOffset * maxOffset + 0.001) offsets.push({x, y, d});
    }
    offsets.sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x);
    const collision = (x, y) => {
      const cx = Math.floor(x / pitch), cy = Math.floor(y / pitch);
      for (let a = cx - 1; a <= cx + 1; a++) for (let b = cy - 1; b <= cy + 1; b++) {
        for (const q of used.get(`${a},${b}`) || []) if (Math.abs(x - q.x) < pitch - 0.001 && Math.abs(y - q.y) < pitch - 0.001) return true;
      }
      return false;
    };
    for (const p of sorted) {
      let found = null;
      for (const o of offsets) {
        const x = p.x + o.x, y = p.y + o.y, box = pointBox(x, y, pitch);
        if (box.left < bounds.left || box.right > bounds.right || box.top < bounds.top || box.bottom > bounds.bottom ||
            (bounds.exclusions || []).some(b => intersects(box, b)) || collision(x, y)) continue;
        found = {...p, x, y, anchorX: p.x, anchorY: p.y, spacing: pitch};
        break;
      }
      if (!found) break;
      placed.push(found);
      const key = `${Math.floor(found.x / pitch)},${Math.floor(found.y / pitch)}`;
      if (!used.has(key)) used.set(key, []);
      used.get(key).push(found);
    }
    if (placed.length === sorted.length) return placed;
  }
  throw new Error('Local viewport is too small for individual pins');
}

/**
 * Optional logo labels. Each canonical brand gets a turn before repeated
 * branches; a label is accepted only when it clears every other mark, UI
 * obstacle and accepted label. The selected listing goes first; when the pins
 * round it leave no room (dozens of shops on one mall's reference point) its
 * label may stand up to `selectedReach` px away, above first.
 * Returns Map<id, {x, y, width, height, box}>.
 */
export function placeBrandLogos(points, bounds, {limit = MAX_LOGOS, width = 60, height = 30, maxOffset = 64, selectedId = '', selectedReach = 0, areaFraction = 0.12} = {}) {
  const result = new Map(), labels = [];
  const cx = (bounds.left + bounds.right) / 2, cy = (bounds.top + bounds.bottom) / 2;
  const budget = Math.min(MAX_LOGOS, Math.max(0, limit), Math.floor(((bounds.right - bounds.left) * (bounds.bottom - bounds.top) * areaFraction) / (width * height)));
  const candidates = points.filter(p => p.brandKey && p.hasLogo !== false).sort((a, b) =>
    Number(b.id === selectedId) - Number(a.id === selectedId) ||
    ((a.anchorX - cx) ** 2 + (a.anchorY - cy) ** 2) - ((b.anchorX - cx) ** 2 + (b.anchorY - cy) ** 2) ||
    a.id.localeCompare(b.id));
  const around = gap => { const w = width / 2 + gap, h = height / 2 + gap; return [[0, -h], [0, h], [w, 0], [-w, 0], [w, -h], [-w, -h], [w, h], [-w, h], [0, -height - gap - 6], [0, height + gap + 6]]; };
  const offsets = around(8);
  const tryPlace = (p, places = offsets, reach = maxOffset) => {
    if (result.size >= budget) return false;
    const labelHeight = p.logoRatio ? Math.min(height, Math.max(18, width / p.logoRatio)) : height;
    for (const [dx, dy] of places) {
      if (Math.hypot(dx, dy) > reach) continue;
      const x = p.anchorX + dx, y = p.anchorY + dy;
      const box = {left: x - width / 2, right: x + width / 2, top: y - labelHeight / 2, bottom: y + labelHeight / 2};
      if (box.left < bounds.left || box.right > bounds.right || box.top < bounds.top || box.bottom > bounds.bottom ||
          (bounds.exclusions || []).some(b => intersects(box, b, 5)) || labels.some(b => intersects(box, b, 9)) ||
          points.some(q => q.id !== p.id && intersects(box, pointBox(q.x, q.y, Math.max(3, q.spacing)), 3))) continue;
      labels.push(box);
      result.set(p.id, {x, y, width, height: labelHeight, box});
      return true;
    }
    return false;
  };
  const seen = new Set(), chosen = selectedReach > 0 && candidates.find(p => p.id === selectedId);
  if (chosen) {
    const outward = [];
    for (let r = height; r <= selectedReach; r += 8) for (const [ux, uy] of [[0, -1], [0, 1], [1, 0], [-1, 0], [0.7, -0.7], [-0.7, -0.7], [0.7, 0.7], [-0.7, 0.7]]) outward.push([ux * r, uy * r]);
    // clear of its own ring, which is wider than a pin's
    if (tryPlace(chosen, around(16), selectedReach) || tryPlace(chosen, outward, selectedReach)) seen.add(chosen.brandKey);
  }
  for (const p of candidates) { if (seen.has(p.brandKey)) continue; if (tryPlace(p)) seen.add(p.brandKey); }
  for (const p of candidates) if (!result.has(p.id)) tryPlace(p);
  return result;
}

/**
 * Mount the pin overlay on a MapLibre map container.
 * options.reservedBottom(): px at the bottom of the map that overlays cover.
 * options.onSelect(row): called when a pin is activated.
 * options.onLayout(stats): visible pin/logo counts after each layout.
 * options.roofOf(row): {at: [lon, lat, metres], apart} of the drawn building a pin stands on, or null; `apart`: the building
 * is not the one its own point stands in, so a line shows where that point is.
 */
export function installStorePins(map, container, {onSelect, onLayout, reservedBottom = () => 90, labelBoxes = null, roofOf = null} = {}) {
  const overlay = document.createElement('div');
  overlay.className = 'store-pin-overlay';
  overlay.setAttribute('aria-label', 'หมุดรายการ ใช้ลูกศรเลือกหมุดถัดไป');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('pin-leaders');
  svg.setAttribute('aria-hidden', 'true');
  const leader = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  const anchor = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  anchor.setAttribute('r', '3');
  const labelLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');      // from the selected pin to its label, when that stands apart
  svg.append(leader, anchor, labelLine);
  overlay.append(svg);
  container.append(overlay);

  let entries = [], frame = 0, activeId = '', selectedId = '', hoveredId = '';
  const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(layout); };

  const BLOCKERS = '.map-toolbar button, .map-legend, .map-status, .map-aha, .maplibregl-ctrl-top-right, .maplibregl-ctrl-bottom-right, .maplibregl-ctrl-bottom-left';
  // A label box (map-layers.js) is its element grown by 4 px across and 3 px down; pins keep 3 px from the element.
  const fromLabelBox = b => ({left: b.left + 1, right: b.right - 1, top: b.top, bottom: b.bottom});
  let settled = true;

  /**
   * Geometry comes from the frame's shared read (frame-geometry.js) and the neighbourhood labels' own boxes, never from
   * the page after the labels moved, and every DOM write happens only when its value changes: a pan restyles the pins
   * that moved and nothing else. A demo of this kind draws thousands of outlets (Luxury Brands 565), so in motion below z11 the
   * pins stand on their own points and are spread apart once the map stops (the spreading cost about 17 ms a frame
   * for the whole country).
   */
  function layout(t) {
    const panel = container.closest('.map-panel');
    const g = frameChrome(panel, container, t);
    const width = g.width, height = g.height;
    panel.classList.toggle('is-tight', height < 480);
    const labelsShown = labelBoxes ? labelBoxes().map(fromLabelBox) : [...panel.querySelectorAll('.neighborhood-label:not([hidden])')].map(e => { const b = e.getBoundingClientRect(); return {left: b.left - g.rect.left - 3, right: b.right - g.rect.left + 3, top: b.top - g.rect.top - 3, bottom: b.bottom - g.rect.top + 3}; });
    const blockers = [...g.boxes(BLOCKERS, 3), ...labelsShown];
    const bounds = {left: 5, right: width - 5, top: 5, bottom: Math.max(6, height - g.once(reservedBottom)), exclusions: blockers};
    const zoom = map.getZoom();
    // Quiet overview: tiny marks below z12, small marks to z14, full detail (size + logos) beyond.
    overlay.classList.toggle('is-overview', zoom < 12);
    overlay.classList.toggle('is-midzoom', zoom >= 12 && zoom < 14);
    const projected = [];
    for (const e of entries) {
      const roof = roofOf?.(e.row), p = roof ? projectPoint(map, roof.at) : map.project([e.row.longitude, e.row.latitude]);
      // The open shop's pin stands beside a label or a button that covers its place, never under it.
      const visible = isSourceVisible(p, bounds) || (e.row.id === selectedId && inside(p, bounds));
      if (e.shown !== visible) { e.button.hidden = !visible; e.shown = visible; }
      if (visible) projected.push({id: e.row.id, x: p.x, y: p.y, entry: e, brandKey: e.brandKey, hasLogo: e.hasLogo, logoRatio: e.logoRatio, apart: Boolean(roof?.apart)});
    }
    const pitch = zoom >= 13 ? 9 : zoom >= 11 ? 5 : zoom >= 8 ? 3 : 1.5;
    const maxOffset = zoom >= 13 ? 40 : zoom >= 11 ? 24 : zoom >= 8 ? 14 : 8;
    const moving = zoom < 11 && typeof map.isMoving === 'function' && map.isMoving();
    settled = !moving;
    let placed;
    if (moving) placed = projected.map(p => ({...p, anchorX: p.x, anchorY: p.y, spacing: pitch}));
    else {
      try { placed = separatePins(projected, bounds, pitch, {minSpacing: 0.125, maxOffset}); }
      catch { placed = projected.map(p => ({...p, anchorX: p.x, anchorY: p.y, spacing: 1})); }
    }
    const labelBounds = {...bounds, exclusions: blockers};
    const labels = zoom >= LOGO_MIN_ZOOM ? placeBrandLogos(placed, labelBounds, {selectedId, selectedReach: 180, width: zoom >= 15 ? 68 : 60, height: zoom >= 15 ? 34 : 30}) : new Map();
    const ids = placed.filter(p => !p.entry.context).map(p => p.id);
    if (!ids.includes(activeId)) activeId = ids[0] || '';
    const withLogo = new Set();
    for (const p of placed) {
      const e = p.entry, {button, label} = e;
      if (e.x !== p.x) { button.style.left = `${p.x}px`; e.x = p.x; }
      if (e.y !== p.y) { button.style.top = `${p.y}px`; e.y = p.y; }
      const size = Math.max(0.5, Math.min(9, p.spacing - 0.75));
      if (e.size !== size) { button.style.setProperty('--pin-size', `${size}px`); e.size = size; }
      const tab = !e.context && p.id === activeId ? 0 : -1;
      if (e.tab !== tab) { button.tabIndex = tab; e.tab = tab; }
      const displaced = Math.hypot(p.x - p.anchorX, p.y - p.anchorY) > 2;
      if (e.displaced !== displaced) { button.dataset.displaced = String(displaced); e.displaced = displaced; }
      const l = labels.get(p.id);
      if (e.logoClass !== Boolean(l)) { button.classList.toggle('has-logo', Boolean(l)); e.logoClass = Boolean(l); }
      if (!l) continue;
      withLogo.add(e);
      const box = `${l.x - p.x}|${l.y - p.y}|${l.width}|${l.height}`;
      if (e.logoBox !== box) {
        label.style.left = `${l.x - p.x}px`;
        label.style.top = `${l.y - p.y}px`;
        label.style.width = `${l.width}px`;
        label.style.height = `${l.height}px`;
        e.logoBox = box;
      }
    }
    for (const e of entries) { const on = withLogo.has(e); if (e.logoShown !== on) { e.label.hidden = !on; e.logoShown = on; } }
    const focus = placed.find(p => p.id === (hoveredId || selectedId));
    svg.style.display = focus ? '' : 'none';
    if (focus) {
      const from = focus.apart ? map.project([focus.entry.row.longitude, focus.entry.row.latitude]) : {x: focus.anchorX, y: focus.anchorY};
      for (const [k, v] of Object.entries({x1: from.x, y1: from.y, x2: focus.x, y2: focus.y})) leader.setAttribute(k, v);
      anchor.setAttribute('cx', from.x);
      anchor.setAttribute('cy', from.y);
      // the label's nearest point; a line only when the label does not already stand beside its pin
      const b = labels.get(focus.id)?.box, to = b && {x: Math.min(b.right, Math.max(b.left, focus.x)), y: Math.min(b.bottom, Math.max(b.top, focus.y))};
      const apart = Boolean(to) && Math.hypot(to.x - focus.x, to.y - focus.y) > 16;
      labelLine.style.display = apart ? '' : 'none';
      if (apart) for (const [k, v] of Object.entries({x1: focus.x, y1: focus.y, x2: to.x, y2: to.y})) labelLine.setAttribute(k, v);
    }
    const focusCount = placed.filter(p => !p.entry.context).length;
    const data = {visiblePins: String(focusCount), contextPins: String(placed.length - focusCount), visibleLogos: String(labels.size), logoLimit: String(MAX_LOGOS)};
    for (const [k, v] of Object.entries(data)) if (overlay.dataset[k] !== v) overlay.dataset[k] = v;
    onLayout?.({visiblePins: focusCount, contextPins: placed.length - focusCount, visibleLogos: labels.size, logoLimit: MAX_LOGOS, zoom});
  }

  /**
   * rows = the focused selection (full detail: category colour, logo, keyboard).
   * contextRows = the rest of the filtered scope, drawn as quiet context dots:
   * one per observation, no logo, not in the tab order, still clickable.
   */
  function update(rows, {contextRows = []} = {}) {
    for (const e of entries) e.button.remove();
    entries = [];
    const focusIds = new Set(rows.map(r => r.id));
    const all = [...rows.filter(hasPoint), ...contextRows.filter(r => hasPoint(r) && !focusIds.has(r.id)).map(r => ({...r, __context: true}))];
    for (const row of all) {
      const logo = row.__context ? null : getBrandLogo(row.brand);
      const button = document.createElement('button'), label = document.createElement('span'), dot = document.createElement('span');
      button.type = 'button';
      button.className = `store-pin${isClosed(row) ? ' is-closed' : ''}${isUnverified(row) ? ' is-unverified' : ''}${row.__context ? ' is-context' : ''}`;
      button.dataset.storeId = row.id;
      button.dataset.category = String(segmentIndex.get(row.segment) || 0);
      const text = pinWords(row);
      button.setAttribute('aria-label', text);
      button.title = text;
      dot.className = 'pin-dot';
      dot.setAttribute('aria-hidden', 'true');
      label.className = 'pin-brand-label';
      label.hidden = true;
      label.setAttribute('aria-hidden', 'true');
      label.innerHTML = row.__context ? '' : brandLogoMarkup(row.brand);
      button.append(dot, label);
      overlay.append(button);
      button.classList.toggle('is-selected', selectedId === row.id);
      if (row.__context) {
        // Quiet context: perceivable on the map, outside the keyboard tour.
        button.setAttribute('aria-hidden', 'true');
        button.onclick = () => { select(row.id); onSelect?.(row); };
        entries.push({row, button, label, brandKey: '', hasLogo: false, logoRatio: 2, context: true, logoShown: false});
        continue;
      }
      button.onclick = () => { select(row.id); onSelect?.(row); };
      button.onmouseenter = () => { hoveredId = row.id; schedule(); };
      button.onmouseleave = () => { hoveredId = ''; schedule(); };
      button.onfocus = () => { activeId = row.id; hoveredId = row.id; for (const e of entries) { const tab = e.row.id === activeId ? 0 : -1; if (e.tab !== tab) { e.button.tabIndex = tab; e.tab = tab; } } schedule(); };
      button.onblur = () => { hoveredId = ''; schedule(); };
      button.onkeydown = event => {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const visible = entries.filter(e => !e.button.hidden && !e.context), i = visible.findIndex(e => e.row.id === row.id);
        const j = event.key === 'Home' ? 0 : event.key === 'End' ? visible.length - 1 : (i + (['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : -1) + visible.length) % visible.length;
        visible[j]?.button.focus();
      };
      entries.push({row, button, label, brandKey: logo?.id || row.brand.toLowerCase(), hasLogo: !!logo, logoRatio: logo?.displayRatio || 2, logoShown: false});
    }
    schedule();
  }

  function select(id) {
    selectedId = id;
    for (const e of entries) e.button.classList.toggle('is-selected', e.row.id === id);
    schedule();
  }

  map.on('move', schedule);
  map.on('resize', schedule);
  // Pins that stood on their own points while the map moved are spread apart when it stops.
  const settle = () => { if (!settled) schedule(); };
  map.on('moveend', settle);
  const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
  resize?.observe(container);
  return {
    update, select, layout: schedule,
    dispose() { cancelAnimationFrame(frame); map.off('move', schedule); map.off('resize', schedule); map.off('moveend', settle); resize?.disconnect(); overlay.remove(); },
  };
}
