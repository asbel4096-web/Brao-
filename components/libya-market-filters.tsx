"use client";

/**
 * F04 — «فلاتر السوق الليبي»: quick multi-city chips (the ten main cities + «باقي المدن الليبية»)
 * and «حالة السيارة» chips. Several can be picked; the rules are in lib/libya-filters.ts.
 */
import { MapPin, ClipboardCheck } from "lucide-react";
import { FEATURED_CITIES, OTHER_CITIES_TOKEN, LISTING_TRAITS, cityLabel } from "@/lib/libya-filters";

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

function Chip({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${
        on
          ? "border-brand-600 bg-brand-600 text-white"
          : "border-slate-200 bg-white text-slate-700 hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
      }`}
    >
      {label}
    </button>
  );
}

export function LibyaMarketFilters({
  cities,
  traits,
  onCities,
  onTraits,
}: {
  cities: string[];
  traits: string[];
  onCities: (v: string[]) => void;
  onTraits: (v: string[]) => void;
}) {
  return (
    <div className="space-y-4">
      <div>
        <p className="mb-2 flex items-center gap-1.5 text-xs font-black text-slate-700 dark:text-slate-200">
          <MapPin size={14} /> مدن (يمكن اختيار أكثر من مدينة)
        </p>
        <div className="flex flex-wrap gap-1.5">
          {[...FEATURED_CITIES, OTHER_CITIES_TOKEN].map((c) => (
            <Chip key={c} on={cities.includes(c)} label={cityLabel(c)} onClick={() => onCities(toggle(cities, c))} />
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 flex items-center gap-1.5 text-xs font-black text-slate-700 dark:text-slate-200">
          <ClipboardCheck size={14} /> حالة السيارة
        </p>
        <div className="flex flex-wrap gap-1.5">
          {LISTING_TRAITS.map((t) => (
            <Chip key={t.id} on={traits.includes(t.id)} label={t.label} onClick={() => onTraits(toggle(traits, t.id))} />
          ))}
        </div>
        <p className="mt-1.5 text-[11px] text-slate-400">الفحص ونقل الملكية والصيانة كما يذكرها البائع.</p>
      </div>
    </div>
  );
}
