import Link from "next/link";
import { ListingCard } from "@/components/listing-card";
import { Breadcrumbs, LinkRows, type LinkRow } from "@/components/seo/links";
import type { PublicListing } from "@/lib/public-listing";
import type { Crumb } from "@/lib/seo-market";

/** How many cards a page shows; the rest are one tap away in the full search. */
const SHOWN = 48;

export function MarketPage(p: { crumbs: Crumb[]; h1: string; intro: string; rows: PublicListing[]; all: { href: string; label: string }; links: LinkRow[] }) {
  return (
    <section className="container py-6 sm:py-8" dir="rtl">
      <Breadcrumbs crumbs={p.crumbs} />
      <header className="mb-5">
        <h1 className="text-2xl font-black text-slate-900 dark:text-white sm:text-3xl">{p.h1}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">{p.intro}</p>
        {p.rows.length > 0 && <p className="mt-2 text-[13px] font-bold text-brand-700 dark:text-brand-300">إعلانات متاحة: {p.rows.length}</p>}
      </header>
      {p.rows.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {p.rows.slice(0, SHOWN).map((l, i) => <ListingCard key={l.id} listing={l} priority={i < 2} />)}
        </div>
      ) : (
        <p className="rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center text-sm font-bold text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
          لا توجد إعلانات هنا حالياً.
        </p>
      )}
      <Link href={p.all.href} className="mt-5 inline-block text-sm font-black text-brand-700 dark:text-brand-300">{p.all.label} ←</Link>
      <LinkRows rows={p.links} />
    </section>
  );
}
