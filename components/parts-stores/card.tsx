import Link from "next/link";
import { Check, MapPin } from "lucide-react";
import { FavoriteButton } from "@/components/electronics/card";
import { SmartImage } from "@/components/listing-images/smart-image";
import { Avatar } from "@/components/electronics/ui";
import type { Favorites } from "@/hooks/electronics/use-electronics";
import { AVAILABILITY, CONDITIONS, countLabel, fitLabel, itemPath, priceLabel, shopPath, type PartsItem, type PartsShop } from "@/lib/parts-stores/core";
import { brandName, type Fit } from "@/lib/parts-stores/fit";
import { cn } from "@/lib/utils";
import { ShopName, categoryIcon, stockColor } from "./ui";

export const ITEMS_GRID = "grid gap-3 sm:grid-cols-2 xl:grid-cols-3";
const FIT_COLOR: Record<Fit, string> = {
  confirmed: "text-emerald-700 dark:text-emerald-300", partial: "text-brand-700 dark:text-brand-300",
  unknown: "text-slate-600 dark:text-slate-300", mismatch: "text-rose-700 dark:text-rose-300",
};
/** What the seller said about the buyer's car; nothing without a car. */
export function FitText({ item: i, fit, className }: { item: PartsItem; fit: Fit | null; className?: string }) {
  const label = fitLabel(i, fit);
  if (!label) return null;
  return (
    <span className={cn("inline-flex items-center gap-1 font-bold", FIT_COLOR[i.universal ? "unknown" : fit ?? "unknown"], className)}>
      {fit === "confirmed" && !i.universal && <Check size={15} aria-hidden="true" />} {label}
    </span>
  );
}

/** The first photo of a part, or the icon of its category. */
export function PartPhoto({ item: i, className }: { item: Pick<PartsItem, "images" | "categoryId">; className?: string }) {
  const Icon = categoryIcon(i.categoryId);
  return (
    <span className={cn("relative block h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-slate-100 dark:bg-slate-800", className)}>
      {i.images[0] ? <SmartImage src={i.images[0]} alt="" boxRatio={1} sizes="96px" />
        : <Icon size={34} strokeWidth={1.5} aria-hidden="true" className="absolute inset-0 m-auto text-slate-400 dark:text-slate-500" />}
    </span>
  );
}

/** A part in a list. `withShop`: where parts of many shops are together. */
export function PartCard({ item: i, fit = null, withShop = false, favorites }: { item: PartsItem; fit?: Fit | null; withShop?: boolean; favorites?: Favorites }) {
  return (
    <article className="card relative flex h-full transition hover:border-brand-300 dark:hover:border-brand-700">
      <Link href={itemPath(i.id)} className="flex min-w-0 flex-1 gap-3 rounded-3xl p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500">
        <PartPhoto item={i} />
        <span className={cn("flex min-w-0 flex-1 flex-col gap-1", favorites && "pl-11")}>
          <bdi className="line-clamp-2 break-words text-sm font-black leading-6 text-slate-950 dark:text-white">{i.name}</bdi>
          <span className={cn("font-black", i.price === null ? "text-sm text-slate-600 dark:text-slate-300" : "text-brand-700 dark:text-brand-300")}>{priceLabel(i)}</span>
          <FitText item={i} fit={fit} className="text-xs" />
          <span className="flex flex-wrap gap-x-3 text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>{CONDITIONS[i.condition]}</span>
            <span className={stockColor(i)}>{AVAILABILITY[i.availability]}</span>
          </span>
          {withShop && i.storeName && <span className="truncate text-xs text-slate-500 dark:text-slate-400"><bdi>{i.storeName}</bdi>{i.city && ` · ${i.city}`}</span>}
        </span>
      </Link>
      {favorites && <FavoriteButton id={i.id} favorites={favorites} className="absolute left-2 top-2" />}
    </article>
  );
}

/** A shop in a list. */
export function ShopTile({ shop: s }: { shop: PartsShop }) {
  const count = countLabel(s.itemsCount);
  return (
    <Link href={shopPath(s.uid)} className="card flex items-center gap-3 p-4 transition hover:border-brand-300">
      <Avatar name={s.name} src={s.logo ?? ""} />
      <span className="min-w-0 flex-1">
        <ShopName shop={s} className="font-black text-slate-900 dark:text-white" />
        <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-slate-600 dark:text-slate-300">
          {s.city && <span className="inline-flex items-center gap-1"><MapPin size={13} aria-hidden="true" /> {s.city}</span>}
          {count && <span>{count}</span>}
        </span>
        {s.brands.length > 0 && <span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-slate-400">{s.brands.slice(0, 4).map(brandName).join(" · ")}</span>}
      </span>
    </Link>
  );
}
