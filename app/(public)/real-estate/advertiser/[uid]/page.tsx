import type { Metadata } from "next";
import { AdvertiserPage } from "@/components/real-estate/lists";
import { RealEstateGate } from "@/components/real-estate/ui";

export const metadata: Metadata = { title: "صفحة المعلن" };

export default function Page({ params }: { params: { uid: string } }) {
  return <RealEstateGate><AdvertiserPage uid={params.uid} /></RealEstateGate>;
}
