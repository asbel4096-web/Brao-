import type { Metadata } from "next";
import { PropertyMapView } from "@/components/real-estate/browse";
import { RealEstateGate } from "@/components/real-estate/ui";

export const metadata: Metadata = { title: "خريطة العقارات" };

export default function Page() {
  return <RealEstateGate><PropertyMapView /></RealEstateGate>;
}
