import type { Metadata } from "next";
import { EditProject } from "@/components/real-estate/project-form";
import { RealEstateGate } from "@/components/real-estate/ui";

export const metadata: Metadata = { title: "تعديل المشروع", robots: { index: false } };

export default function Page({ params }: { params: { id: string } }) {
  return <RealEstateGate><EditProject id={params.id} /></RealEstateGate>;
}
