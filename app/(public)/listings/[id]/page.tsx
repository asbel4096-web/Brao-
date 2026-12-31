import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ListingDetails } from "@/components/listing-details";
import { JsonLd } from "@/components/seo/json-ld";
import { Breadcrumbs, HOME } from "@/components/seo/links";
import type { PublicListing } from "@/lib/public-listing";
import { cityArToSlug, DEFAULT_DESCRIPTION, pageMetadata } from "@/lib/seo";
import { groupOfCategory, GROUPS, listingMeta, productLd, type Crumb } from "@/lib/seo-market";
import { listingState } from "@/lib/seo-server";

/** Read on every visit: a listing that staff just hid must not stay in the HTML. */
export const dynamic = "force-dynamic";

interface Props {
  params: { id: string };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await listingState(params.id);
  if (s.state === "missing") notFound();
  if (s.state !== "public") {
    // Hidden: nothing about it leaves the server (title, price, photo). Unknown (read failed): no noindex.
    return {
      title: "إعلان غير متوفر",
      description: DEFAULT_DESCRIPTION,
      ...(s.state === "hidden" && { robots: { index: false, follow: true } }),
    };
  }
  return pageMetadata({ ...listingMeta(s.listing), path: `/listings/${params.id}`, image: s.listing.images[0] });
}

function trail(l: PublicListing): Crumb[] {
  const last = { name: l.title || "إعلان", path: `/listings/${l.id}` };
  const key = groupOfCategory(l.category);
  if (!key) return [HOME, { name: "الإعلانات", path: "/listings" }, last];
  const group = GROUPS[key];
  const city = cityArToSlug(l.city);
  return [HOME, { name: group.name, path: group.path }, ...(city ? [{ name: l.city, path: `${group.path}/${city}` }] : []), last];
}

export default async function ListingPage({ params }: Props) {
  const s = await listingState(params.id);
  if (s.state === "missing") notFound();
  if (s.state !== "public") return <ListingDetails key={params.id} id={params.id} initial={null} />;
  return (
    <>
      <JsonLd data={[productLd(s.listing)]} />
      <ListingDetails key={params.id} id={params.id} initial={s.listing} top={<Breadcrumbs crumbs={trail(s.listing)} />} />
    </>
  );
}
