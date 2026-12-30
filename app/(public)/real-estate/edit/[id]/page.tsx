import type { Metadata } from "next";
import { EditProperty } from "@/components/real-estate/property-form";
import { RealEstateGate } from "@/components/real-estate/ui";

export const metadata: Metadata = { title: "تعديل العقار", robots: { index: false } };

export default function Page({ params }: { params: { id: string } }) {
  return <RealEstateGate><EditProperty id={params.id} /></RealEstateGate>;
}
