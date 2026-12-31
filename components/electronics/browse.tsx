"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowUpDown, ChevronLeft, Clock, Package, Search, SlidersHorizontal, Smartphone, Star, Store as StoreIcon, X } from "lucide-react";
import { useBlocked, useCatalog, useFavorites, useFeed, useRead, useStore, type Catalog } from "@/hooks/electronics/use-electronics";
import { fetchPage, fetchPlace, type Place } from "@/lib/electronics/client";
import { isListingVisible, queryToken, type Category } from "@/lib/electronics/core";
import { change, cleared, matches, nameStarts, parseQuery, pathOf, toParams, type Item, type Query } from "@/lib/electronics/query";
import { CONDITION_LABELS, SORT_LABELS, storePath } from "@/lib/electronics/text";
import { cn } from "@/lib/utils";
import { PRODUCT_GRID, ProductCard } from "./card";
import { FilterChips, FiltersSheet, filterCount } from "./filters";
import { Block, Chips, FeedGrid, LOAD_FAILED, LinkTile, Loading, Message, Retry, SectionHead, categoryIcon, tool } from "./ui";

const ALL = parseQuery({});
const idOf = (l: Item) => l.id;

function useQueryFeed(q: Query) {
  const blocked = useBlocked();
  const feed = useFeed(pathOf(q), (cursor) => fetchPage(q, cursor), idOf,
    (l) => isListingVisible(l.status, l.expiresAt, Date.now()) && matches(q, l, Date.now()), true);
  return { ...feed, items: feed.items.filter((l) => !blocked(l.ownerId)) };
}
const categoryOf = (catalog: Catalog, l: Item) => catalog.categories.find((c) => c.id === l.categoryId);

/** Paid places. Nothing while loading or when there are none: the page does not depend on it. */
function PlaceRow({ place, title, more, catalog }: { place: Place; title: string; more?: string; catalog: Catalog }) {
  const favorites = useFavorites();
  const blocked = useBlocked();
  const items = useRead(JSON.stringify(place), () => fetchPlace(place)).value?.filter((l) => !blocked(l.ownerId)).slice(0, 10) ?? [];
  if (!items.length) return null;
  return (
    <Block title={title} more={more}>
      <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        {items.map((l) => (
          <div key={l.id} className="w-48 shrink-0 snap-start sm:w-60"><ProductCard listing={l} category={categoryOf(catalog, l)} favorites={favorites} /></div>
        ))}
      </div>
    </Block>
  );
}

const CategoryTile = ({ category: c }: { category: Category }) => {
  const Icon = categoryIcon(c.icon);
  return (
    <Link href={pathOf(change(ALL, { category: c.id }))}
      className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-white px-1 py-4 text-center text-xs font-bold text-slate-800 transition hover:border-brand-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
      <Icon size={26} className="text-brand-700 dark:text-brand-300" aria-hidden="true" /> {c.nameAr}
    </Link>
  );
};

export function ElectronicsHome() {
  const catalog = useCatalog();
  const favorites = useFavorites();
  const feed = useQueryFeed(ALL);
  const categories = catalog.categories.filter((c) => c.active);
  return (
    <>
      <SectionHead title="الإلكترونيات" back={null} />
      <div className="space-y-8">
        <section className="rounded-[28px] bg-gradient-to-bl from-brand-600 via-brand-800 to-ink p-5 text-white sm:p-8">
          <h2 className="text-2xl font-black sm:text-3xl">سوق الإلكترونيات</h2>
          <p className="mt-1 text-sm text-brand-100">هواتف وحواسيب وأجهزة منزلية وطاقة شمسية من الأفراد والمتاجر</p>
          <Link href="/electronics/search" className="mt-5 flex h-12 max-w-2xl items-center gap-2 rounded-2xl bg-white px-4 text-sm text-slate-500">
            <Search size={18} className="shrink-0" /> <span className="truncate">ابحث عن منتج أو شركة أو موديل</span>
          </Link>
          <div className="mt-3 grid max-w-2xl grid-cols-2 gap-2 text-center text-sm font-black">
            <Link href={pathOf(change(ALL, { condition: "new" }))} className="rounded-2xl bg-action-600 py-3 transition hover:bg-action-700">أجهزة جديدة</Link>
            <Link href={pathOf(change(ALL, { condition: "used" }))} className="rounded-2xl bg-white/15 py-3 transition hover:bg-white/25">أجهزة مستعملة</Link>
          </div>
        </section>
        {categories.length > 0 && (
          <Block title="التصنيفات" more="/electronics/categories">
            <div className="grid grid-cols-3 gap-2.5 md:grid-cols-6">{categories.slice(0, 6).map((c) => <CategoryTile key={c.id} category={c} />)}</div>
          </Block>
        )}
        <LinkTile href="/electronics/stores" icon={StoreIcon} title="متاجر الإلكترونيات" note="تصفّح المتاجر وتابع ما يعجبك منها" />
        <PlaceRow place={{ main: "featured" }} title="إعلانات مميزة" more="/electronics/featured" catalog={catalog} />
        <PlaceRow place={{ main: "flash" }} title="عروض الفلاش" catalog={catalog} />
        <PlaceRow place={{ main: "auction" }} title="مزادات تنتهي قريباً" catalog={catalog} />
        <PlaceRow place={{ main: "urgent" }} title="إعلانات عاجلة" catalog={catalog} />
        <Block title="أحدث المنتجات" more={pathOf(ALL)}>
          <FeedGrid feed={feed} idOf={idOf} className={PRODUCT_GRID}
            card={(l, i) => <ProductCard listing={l} category={categoryOf(catalog, l)} favorites={favorites} priority={i < 2} />}
            empty={<Message icon={Smartphone} text="لا توجد منتجات منشورة هنا حالياً" />} />
        </Block>
      </div>
    </>
  );
}

export function ElectronicsCategories() {
  const { categories, loading, failed, retry } = useCatalog();
  const shown = categories.filter((c) => c.active);
  return (
    <>
      <SectionHead title="تصنيفات الإلكترونيات" />
      {loading ? <Loading />
        : failed ? <Message icon={Package} text={LOAD_FAILED} action={<Retry onClick={retry} />} />
        : !shown.length ? <Message icon={Package} text="لا توجد تصنيفات حالياً" /> : (
          <div className="grid gap-4 md:grid-cols-2">
            {shown.map((c) => {
              const Icon = categoryIcon(c.icon);
              const q = change(ALL, { category: c.id });
              return (
                <section key={c.id} className="card p-4">
                  <Link href={pathOf(q)} className="flex items-center gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200"><Icon size={22} /></span>
                    <h2 className="flex-1 font-black text-slate-950 dark:text-white">{c.nameAr}</h2>
                    <ChevronLeft size={18} className="text-slate-400" />
                  </Link>
                  <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
                    {c.subcategories.filter((s) => s.active).map((s) => (
                      <Link key={s.id} href={pathOf(change(q, { subcategory: s.id }))} className="inline-flex min-h-10 items-center rounded-full border border-slate-200 px-3.5 text-xs font-bold text-slate-700 transition hover:border-brand-400 dark:border-slate-700 dark:text-slate-200">{s.nameAr}</Link>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
    </>
  );
}

export function FeaturedProducts() {
  const catalog = useCatalog();
  const favorites = useFavorites();
  const { value: items, loading, failed, retry } = useRead("featured", () => fetchPlace({ main: "featured" }));
  return (
    <>
      <SectionHead title="الإعلانات المميزة" />
      {loading ? <Loading />
        : failed ? <Message icon={Star} text={LOAD_FAILED} action={<Retry onClick={retry} />} />
        : !items?.length ? <Message icon={Star} text="لا توجد إعلانات مميزة حالياً" action={<Link href={pathOf(ALL)} className="btn-primary">كل المنتجات</Link>} />
        : <div className={PRODUCT_GRID}>{items.map((l) => <ProductCard key={l.id} listing={l} category={categoryOf(catalog, l)} favorites={favorites} />)}</div>}
    </>
  );
}

/** The query in the address, so a list can be shared and "back" returns to it. */
function useAddressQuery() {
  const params = useSearchParams().toString();
  return useMemo(() => parseQuery(Object.fromEntries(new URLSearchParams(params))), [params]);
}

function StoreLine({ uid }: { uid: string }) {
  const { value: s } = useStore(uid);
  return <div className="mb-4 max-w-md"><LinkTile href={s ? storePath(s) : `/electronics/store/${encodeURIComponent(uid)}`} icon={StoreIcon} title={s?.name || "صفحة المتجر"} /></div>;
}

export function ProductList() {
  const router = useRouter();
  const query = useAddressQuery();
  const catalog = useCatalog();
  const favorites = useFavorites();
  const feed = useQueryFeed(query);
  const [open, setOpen] = useState(false);
  const setQuery = (q: Query) => router.replace(pathOf(q), { scroll: false });
  const pick = (key: string) => (v: string | null) => setQuery(change(query, { [key]: v }));

  const category = catalog.categories.find((c) => c.id === query.category);
  const subs = category?.subcategories.filter((s) => s.active || s.id === query.subcategory) ?? [];
  const cats = catalog.categories.filter((c) => c.active || c.id === query.category);
  const names = (all: { id: string; nameAr: string }[]) => Object.fromEntries(all.map((x) => [x.id, x.nameAr]));
  const count = filterCount(query);
  const empty = query.text ? "لا نتائج لهذا البحث. جرّب كلمة كاملة أخرى أو كلمات أقل."
    : count ? "لا توجد منتجات تطابق الفلاتر المختارة" : "لا توجد منتجات منشورة هنا حالياً";
  return (
    <>
      <SectionHead title={query.store ? "منتجات المتجر" : category?.nameAr ?? "كل المنتجات"} />
      {query.store && <StoreLine uid={query.store} />}
      <div className="mb-5 space-y-3">
        <Link href={pathOf(query, "search")} className="flex h-12 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
          <Search size={18} className="shrink-0" /> <span className="truncate">{query.text ?? "ابحث عن منتج أو شركة أو موديل"}</span>
        </Link>
        {cats.length > 0 && <Chips all options={names(cats)} icons={Object.fromEntries(cats.map((c) => [c.id, categoryIcon(c.icon)]))} value={query.category ?? null} onChange={pick("category")} />}
        {subs.length > 0 && <Chips all options={names(subs)} value={query.subcategory ?? null} onChange={pick("subcategory")} />}
        <Chips all options={CONDITION_LABELS} value={query.condition ?? null} onChange={pick("condition")} />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setOpen(true)} className={tool}><SlidersHorizontal size={16} /> الفلاتر{count > 0 && ` (${count})`}</button>
          <label className={tool}>
            <ArrowUpDown size={16} aria-hidden="true" />
            <select aria-label="الترتيب" value={query.sort} onChange={(e) => pick("sort")(e.target.value)} className="bg-transparent outline-none dark:bg-slate-900">
              {Object.entries(SORT_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
        </div>
        <FilterChips query={query} catalog={catalog} onChange={setQuery} />
      </div>
      <div className="space-y-8">
        {query.category && !query.store && <PlaceRow key={query.category} place={{ main: "pinned", category: query.category }} title="إعلانات مثبّتة" catalog={catalog} />}
        <FeedGrid feed={feed} idOf={idOf} className={PRODUCT_GRID}
          card={(l, i) => <ProductCard listing={l} category={categoryOf(catalog, l)} favorites={favorites} priority={i < 2} />}
          empty={<Message icon={Smartphone} text={empty} action={count > 0 && <button type="button" className="btn-secondary" onClick={() => setQuery(cleared(query))}>مسح البحث والفلاتر</button>} />} />
      </div>
      <FiltersSheet open={open} query={query} catalog={catalog} onClose={() => setOpen(false)} onApply={(q) => (setOpen(false), setQuery(q))} />
    </>
  );
}

const RECENT = "electronics:searches";
const RECENT_MAX = 8;
function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}
function saveRecent(words: string[]) {
  try {
    localStorage.setItem(RECENT, JSON.stringify(words));
  } catch { /* Private browsing: searching works without it. */ }
}

export function ProductSearch() {
  const router = useRouter();
  const query = useAddressQuery();
  const catalog = useCatalog();
  const [text, setText] = useState(query.text ?? "");
  const [recent, setRecent] = useState<string[]>([]);
  const [short, setShort] = useState(false);
  useEffect(() => setRecent(readRecent()), []);

  const search = (typed: string) => {
    const q = change(query, { q: typed });
    if (!q.text) return setShort(true);
    saveRecent([q.text, ...recent.filter((w) => w !== q.text)].slice(0, RECENT_MAX));
    router.push(pathOf(q));
  };
  const suggestions = useMemo(() => {
    if (!text.trim()) return [];
    // A category or brand starts a new list, without the words typed to find it.
    const fresh = parseQuery(query.store ? { store: query.store } : {});
    const fits = (x: { nameAr: string; nameEn: string }) => nameStarts({ ar: x.nameAr, en: x.nameEn }, text);
    const cats = catalog.categories.filter((c) => c.active);
    return [
      ...cats.filter(fits).map((c) => ({ label: c.nameAr, note: "تصنيف", q: change(fresh, { category: c.id }) })),
      ...cats.flatMap((c) => c.subcategories.filter((s) => s.active && fits(s)).map((s) =>
        ({ label: s.nameAr, note: c.nameAr, q: change(fresh, { category: c.id, subcategory: s.id }) }))),
      ...catalog.brands.filter((b) => b.active && b.id !== "other" && fits(b)).map((b) => ({ label: b.nameAr, note: "شركة", q: change(fresh, { brand: b.id }) })),
    ].slice(0, 10);
  }, [text, catalog, query.store]);
  const row = "flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 text-right text-sm font-bold text-slate-800 transition hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800";
  return (
    <>
      <SectionHead title="البحث في الإلكترونيات" />
      <div className="mx-auto max-w-2xl space-y-4">
        <form role="search" className="flex gap-2" onSubmit={(e) => (e.preventDefault(), search(text))}>
          <div className="relative min-w-0 flex-1">
            <Search size={18} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input autoFocus type="search" enterKeyHint="search" dir="auto" className="input h-12 pr-11 [&::-webkit-search-cancel-button]:hidden" maxLength={60} value={text}
              aria-label="ابحث عن منتج أو شركة أو موديل" placeholder="ابحث عن منتج أو شركة أو موديل" aria-invalid={short}
              onChange={(e) => (setText(e.target.value), setShort(false))} />
            {text && <button type="button" aria-label="مسح النص" onClick={() => setText("")} className="absolute left-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center text-slate-400"><X size={17} /></button>}
          </div>
          <button type="submit" className="btn-primary h-12">بحث</button>
        </form>
        {short && <p role="alert" className="text-sm font-bold text-rose-600">اكتب كلمة من حرفين على الأقل</p>}
        {text.trim() ? (
          <div>
            {queryToken(text) && <button type="button" onClick={() => search(text)} className={cn(row, "text-brand-700 dark:text-brand-300")}><Search size={17} /> ابحث عن «{text.trim()}»</button>}
            {suggestions.map((s) => (
              <Link key={pathOf(s.q)} href={pathOf(s.q)} className={row}>
                <Package size={17} className="text-slate-400" aria-hidden="true" /> <span className="flex-1">{s.label}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">{s.note}</span>
              </Link>
            ))}
          </div>
        ) : (
          <>
            {Object.keys(toParams(query)).length > 0 && (
              <Link href={pathOf(change(query, { q: null }))} className={cn(row, "text-brand-700 dark:text-brand-300")}>عرض النتائج دون كلمة بحث</Link>
            )}
            {recent.length > 0 && (
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <h2 className="text-sm font-black text-slate-950 dark:text-white">عمليات البحث الأخيرة</h2>
                  <button type="button" className="btn-ghost" onClick={() => (saveRecent([]), setRecent([]))}>مسح</button>
                </div>
                {recent.map((w) => <button key={w} type="button" onClick={() => search(w)} className={row}><Clock size={17} className="text-slate-400" aria-hidden="true" /> <span dir="auto">{w}</span></button>)}
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
