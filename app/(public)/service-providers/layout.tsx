import { pageMetadata } from "@/lib/seo";
import { providerCount } from "@/lib/seo-server";

export const revalidate = 600;

/** An empty directory is not offered to search engines. */
export async function generateMetadata() {
  return pageMetadata({
    title: "دليل ورش وخدمات السيارات في ليبيا",
    description: "ورش وميكانيكيون وخدمات سيارات في ليبيا حسب المدينة ونوع الخدمة، مع الأسعار وساعات العمل وتقييمات العملاء.",
    path: "/service-providers",
    index: (await providerCount().catch(() => 0)) > 0,
  });
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
