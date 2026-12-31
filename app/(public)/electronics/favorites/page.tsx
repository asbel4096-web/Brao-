import type { Metadata } from "next";
import { FavoriteProducts } from "@/components/electronics/lists";
import { ElectronicsGate } from "@/components/electronics/ui";

export const metadata: Metadata = { title: "الإلكترونيات المفضلة", robots: { index: false, follow: false } };

export default function Page() {
  return <ElectronicsGate><FavoriteProducts /></ElectronicsGate>;
}
