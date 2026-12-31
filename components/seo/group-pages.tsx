import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { facetRow, HOME, type LinkRow } from "@/components/seo/links";
import { MarketPage } from "@/components/seo/market-page";
import { citySlugToAr, pageMetadata } from "@/lib/seo";
import { brandFacets, cityFacets, GROUPS, isIndexable, onSale, yearFacets, type GroupKey } from "@/lib/seo-market";
import { groupListings } from "@/lib/seo-server";

/** /cars, /spare-parts, /car-services and their city pages: the same page over different listings. */
const LIST_ALL: Record<GroupKey, { href: string; label: string }> = {
  vehicles: { href: "/listings?category=cars", label: "بحث وفلترة كل السيارات" },
  parts: { href: "/listings?category=car-parts", label: "بحث وفلترة قطع الغيار" },
  services: { href: "/categories", label: "كل أقسام الخدمات" },
};
const GUIDE: Record<GroupKey, { href: string; label: string }[]> = {
  vehicles: [{ href: "/guides/buy-used-car-libya", label: "دليل شراء سيارة مستعملة" }, { href: "/guides/car-prices-libya", label: "كيف تعرف السعر العادل" }],
  parts: [{ href: "/guides/spare-parts-guide", label: "دليل شراء قطع الغيار" }, { href: "/guides/engine-oil-guide", label: "دليل زيت المحرك" }],
  services: [{ href: "/guides/car-maintenance-hot-climate", label: "صيانة السيارة في الحر" }, { href: "/guides/engine-oil-guide", label: "دليل زيت المحرك" }],
};
const others = (key: GroupKey): LinkRow => ({
  title: "أقسام أخرى", links: Object.values(GROUPS).filter((g) => g.key !== key).map((g) => ({ href: g.path, label: g.sale })),
});

async function load(key: GroupKey, citySlug?: string) {
  const city = citySlug ? citySlugToAr(citySlug) : null;
  if (citySlug && !city) notFound();
  const all = onSale(await groupListings(key));
  return { group: GROUPS[key], city, all, rows: city ? all.filter((l) => l.city === city) : all };
}

export async function groupMetadata(key: GroupKey, citySlug?: string): Promise<Metadata> {
  const { group, city, rows } = await load(key, citySlug);
  const place = city ?? "ليبيا";
  return pageMetadata({
    title: `${group.sale} في ${place}`,
    description: `${group.sale} في ${place} على براتشو كار. ${group.intro}`,
    path: citySlug ? `${group.path}/${citySlug}` : group.path,
    index: isIndexable(rows.length),
  });
}

export async function GroupPage({ group: key, city: citySlug }: { group: GroupKey; city?: string }) {
  const { group, city, all, rows } = await load(key, citySlug);
  const cities = cityFacets(all).filter((c) => c.slug !== citySlug);
  const links: LinkRow[] = [
    facetRow(city ? "مدن أخرى" : "حسب المدينة", cities, (c) => `${group.path}/${c.slug}`, (c) => `${group.name} في ${c.label}`),
    ...(key === "vehicles" ? [
      facetRow("حسب الماركة", brandFacets(all), (b) => `/cars/brand/${b.slug}`, (b) => b.label),
      facetRow("حسب سنة الصنع", yearFacets(all).sort((a, b) => Number(b.slug) - Number(a.slug)), (y) => `/cars/year/${y.slug}`, (y) => y.label),
    ] : []),
    { title: "أدلة مفيدة", links: GUIDE[key] },
    others(key),
  ];
  return (
    <MarketPage
      crumbs={[HOME, { name: group.name, path: group.path }, ...(city ? [{ name: city, path: `${group.path}/${citySlug}` }] : [])]}
      h1={`${group.sale} في ${city ?? "ليبيا"}`}
      intro={group.intro}
      rows={rows}
      all={LIST_ALL[key]}
      links={links}
    />
  );
}
