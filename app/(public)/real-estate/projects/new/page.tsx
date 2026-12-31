import type { Metadata } from "next";
import { NewProject } from "@/components/real-estate/project-form";
import { RealEstateGate } from "@/components/real-estate/ui";

export const metadata: Metadata = { title: "مشروع سكني جديد", robots: { index: false } };

export default function Page() {
  return <RealEstateGate><NewProject /></RealEstateGate>;
}
