import type { Metadata } from "next";
import { ProjectDetails } from "@/components/real-estate/projects";
import { RealEstateGate } from "@/components/real-estate/ui";
import { getAdminApp, getAdminFirestore } from "@/lib/admin/api-helpers";
import { projectPath } from "@/lib/real-estate/core";
import { isProjectPublic, parseProject, type PropertyProject } from "@/lib/real-estate/projects";
import { DEFAULT_DESCRIPTION, DEFAULT_OG_IMAGE, SITE_NAME, SITE_URL, truncateDescription } from "@/lib/seo";

type Params = { params: { id: string } };

/** Only what everybody may see: the Admin SDK does not follow the rules, so the section and the status are checked here. */
async function publicProject(id: string): Promise<PropertyProject | null> {
  try {
    const db = getAdminFirestore(getAdminApp());
    const [flag, doc] = await Promise.all([db.doc("featureFlags/real_estate").get(), db.collection("real_estate_projects").doc(id).get()]);
    if (flag.data()?.enabled !== true || !doc.exists) return null;
    const p = parseProject(doc.id, doc.data() ?? {});
    return isProjectPublic(p) ? p : null;
  } catch {
    return null;
  }
}

/** The preview of a shared link. */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = await publicProject(params.id);
  if (!p) return { title: "تفاصيل المشروع", description: DEFAULT_DESCRIPTION, robots: { index: false, follow: true } };
  const url = `${SITE_URL}${projectPath(p.id)}`, title = `${p.name} | ${SITE_NAME}`, image = p.images[0] ?? DEFAULT_OG_IMAGE;
  const description = truncateDescription([p.companyName, p.stageLabel, p.city, p.description].filter(Boolean).join(" · "));
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", siteName: SITE_NAME, title, description, url, images: [{ url: image, alt: p.name }], locale: "ar_LY" },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default function Page({ params }: Params) {
  return <RealEstateGate><ProjectDetails id={params.id} /></RealEstateGate>;
}
