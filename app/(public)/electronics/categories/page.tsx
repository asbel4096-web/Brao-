import type { Metadata } from "next";
import { ElectronicsCategories } from "@/components/electronics/browse";
import { ElectronicsGate } from "@/components/electronics/ui";

export const metadata: Metadata = { title: "تصنيفات الإلكترونيات", alternates: { canonical: "/electronics/categories" } };

export default function Page() {
  return <ElectronicsGate><ElectronicsCategories /></ElectronicsGate>;
}
