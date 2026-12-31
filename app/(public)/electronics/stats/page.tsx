import type { Metadata } from "next";
import { StatsPage } from "@/components/electronics/stats-page";
import { ElectronicsGate } from "@/components/electronics/ui";

export const metadata: Metadata = { title: "إحصائياتي", robots: { index: false, follow: false } };

export default function Page() {
  return <ElectronicsGate><StatsPage /></ElectronicsGate>;
}
