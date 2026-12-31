"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Bath, BedDouble, Building2, Camera, Heart, MapPin, Scaling, Star } from "lucide-react";
import { SmartImage } from "@/components/listing-images/smart-image";
import type { Favorites } from "@/hooks/real-estate/use-real-estate";
import { isFeatured, propertyPath, type Property } from "@/lib/real-estate/core";
import { cn, formatNumber, formatPrice } from "@/lib/utils";

export const placeOf = (p: Property) => [p.city, p.district].filter(Boolean).join("، ");

export function FavoriteButton({ id, favorites, className }: { id: string; favorites: Favorites; className?: string }) {
  const on = favorites.has(id);
  return (
    <button
      type="button"
      onClick={() => favorites.toggle(id)}
      aria-pressed={on}
      aria-label={on ? "إزالة من المفضلة" : "إضافة إلى المفضلة"}
      className={cn("grid h-10 w-10 place-items-center rounded-full bg-white/95 text-slate-700 shadow transition active:scale-90", on && "text-rose-600", className)}
    >
      <Heart size={19} fill={on ? "currentColor" : "none"} />
    </button>
  );
}

/** «2,500 د.ل/م²»; null without an area. */
export const perMeterText = (p: Property) => (p.pricePerMeter === null ? null : `${formatPrice(p.pricePerMeter)}/م²`);

export function PropertyCard({ property: p, favorites, footer, priority }: {
  property: Property;
  favorites?: Favorites;
  footer?: ReactNode;
  priority?: boolean;
}) {
  const perMeter = perMeterText(p);
  return (
    <article className="card relative flex flex-col overflow-hidden transition hover:border-brand-300 dark:hover:border-brand-700">
      <Link href={propertyPath(p.id)} className="flex flex-1 flex-col focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500">
        <div className="relative aspect-[16/10] overflow-hidden bg-slate-100 dark:bg-slate-800">
          {p.images[0] ? (
            <SmartImage src={p.images[0]} alt={p.title} boxRatio={1.6} priority={priority}
              sizes="(max-width: 480px) 100vw, (max-width: 1024px) 50vw, 400px" />
          ) : (
            <Building2 className="absolute inset-0 m-auto text-slate-300" size={44} aria-hidden="true" />
          )}
          <div className="absolute right-3 top-3 flex gap-1.5 text-[11px] font-black text-white">
            <span className="rounded-full bg-brand-700 px-2.5 py-1">{p.purposeLabel}</span>
            {isFeatured(p, Date.now()) && (
              <span className="inline-flex items-center gap-1 rounded-full bg-action-600 px-2.5 py-1">
                <Star size={11} fill="currentColor" /> مميز
              </span>
            )}
          </div>
          {p.images.length > 1 && (
            <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-bold text-white">
              <Camera size={12} /> {p.images.length}
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-1.5 p-4">
          <p className="text-lg font-black text-brand-700 dark:text-brand-300">
            {formatPrice(p.price)}
            {p.periodLabel && <span className="mr-1.5 text-xs font-bold text-slate-500 dark:text-slate-400">{p.periodLabel}</span>}
            {perMeter && <span className="mr-2 text-xs font-bold text-slate-500 dark:text-slate-400">{perMeter}</span>}
          </p>
          <h3 className="line-clamp-2 text-sm font-bold leading-6 text-slate-900 dark:text-white">{p.title}</h3>
          <p className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
            <MapPin size={13} className="shrink-0" /> <span className="truncate">{placeOf(p)}</span>
          </p>
          <div className="mt-auto flex flex-wrap gap-x-3 gap-y-1 pt-2 text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>{p.typeLabel}</span>
            {p.area > 0 && <span className="inline-flex items-center gap-1"><Scaling size={13} /> {formatNumber(p.area)} م²</span>}
            {p.rooms !== null && <span className="inline-flex items-center gap-1" aria-label={`عدد الغرف ${p.rooms}`}><BedDouble size={14} /> {p.rooms}</span>}
            {p.bathrooms !== null && <span className="inline-flex items-center gap-1" aria-label={`عدد الحمامات ${p.bathrooms}`}><Bath size={13} /> {p.bathrooms}</span>}
          </div>
        </div>
      </Link>
      {favorites && <FavoriteButton id={p.id} favorites={favorites} className="absolute left-3 top-3" />}
      {footer}
    </article>
  );
}
