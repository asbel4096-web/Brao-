import type { Metadata } from "next";
import { StoresList } from "@/components/electronics/stores";
import { ElectronicsGate } from "@/components/electronics/ui";

export const metadata: Metadata = { title: "متاجر الإلكترونيات", alternates: { canonical: "/electronics/stores" } };

export default function Page() {
  return <ElectronicsGate><StoresList /></ElectronicsGate>;
}
