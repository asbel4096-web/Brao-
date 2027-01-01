import type { Metadata } from "next";
import { TrustedStoresDirectory } from "@/components/trusted-stores/directory";
import { trustedStoresOpen } from "@/lib/trusted-stores/server";

export const dynamic = "force-dynamic";

/** Out of search engines until it opens. */
export async function generateMetadata(): Promise<Metadata> {
  const open = await trustedStoresOpen().catch(() => false);
  return {
    title: "المتاجر الموثوقة",
    description: "تصفح أفضل المعارض والمكاتب والمحلات المعتمدة لدى براتشو",
    alternates: { canonical: "/trusted-stores" },
    ...(!open && { robots: { index: false, follow: true } }),
  };
}

export default function Page() {
  return <TrustedStoresDirectory />;
}
