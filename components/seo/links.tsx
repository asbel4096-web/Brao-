import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbLd, type Crumb, type Facet } from "@/lib/seo-market";

export const HOME: Crumb = { name: "الرئيسية", path: "/" };

/** The visible trail and its structured data, always from the same list. */
export function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <>
      <JsonLd data={[breadcrumbLd(crumbs)]} />
      <nav aria-label="مسار التصفح" className="mb-3 flex flex-wrap items-center gap-1 text-[12px] text-slate-500 dark:text-slate-400">
        {crumbs.map((c, i) => (
          <span key={c.path} className="inline-flex items-center gap-1">
            {i > 0 && <ChevronLeft size={13} aria-hidden="true" />}
            {i < crumbs.length - 1
              ? <Link href={c.path} className="hover:text-brand-700">{c.name}</Link>
              : <span aria-current="page" className="font-bold text-slate-700 dark:text-slate-200">{c.name}</span>}
          </span>
        ))}
      </nav>
    </>
  );
}

export interface LinkRow { title: string; links: { href: string; label: string }[] }
export const facetRow = (title: string, items: Facet[], href: (f: Facet) => string, label: (f: Facet) => string): LinkRow => ({
  title, links: items.slice(0, 24).map((f) => ({ href: href(f), label: `${label(f)} (${f.count})` })),
});

export function LinkRows({ rows }: { rows: LinkRow[] }) {
  return (
    <>
      {rows.filter((r) => r.links.length > 0).map((r) => (
        <nav key={r.title} aria-label={r.title} className="mt-8 border-t border-slate-100 pt-6 dark:border-slate-800">
          <h2 className="mb-3 text-base font-black text-slate-900 dark:text-white">{r.title}</h2>
          <div className="flex flex-wrap gap-2">
            {r.links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-[13px] font-bold text-slate-700 transition hover:border-brand-300 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {l.label}
              </Link>
            ))}
          </div>
        </nav>
      ))}
    </>
  );
}
