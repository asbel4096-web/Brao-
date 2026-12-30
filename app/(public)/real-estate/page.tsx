import type { Metadata } from "next";
import { RealEstateHome } from "@/components/real-estate/browse";
import { RealEstateGate } from "@/components/real-estate/ui";

export const metadata: Metadata = { title: "العقارات" };

export default function Page() {
  return <RealEstateGate><RealEstateHome /></RealEstateGate>;
}
