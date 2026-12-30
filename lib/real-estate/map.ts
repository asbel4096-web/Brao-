/** Map cells and pin grouping, as in the app (property_map.dart, geohash.dart). Pure code. */
import type { Property } from "./core";

/** Listings read per map cell; a cell with more is cut, and the map asks to zoom in. */
export const MAP_CELL_LIMIT = 50;
/** The zoom from which only listings on the very same point share a pin. */
export const MAP_SPLIT_ZOOM = 17;

const BASE32 = "0123456789bcdefghjkmnpqrstuvwxyz";

export function geohashEncode(lat: number, lng: number, precision = 9): string {
  const la = [-90, 90], lo = [-180, 180];
  let out = "", bits = 0, ch = 0, even = true;
  while (out.length < precision) {
    const [v, r] = even ? [lng, lo] : [lat, la];
    const mid = (r[0] + r[1]) / 2;
    ch = ch * 2 + (v >= mid ? 1 : 0);
    r[v >= mid ? 0 : 1] = mid;
    even = !even;
    if (++bits === 5) {
      out += BASE32[ch];
      bits = ch = 0;
    }
  }
  return out;
}

/** The finest cells that cover the view with at most `max` of them. */
export function geohashCells(south: number, west: number, north: number, east: number, max = 8): string[] {
  const at = (v: number, from: number, size: number, count: number) =>
    Math.min(count - 1, Math.max(0, Math.floor((v - from) / size)));
  for (let p = 7; ; p--) {
    const latBits = Math.floor((5 * p) / 2);
    const rows = 2 ** latBits, cols = 2 ** (5 * p - latBits);
    const h = 180 / rows, w = 360 / cols;
    const r0 = at(south, -90, h, rows), r1 = at(north, -90, h, rows);
    const c0 = at(west, -180, w, cols), c1 = at(east, -180, w, cols);
    if (p > 1 && (r1 - r0 + 1) * (c1 - c0 + 1) > max) continue;
    const out: string[] = [];
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) out.push(geohashEncode(-90 + (r + 0.5) * h, -180 + (c + 0.5) * w, p));
    return out;
  }
}

/** Listings with a location, those too close to draw apart (about 90 pixels) together. */
export function groupForMap(items: readonly Property[], zoom: number): Property[][] {
  const cell = (360 / (256 * 2 ** zoom)) * 90;
  const groups = new Map<string, Property[]>();
  for (const p of items) {
    const at = p.location;
    if (!at) continue;
    const key = zoom >= MAP_SPLIT_ZOOM ? `${at.lat},${at.lng}` : `${Math.floor(at.lat / cell)},${Math.floor(at.lng / cell)}`;
    const group = groups.get(key);
    if (group) group.push(p);
    else groups.set(key, [p]);
  }
  return [...groups.values()];
}
