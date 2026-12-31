import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { publicProvider } from "@/lib/seo-server";

/** null = missing or hidden by its owner: the page explains it, search engines are told not to list it. */
export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const p = await publicProvider(params.id);
  const path = `/service-providers/${params.id}`;
  if (!p?.name) return pageMetadata({ title: "مقدم خدمة سيارات", description: "دليل ورش وخدمات السيارات في براتشو كار.", path, index: p === undefined });
  return pageMetadata({
    title: `${p.name}${p.city ? ` في ${p.city}` : ""} - خدمات سيارات`,
    description: p.about || `${p.name}: خدمات سيارات${p.city ? ` في ${p.city}` : ""}. الخدمات والأسعار وساعات العمل والتقييمات.`,
    path,
    image: p.logo || undefined,
  });
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
