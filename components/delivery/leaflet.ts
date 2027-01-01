"use client";

/** A Leaflet map in a box. Only in the browser. Tiles and look as on the other maps of the site. */
import { useEffect, useRef } from "react";
import type * as Leaflet from "leaflet";

export type L = typeof Leaflet;
export const MAP_CSS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
export const MAP_FRAME = "isolate relative overflow-hidden rounded-3xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800";
/** Where a map opens with nothing on it. */
export const TRIPOLI: [number, number] = [32.8872, 13.1913];

/** Creates the map once; `ready` gets it. */
export function useLeaflet(ready: (L: L, map: Leaflet.Map) => void, options: Leaflet.MapOptions) {
  const box = useRef<HTMLDivElement | null>(null);
  const first = useRef({ ready, options });
  useEffect(() => {
    let dead = false, map: Leaflet.Map | null = null;
    void (async () => {
      const L = (await import("leaflet")).default as unknown as L;
      if (dead || !box.current) return;
      map = L.map(box.current, first.current.options);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
      first.current.ready(L, map);
    })();
    return () => {
      dead = true;
      map?.remove();
    };
  }, []);
  return box;
}
/** A round pin with a letter-free picture drawn in it. `svg` is ours, never text of a user. */
export const pin = (L: L, color: string, svg = "") => L.divIcon({
  className: "", iconSize: [34, 34], iconAnchor: [17, 17],
  html: `<div style="width:34px;height:34px;border-radius:50%;background:${color};border:3px solid #fff;box-shadow:0 2px 6px #0006;display:grid;place-items:center">${svg}</div>`,
});
