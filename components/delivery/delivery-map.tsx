"use client";

import { useEffect, useRef } from "react";
import type * as Leaflet from "leaflet";
import type { Point } from "@/lib/delivery/core";
import { MAP_CSS, MAP_FRAME, TRIPOLI, pin, useLeaflet, type L } from "./leaflet";

const svg = (d: string) => `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const PINS = {
  pickup: { color: "#2048c5", svg: svg('<path d="M12 5v14M5 12l7 7 7-7"/>'), title: "الاستلام" },
  dropoff: { color: "#c2410c", svg: svg('<path d="M5 12l5 5L20 7"/>'), title: "التسليم" },
  driver: { color: "#071226", svg: svg('<path d="M14 18V6H2v12h3M15 18H9M19 18h3v-5l-3-4h-5"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>'), title: "السائق" },
};
type Pins = Partial<Record<keyof typeof PINS, Point | null>>;

/** Pickup, dropoff and the driver. The driver moves on it without drawing it again. */
export function DeliveryMap({ pickup, dropoff, driver }: Pins) {
  const live = useRef<{ L: L; map: Leaflet.Map; marks: Map<string, Leaflet.Marker>; fitted: number } | null>(null);
  const latest = useRef<Pins>({});
  latest.current = { pickup, dropoff, driver };
  const draw = () => {
    const at = live.current;
    if (!at) return;
    const points: Point[] = [];
    for (const k of Object.keys(PINS) as (keyof typeof PINS)[]) {
      const p = latest.current[k], m = at.marks.get(k);
      if (!p) {
        m?.remove();
        at.marks.delete(k);
        continue;
      }
      points.push(p);
      if (m) m.setLatLng(p);
      else at.marks.set(k, at.L.marker(p, { icon: pin(at.L, PINS[k].color, PINS[k].svg), title: PINS[k].title, zIndexOffset: k === "driver" ? 1000 : 0 }).addTo(at.map));
    }
    // Moves the map only when something appears on it: a reader who zoomed in keeps their view.
    if (points.length && points.length !== at.fitted) {
      at.fitted = points.length;
      at.map.fitBounds(at.L.latLngBounds(points.map((p) => [p.lat, p.lng])), { padding: [40, 40], maxZoom: 15 });
    }
  };
  const box = useLeaflet((L, map) => {
    live.current = { L, map, marks: new Map(), fitted: 0 };
    draw();
  }, { center: TRIPOLI, zoom: 11, scrollWheelZoom: false });
  useEffect(draw);
  const shown = (Object.keys(PINS) as (keyof typeof PINS)[]).filter((k) => latest.current[k]);
  return (
    <div>
      <div className={MAP_FRAME}>
        <link rel="stylesheet" href={MAP_CSS} />
        <div ref={box} role="img" aria-label="خريطة التوصيل" className="h-72 w-full" />
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
        {shown.map((k) => <li key={k} className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full ring-1 ring-white" style={{ background: PINS[k].color }} /> {PINS[k].title}</li>)}
      </ul>
    </div>
  );
}
