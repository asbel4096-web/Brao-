import type { Metadata } from "next";
import { NewOrder } from "@/components/delivery/order-form";
import { DeliveryGate } from "@/components/delivery/ui";

export const metadata: Metadata = { title: "طلب توصيل", robots: { index: false, follow: false } };

export default function Page() {
  return <DeliveryGate><NewOrder /></DeliveryGate>;
}
