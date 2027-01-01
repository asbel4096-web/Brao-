import type { Metadata } from "next";
import { DriverInApp } from "@/components/delivery/driver-in-app";
import { DeliveryGate } from "@/components/delivery/ui";

export const metadata: Metadata = { title: "صفحة السائق", robots: { index: false, follow: false } };

export default function Page() {
  return <DeliveryGate><DriverInApp /></DeliveryGate>;
}
