import type { Metadata } from "next";
import { AgentCardPage } from "@/components/real-estate/agent-form";
import { RealEstateGate } from "@/components/real-estate/ui";

export const metadata: Metadata = { title: "بطاقة المعلن" };

export default function Page() {
  return <RealEstateGate><AgentCardPage /></RealEstateGate>;
}
