import type { Metadata } from "next";
import { BuyPackagePage } from "@/components/real-estate/package";
import { RealEstateGate } from "@/components/real-estate/ui";

export const metadata: Metadata = { title: "باقات المكاتب والشركات", robots: { index: false } };

export default function Page() {
  return <RealEstateGate><BuyPackagePage /></RealEstateGate>;
}
