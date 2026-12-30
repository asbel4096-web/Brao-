import type { Metadata } from "next";
import { PromoteProperty } from "@/components/real-estate/promote";
import { RealEstateGate } from "@/components/real-estate/ui";

export const metadata: Metadata = { title: "تمييز الإعلان", robots: { index: false } };

export default function Page({ params }: { params: { id: string } }) {
  return <RealEstateGate><PromoteProperty id={params.id} /></RealEstateGate>;
}
