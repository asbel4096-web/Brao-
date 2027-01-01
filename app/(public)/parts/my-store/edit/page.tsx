import type { Metadata } from "next";
import { ShopFormPage } from "@/components/parts-stores/my/store-form";
import { PartsGate } from "@/components/parts-stores/ui";

export const metadata: Metadata = { title: "بيانات المحل", robots: { index: false, follow: false } };

export default function Page() {
  return <PartsGate><ShopFormPage /></PartsGate>;
}
