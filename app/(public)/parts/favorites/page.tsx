import type { Metadata } from "next";
import { FavoriteParts } from "@/components/parts-stores/item-page";
import { PartsGate } from "@/components/parts-stores/ui";

export const metadata: Metadata = { title: "القطع المفضلة", robots: { index: false, follow: false } };

export default function Page() {
  return <PartsGate><FavoriteParts /></PartsGate>;
}
