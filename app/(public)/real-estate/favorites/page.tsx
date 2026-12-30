import type { Metadata } from "next";
import { FavoriteProperties } from "@/components/real-estate/lists";
import { RealEstateGate } from "@/components/real-estate/ui";

export const metadata: Metadata = { title: "العقارات المفضلة" };

export default function Page() {
  return <RealEstateGate><FavoriteProperties /></RealEstateGate>;
}
