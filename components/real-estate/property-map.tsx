"use client";

/** Leaflet maps of the section: the listings of a query, and one listing's place. Tiles and approach as providers-map. */
import { useCallback, useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import Link from "next/link";
import { LocateFixed, X } from "lucide-react";
import { SmartImage } from "@/components/listing-images/smart-image";
import { useToast } from "@/contexts/ToastContext";
import { fetchCell } from "@/lib/real-estate/client";
import { isPropertyVisible, propertyPath, type Property } from "@/lib/real-estate/core";
import { geohashCells, groupForMap } from "@/lib/real-estate/map";
import { matches, type PropertyQuery } from "@/lib/real-estate/query";
import { formatNumber, formatPrice } from "@/lib/utils";
import { placeOf } from "./property-card";

type L = typeof Leaflet;
const TRIPOLI: [number, number] = [32.8872, 13.1913];
const APPROXIMATE_METERS = 1000;

/** Creates the map once. `ready` gets it, and may return what to do before it is removed. */
function useLeaflet(ready: (L: L, map: Leaflet.Map) => void, options: Leaflet.MapOptions) {
  const box = useRef<HTMLDivElement | null>(null);
  const first = useRef({ ready, options });
  useEffect(() => {
    let dead = false, map: Leaflet.Map | null = null;
    void (async () => {
      const L = (await import("leaflet")).default as unknown as L;
      if (dead || !box.current) return;
      map = L.map(box.current, first.current.options);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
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

// Below the page's own bars: Leaflet's panes use z-index up to 1000.
const frame = "isolate relative overflow-hidden rounded-3xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800";
const Css = () => <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />;

/** Where a listing is: a pin, or a circle when only the area is known. */
export function PlaceMap({ point, approximate }: { point: { lat: number; lng: number }; approximate: boolean }) {
  const at: [number, number] = [point.lat, point.lng];
  const box = useLeaflet((L, map) => {
    if (approximate) L.circle(at, { radius: APPROXIMATE_METERS, color: "#2048c5", weight: 2, fillOpacity: 0.15 }).addTo(map);
    else
      L.marker(at, {
        title: "موقع العقار",
        icon: L.divIcon({
          className: "", iconSize: [30, 30], iconAnchor: [15, 30],
          html: '<div style="width:30px;height:30px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#f97316;border:3px solid #fff;box-shadow:0 2px 6px #0005"></div>',
        }),
      }).addTo(map);
  }, { center: at, zoom: approximate ? 13 : 15, scrollWheelZoom: false });
  return (
    <div className={frame}>
      <Css />
      <div ref={box} className="h-64 w-full" />
    </div>
  );
}

/** Short enough for a pin. */
export function shortPrice(v: number): string {
  const cut = (n: number) => n.toFixed(n >= 100 ? 0 : 1).replace(/\.0$/, "");
  if (v >= 1000000) return `${cut(v / 1000000)} مليون`;
  if (v >= 10000) return `${cut(v / 1000)} ألف`;
  return formatNumber(v);
}
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The listings of one query. Reads only the area on screen, and an area once. */
export function BrowseMap({ query }: { query: PropertyQuery }) {
  const toast = useToast();
  const cells = useRef(new Map<string, { items: Property[]; complete: boolean }>());
  const pending = useRef(new Set<string>());
  const live = useRef<{ L: L; map: Leaflet.Map; pins: Leaflet.LayerGroup } | null>(null);
  const alive = useRef(true);
  const [, redraw] = useState(0);
  const [state, setState] = useState({ loading: true, failed: false, cut: false });
  const [selected, setSelected] = useState<Property[] | null>(null);

  const known = (cell: string) => {
    for (let n = 1; n < cell.length; n++) if (cells.current.get(cell.slice(0, n))?.complete) return true;
    return cells.current.has(cell);
  };
  const visibleCells = (map: Leaflet.Map) => {
    const b = map.getBounds();
    return geohashCells(b.getSouth(), b.getWest(), b.getNorth(), b.getEast());
  };
  const report = useCallback((failed: boolean) => {
    const m = live.current?.map;
    if (!m || !alive.current) return;
    const now = visibleCells(m);
    setState({ loading: now.some((c) => pending.current.has(c)), failed, cut: now.some((c) => cells.current.get(c)?.complete === false) });
    redraw((n) => n + 1);
  }, []);
  const load = useCallback(() => {
    const m = live.current?.map;
    if (!m) return;
    for (const cell of visibleCells(m).filter((c) => !known(c) && !pending.current.has(c))) {
      pending.current.add(cell);
      fetchCell(cell)
        .then((r) => (cells.current.set(cell, r), false))
        .catch(() => true)
        .then((failed) => (pending.current.delete(cell), report(failed)));
    }
    report(false);
  }, [report]);

  const box = useLeaflet((L, map) => {
    live.current = { L, map, pins: L.layerGroup().addTo(map) };
    map.on("moveend", load);
    map.on("click", () => setSelected(null));
    load();
  }, { center: TRIPOLI, zoom: 11 });

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      live.current = null;
    };
  }, []);
  useEffect(() => setSelected(null), [query]);

  // Drawn after every change of the area, the listings or the filters.
  useEffect(() => {
    const c = live.current;
    if (!c) return;
    const now = Date.now(), seen = new Map<string, Property>();
    for (const cell of cells.current.values())
      for (const p of cell.items) if (isPropertyVisible(p.status, p.expiresAt, now) && matches(query, p)) seen.set(p.id, p);
    c.pins.clearLayers();
    const around = c.map.getBounds().pad(0.3);
    for (const g of groupForMap([...seen.values()], c.map.getZoom())) {
      const at = g[0].location!;
      if (!around.contains([at.lat, at.lng])) continue;
      const text = g.length > 1 ? String(g.length) : g[0].price > 0 ? shortPrice(g[0].price) : g[0].typeLabel;
      c.L.marker([at.lat, at.lng], {
        title: g.length > 1 ? `${g.length} عقارات` : g[0].title,
        icon: c.L.divIcon({
          className: "", iconSize: [0, 0],
          html: `<div dir="rtl" style="position:absolute;transform:translate(-50%,-50%);min-width:34px;min-height:34px;display:flex;align-items:center;justify-content:center;padding:4px 10px;border-radius:999px;border:2px solid #fff;background:${g.length > 1 ? "#ea580c" : "#1c389c"};color:#fff;font:800 12px Tajawal,sans-serif;white-space:nowrap;box-shadow:0 2px 8px #0004">${esc(text)}</div>`,
        }),
      }).on("click", () => setSelected(g)).addTo(c.pins);
    }
  });

  const locate = () =>
    navigator.geolocation?.getCurrentPosition(
      (p) => live.current?.map.setView([p.coords.latitude, p.coords.longitude], 14),
      () => toast.error("تعذّر تحديد موقعك. فعّل خدمة الموقع والإذن."),
      { timeout: 10000 },
    );
  const note = state.failed ? "تعذّر تحميل العقارات. حرّك الخريطة للمحاولة من جديد." : state.cut ? "قرّب الخريطة لعرض كل العقارات" : state.loading ? "جارٍ التحميل" : null;

  return (
    <div className={frame}>
      <Css />
      <div ref={box} className="h-[68vh] min-h-96 w-full" aria-label="خريطة العقارات" />
      {note && (
        <p role="status" className="pointer-events-none absolute inset-x-0 top-3 z-[1000] mx-auto w-fit max-w-[70%] rounded-full bg-slate-900/85 px-4 py-2 text-center text-xs font-bold text-white">
          {note}
        </p>
      )}
      <button type="button" onClick={locate} aria-label="موقعي"
        className="absolute right-3 top-3 z-[1000] grid h-11 w-11 place-items-center rounded-full bg-white text-brand-700 shadow-lg">
        <LocateFixed size={20} />
      </button>
      {selected && (
        <div className="absolute inset-x-3 bottom-3 z-[1000] mx-auto max-w-lg rounded-3xl bg-white p-3 shadow-2xl dark:bg-slate-900">
          <button type="button" onClick={() => setSelected(null)} aria-label="إغلاق"
            className="absolute -top-3 left-3 grid h-8 w-8 place-items-center rounded-full bg-slate-900 text-white">
            <X size={15} />
          </button>
          <div className="max-h-56 space-y-2 overflow-y-auto">
            {selected.map((p) => (
              <Link key={p.id} href={propertyPath(p.id)} className="flex items-center gap-3 rounded-2xl p-1 transition hover:bg-slate-50 dark:hover:bg-slate-800">
                <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-2xl bg-slate-100 dark:bg-slate-800">
                  {p.images[0] && <SmartImage src={p.images[0]} alt="" boxRatio={1.2} sizes="96px" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-black text-brand-700 dark:text-brand-300">
                    {formatPrice(p.price)} <span className="text-xs font-bold text-slate-500">{p.periodLabel ?? p.purposeLabel}</span>
                  </p>
                  <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{p.title}</p>
                  <p className="truncate text-xs text-slate-500">{placeOf(p)}{p.locationApproximate && " (موقع تقريبي)"}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
