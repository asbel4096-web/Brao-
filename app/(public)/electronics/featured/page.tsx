import type { Metadata } from "next";
import { FeaturedProducts } from "@/components/electronics/browse";
import { ElectronicsGate } from "@/components/electronics/ui";

export const metadata: Metadata = { title: "الإعلانات المميزة في الإلكترونيات", alternates: { canonical: "/electronics/featured" } };

export default function Page() {
  return <ElectronicsGate><FeaturedProducts /></ElectronicsGate>;
}
