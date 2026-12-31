import type { Metadata } from "next";
import { StoreBadgePage } from "@/components/electronics/my-store";
import { ElectronicsGate } from "@/components/electronics/ui";

export const metadata: Metadata = { title: "توثيق المتجر", robots: { index: false, follow: false } };

export default function Page() {
  return <ElectronicsGate><StoreBadgePage /></ElectronicsGate>;
}
