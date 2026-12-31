import type { Metadata } from "next";
import { ProductList } from "@/components/electronics/browse";
import { ElectronicsGate } from "@/components/electronics/ui";

export const metadata: Metadata = { title: "منتجات الإلكترونيات" };

export default function Page() {
  return <ElectronicsGate><ProductList /></ElectronicsGate>;
}
