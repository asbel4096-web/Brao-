"use client";

/** Leaflet maps of the section: the listings of a query, and one listing's place. Tiles and approach as providers-map. */
import { useCallback, useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import Link from "next/link";
import { Check, CircleDashed, LocateFixed, X } from "lucide-react";
import { SmartImage } from "@/components/listing-images/smart-image";
import { useToast } from "@/contexts/ToastContext";
import { fetchCell } from "@/lib/real-estate/client";
import { isPropertyVisible, propertyPath, type Property } from "@/lib/real-estate/core";
import { geohashCells, groupForMap } from "@/lib/real-estate/map";
import { matches, type PropertyQuery } from "@/lib/real-estate/query";
import { circleZone, drawnZone, zoneBounds, type Zone, type ZonePoint } from "@/lib/real-estate/zone";
import { formatNumber, formatPrice } from "@/lib/utils";
import { placeOf } from "./property-card";
import { Chip } from "./ui";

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

const ZONE_RADII = [1, 2, 3, 5, 10, 15, 20, 30, 50];
const ZONE_STYLE = { color: "#ea580c", weight: 2.5, fillColor: "#f97316", fillOpacity: 0.14, interactive: false };
const boundsOf = (z: Zone): [[number, number], [number, number]] => {
  const b = zoneBounds(z);
  return [[b.south, b.west], [b.north, b.east]];
};

/** The listings of one query. Reads only the area on screen, and an area once. `onZone` gets the part of the map to search in. */
export function BrowseMap({ query, onZone }: { query: PropertyQuery; onZone: (z: Zone | null) => void }) {
  const toast = useToast();
  const cells = useRef(new Map<string, { items: Property[]; complete: boolean }>());
  const pending = useRef(new Set<string>());
  const live = useRef<{ L: L; map: Leaflet.Map; pins: Leaflet.LayerGroup; shape: Leaflet.LayerGroup } | null>(null);
  const alive = useRef(true);
  const [, redraw] = useState(0);
  const [state, setState] = useState({ loading: true, failed: false, cut: false });
  const [selected, setSelected] = useState<Property[] | null>(null);
  const [ready, setReady] = useState(false);
  const [editing, setEditing] = useState<"circle" | "draw" | null>(null);
  const [radius, setRadius] = useState(3); // index in ZONE_RADII
  const [drawn, setDrawn] = useState<Zone | null>(null);
  const line = useRef<ZonePoint[] | null>(null);
  const zone = query.zone;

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
    live.current = { L, map, pins: L.layerGroup().addTo(map), shape: L.layerGroup().addTo(map) };
    map.on("moveend", load);
    map.on("click", () => setSelected(null));
    if (query.zone) map.fitBounds(boundsOf(query.zone));
    load();
    setReady(true);
  }, { center: TRIPOLI, zoom: 11 });

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      live.current = null;
    };
  }, []);
  useEffect(() => setSelected(null), [query]);

  // The zone of the query, or the one being chosen: a circle stays in the middle while the map moves under it.
  useEffect(() => {
    const c = live.current;
    if (!c || !ready) return;
    const draw = () => {
      const at = c.map.getCenter();
      const z = editing === "circle" ? circleZone(at.lat, at.lng, ZONE_RADII[radius]) : editing === "draw" ? drawn : zone;
      c.shape.clearLayers();
      if (z?.km) c.L.circle([z.points[0].lat, z.points[0].lng], { ...ZONE_STYLE, radius: z.km * 1000 }).addTo(c.shape);
      else if (z) c.L.polygon(z.points.map((p): [number, number] => [p.lat, p.lng]), ZONE_STYLE).addTo(c.shape);
    };
    draw();
    if (editing !== "circle") return;
    c.map.on("move", draw);
    return () => void c.map.off("move", draw);
  }, [ready, editing, radius, drawn, zone]);
  const fitCircle = (km: number, at?: ZonePoint) => {
    const map = live.current?.map, c = at ?? map?.getCenter();
    if (map && c) map.fitBounds(boundsOf(circleZone(c.lat, c.lng, km)));
  };
  const startZone = () => {
    const index = zone?.km ? Math.max(0, ZONE_RADII.findIndex((km) => km >= zone.km!)) : radius;
    setSelected(null);
    setDrawn(zone?.km === null ? zone : null);
    setRadius(index);
    setEditing(zone?.km === null ? "draw" : "circle");
    if (zone?.km !== null) fitCircle(ZONE_RADII[index], zone?.points[0]);
  };
  const useZone = () => {
    const at = live.current?.map.getCenter();
    if (editing === "circle" && at) onZone(circleZone(at.lat, at.lng, ZONE_RADII[radius]));
    else if (drawn) onZone(drawn);
    setEditing(null);
  };
  /* A finger or the mouse draws on a sheet over the map, so the map stays still under it. */
  const pointOf = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    const p = live.current!.map.containerPointToLatLng([e.clientX - r.left, e.clientY - r.top]);
    return { lat: p.lat, lng: p.lng };
  };
  const drawLine = () => {
    const c = live.current;
    if (!c || !line.current) return;
    c.shape.clearLayers();
    c.L.polyline(line.current.map((p): [number, number] => [p.lat, p.lng]), { color: ZONE_STYLE.color, weight: 3, interactive: false }).addTo(c.shape);
  };
  const endLine = () => {
    if (!line.current) return;
    const z = drawnZone(line.current);
    line.current = null;
    if (!z) toast.info("المنطقة صغيرة جداً. ارسم حول مكان أوسع.");
    setDrawn(z && { ...z }); // a new object, so the shape replaces the line even when it is the same
    if (!z) live.current?.shape.clearLayers();
  };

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
      {editing === null ? (
        <div className="absolute left-3 top-3 z-[1000] flex flex-col items-end gap-2">
          <button type="button" onClick={startZone} className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-brand-700 shadow-lg">
            <CircleDashed size={18} /> حدّد منطقة
          </button>
          {zone && (
            <button type="button" onClick={() => onZone(null)} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-bold text-rose-600 shadow-lg">
              <X size={15} /> إلغاء المنطقة
            </button>
          )}
        </div>
      ) : (
        <>
          {editing === "draw" && (
            <div aria-hidden="true" className="absolute inset-0 z-[900] cursor-crosshair touch-none"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                line.current = [pointOf(e)];
              }}
              onPointerMove={(e) => {
                if (!line.current) return;
                line.current.push(pointOf(e));
                drawLine();
              }}
              onPointerUp={endLine} onPointerCancel={endLine} />
          )}
          <div className="absolute inset-x-3 bottom-3 z-[1000] mx-auto max-w-lg space-y-3 rounded-3xl bg-white p-4 shadow-2xl dark:bg-slate-900">
            <div className="flex flex-wrap gap-2">
              <Chip selected={editing === "circle"} onClick={() => (setEditing("circle"), fitCircle(ZONE_RADII[radius]))}>دائرة</Chip>
              <Chip selected={editing === "draw"} onClick={() => setEditing("draw")}>ارسم على الخريطة</Chip>
            </div>
            <p role="status" className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {editing === "circle" ? "حرّك الخريطة لتضع الدائرة في المكان الذي تريده."
                : drawn ? "المنطقة جاهزة. ارسم مرة أخرى لتغييرها." : "ارسم خطاً حول المنطقة التي تريدها. لتحريك الخريطة ارجع إلى «دائرة»."}
            </p>
            {editing === "circle" && (
              <label className="flex items-center gap-3 text-sm font-black text-slate-900 dark:text-white">
                <input type="range" min={0} max={ZONE_RADII.length - 1} value={radius} aria-label="نصف قطر الدائرة" aria-valuetext={`${ZONE_RADII[radius]} كم`}
                  className="flex-1 accent-action-500" onChange={(e) => (setRadius(Number(e.target.value)), fitCircle(ZONE_RADII[Number(e.target.value)]))} />
                <span className="w-14 text-left">{ZONE_RADII[radius]} كم</span>
              </label>
            )}
            <div className="flex gap-2">
              <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>إلغاء</button>
              <button type="button" className="btn-action flex-1" disabled={editing === "draw" && !drawn} onClick={useZone}><Check size={17} /> ابحث في هذه المنطقة</button>
            </div>
          </div>
        </>
      )}
      {selected && !editing && (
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
