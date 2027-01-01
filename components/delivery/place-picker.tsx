"use client";

import { useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import { LocateFixed, MapPin } from "lucide-react";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import { useToast } from "@/contexts/ToastContext";
import type { Point } from "@/lib/delivery/core";
import { MAP_CSS, MAP_FRAME, TRIPOLI, pin, useLeaflet } from "./leaflet";

/** The button of a place, and the map to choose it on. */
export function PlacePicker({ label, point, near, problem, onPick }: {
  label: string; point: Point | null;
  /** Where the map opens when nothing is chosen yet. */
  near: Point | null; problem: boolean; onPick: (p: Point) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`${label}: ${point ? "تغيير المكان" : "حدّد المكان على الخريطة"}`}
        className={`flex min-h-12 w-full items-center gap-2 rounded-2xl border px-4 text-right text-sm font-bold transition hover:border-brand-400 ${point ? "border-brand-300 bg-brand-50 text-brand-800 dark:border-brand-700 dark:bg-brand-900/30 dark:text-brand-100" : problem ? "border-rose-500 text-rose-700 dark:text-rose-300" : "border-slate-300 text-slate-800 dark:border-slate-600 dark:text-slate-100"}`}>
        <MapPin size={18} className="shrink-0" aria-hidden="true" /> {point ? "حُدّد المكان. اضغط لتغييره" : "حدّد المكان على الخريطة"}
      </button>
      <Sheet open={open} title={label} onClose={() => setOpen(false)}>
        <PickMap start={point} near={near} onDone={(p) => (onPick(p), setOpen(false))} />
      </Sheet>
    </>
  );
}

function PickMap({ start, near, onDone }: { start: Point | null; near: Point | null; onDone: (p: Point) => void }) {
  const toast = useToast();
  const [at, setAt] = useState<Point | null>(start);
  const [asking, setAsking] = useState(false);
  const live = useRef<{ map: Leaflet.Map; put: (p: Point) => void } | null>(null);
  const center = start ?? near;
  const box = useLeaflet((L, map) => {
    let marker: Leaflet.Marker | null = null;
    const put = (p: Point) => {
      if (marker) marker.setLatLng(p);
      else marker = L.marker(p, { icon: pin(L, "#ea580c") }).addTo(map);
      setAt(p);
    };
    live.current = { map, put };
    if (start) put(start);
    map.on("click", (e) => put({ lat: e.latlng.lat, lng: e.latlng.lng }));
    // The sheet slides in: the box gets its real size only then.
    setTimeout(() => map.getContainer().isConnected && map.invalidateSize(), 350);
  }, { center: center ?? TRIPOLI, zoom: center ? 15 : 11 });
  const mine = () => {
    if (!navigator.geolocation) return toast.warning("هذا المتصفح لا يحدد المواقع. اضغط على المكان في الخريطة.");
    setAsking(true);
    navigator.geolocation.getCurrentPosition((g) => {
      setAsking(false);
      const p = { lat: g.coords.latitude, lng: g.coords.longitude };
      live.current?.put(p);
      live.current?.map.setView(p, 16);
    }, () => {
      setAsking(false);
      toast.warning("تعذّر تحديد موقعك. اسمح بالموقع في المتصفح، أو اضغط على المكان في الخريطة.");
    }, { enableHighAccuracy: true, timeout: 15000 });
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-700 dark:text-slate-200">اضغط على المكان في الخريطة لوضع العلامة.</p>
      <div className={MAP_FRAME}>
        <link rel="stylesheet" href={MAP_CSS} />
        <div ref={box} className="h-[46vh] min-h-64 w-full" />
      </div>
      <div className="flex flex-wrap gap-2 [&>*]:flex-1">
        <button type="button" className="btn-secondary" disabled={asking} onClick={mine}><LocateFixed size={17} aria-hidden="true" /> موقعي الآن</button>
        <button type="button" className="btn-primary" disabled={!at} onClick={() => at && onDone(at)}>تأكيد المكان</button>
      </div>
    </div>
  );
}
