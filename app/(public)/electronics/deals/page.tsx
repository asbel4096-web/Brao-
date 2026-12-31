import type { Metadata } from "next";
import { MyDeals } from "@/components/electronics/my-deals";
import { ElectronicsGate } from "@/components/electronics/ui";

export const metadata: Metadata = { title: "عروضي ومزايداتي", robots: { index: false, follow: false } };

export default function Page() {
  return <ElectronicsGate><MyDeals /></ElectronicsGate>;
}
