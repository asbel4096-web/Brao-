import type { Metadata } from "next";
import { AddProduct } from "@/components/electronics/product-form";
import { ElectronicsGate } from "@/components/electronics/ui";

export const metadata: Metadata = { title: "أضف منتجك", robots: { index: false, follow: false } };

export default function Page() {
  return <ElectronicsGate><AddProduct /></ElectronicsGate>;
}
