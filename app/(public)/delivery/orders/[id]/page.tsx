import type { Metadata } from "next";
import { OrderPage } from "@/components/delivery/order-page";
import { DeliveryGate } from "@/components/delivery/ui";

export const metadata: Metadata = { title: "طلب توصيل", robots: { index: false, follow: false } };

export default function Page({ params }: { params: { id: string } }) {
  return <DeliveryGate page="order"><OrderPage id={params.id} /></DeliveryGate>;
}
