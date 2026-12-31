import type { Metadata } from "next";
import { RequestsPage } from "@/components/real-estate/requests";
import { RealEstateGate } from "@/components/real-estate/ui";

export const metadata: Metadata = { title: "طلبات العقارات", robots: { index: false } };

export default function Page() {
  return <RealEstateGate><RequestsPage /></RealEstateGate>;
}
