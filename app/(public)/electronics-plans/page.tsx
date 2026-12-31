import type { Metadata } from "next";
import { PlansPage } from "@/components/electronics/plans";
import { ElectronicsGate } from "@/components/electronics/ui";

export const metadata: Metadata = { title: "اشتراك المتجر", robots: { index: false, follow: false } };

export default function Page() {
  return <ElectronicsGate><PlansPage /></ElectronicsGate>;
}
