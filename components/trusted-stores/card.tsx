import Link from "next/link";
import { BadgeCheck, Building2, Car, MapPin, Smartphone, Star, Wrench } from "lucide-react";
import { SmartImage } from "@/components/listing-images/smart-image";
import { ACTIVITIES, countLabel, storePath, type Activity, type TrustedStore } from "@/lib/trusted-stores/core";
import { cn } from "@/lib/utils";

export const ACTIVITY_ICONS: Record<Activity, typeof Car> = { cars: Car, real_estate: Building2, electronics: Smartphone, parts: Wrench };

/** A trusted store; the whole card opens the page of its own activity. */
export function TrustedStoreCard({ store: s, className }: { store: TrustedStore; className?: string }) {
  const Icon = ACTIVITY_ICONS[s.activity];
  const count = countLabel(s);
  return (
    <Link href={storePath(s)}
      className={cn("group flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600 motion-reduce:transform-none dark:border-slate-700 dark:bg-slate-900", className)}>
      <span className="relative block aspect-[2/1] w-full shrink-0 overflow-hidden bg-gradient-to-bl from-brand-800 to-ink">
        {s.cover ? <SmartImage src={s.cover} alt="" boxRatio={2} sizes="(max-width: 640px) 90vw, 320px" />
          : <Icon size={42} strokeWidth={1.5} aria-hidden="true" className="absolute inset-0 m-auto text-white/30" />}
        {s.featured && <span className="absolute left-3 top-3 rounded-lg bg-brand-600 px-2.5 py-1 text-xs font-bold text-white">مميّز</span>}
      </span>
      <span className="relative -mt-7 mr-4 grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full border-[3px] border-white bg-brand-700 text-xl font-black text-white dark:border-slate-900">
        {s.logo ? <SmartImage src={s.logo} alt="" boxRatio={1} sizes="56px" /> : [...s.name][0]}
      </span>
      <span className="flex min-w-0 flex-1 flex-col p-4 pt-2">
        <span className="flex items-center gap-1.5">
          <bdi className="truncate font-black text-slate-950 dark:text-white">{s.name}</bdi>
          <BadgeCheck size={18} role="img" aria-label="متجر موثّق" className="shrink-0 fill-brand-600 text-white dark:fill-brand-500" />
        </span>
        <span className="mt-0.5 text-xs font-bold text-brand-700 dark:text-brand-300">{ACTIVITIES[s.activity].label}</span>
        <span className="mt-2 flex min-h-5 items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          {s.city && <span className="inline-flex min-w-0 items-center gap-1"><MapPin size={13} aria-hidden="true" className="shrink-0" /><span className="truncate">{s.city}</span></span>}
          {s.city && count && <span aria-hidden="true">·</span>}
          {count && <span className="shrink-0">{count}</span>}
          {s.rating !== null && (
            <span className="mr-auto inline-flex shrink-0 items-center gap-1 font-bold text-slate-900 dark:text-white" aria-label={`التقييم ${s.rating.toFixed(1)} من 5`}>
              <Star size={13} aria-hidden="true" className="fill-amber-400 text-amber-400" />{s.rating.toFixed(1)}
            </span>
          )}
        </span>
        <span className="mt-4 rounded-xl bg-brand-600 py-2.5 text-center text-sm font-bold text-white transition group-hover:bg-brand-700">زيارة المتجر</span>
      </span>
    </Link>
  );
}
