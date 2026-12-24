/**
 * Neighbourhoods of the CityMETER central neighbourhood registry (data/neighborhoods.geojson, the outlines CityMETER ·
 * Commercial District publishes). Membership is geographic, never inferred from labels or filters: scripts/build-data.py
 * runs the point-in-polygon on every placed row once and stores the registry code as `areaId` ('' = outside every
 * outline, or no point). A row read here uses that stored code; anything else (a venue's reference point for the
 * breadcrumb) is tested against the outlines, with a bounding-box prefilter. With 342 outlines and about 3,200 rows a
 * point-in-polygon per row on every filter change would freeze the page.
 */
const EPSILON = 1e-10;

export function coordinatesOf(value) {
  if (Array.isArray(value)) return validCoordinate(value) ? value.slice(0, 2).map(Number) : null;
  if (value?.type === 'Feature') return coordinatesOf(value.geometry);
  if (value?.type === 'Point') return coordinatesOf(value.coordinates);
  const point = [value?.longitude, value?.latitude];
  return validCoordinate(point) ? point.map(Number) : null;
}

function validCoordinate(point) {
  return Array.isArray(point) && point.length >= 2 && point[0] !== null && point[1] !== null &&
    point[0] !== '' && point[1] !== '' && Number.isFinite(Number(point[0])) &&
    Number.isFinite(Number(point[1])) && Math.abs(Number(point[0])) <= 180 && Math.abs(Number(point[1])) <= 90;
}

function onSegment(point, start, end) {
  if (!validCoordinate(start) || !validCoordinate(end)) return false;
  const [x, y] = point, [ax, ay] = start, [bx, by] = end;
  const length = Math.hypot(bx - ax, by - ay);
  if (length <= EPSILON) return Math.hypot(x - ax, y - ay) <= EPSILON;
  return Math.abs((x - ax) * (by - ay) - (y - ay) * (bx - ax)) <= EPSILON * length &&
    x >= Math.min(ax, bx) - EPSILON && x <= Math.max(ax, bx) + EPSILON &&
    y >= Math.min(ay, by) - EPSILON && y <= Math.max(ay, by) + EPSILON;
}

// 0 outside, 1 inside, 2 on boundary. Hole boundaries belong to the polygon boundary.
function ringPosition(point, ring) {
  if (!Array.isArray(ring) || ring.length < 4) return 0;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i];
    if (onSegment(point, a, b)) return 2;
    if ((a[1] > point[1]) !== (b[1] > point[1]) &&
      point[0] < (b[0] - a[0]) * (point[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside ? 1 : 0;
}

function inPolygon(point, rings) {
  const exterior = ringPosition(point, rings?.[0]);
  if (!exterior) return false;
  if (exterior === 2) return true;
  for (const hole of (rings || []).slice(1)) {
    const position = ringPosition(point, hole);
    if (position === 2) return true;
    if (position === 1) return false;
  }
  return true;
}

export function pointInGeometry(value, geometry) {
  const point = coordinatesOf(value);
  if (!point || !geometry) return false;
  switch (geometry.type) {
    case 'Polygon': return inPolygon(point, geometry.coordinates);
    case 'MultiPolygon': return geometry.coordinates.some(rings => inPolygon(point, rings));
    case 'GeometryCollection': return (geometry.geometries || []).some(g => pointInGeometry(point, g));
    case 'Point': return validCoordinate(geometry.coordinates) && Math.hypot(point[0] - geometry.coordinates[0], point[1] - geometry.coordinates[1]) <= EPSILON;
    case 'MultiPoint': return geometry.coordinates.some(p => pointInGeometry(point, {type: 'Point', coordinates: p}));
    case 'LineString': return geometry.coordinates.some((p, i, line) => i > 0 && onSegment(point, line[i - 1], p));
    case 'MultiLineString': return geometry.coordinates.some(line => pointInGeometry(point, {type: 'LineString', coordinates: line}));
    default: return false;
  }
}

export function pointInFeature(value, feature) {
  return feature?.type === 'Feature' ? pointInGeometry(value, feature.geometry) : pointInGeometry(value, feature);
}

export function neighborhoodFeatures(geojson) {
  return (geojson?.type === 'FeatureCollection' ? geojson.features : geojson?.type === 'Feature' ? [geojson] : [])
    .filter(feature => ['Polygon', 'MultiPolygon', 'GeometryCollection'].includes(feature?.geometry?.type));
}

const index = new WeakMap();
/** Per FeatureCollection: features by id and their bounding boxes (computed once). */
function indexOf(geojson) {
  if (!geojson || typeof geojson !== 'object') return {byId: new Map(), boxes: []};
  let entry = index.get(geojson);
  if (entry) return entry;
  const features = neighborhoodFeatures(geojson);
  const byId = new Map(features.map(f => [String(f.properties?.id ?? f.id), f]));
  const boxes = features.map(f => {
    let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
    const visit = g => {
      if (!g) return;
      if (g.type === 'GeometryCollection') return (g.geometries || []).forEach(visit);
      const walk = v => { if (validCoordinate(v)) { const [x, y] = v.map(Number); if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; } else if (Array.isArray(v)) v.forEach(walk); };
      walk(g.coordinates);
    };
    visit(f.geometry);
    return {feature: f, box: [w, s, e, n]};
  });
  entry = {byId, boxes};
  index.set(geojson, entry);
  return entry;
}

// Shared edges resolve to the lowest explicit priority, then the smaller id (registry outlines do not overlap).
export function assignNeighborhood(row, geojson) {
  const {byId, boxes} = indexOf(geojson);
  if (row && typeof row === 'object' && typeof row.areaId === 'string') return row.areaId ? byId.get(row.areaId) || null : null;
  const point = coordinatesOf(row);
  if (!point) return null;
  return boxes.filter(({box}) => point[0] >= box[0] && point[0] <= box[2] && point[1] >= box[1] && point[1] <= box[3])
    .map(({feature}) => feature).filter(feature => pointInFeature(point, feature)).sort((a, b) =>
      (a.properties?.priority ?? 100) - (b.properties?.priority ?? 100) ||
      String(a.properties?.id ?? a.id).localeCompare(String(b.properties?.id ?? b.id)))[0] || null;
}

export function neighborhoodRows(rows, feature, geojson) {
  const id = String(feature?.properties?.id ?? feature?.id ?? '');
  return rows.filter(row => (typeof row.areaId === 'string' ? row.areaId === id : pointInFeature(row, feature)));
}

function featureCenter(feature) {
  const center = feature?.properties?.center;
  if (validCoordinate(center)) return center;
  const positions = [];
  const visit = g => {
    if (!g) return;
    if (g.type === 'GeometryCollection') return (g.geometries || []).forEach(visit);
    const collect = value => validCoordinate(value) ? positions.push(value) : Array.isArray(value) && value.forEach(collect);
    collect(g.coordinates);
  };
  visit(feature.geometry);
  return positions.length ? [
    (Math.min(...positions.map(p => p[0])) + Math.max(...positions.map(p => p[0]))) / 2,
    (Math.min(...positions.map(p => p[1])) + Math.max(...positions.map(p => p[1]))) / 2,
  ] : [null, null];
}

/** Totals per neighbourhood. A duplicate or a part of a listed place (`nonAdditive`) is never counted a second time. */
export function summarizeNeighborhoods(rows, geojson, {includeEmpty = false} = {}) {
  const features = neighborhoodFeatures(geojson);
  const grouped = new Map(features.map(feature => [feature.properties?.id ?? feature.id, []]));
  for (const row of rows) {
    if (row.nonAdditive) continue;
    const feature = assignNeighborhood(row, geojson);
    if (feature) grouped.get(feature.properties?.id ?? feature.id)?.push(row);
  }
  return features.map(feature => {
    const p = feature.properties || {}, id = p.id ?? feature.id, members = grouped.get(id) || [];
    const [longitude, latitude] = featureCenter(feature);
    return {id, name: p.name || p.nameTh || p.nameEn || String(id), nameEn: p.nameEn,
      ids: new Set(members.map(row => row.id)), brands: new Set(members.map(row => row.brand)).size,
      pos: members.length, sites: new Set(members.map(row => coordinatesOf(row)?.map(n => n.toFixed(5)).join(','))).size,
      latitude, longitude, feature, rows: members, status: p.status, confidence: p.confidence,
      sourceURLs: p.sourceURLs || [], definition: p.definition, edges: p.edges};
  }).filter(group => includeEmpty || group.pos > 0).sort((a, b) => b.pos - a.pos || a.name.localeCompare(b.name));
}
