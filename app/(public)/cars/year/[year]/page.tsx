import { notFound } from "next/navigation";
import { facetRow, HOME } from "@/components/seo/links";
import { MarketPage } from "@/components/seo/market-page";
import { pageMetadata } from "@/lib/seo";
import { brandFacets, isIndexable, onSale, yearFacets } from "@/lib/seo-market";
import { groupListings } from "@/lib/seo-server";

export const revalidate = 600;
export const generateStaticParams = () => [];

interface Props {
  params: { year: string };
}

async function load({ params }: Props) {
  const n = Number(params.year);
  if (!/^\d{4}$/.test(params.year) || n < 1950 || n > new Date().getFullYear() + 1) notFound();
  const all = onSale(await groupListings("vehicles"));
  return { year: params.year, all, rows: all.filter((l) => String(l.year) === params.year) };
}

export async function generateMetadata(props: Props) {
  const { year, rows } = await load(props);
  return pageMetadata({
    title: `سيارات موديل ${year} للبيع في ليبيا`,
    description: `سيارات سنة الصنع ${year} للبيع في ليبيا من كل الماركات، مع السعر والمدينة والصور.`,
    path: `/cars/year/${year}`,
    index: isIndexable(rows.length),
  });
}

export default async function YearPage(props: Props) {
  const { year, all, rows } = await load(props);
  return (
    <MarketPage
      crumbs={[HOME, { name: "السيارات", path: "/cars" }, { name: `موديل ${year}`, path: `/cars/year/${year}` }]}
      h1={`سيارات موديل ${year} للبيع في ليبيا`}
      intro={`سيارات سنة الصنع ${year} المعروضة الآن من كل الماركات.`}
      rows={rows}
      all={{ href: "/cars", label: "كل السيارات" }}
      links={[
        facetRow("سنوات أخرى", yearFacets(all).filter((y) => y.slug !== year).sort((a, b) => Number(b.slug) - Number(a.slug)), (y) => `/cars/year/${y.slug}`, (y) => y.label),
        facetRow("حسب الماركة", brandFacets(all), (b) => `/cars/brand/${b.slug}`, (b) => b.label),
      ]}
    />
  );
}
