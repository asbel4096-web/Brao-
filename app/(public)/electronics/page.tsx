import type { Metadata } from "next";
import { ElectronicsHome } from "@/components/electronics/browse";
import { ElectronicsGate } from "@/components/electronics/ui";

export const metadata: Metadata = { title: "الإلكترونيات", description: "سوق الإلكترونيات في ليبيا: هواتف وحواسيب وأجهزة منزلية وطاقة شمسية، جديدة ومستعملة، من الأفراد والمتاجر.", alternates: { canonical: "/electronics" } };

export default function Page() {
  return <ElectronicsGate><ElectronicsHome /></ElectronicsGate>;
}
