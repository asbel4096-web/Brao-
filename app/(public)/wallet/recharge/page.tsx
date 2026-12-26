import type { Metadata } from "next";
import { RechargeCardPage } from "@/components/wallet/recharge-card-page";

/** «شحن المحفظة»: the QR printed on the recharge cards opens this page. GuestGate signs visitors in first. */
export const metadata: Metadata = {
  title: "شحن المحفظة",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <RechargeCardPage />;
}
