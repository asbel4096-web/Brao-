import type { Metadata } from "next";
import { PackagePage } from "@/components/real-estate/package";
import { RealEstateGate } from "@/components/real-estate/ui";

export const metadata: Metadata = { title: "باقة مكتبك", robots: { index: false } };

export default function Page() {
  return <RealEstateGate><PackagePage /></RealEstateGate>;
}
