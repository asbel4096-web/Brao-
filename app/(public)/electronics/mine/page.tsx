import type { Metadata } from "next";
import { MyProducts } from "@/components/electronics/lists";
import { ElectronicsGate } from "@/components/electronics/ui";

export const metadata: Metadata = { title: "إعلاناتي في الإلكترونيات", robots: { index: false, follow: false } };

export default function Page() {
  return <ElectronicsGate><MyProducts /></ElectronicsGate>;
}
