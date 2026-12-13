import type { Metadata } from "next";
import {
  SITE_URL,
  SITE_NAME,
  DEFAULT_OG_IMAGE,
  DEFAULT_DESCRIPTION,
} from "@/lib/seo";
import { isReelId, isWatchable, watchMeta } from "@/lib/reels/watch";
import { fetchReelForMeta, reelsFlagOn } from "@/lib/reels/server";

/**
 * Layout (Server Component) لصفحة مشاهدة الريلز.
 * الهدف الوحيد: Open Graph / Twitter metadata لمعاينة الرابط (واتساب/فيسبوك).
 * رابط الفيديو لا يظهر في الـmetadata أبدًا.
 * أي فشل ← metadata «غير متاح» (لا يكسر الصفحة).
 */

interface Params {
  params: { id: string };
}

function unavailable(): Metadata {
  return {
    title: { absolute: "هذا الريلز غير متاح الآن | براتشو كار" },
    description: DEFAULT_DESCRIPTION,
    robots: { index: false, follow: true },
    openGraph: { images: [DEFAULT_OG_IMAGE] },
  };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  try {
    const id = params.id;
    if (!isReelId(id)) return unavailable();
    if (!(await reelsFlagOn())) return unavailable();
    const item = await fetchReelForMeta(id);
    if (!item || !isWatchable(item)) return unavailable();

    const { title, description, image, url } = watchMeta(item, SITE_URL);
    if (!image) return unavailable();
    const size: { width?: number; height?: number } = {};
    if (item.media?.width) size.width = item.media.width;
    if (item.media?.height) size.height = item.media.height;

    return {
      title: { absolute: title },
      description,
      alternates: { canonical: `${SITE_URL}/reels/watch/${id}` },
      openGraph: {
        type: "video.other",
        siteName: SITE_NAME,
        title,
        description,
        url,
        images: [{ url: image, ...size }],
        locale: "ar_LY",
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: [image],
      },
    };
  } catch {
    return unavailable();
  }
}

export default function ReelWatchLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
