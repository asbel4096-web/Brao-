import type { Metadata } from "next";
import { MyProperties } from "@/components/real-estate/lists";
import { RealEstateGate } from "@/components/real-estate/ui";

export const metadata: Metadata = { title: "إعلاناتي العقارية" };

export default function Page() {
  return <RealEstateGate><MyProperties /></RealEstateGate>;
}
