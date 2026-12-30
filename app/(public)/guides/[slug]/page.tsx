import { notFound } from "next/navigation";
import { JsonLd } from "@/components/seo/json-ld";
import { Breadcrumbs, HOME, LinkRows } from "@/components/seo/links";
import { guideBySlug, GUIDES } from "@/lib/guides";
import { pageMetadata } from "@/lib/seo";
import { articleLd } from "@/lib/seo-market";

export const dynamicParams = false;
export const generateStaticParams = () => GUIDES.map((g) => ({ slug: g.slug }));

interface Props {
  params: { slug: string };
}

export function generateMetadata({ params }: Props) {
  const g = guideBySlug(params.slug);
  return g ? pageMetadata({ title: g.title, description: g.description, path: `/guides/${g.slug}`, type: "article" }) : {};
}

export default function GuidePage({ params }: Props) {
  const g = guideBySlug(params.slug);
  if (!g) notFound();
  const others = GUIDES.filter((x) => x.slug !== g.slug).map((x) => ({ href: `/guides/${x.slug}`, label: x.title }));
  return (
    <article className="container max-w-3xl py-6 sm:py-8" dir="rtl">
      <JsonLd data={[articleLd({ ...g, path: `/guides/${g.slug}` })]} />
      <Breadcrumbs crumbs={[HOME, { name: "الأدلة", path: "/guides" }, { name: g.title, path: `/guides/${g.slug}` }]} />
      <h1 className="text-2xl font-black leading-snug text-slate-900 dark:text-white sm:text-3xl">{g.title}</h1>
      <p className="mt-1 text-xs text-slate-500">آخر تحديث: <time dateTime={g.updated}>{g.updated}</time></p>
      <p className="mt-4 text-base leading-8 text-slate-700 dark:text-slate-200">{g.intro}</p>
      {g.sections.map((s) => (
        <section key={s.h} className="mt-7">
          <h2 className="text-lg font-black text-slate-900 dark:text-white sm:text-xl">{s.h}</h2>
          {s.p?.map((t) => <p key={t} className="mt-2 text-[15px] leading-8 text-slate-700 dark:text-slate-200">{t}</p>)}
          {s.list && (
            <ul className="mt-2 list-disc space-y-1.5 pe-1 ps-5 text-[15px] leading-8 text-slate-700 dark:text-slate-200">
              {s.list.map((t) => <li key={t}>{t}</li>)}
            </ul>
          )}
        </section>
      ))}
      <LinkRows rows={[{ title: "تصفّح في براتشو كار", links: g.links }, { title: "أدلة أخرى", links: others }]} />
    </article>
  );
}
