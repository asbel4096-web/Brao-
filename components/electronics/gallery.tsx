"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Maximize2, Smartphone, X, type LucideIcon } from "lucide-react";
import { SmartImage } from "@/components/listing-images/smart-image";
import type { Favorites } from "@/hooks/electronics/use-electronics";
import { cn } from "@/lib/utils";
import { FavoriteButton } from "./card";

/** `icon`: shown when there is no photo. */
export function Gallery({ listing: l, favorites, icon: Icon = Smartphone }: { listing: { id: string; title: string; images: string[] }; favorites?: Favorites; icon?: LucideIcon }) {
  const [at, setAt] = useState(0);
  const [large, setLarge] = useState(false);
  const n = l.images.length;
  const i = Math.min(at, Math.max(0, n - 1));
  const go = (d: number) => setAt((i + d + n) % n);
  const arrow = "absolute top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white transition hover:bg-black/70";
  if (!n) return <div className="grid aspect-[4/3] place-items-center rounded-3xl bg-slate-100 dark:bg-slate-800"><Icon size={60} className="text-slate-300" /></div>;
  const arrows = n > 1 && (
    <>
      <button type="button" onClick={() => go(-1)} aria-label="الصورة السابقة" className={cn(arrow, "right-3")}><ChevronRight size={22} /></button>
      <button type="button" onClick={() => go(1)} aria-label="الصورة التالية" className={cn(arrow, "left-3")}><ChevronLeft size={22} /></button>
    </>
  );
  return (
    <div className="space-y-2" onKeyDown={(e) => {
      if (e.key === "Escape") setLarge(false);
      if (n > 1 && e.key === "ArrowLeft") go(1);
      if (n > 1 && e.key === "ArrowRight") go(-1);
    }}>
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-slate-100 dark:bg-slate-800">
        <SmartImage key={l.images[i]} src={l.images[i]} alt={`${l.title} - صورة ${i + 1}`} boxRatio={4 / 3} fit="contain" priority sizes="(max-width: 1024px) 100vw, 760px" />
        {arrows}
        <span dir="ltr" className="absolute bottom-3 left-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-bold text-white">{i + 1} / {n}</span>
        <button type="button" onClick={() => setLarge(true)} aria-label="تكبير الصورة" className="absolute bottom-3 right-3 grid h-10 w-10 place-items-center rounded-full bg-black/50 text-white">
          <Maximize2 size={17} />
        </button>
        {favorites && <FavoriteButton id={l.id} favorites={favorites} className="absolute left-3 top-3" />}
      </div>
      {n > 1 && (
        <div className="no-scrollbar flex gap-2 overflow-x-auto p-0.5">
          {l.images.map((src, k) => (
            <button key={src} type="button" onClick={() => setAt(k)} aria-label={`الصورة ${k + 1}`} aria-current={k === i}
              className={cn("relative h-16 w-20 shrink-0 overflow-hidden rounded-xl", k === i && "ring-2 ring-brand-600")}>
              <SmartImage src={src} alt="" boxRatio={1.25} sizes="80px" />
            </button>
          ))}
        </div>
      )}
      {large && (
        <div role="dialog" aria-modal="true" aria-label={l.title} className="fixed inset-0 z-[100] bg-black">
          <SmartImage src={l.images[i]} alt={`${l.title} - صورة ${i + 1}`} fit="contain" sizes="100vw" />
          {arrows}
          <button type="button" autoFocus onClick={() => setLarge(false)} aria-label="إغلاق" className="absolute left-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-white/20 text-white">
            <X size={22} />
          </button>
        </div>
      )}
    </div>
  );
}
