import type { Metadata } from "next";
import { RequestDetails } from "@/components/real-estate/requests";
import { RealEstateGate } from "@/components/real-estate/ui";

export const metadata: Metadata = { title: "طلب عقار", robots: { index: false } };

export default function Page({ params }: { params: { id: string } }) {
  return <RealEstateGate><RequestDetails id={params.id} /></RealEstateGate>;
}
