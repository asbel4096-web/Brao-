import type { Metadata } from "next";
import { MyStorePage } from "@/components/electronics/my-store";
import { ElectronicsGate } from "@/components/electronics/ui";

export const metadata: Metadata = { title: "متجري", robots: { index: false, follow: false } };

export default function Page() {
  return <ElectronicsGate><MyStorePage /></ElectronicsGate>;
}
