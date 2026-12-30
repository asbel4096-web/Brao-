import type { Metadata } from "next";
import { PropertyList } from "@/components/real-estate/browse";
import { RealEstateGate } from "@/components/real-estate/ui";

export const metadata: Metadata = { title: "قائمة العقارات" };

export default function Page() {
  return <RealEstateGate><PropertyList /></RealEstateGate>;
}
