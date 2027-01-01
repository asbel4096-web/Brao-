import type { Metadata } from "next";
import { ItemFormPage } from "@/components/parts-stores/my/item-form";
import { PartsGate } from "@/components/parts-stores/ui";

export const metadata: Metadata = { title: "قطعة في محلي", robots: { index: false, follow: false } };

export default function Page() {
  return <PartsGate><ItemFormPage /></PartsGate>;
}
