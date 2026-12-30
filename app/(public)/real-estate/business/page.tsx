import type { Metadata } from "next";
import { BusinessPage } from "@/components/real-estate/business";
import { RealEstateGate } from "@/components/real-estate/ui";

export const metadata: Metadata = { title: "إثبات النشاط التجاري" };

export default function Page() {
  return <RealEstateGate><BusinessPage /></RealEstateGate>;
}
