import type { Metadata } from "next";
import { ProductSearch } from "@/components/electronics/browse";
import { ElectronicsGate } from "@/components/electronics/ui";

export const metadata: Metadata = { title: "البحث في الإلكترونيات", robots: { index: false, follow: true } };

export default function Page() {
  return <ElectronicsGate><ProductSearch /></ElectronicsGate>;
}
