import type { Metadata } from "next";
import { NewRequest } from "@/components/real-estate/requests";
import { RealEstateGate } from "@/components/real-estate/ui";

export const metadata: Metadata = { title: "اطلب عقاراً", robots: { index: false } };

export default function Page() {
  return <RealEstateGate><NewRequest /></RealEstateGate>;
}
