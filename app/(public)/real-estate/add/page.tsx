import type { Metadata } from "next";
import { AddProperty } from "@/components/real-estate/property-form";
import { RealEstateGate } from "@/components/real-estate/ui";

export const metadata: Metadata = { title: "أضف عقارك" };

export default function Page() {
  return <RealEstateGate><AddProperty /></RealEstateGate>;
}
