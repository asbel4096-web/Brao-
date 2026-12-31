"use client";

import { Fragment, Suspense, useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import {
  BadgeCheck, BatteryCharging, Cable, Camera, ClipboardList, Cpu, Gamepad2, Headphones, Heart, Laptop, Loader2, Monitor, Package, Plug, Plus,
  Printer, Refrigerator, Router, Smartphone, Speaker, Sun, Tablet, Tv, Watch, Zap, type LucideIcon,
} from "lucide-react";
import { CardsSkeleton, GRID, Loading, Message, Retry } from "@/components/real-estate/ui";
import { useElectronicsOpen, type Feed } from "@/hooks/electronics/use-electronics";
import { cn } from "@/lib/utils";
import { tajawal } from "./font";

export { Avatar } from "@/components/real-estate/contact";
export { Chip, Chips, Loading, Message, Retry } from "@/components/real-estate/ui";

/** Icon names staff can give a category. */
const ICONS: Record<string, LucideIcon> = {
  smartphone: Smartphone, laptop: Laptop, tv: Tv, "gamepad-2": Gamepad2, refrigerator: Refrigerator, headphones: Headphones, camera: Camera,
  watch: Watch, router: Router, sun: Sun, cable: Cable, cpu: Cpu, tablet: Tablet, monitor: Monitor, printer: Printer, speaker: Speaker,
  "battery-charging": BatteryCharging, plug: Plug, zap: Zap,
};
export const ICON_NAMES = Object.keys(ICONS);
export const categoryIcon = (name: string) => (Object.prototype.hasOwnProperty.call(ICONS, name) ? ICONS[name] : Package);

export const LOAD_FAILED = "تعذّر التحميل. تحقّق من اتصالك.";

/** Every page of the section: nothing of it while the section is closed. `open`: the server saw it open already. */
export function ElectronicsGate({ children, open: known = false }: { children: ReactNode; open?: boolean }) {
  const open = useElectronicsOpen(known);
  if (open === null) return <Loading />;
  if (open === "failed") return <Message icon={Smartphone} text={LOAD_FAILED} action={<Retry onClick={() => window.location.reload()} />} />;
  if (!open) {
    return <Message icon={Smartphone} text="قسم الإلكترونيات غير متاح حالياً" action={<Link href="/" className="btn-primary">الرئيسية</Link>} />;
  }
  return (
    <Suspense fallback={<Loading />}>
      <div dir="rtl" className={cn(tajawal.className, "container py-5 sm:py-8")}>{children}</div>
    </Suspense>
  );
}

export const tool =
  "inline-flex h-11 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-bold text-brand-700 transition hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900 dark:text-brand-300";
const iconLink = cn(tool, "px-3 text-slate-700 dark:text-slate-200");

export function SectionHead({ title, back = "/electronics", heading = true }: { title: string; back?: string | null; heading?: boolean }) {
  const Title = heading ? "h1" : "p";
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div>
        {back && <Link href={back} className="text-xs font-bold text-brand-700 hover:underline dark:text-brand-300">الإلكترونيات</Link>}
        <Title className="text-2xl font-black text-slate-950 dark:text-white">{title}</Title>
      </div>
      <nav className="flex flex-wrap items-center gap-2" aria-label="روابط الإلكترونيات">
        <Link href="/electronics/favorites" className={iconLink} aria-label="الإلكترونيات المفضلة">
          <Heart size={17} /> <span className="hidden sm:inline">المفضلة</span>
        </Link>
        <Link href="/electronics/mine" className={iconLink} aria-label="إعلاناتي في الإلكترونيات">
          <ClipboardList size={17} /> <span className="hidden sm:inline">إعلاناتي</span>
        </Link>
        <Link href="/electronics/add" className="btn-action h-11 px-4 py-0"><Plus size={17} /> أضف منتجك</Link>
      </nav>
    </div>
  );
}

export function Block({ title, more, moreLabel = "عرض الكل", children }: { title: string; more?: string; moreLabel?: string; children: ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-black text-slate-950 dark:text-white">{title}</h2>
        {more && <Link href={more} className="text-sm font-bold text-brand-700 hover:underline dark:text-brand-300">{moreLabel}</Link>}
      </div>
      {children}
    </section>
  );
}

/** A row that opens a page. */
export function LinkTile({ href, icon: Icon, title, note }: { href: string; icon: LucideIcon; title: string; note?: string }) {
  return (
    <Link href={href} className="card flex items-center gap-3 p-4 transition hover:border-brand-300">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200"><Icon size={21} /></span>
      <span className="min-w-0">
        <span className="block font-black text-slate-900 dark:text-white">{title}</span>
        {note && <span className="block text-xs text-slate-500 dark:text-slate-400">{note}</span>}
      </span>
    </Link>
  );
}

export const VerifiedMark = ({ label = true }: { label?: boolean }) => (
  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-brand-700 dark:text-brand-300">
    <BadgeCheck size={16} aria-hidden={label} aria-label={label ? undefined : "متجر موثّق"} /> {label && "متجر موثّق"}
  </span>
);

/** A feed as a grid that reads on while the reader scrolls. */
export function FeedGrid<T>({ feed, idOf, card, empty, className = GRID }: {
  feed: Feed<T>;
  idOf: (x: T) => string;
  card: (x: T, i: number) => ReactNode;
  empty: ReactNode;
  className?: string;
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
    if (failed) return <Message icon={Smartphone} text={LOAD_FAILED} action={<Retry onClick={feed.refresh} />} />;
    if (!hasMore) return <>{empty}</>;
  }
  return (
    <>
      <div className={className}>{items.map((x, i) => <Fragment key={idOf(x)}>{card(x, i)}</Fragment>)}</div>
      <div ref={end} className="flex min-h-16 flex-col items-center justify-center gap-3 py-6 text-center text-sm font-bold text-slate-500 dark:text-slate-400">
        {loading ? <Loader2 className="animate-spin" size={22} aria-label="جارٍ التحميل" />
          : failed ? <><span>تعذّر تحميل المزيد</span><Retry onClick={loadMore} /></>
          : paused ? <><span>لم نجد المزيد فيما بحثنا فيه حتى الآن</span><Retry onClick={loadMore} label="متابعة البحث" /></>
          : null}
      </div>
    </>
  );
}
