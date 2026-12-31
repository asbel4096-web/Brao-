"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { BadgeCheck, Camera, Crown, FileCheck2, Gavel, Heart, MapPin, Pin, ShieldCheck, Smartphone, Star, Store as StoreIcon, UserRound, Zap, type LucideIcon } from "lucide-react";
import { SmartImage } from "@/components/listing-images/smart-image";
import { useNow, useUntil, type Favorites } from "@/hooks/electronics/use-electronics";
import { hasStoreWarranty, isFlash, percentOff, specRows, type Category, type Listing } from "@/lib/electronics/core";
import { leftText } from "@/lib/electronics/deals";
import { CONDITION_LABELS, listingPath, makerLine, sellerLine } from "@/lib/electronics/text";
import { cn, formatPrice } from "@/lib/utils";

export const placeOf = (l: Listing) => [l.city, l.district].filter(Boolean).join("، ");

/** The strongest paid place a listing has now. */
export function PromoBadge({ listing: l }: { listing: Listing }) {
  const now = Date.now();
  const on = (until: number | null) => until !== null && until > now;
  const badge: [string, string, LucideIcon] | null =
    on(l.vipUntil) ? ["VIP", "bg-amber-700", Crown]
      : on(l.urgentUntil) ? ["عاجل", "bg-red-600", Zap]
      : on(l.featuredUntil) ? ["مميز", "bg-action-600", Star]
      : on(l.pinnedUntil) ? ["مثبّت", "bg-brand-600", Pin]
      : null;
  if (!badge) return null;
  const [label, color, Icon] = badge;
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-black text-white", color)}><Icon size={11} fill="currentColor" /> {label}</span>;
}

/** Time left. Empty until the page runs in the browser, so that it never differs from what the server wrote. */
export function Countdown({ until, className }: { until: number | null; className?: string }) {
  const now = useNow();
  if (now === null || until === null) return null;
  return <bdi className={cn("tabular-nums", className)}>{until > now ? leftText(until - now) : "انتهى"}</bdi>;
}

/** What a listing costs now. In an auction that is on its page. */
export function PriceLine({ listing: l, large = false }: { listing: Listing; large?: boolean }) {
  useUntil(l.flashUntil);
  const size = large ? "text-2xl sm:text-3xl" : "text-base sm:text-lg";
  const small = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-black";
  if (l.auctionId) {
    return (
      <span className="flex flex-wrap items-center gap-x-2">
        <span className={cn("inline-flex items-center gap-1.5 font-black text-action-700 dark:text-action-300", size)}><Gavel size={large ? 24 : 16} aria-hidden="true" /> مزاد</span>
        <Countdown until={l.auctionEndsAt} className="text-xs font-bold text-slate-500 dark:text-slate-400" />
      </span>
    );
  }
  const price = cn("font-black text-brand-700 dark:text-brand-300", size);
  if (!isFlash(l, Date.now())) return <span className={price}>{formatPrice(l.price)}</span>;
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className={cn(price, "text-rose-600 dark:text-rose-400")}>{formatPrice(l.flashPrice)}</span>
      <s className={cn("text-slate-500 dark:text-slate-400", large ? "text-base" : "text-xs")}>{formatPrice(l.price)}</s>
      <span className={cn(small, "bg-rose-600 text-white")}><Zap size={11} fill="currentColor" aria-hidden="true" /> خصم {percentOff(l.price, l.flashPrice as number)}%</span>
      <Countdown until={l.flashUntil} className="text-xs font-bold text-slate-500 dark:text-slate-400" />
    </span>
  );
}

export const Mark = ({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) => (
  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">
    <Icon size={12} aria-hidden="true" /> {children}
  </span>
);
export const trustMarks = (l: Listing) => (
  <>
    {hasStoreWarranty(l) && <Mark icon={ShieldCheck}>ضمان المتجر</Mark>}
    {l.invoiceVerified && <Mark icon={FileCheck2}>فاتورة موثّقة</Mark>}
  </>
);

export function FavoriteButton({ id, favorites, className }: { id: string; favorites: Favorites; className?: string }) {
  const on = favorites.has(id);
  return (
    <button type="button" onClick={() => favorites.toggle(id)} aria-pressed={on} aria-label={on ? "إزالة من المفضلة" : "إضافة إلى المفضلة"}
      className={cn("grid h-10 w-10 place-items-center rounded-full bg-white/95 text-slate-700 shadow transition active:scale-90", on && "text-rose-600", className)}>
      <Heart size={19} fill={on ? "currentColor" : "none"} />
    </button>
  );
}

export function ProductCard({ listing: l, category, favorites, footer, priority }: {
  listing: Listing;
  category?: Category;
  favorites?: Favorites;
  footer?: ReactNode;
  priority?: boolean;
}) {
  const maker = makerLine(l);
  const Seller = l.sellerType === "store" ? StoreIcon : UserRound;
  const facts = category ? specRows(category, l.specs, "ar").filter((r) => r.onCard).map((r) => r.value) : [];
  return (
    <article className="card relative flex h-full flex-col overflow-hidden transition hover:border-brand-300 dark:hover:border-brand-700">
      <Link href={listingPath(l.id)} className="flex flex-1 flex-col focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500">
        <div className="relative aspect-[1.1] overflow-hidden bg-slate-100 dark:bg-slate-800">
          {l.images[0]
            ? <SmartImage src={l.images[0]} alt={l.title} boxRatio={1.1} priority={priority} sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 300px" />
            : <Smartphone className="absolute inset-0 m-auto text-slate-300" size={44} aria-hidden="true" />}
          <div className="absolute right-2.5 top-2.5"><PromoBadge listing={l} /></div>
          {l.images.length > 1 && (
            <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-bold text-white">
              <Camera size={12} aria-label="عدد الصور" /> {l.images.length}
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-1.5 p-3 sm:p-4">
          <p className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <PriceLine listing={l} />
            {CONDITION_LABELS[l.condition] && <span className="badge px-2 py-0.5 text-[11px]">{CONDITION_LABELS[l.condition]}</span>}
          </p>
          {maker && <p dir="auto" className="line-clamp-1 text-start text-xs font-bold text-slate-500 dark:text-slate-400">{maker}</p>}
          <h3 className="line-clamp-2 break-words text-sm font-bold leading-6 text-slate-900 dark:text-white">{l.title}</h3>
          {facts.length > 0 && <p className="line-clamp-1 text-xs text-slate-600 dark:text-slate-300">{facts.join(" • ")}</p>}
          <p className="mt-auto flex items-center gap-1 pt-1 text-xs text-slate-500 dark:text-slate-400">
            <MapPin size={13} className="shrink-0" aria-hidden="true" /> <span className="truncate">{placeOf(l)}</span>
          </p>
          <p className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
            <Seller size={13} className="shrink-0" aria-hidden="true" /> <span className="truncate">{sellerLine(l)}</span>
            {l.sellerType === "store" && l.storeVerified && <BadgeCheck size={14} className="shrink-0 text-brand-600 dark:text-brand-300" aria-label="متجر موثّق" />}
          </p>
          <div className="flex flex-wrap gap-1 empty:hidden">{trustMarks(l)}</div>
        </div>
      </Link>
      {favorites && <FavoriteButton id={l.id} favorites={favorites} className="absolute left-2.5 top-2.5" />}
      {footer}
    </article>
  );
}
export const PRODUCT_GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4";
