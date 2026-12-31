import type { Metadata } from "next";
import { StoreEditPage } from "@/components/electronics/my-store";
import { ElectronicsGate } from "@/components/electronics/ui";

export const metadata: Metadata = { title: "بيانات المتجر", robots: { index: false, follow: false } };

export default function Page() {
  return <ElectronicsGate><StoreEditPage /></ElectronicsGate>;
}
