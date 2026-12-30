import { notFound } from "next/navigation";
import { facetRow, HOME } from "@/components/seo/links";
import { MarketPage } from "@/components/seo/market-page";
import { pageMetadata } from "@/lib/seo";
import { brandById, brandFacets, brandOf, cityFacets, isIndexable, modelFacets, onSale } from "@/lib/seo-market";
import { groupListings } from "@/lib/seo-server";

export const revalidate = 600;
export const generateStaticParams = () => [];

interface Props {
  params: { brand: string };
}

async function load({ params }: Props) {
  const brand = brandById(params.brand);
  if (!brand) notFound();
  const all = onSale(await groupListings("vehicles"));
  return { brand, all, rows: all.filter((l) => brandOf(l) === brand.id) };
}

export async function generateMetadata(props: Props) {
  const { brand, rows } = await load(props);
  return pageMetadata({
    title: `سيارات ${brand.nameAr} (${brand.nameEn}) للبيع في ليبيا`,
    description: `سيارات ${brand.nameAr} مستعملة وجديدة للبيع في ليبيا، مع الصور والسعر والسنة والمدينة كما كتبها البائع.`,
    path: `/cars/brand/${brand.id}`,
    index: isIndexable(rows.length),
  });
}

export default async function BrandPage(props: Props) {
  const { brand, all, rows } = await load(props);
  return (
    <MarketPage
      crumbs={[HOME, { name: "السيارات", path: "/cars" }, { name: brand.nameAr, path: `/cars/brand/${brand.id}` }]}
      h1={`سيارات ${brand.nameAr} للبيع في ليبيا`}
      intro={`كل سيارات ${brand.nameAr} (${brand.nameEn}) المعروضة الآن، الأحدث أولاً. قارن السنة والمسافة والحالة قبل السعر.`}
      rows={rows}
      all={{ href: `/listings?brand=${brand.id}`, label: `بحث وفلترة سيارات ${brand.nameAr}` }}
      links={[
        facetRow("حسب الموديل", modelFacets(rows), (m) => `/cars/brand/${brand.id}/${encodeURIComponent(m.slug)}`, (m) => m.label),
        facetRow("ماركات أخرى", brandFacets(all).filter((b) => b.slug !== brand.id), (b) => `/cars/brand/${b.slug}`, (b) => b.label),
        facetRow("سيارات حسب المدينة", cityFacets(all), (c) => `/cars/${c.slug}`, (c) => `سيارات في ${c.label}`),
      ]}
    />
  );
}
