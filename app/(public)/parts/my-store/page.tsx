import type { Metadata } from "next";
import { MyShopPage } from "@/components/parts-stores/my/dashboard";
import { PartsGate } from "@/components/parts-stores/ui";

export const metadata: Metadata = { title: "محلي", robots: { index: false, follow: false } };

export default function Page() {
  return <PartsGate><MyShopPage /></PartsGate>;
}
