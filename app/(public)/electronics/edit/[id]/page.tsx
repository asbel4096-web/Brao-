import type { Metadata } from "next";
import { EditProduct } from "@/components/electronics/product-form";
import { ElectronicsGate } from "@/components/electronics/ui";

export const metadata: Metadata = { title: "تعديل المنتج", robots: { index: false, follow: false } };

export default function Page({ params }: { params: { id: string } }) {
  return <ElectronicsGate><EditProduct id={params.id} /></ElectronicsGate>;
}
