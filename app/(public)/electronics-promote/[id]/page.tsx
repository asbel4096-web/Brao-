import type { Metadata } from "next";
import { PromoteProduct } from "@/components/electronics/promote";
import { ElectronicsGate } from "@/components/electronics/ui";

export const metadata: Metadata = { title: "ترويج المنتج", robots: { index: false, follow: false } };

export default function Page({ params }: { params: { id: string } }) {
  return <ElectronicsGate><PromoteProduct id={params.id} /></ElectronicsGate>;
}
