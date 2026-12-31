"use client";

import { Suspense, useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import {
  Briefcase, Building2, Castle, ClipboardList, Heart, Home, LandPlot, Loader2, Plus, RefreshCw, Store, TreePalm, TrendingUp, Warehouse,
  type LucideIcon,
} from "lucide-react";
import { useRealEstateOpen, type Favorites, type Feed } from "@/hooks/real-estate/use-real-estate";
import type { Property } from "@/lib/real-estate/core";
import { cn } from "@/lib/utils";
import { PropertyCard } from "./property-card";

export const TYPE_ICONS: Record<string, LucideIcon> = {
  apartment: Building2, villa: Castle, house: Home, land: LandPlot, shop: Store, office: Briefcase, warehouse: Warehouse,
  tourist: TreePalm, investment: TrendingUp,
};

export const GRID = "grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3";

export function Message({ icon: Icon, text, action }: { icon: LucideIcon; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-14 text-center">
      <Icon size={38} className="text-slate-300 dark:text-slate-600" aria-hidden="true" />
      <p className="text-sm font-bold text-slate-600 dark:text-slate-300">{text}</p>
      {action}
    </div>
  );
}

export const Retry = ({ onClick, label = "إعادة المحاولة" }: { onClick: () => void; label?: string }) => (
  <button type="button" onClick={onClick} className="btn-secondary">
    <RefreshCw size={16} /> {label}
  </button>
);

export const Loading = () => (
  <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-label="جارٍ التحميل">
    <Loader2 className="animate-spin text-brand-600" size={30} />
  </div>
);

/** Every page of the section: nothing of it while the section is closed. */
export function RealEstateGate({ children }: { children: ReactNode }) {
  const open = useRealEstateOpen();
  if (open === null) return <Loading />;
  if (!open)
    return (
      <Message icon={Building2} text="قسم العقارات غير متاح حالياً" action={<Link href="/" className="btn-primary">الرئيسية</Link>} />
    );
  return (
    <Suspense fallback={<Loading />}>
      <div dir="rtl" className="container py-5 sm:py-8">{children}</div>
    </Suspense>
  );
}

const iconLink =
  "inline-flex h-11 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700 transition hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";

export function SectionHead({ title, back = "/real-estate" }: { title: string; back?: string | null }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div>
        {back && (
          <Link href={back} className="text-xs font-bold text-brand-700 hover:underline dark:text-brand-300">
            العقارات
          </Link>
        )}
        <h1 className="text-2xl font-black text-slate-950 dark:text-white">{title}</h1>
      </div>
      <nav className="flex flex-wrap items-center gap-2" aria-label="روابط العقارات">
        <Link href="/real-estate/favorites" className={iconLink} aria-label="العقارات المفضلة">
          <Heart size={17} /> <span className="hidden sm:inline">المفضلة</span>
        </Link>
        <Link href="/real-estate/mine" className={iconLink} aria-label="إعلاناتي العقارية">
          <ClipboardList size={17} /> <span className="hidden sm:inline">إعلاناتي</span>
        </Link>
        <Link href="/real-estate/add" className="btn-action h-11 px-4 py-0">
          <Plus size={17} /> أضف عقارك
        </Link>
      </nav>
    </div>
  );
}

export function Chip({ selected, onClick, children, icon: Icon }: { selected: boolean; onClick: () => void; children: ReactNode; icon?: LucideIcon }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[13px] font-bold transition",
        selected
          ? "border-brand-700 bg-brand-700 text-white dark:border-brand-600 dark:bg-brand-600"
          : "border-slate-200 bg-white text-slate-700 hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
      )}
    >
      {Icon && <Icon size={15} aria-hidden="true" />}
      {children}
    </button>
  );
}

/** One choice of `options`; with `all`, "الكل" clears it. */
export function Chips({ options, value, onChange, all, icons, wrap }: {
  options: Record<string, string>;
  value: string | null;
  onChange: (v: string | null) => void;
  all?: boolean;
  icons?: Record<string, LucideIcon>;
  wrap?: boolean;
}) {
  return (
    <div className={cn("flex gap-2", wrap ? "flex-wrap" : "no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0")}>
      {all && <Chip selected={value === null} onClick={() => onChange(null)}>الكل</Chip>}
      {Object.entries(options).map(([id, label]) => (
        <Chip key={id} icon={icons?.[id]} selected={value === id} onClick={() => onChange(id)}>{label}</Chip>
      ))}
    </div>
  );
}

export function CardsSkeleton() {
  return (
    <div className={GRID} role="status" aria-label="جارٍ التحميل">
      {[0, 1, 2].map((i) => <div key={i} className="skeleton h-80" />)}
    </div>
  );
}

/** Listings, as cards unless `card` draws them. */
export function FeedGrid({ feed, favorites, empty, card }: {
  feed: Feed;
  favorites?: Favorites;
  empty: ReactNode;
  card?: (p: Property) => ReactNode;
}) {
  return (
    <ListGrid feed={feed} empty={empty} failedText="تعذّر تحميل العقارات. تحقّق من اتصالك."
      card={(p, i) => card?.(p) ?? <PropertyCard key={p.id} property={p} favorites={favorites} priority={i < 2} />} />
  );
}

/** A feed as a grid that reads on while the reader scrolls. */
export function ListGrid<T>({ feed, empty, card, failedText }: {
  feed: Feed<T>;
  empty: ReactNode;
  card: (x: T, i: number) => ReactNode;
  failedText: string;
}) {
  const end = useRef<HTMLDivElement | null>(null);
  const { hasMore, loading, failed, paused, loadMore, items } = feed;
  useEffect(() => {
    const el = end.current;
    if (!el || !hasMore || loading || failed || paused) return;
    const io = new IntersectionObserver((e) => e[0]?.isIntersecting && loadMore(), { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, loading, failed, paused, loadMore, items.length]);

  if (!items.length) {
    if (loading) return <CardsSkeleton />;
    if (failed)
      return <Message icon={Building2} text={failedText} action={<Retry onClick={feed.refresh} />} />;
    if (!paused) return <>{empty}</>;
  }
  return (
    <>
      <div className={GRID}>
        {items.map(card)}
      </div>
      <div ref={end} className="flex min-h-16 flex-col items-center justify-center gap-3 py-6 text-center text-sm font-bold text-slate-500 dark:text-slate-400">
        {loading ? <Loader2 className="animate-spin" size={22} aria-label="جارٍ التحميل" />
          : failed ? <><span>تعذّر تحميل المزيد</span><Retry onClick={loadMore} /></>
          : paused ? <><span>لم نجد المزيد فيما بحثنا فيه حتى الآن</span><Retry onClick={loadMore} label="متابعة البحث" /></>
          : null}
      </div>
    </>
  );
}
