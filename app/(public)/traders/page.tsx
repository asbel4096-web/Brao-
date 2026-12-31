import { Breadcrumbs, HOME } from "@/components/seo/links";
import { DealersIndex } from "@/components/trader/dealers-index";
import { pageMetadata } from "@/lib/seo";
import { orEmptyInBuild, verifiedDealers } from "@/lib/seo-server";
import type { UserProfile } from "@/lib/types";

export const revalidate = 600;

export async function generateMetadata() {
  const dealers = await orEmptyInBuild(verifiedDealers(), []);
  return pageMetadata({
    title: "معارض السيارات الموثقة في ليبيا",
    description: "معارض سيارات في ليبيا راجعها فريق براتشو كار. افتح صفحة المعرض لترى سياراته المعروضة ومدينته وساعات عمله.",
    path: "/traders",
    index: dealers.length > 0,
  });
}

export default async function TradersPage() {
  const dealers = await orEmptyInBuild(verifiedDealers(), []);
  const initial = dealers
    .map((d) => ({
      uid: d.uid, name: d.name, city: d.city, photoURL: d.image, averageRating: d.averageRating,
      followersCount: d.followersCount, listingsCount: d.listingsCount,
    }) as unknown as UserProfile)
    .sort((a, b) => (b.averageRating ?? 0) - (a.averageRating ?? 0) || (b.listingsCount ?? 0) - (a.listingsCount ?? 0));
  return <DealersIndex initial={initial} top={<Breadcrumbs crumbs={[HOME, { name: "المعارض", path: "/traders" }]} />} />;
}
