"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, PackageOpen, Plus } from "lucide-react";
import { useBlocked, useElectronicsOpen, useFavorites, useRead, type Favorites } from "@/hooks/electronics/use-electronics";
import { fetchLatest, readCategories, type Page } from "@/lib/electronics/client";
import type { Category } from "@/lib/electronics/core";
import { HOME_FIRST, homeQuery, homeRow, homeSections, rowFromFirst, sectionRow, type HomeSection } from "@/lib/electronics/home";
import { pathOf, type Item } from "@/lib/electronics/query";
import { cn } from "@/lib/utils";
import { ProductCard } from "./card";
import { tajawal } from "./font";
import { LOAD_FAILED, Message, Retry, categoryIcon } from "./ui";

/** True once the element comes near the screen; it stays true. */
function useNear<T extends Element>() {
  const ref = useRef<T | null>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setNear(true), { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  return { ref, near };
}

const Strip = ({ children, label }: { children: ReactNode; label?: string }) => (
  <div role={label ? "status" : undefined} aria-label={label} className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:scroll-px-0 sm:gap-4 sm:px-0">{children}</div>
);
// Without the shadow: the strip would cut it off.
const SLOT = "w-44 shrink-0 snap-start sm:w-56 [&>.card]:shadow-none";
const RowSkeleton = () => <Strip label="جارٍ التحميل">{[0, 1, 2, 3, 4].map((i) => <div key={i} className={SLOT}><div className="skeleton h-72 rounded-3xl sm:h-80" /></div>)}</Strip>;
const RowFailed = ({ retry }: { retry: () => void }) => (
  <p role="alert" className="flex flex-wrap items-center gap-3 pb-3 text-sm font-bold text-slate-500 dark:text-slate-400">{LOAD_FAILED} <Retry onClick={retry} /></p>
);

interface Shared { categories: Category[]; favorites: Favorites; blocked: (uid: string) => boolean }

const Products = ({ items, shared }: { items: Item[]; shared: Shared }) => (
  <Strip>
    {items.map((l) => (
      <div key={l.id} className={SLOT}>
        <ProductCard listing={l} category={shared.categories.find((c) => c.id === l.categoryId)} favorites={shared.favorites} />
      </div>
    ))}
  </Strip>
);

function RowHead({ title, href }: { title: string; href: string }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h3 className="text-base font-black text-slate-950 dark:text-white sm:text-lg">{title}</h3>
      <Link href={href} aria-label={`عرض الكل: ${title}`} className="inline-flex min-h-10 shrink-0 items-center text-sm font-bold text-brand-600 hover:underline dark:text-brand-300">عرض الكل</Link>
    </div>
  );
}

/**
 * The newest of one section that are not in the row above. Read only near the screen, and only when the first read does
 * not hold them (as many as the first read, because up to a whole row of them can be above); nothing when there are none.
 */
function SectionRow({ section, first, shared }: { section: HomeSection; first: Page<Item>; shared: Shared }) {
  const { ref, near } = useNear<HTMLDivElement>();
  const q = homeQuery(section);
  const now = Date.now();
  const known = rowFromFirst(first, q, now, shared.blocked);
  const read = useRead(!known && near ? section.id : null, () => fetchLatest(q, HOME_FIRST));
  const items = known ?? (read.value && sectionRow(first.items, read.value.items, q, now, shared.blocked));
  if (items && !items.length) return null;
  return (
    <div ref={ref}>
      <RowHead title={section.title} href={pathOf(q)} />
      {items ? <Products items={items} shared={shared} /> : read.failed ? <RowFailed retry={read.retry} /> : <RowSkeleton />}
    </div>
  );
}

function Content() {
  const favorites = useFavorites();
  const blocked = useBlocked();
  const categories = useRead("categories", readCategories);
  const first = useRead("latest", () => fetchLatest(homeQuery(), HOME_FIRST));
  const shared: Shared = { categories: categories.value ?? [], favorites, blocked };
  // Without the catalog the ten still open their pages.
  const sections = homeSections(categories.value);
  const newest = first.value && homeRow(first.value.items, homeQuery(), Date.now(), blocked);
  return (
    <div className="space-y-6">
      <nav aria-label="أقسام الإلكترونيات">
        <Strip>
          {sections.map((s) => {
            const Icon = categoryIcon(s.icon);
            return (
              <Link key={s.id} href={pathOf(homeQuery(s))}
                className="group flex w-24 shrink-0 snap-start flex-col items-center gap-2 text-center text-xs font-bold leading-5 text-slate-800 dark:text-slate-100">
                <span className="grid h-16 w-16 place-items-center rounded-2xl border border-slate-200 bg-white text-brand-600 transition group-hover:border-brand-500 group-hover:bg-brand-600 group-hover:text-white dark:border-slate-700 dark:bg-slate-900 dark:text-brand-300 sm:h-20 sm:w-20">
                  <Icon size={28} strokeWidth={1.75} aria-hidden="true" />
                </span>
                {s.title}
              </Link>
            );
          })}
        </Strip>
      </nav>
      <div>
        <RowHead title="وصل حديثاً" href={pathOf(homeQuery())} />
        {newest?.length ? <Products items={newest} shared={shared} />
          : newest ? (
            <Message icon={PackageOpen} text="لا توجد منتجات منشورة هنا حالياً"
              action={<Link href="/electronics/add" className="btn-primary"><Plus size={17} aria-hidden="true" /> أضف منتجك</Link>} />
          ) : first.failed ? <RowFailed retry={first.retry} /> : <RowSkeleton />}
      </div>
      {first.value && sections.map((s) => <SectionRow key={s.id} section={s} first={first.value as Page<Item>} shared={shared} />)}
    </div>
  );
}

/** «أحدث الإلكترونيات» on the home page. Nothing while the section is closed; staff see it before it opens. */
export function ElectronicsHomeSection() {
  return useElectronicsOpen() === true ? <OpenSection /> : null;
}

function OpenSection() {
  const { ref, near } = useNear<HTMLElement>();
  return (
    <section ref={ref} aria-labelledby="electronics-home" dir="rtl" className={cn(tajawal.className, "container py-6 sm:py-10")}>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="electronics-home" className="text-xl font-black text-slate-950 dark:text-white sm:text-2xl">أحدث الإلكترونيات</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">أجهزة جديدة ومستعملة من الأفراد والمتاجر في ليبيا</p>
        </div>
        <Link href="/electronics" className="inline-flex h-11 items-center gap-2 rounded-2xl bg-brand-600 px-5 text-sm font-bold text-white transition hover:bg-brand-700">
          استكشف الإلكترونيات <ArrowLeft size={17} aria-hidden="true" />
        </Link>
      </div>
      {near ? <Content /> : <div aria-hidden="true" className="h-[28rem]" />}
    </section>
  );
}
