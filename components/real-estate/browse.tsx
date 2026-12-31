"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowUpDown, Building2, ChevronLeft, ClipboardList, List, Map as MapIcon, Search, SlidersHorizontal, type LucideIcon } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useFavorites, useFeed, type Favorites } from "@/hooks/real-estate/use-real-estate";
import { fetchFeatured, fetchPage } from "@/lib/real-estate/client";
import { isPropertyVisible, PROPERTY_TYPES, PURPOSES, RENT_PERIODS, type Property } from "@/lib/real-estate/core";
import { changeQuery, listPath, mapPath, matches, parseQuery, SORTS, sortsOf, type PropertyQuery } from "@/lib/real-estate/query";
import { PROJECTS_PATH } from "@/lib/real-estate/projects";
import { REQUESTS_PATH } from "@/lib/real-estate/requests";
import { zoneText } from "@/lib/real-estate/zone";
import { FilterChips, filterCount, FiltersSheet } from "./filters";
import { PropertyCard } from "./property-card";
import { FeaturedOffices } from "./package-use";
import { BrowseMap } from "./property-map";
import { Chips, FeedGrid, Message, SectionHead, TYPE_ICONS } from "./ui";

const ALL = parseQuery({});
/** Offers to ask for what was not found, starting with the same choices. */
const Empty = ({ query }: { query: PropertyQuery }) => (
  <Message icon={Building2} text="لا توجد عقارات منشورة هنا حالياً"
    action={<Link href={`${REQUESTS_PATH}/new${listPath(query).replace(/^[^?]*/, "")}`} className="btn-action">اطلب عقاراً</Link>} />
);
const tool =
  "inline-flex h-11 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-bold text-brand-700 transition hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900 dark:text-brand-300";

function useQueryFeed(q: PropertyQuery) {
  const { user } = useAuth();
  return useFeed(listPath(q), user ? (cursor) => fetchPage(q, cursor) : null,
    (p) => isPropertyVisible(p.status, p.expiresAt, Date.now()) && matches(q, p));
}

/** Featured listings that fit the query. Nothing while loading or when there are none: the list does not depend on it. */
function Featured({ query, favorites }: { query: PropertyQuery; favorites: Favorites }) {
  const { user } = useAuth();
  const [items, setItems] = useState<Property[]>([]);
  useEffect(() => {
    let alive = true;
    if (user) fetchFeatured().then((v) => alive && setItems(v)).catch(() => {});
    return () => void (alive = false);
  }, [user]);
  const shown = items.filter((p) => matches(query, p)).slice(0, 10);
  if (!shown.length) return null;
  return (
    <section aria-label="عقارات مميزة">
      <h2 className="mb-3 text-lg font-black text-slate-950 dark:text-white">عقارات مميزة</h2>
      <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        {shown.map((p) => (
          <div key={p.id} className="flex w-72 shrink-0 snap-start [&>article]:w-full">
            <PropertyCard property={p} favorites={favorites} />
          </div>
        ))}
      </div>
    </section>
  );
}

function Entry({ href, icon: Icon, title, text }: { href: string; icon: LucideIcon; title: string; text: string }) {
  return (
    <Link href={href} className="card flex items-center gap-3 p-4 transition hover:border-brand-300">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300"><Icon size={23} /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-black text-slate-950 dark:text-white">{title}</span>
        <span className="block text-xs leading-5 text-slate-500 dark:text-slate-400">{text}</span>
      </span>
      <ChevronLeft size={18} className="text-slate-400" />
    </Link>
  );
}

export function RealEstateHome() {
  const router = useRouter();
  const favorites = useFavorites();
  const feed = useQueryFeed(ALL);
  const [searching, setSearching] = useState(false);
  return (
    <>
      <SectionHead title="العقارات" back={null} />
      <div className="space-y-8">
        <section className="rounded-[28px] bg-gradient-to-bl from-brand-600 via-brand-800 to-ink p-5 text-white sm:p-8">
          <h2 className="text-2xl font-black sm:text-3xl">ابحث عن عقارك</h2>
          <p className="mt-1 text-sm text-brand-100">شقق وفلل وأراضٍ ومحلات من أصحابها ومن المكاتب العقارية</p>
          <div className="mt-5 flex max-w-2xl gap-2">
            <button type="button" onClick={() => setSearching(true)}
              className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-2xl bg-white px-4 text-sm text-slate-500">
              <Search size={18} className="shrink-0" /> <span className="truncate">المدينة أو الحي أو السعر</span>
            </button>
            <Link href={mapPath(ALL)} className="inline-flex h-12 items-center gap-2 rounded-2xl bg-white/15 px-4 text-sm font-bold transition hover:bg-white/25">
              <MapIcon size={18} /> الخريطة
            </Link>
          </div>
          <div className="mt-3 grid max-w-2xl grid-cols-2 gap-2">
            {Object.entries(PURPOSES).map(([id, label], i) => (
              <Link key={id} href={listPath(changeQuery(ALL, { purpose: id }))}
                className={`rounded-2xl py-3 text-center text-sm font-black transition ${i === 0 ? "bg-action-600 hover:bg-action-700" : "bg-white/15 hover:bg-white/25"}`}>
                {label}
              </Link>
            ))}
          </div>
        </section>
        <section>
          <h2 className="mb-3 text-lg font-black text-slate-950 dark:text-white">أنواع العقارات</h2>
          <div className="grid grid-cols-3 gap-2.5 lg:grid-cols-9">
            {Object.entries(PROPERTY_TYPES).map(([id, label]) => {
              const Icon = TYPE_ICONS[id];
              return (
                <Link key={id} href={listPath(changeQuery(ALL, { type: id }))}
                  className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-white px-1 py-4 text-center text-xs font-bold text-slate-800 transition hover:border-brand-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                  <Icon size={26} className="text-brand-700 dark:text-brand-300" /> {label}
                </Link>
              );
            })}
          </div>
        </section>
        <section className="grid gap-3 sm:grid-cols-2">
          <Entry href={PROJECTS_PATH} icon={Building2} title="المشاريع السكنية" text="مشاريع جديدة من الشركات العقارية" />
          <Entry href={REQUESTS_PATH} icon={ClipboardList} title="اطلب عقاراً" text="اكتب ما تبحث عنه، وترد عليك المكاتب والشركات الموثقة" />
        </section>
        <Featured query={ALL} favorites={favorites} />
        <FeaturedOffices />
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-black text-slate-950 dark:text-white">أحدث العقارات</h2>
            <Link href={listPath(ALL)} className="text-sm font-bold text-brand-700 hover:underline dark:text-brand-300">عرض الكل</Link>
          </div>
          <FeedGrid feed={feed} favorites={favorites} empty={<Empty query={ALL} />} />
        </section>
      </div>
      <FiltersSheet open={searching} query={ALL} onClose={() => setSearching(false)} onApply={(q) => router.push(listPath(q))} />
    </>
  );
}

/** The query in the address, so a list can be shared and "back" returns to it. */
function useAddressQuery(path: (q: PropertyQuery) => string) {
  const router = useRouter();
  const params = useSearchParams().toString();
  const query = useMemo(() => parseQuery(Object.fromEntries(new URLSearchParams(params))), [params]);
  return { query, setQuery: (q: PropertyQuery) => router.replace(path(q), { scroll: false }) };
}

function Tools({ query, setQuery, map }: { query: PropertyQuery; setQuery: (q: PropertyQuery) => void; map?: boolean }) {
  const [open, setOpen] = useState(false);
  const count = filterCount(query);
  const pick = (key: string) => (v: string | null) => setQuery(changeQuery(query, { [key]: v }));
  return (
    <div className="mb-5 space-y-3">
      <Chips all options={PURPOSES} value={query.purpose} onChange={pick("purpose")} />
      <Chips all options={PROPERTY_TYPES} icons={TYPE_ICONS} value={query.type} onChange={pick("type")} />
      {query.purpose === "rent" && <Chips all options={RENT_PERIODS} value={query.period} onChange={pick("period")} />}
      <FilterChips query={query} onChange={setQuery} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setOpen(true)} className={tool}>
          <SlidersHorizontal size={16} /> الفلاتر{count > 0 && ` (${count})`}
        </button>
        {!map && (
          <label className={tool}>
            <ArrowUpDown size={16} aria-hidden="true" />
            <select aria-label="الترتيب" value={query.sort} onChange={(e) => pick("sort")(e.target.value)} className="bg-transparent outline-none dark:bg-slate-900">
              {sortsOf(query).map((s) => <option key={s} value={s}>{SORTS[s]}</option>)}
            </select>
          </label>
        )}
        <Link replace href={map ? listPath(query) : mapPath(query)} className={tool}>
          {map ? <><List size={16} /> القائمة</> : <><MapIcon size={16} /> الخريطة</>}
        </Link>
      </div>
      <FiltersSheet open={open} query={query} onClose={() => setOpen(false)} onApply={(q) => (setOpen(false), setQuery(q))} />
    </div>
  );
}

export function PropertyList() {
  const { query, setQuery } = useAddressQuery(listPath);
  const favorites = useFavorites();
  const feed = useQueryFeed(query);
  return (
    <>
      <SectionHead title="قائمة العقارات" />
      <Tools query={query} setQuery={setQuery} />
      <div className="space-y-8">
        <Featured query={query} favorites={favorites} />
        <FeedGrid feed={feed} favorites={favorites} empty={<Empty query={query} />} />
      </div>
    </>
  );
}

export function PropertyMapView() {
  const { query, setQuery } = useAddressQuery(mapPath);
  return (
    <>
      <SectionHead title="خريطة العقارات" />
      <Tools query={query} setQuery={setQuery} map />
      <BrowseMap query={query} onZone={(z) => setQuery(changeQuery(query, { zone: z && zoneText(z) }))} />
    </>
  );
}
