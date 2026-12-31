import type { Metadata } from "next";
import { ProjectsPage } from "@/components/real-estate/projects";
import { RealEstateGate } from "@/components/real-estate/ui";

export const metadata: Metadata = { title: "المشاريع السكنية" };

export default function Page() {
  return <RealEstateGate><ProjectsPage /></RealEstateGate>;
}
