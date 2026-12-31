import type { Metadata } from "next";
import { OfficePage } from "@/components/real-estate/package";
import { RealEstateGate } from "@/components/real-estate/ui";

export const metadata: Metadata = { title: "صفحة مكتب عقاري", robots: { index: false } };

export default function Page({ params }: { params: { handle: string } }) {
  return <RealEstateGate><OfficePage handle={params.handle} /></RealEstateGate>;
}
