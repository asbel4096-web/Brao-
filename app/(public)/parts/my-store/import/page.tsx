import type { Metadata } from "next";
import { ExcelPage } from "@/components/parts-stores/my/excel";
import { PartsGate } from "@/components/parts-stores/ui";

export const metadata: Metadata = { title: "قطع المحل من ملف Excel", robots: { index: false, follow: false } };

export default function Page() {
  return <PartsGate><ExcelPage /></PartsGate>;
}
