"use client";

/**
 * F09 — Leaflet map for the services directory (same approach as components/tow-trucks/mini-map.tsx:
 * Leaflet imported after mount, OSM tiles, divIcon markers). With `onPick`, a click places the pin.
 */
import { useEffect, useRef } from "react";

export interface MapPoint {
  id: string;
  lat: number;
  lng: number;
  label: string;
  verified?: boolean;
}

interface Props {
  points: MapPoint[];
  center?: { lat: number; lng: number } | null;
  me?: { lat: number; lng: number } | null;
  onSelect?: (id: string) => void;
  onPick?: (p: { lat: number; lng: number }) => void;
  className?: string;
}

const LIBYA: [number, number] = [26.3351, 17.2283];
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function ProvidersMap({ points, center, me, onSelect, onPick, className }: Props) {
  const box = useRef<HTMLDivElement | null>(null);
  const map = useRef<any>(null);
  const L = useRef<any>(null);
  const layer = useRef<any>(null);
  const cbs = useRef({ onSelect, onPick });
  cbs.current = { onSelect, onPick };

  useEffect(() => {
    let dead = false;
    (async () => {
      const Lmod = (await import("leaflet")).default;
      if (dead || !box.current || map.current) return;
      L.current = Lmod;
      const start = center ?? me ?? (points[0] ? { lat: points[0].lat, lng: points[0].lng } : null);
      const m = Lmod.map(box.current, { center: start ? [start.lat, start.lng] : LIBYA, zoom: start ? 12 : 6 });
      Lmod.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      m.on("click", (e: any) => cbs.current.onPick?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
      layer.current = Lmod.layerGroup().addTo(m);
      map.current = m;
      draw();
    })();
    return () => {
      dead = true;
      map.current?.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function draw() {
    const Lm = L.current;
    if (!Lm || !layer.current) return;
    layer.current.clearLayers();
    if (me) {
      Lm.marker([me.lat, me.lng], {
        icon: Lm.divIcon({ className: "", html: '<div style="width:14px;height:14px;border-radius:50%;background:#2048C5;border:3px solid #fff;box-shadow:0 0 0 2px #2048C5"></div>' }),
      }).addTo(layer.current);
    }
    for (const p of points) {
      const color = p.verified ? "#059669" : "#2048C5";
      const mk = Lm.marker([p.lat, p.lng], {
        title: p.label,
        icon: Lm.divIcon({
          className: "",
          iconSize: [28, 28],
          iconAnchor: [14, 28],
          html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${color};border:2px solid #fff"></div>`,
        }),
      }).addTo(layer.current);
      if (cbs.current.onSelect) {
        mk.bindTooltip(esc(p.label));
        mk.on("click", () => cbs.current.onSelect?.(p.id));
      }
    }
  }

  useEffect(() => {
    draw();
    if (center && map.current) map.current.setView([center.lat, center.lng], Math.max(map.current.getZoom(), 13));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, me, center]);

  return (
    <>
      <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
      <div ref={box} className={className ?? "h-80 w-full overflow-hidden rounded-3xl"} />
    </>
  );
}
