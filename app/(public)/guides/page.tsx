import Link from "next/link";
import { Breadcrumbs, HOME } from "@/components/seo/links";
import { GUIDES } from "@/lib/guides";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "أدلة السيارات: الشراء والأسعار والصيانة وقطع الغيار",
  description: "أدلة عملية بالعربية لمالك السيارة في ليبيا: شراء المستعمل، معرفة السعر العادل، زيت المحرك، قطع الغيار، والصيانة في الحر.",
  path: "/guides",
});

export default function GuidesPage() {
  return (
    <section className="container max-w-3xl py-6 sm:py-8" dir="rtl">
      <Breadcrumbs crumbs={[HOME, { name: "الأدلة", path: "/guides" }]} />
      <h1 className="text-2xl font-black text-slate-900 dark:text-white sm:text-3xl">أدلة السيارات</h1>
      <ul className="mt-5 space-y-3">
        {GUIDES.map((g) => (
          <li key={g.slug} className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg font-black">
              <Link href={`/guides/${g.slug}`} className="text-slate-900 hover:text-brand-700 dark:text-white">{g.title}</Link>
            </h2>
            <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-slate-300">{g.description}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
