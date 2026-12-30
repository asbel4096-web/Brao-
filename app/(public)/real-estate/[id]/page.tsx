import type { Metadata } from "next";
import { PropertyDetails } from "@/components/real-estate/property-details";
import { RealEstateGate } from "@/components/real-estate/ui";
import { getAdminApp, getAdminFirestore } from "@/lib/admin/api-helpers";
import { isPropertyVisible, parseProperty, propertyPath, type Property } from "@/lib/real-estate/core";
import { DEFAULT_DESCRIPTION, DEFAULT_OG_IMAGE, SITE_NAME, SITE_URL, truncateDescription } from "@/lib/seo";
import { formatPrice } from "@/lib/utils";

type Params = { params: { id: string } };

/** Only what everybody may see: the Admin SDK does not follow the rules, so the section and the status are checked here. */
async function publicProperty(id: string): Promise<Property | null> {
  try {
    const db = getAdminFirestore(getAdminApp());
    const [flag, doc] = await Promise.all([db.doc("featureFlags/real_estate").get(), db.collection("real_estate_listings").doc(id).get()]);
    if (flag.data()?.enabled !== true || !doc.exists) return null;
    const p = parseProperty(doc.id, doc.data() ?? {});
    return isPropertyVisible(p.status, p.expiresAt, Date.now()) ? p : null;
  } catch {
    return null;
  }
}

/** The preview of a shared link: photo, title, price and city, the same as a car's. */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = await publicProperty(params.id);
  if (!p) return { title: "تفاصيل العقار", description: DEFAULT_DESCRIPTION, robots: { index: false, follow: true } };
  const url = `${SITE_URL}${propertyPath(p.id)}`;
  const title = `${p.title} - ${formatPrice(p.price)} | ${SITE_NAME}`;
  const description = truncateDescription([p.typeLabel, p.purposeLabel, p.periodLabel, p.city, p.description].filter(Boolean).join(" · "));
  const image = p.images[0] ?? DEFAULT_OG_IMAGE;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", siteName: SITE_NAME, title, description, url, images: [{ url: image, alt: p.title }], locale: "ar_LY" },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default function Page({ params }: Params) {
  return <RealEstateGate><PropertyDetails id={params.id} /></RealEstateGate>;
}
