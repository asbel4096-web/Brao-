/**
 * A part of the map to search in: a circle, or a shape drawn by hand. Written in links as «c:lat,lng,km» or
 * «p:lat,lng;lat,lng;…», with four decimals (about 11 metres). Same as the app's PropertyZone. Pure code.
 */
export interface ZonePoint { lat: number; lng: number }
export interface Zone {
  /** The centre of a circle, or the corners of a shape. */
  points: ZonePoint[];
  /** The radius; null for a shape. */
  km: number | null;
}

export const ZONE_MAX_KM = 50, ZONE_MAX_POINTS = 40;
const KM_PER_DEGREE = 111.195;
/** Shorter than this a drawn shape was a slip of the finger. */
const SMALLEST_KM = 0.05;
const RAD = Math.PI / 180;

const round = (lat: number, lng: number): ZonePoint => ({ lat: Number(lat.toFixed(4)), lng: Number(lng.toFixed(4)) });
const same = (a: ZonePoint, b: ZonePoint) => a.lat === b.lat && a.lng === b.lng;

export const circleZone = (lat: number, lng: number, km: number): Zone => ({ points: [round(lat, lng)], km });

function shape(raw: ZonePoint[]): Zone | null {
  const points: ZonePoint[] = [];
  for (const p of raw) {
    const r = round(p.lat, p.lng);
    if (!points.length || !same(points[points.length - 1], r)) points.push(r);
  }
  if (points.length > 1 && same(points[0], points[points.length - 1])) points.pop();
  if (points.length < 3) return null;
  const zone: Zone = { points, km: null }, b = zoneBounds(zone);
  const high = (b.north - b.south) * KM_PER_DEGREE, wide = (b.east - b.west) * KM_PER_DEGREE * Math.cos(b.north * RAD);
  return high < SMALLEST_KM || wide < SMALLEST_KM ? null : zone;
}

/** Null when the line is too small to hold anything. A long line is reduced to at most ZONE_MAX_POINTS corners. */
export function drawnZone(line: ZonePoint[]): Zone | null {
  if (line.length < 3) return null;
  let points = line;
  for (let tolerance = 0.0001; points.length > ZONE_MAX_POINTS; tolerance *= 1.5) points = simplify(line, tolerance);
  return shape(points);
}

/** From a link; null for anything that is not a zone. */
export function parseZone(s: string | null | undefined): Zone | null {
  if (!s || s.length > 1200) return null;
  const number = (v: string) => (/^-?\d+(\.\d+)?$/.test(v) ? Number(v) : NaN);
  const point = (v: string[]) => {
    const lat = number(v[0]), lng = number(v[1]);
    return Math.abs(lat) <= 85 && Math.abs(lng) <= 180 ? round(lat, lng) : null;
  };
  const body = s.slice(2);
  if (s.startsWith("c:")) {
    const v = body.split(",");
    if (v.length !== 3 || !/^\d{1,2}$/.test(v[2])) return null;
    const at = point(v), km = Number(v[2]);
    return at && km >= 1 && km <= ZONE_MAX_KM ? { points: [at], km } : null;
  }
  if (!s.startsWith("p:")) return null;
  const points = body.split(";").map((pair) => {
    const v = pair.split(",");
    return v.length === 2 ? point(v) : null;
  });
  return points.length > ZONE_MAX_POINTS || points.includes(null) ? null : shape(points as ZonePoint[]);
}

export function zoneText(z: Zone): string {
  const at = (p: ZonePoint) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;
  return z.km === null ? `p:${z.points.map(at).join(";")}` : `c:${at(z.points[0])},${z.km}`;
}

export function zoneBounds(z: Zone): { south: number; west: number; north: number; east: number } {
  if (z.km !== null) {
    const at = z.points[0], dLat = z.km / KM_PER_DEGREE, dLng = dLat / Math.cos((Math.abs(at.lat) + dLat) * RAD);
    return { south: at.lat - dLat, west: at.lng - dLng, north: at.lat + dLat, east: at.lng + dLng };
  }
  const lats = z.points.map((p) => p.lat), lngs = z.points.map((p) => p.lng);
  return { south: Math.min(...lats), west: Math.min(...lngs), north: Math.max(...lats), east: Math.max(...lngs) };
}

export function kmBetween(a: ZonePoint, b: ZonePoint): number {
  const h = Math.sin(((a.lat - b.lat) * RAD) / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((a.lng - b.lng) * RAD) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function zoneContains(z: Zone, lat: number, lng: number): boolean {
  if (z.km !== null) return kmBetween(z.points[0], { lat, lng }) <= z.km;
  // Crossings of a line going east from the point.
  let inside = false;
  for (let i = 0, j = z.points.length - 1; i < z.points.length; j = i++) {
    const a = z.points[i], b = z.points[j];
    if (a.lat > lat !== b.lat > lat && lng < ((b.lng - a.lng) * (lat - a.lat)) / (b.lat - a.lat) + a.lng) inside = !inside;
  }
  return inside;
}

/** Douglas–Peucker: drops corners closer than `tolerance` degrees to the line without them. */
function simplify(line: ZonePoint[], tolerance: number): ZonePoint[] {
  const keep = new Set([0, line.length - 1]);
  const work: [number, number][] = [[0, line.length - 1]];
  while (work.length) {
    const [a, b] = work.pop()!;
    let far = 0, at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = distance(line[i], line[a], line[b]);
      if (d > far) [far, at] = [d, i];
    }
    if (far > tolerance) {
      keep.add(at);
      work.push([a, at], [at, b]);
    }
  }
  return line.filter((_, i) => keep.has(i));
}

function distance(p: ZonePoint, a: ZonePoint, b: ZonePoint): number {
  const dx = b.lng - a.lng, dy = b.lat - a.lat, length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.min(1, Math.max(0, ((p.lng - a.lng) * dx + (p.lat - a.lat) * dy) / length));
  return Math.hypot(p.lng - a.lng - t * dx, p.lat - a.lat - t * dy);
}
