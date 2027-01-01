import type { Metadata } from "next";
import { TrackPage } from "@/components/delivery/track-page";

/** The address is the key: search engines must not keep it, and no other site may learn it. */
export const metadata: Metadata = { title: "متابعة التوصيل", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function Page({ params }: { params: { token: string } }) {
  return <TrackPage token={params.token} />;
}
