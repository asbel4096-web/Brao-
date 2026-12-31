import { notFound } from "next/navigation";
import { facetRow, HOME } from "@/components/seo/links";
import { MarketPage } from "@/components/seo/market-page";
import { pageMetadata } from "@/lib/seo";
import { brandById, brandOf, isIndexable, modelFacets, modelSlug, onSale } from "@/lib/seo-market";
import { groupListings } from "@/lib/seo-server";

export const revalidate = 600;
export const generateStaticParams = () => [];

interface Props {
  params: { brand: string; model: string };
}

/** Models are free text, so a model page exists only while somebody sells one. */
async function load({ params }: Props) {
  const brand = brandById(params.brand);
  if (!brand) notFound();
  let slug = params.model;
  try {
    slug = decodeURIComponent(slug);
  } catch {
    notFound();
  }
  const ofBrand = onSale(await groupListings("vehicles")).filter((l) => brandOf(l) === brand.id);
  const models = modelFacets(ofBrand);
  const model = models.find((m) => m.slug === slug);
  if (!model) notFound();
  return { brand, models, model, path: `/cars/brand/${brand.id}/${encodeURIComponent(slug)}`, rows: ofBrand.filter((l) => modelSlug(l.model) === slug) };
}

export async function generateMetadata(props: Props) {
  const { brand, model, path, rows } = await load(props);
  return pageMetadata({
    title: `${brand.nameAr} ${model.label} للبيع في ليبيا`,
    description: `سيارات ${brand.nameAr} ${model.label} للبيع في ليبيا: السعر والسنة والمسافة والمدينة وصور كل سيارة.`,
    path,
    index: isIndexable(rows.length),
  });
}

export default async function ModelPage(props: Props) {
  const { brand, models, model, path, rows } = await load(props);
  return (
    <MarketPage
      crumbs={[HOME, { name: "السيارات", path: "/cars" }, { name: brand.nameAr, path: `/cars/brand/${brand.id}` }, { name: model.label, path }]}
      h1={`${brand.nameAr} ${model.label} للبيع في ليبيا`}
      intro={`سيارات ${brand.nameAr} ${model.label} المعروضة الآن. قارن بين السنوات والحالة قبل أن تتواصل مع البائع.`}
      rows={rows}
      all={{ href: `/cars/brand/${brand.id}`, label: `كل سيارات ${brand.nameAr}` }}
      links={[facetRow("موديلات أخرى", models.filter((m) => m.slug !== model.slug), (m) => `/cars/brand/${brand.id}/${encodeURIComponent(m.slug)}`, (m) => m.label)]}
    />
  );
}
