import type { Metadata } from "next";
import { DeliveryHome } from "@/components/delivery/home";
import { DeliveryGate } from "@/components/delivery/ui";

export const metadata: Metadata = { title: "توصيل براتشو", robots: { index: false, follow: false } };

export default function Page() {
  return <DeliveryGate page="home"><DeliveryHome /></DeliveryGate>;
}
