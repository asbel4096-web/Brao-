"use client";

import { useParams } from "next/navigation";
import { TraderStorefront } from "@/components/trader/trader-storefront";

export default function TraderPage() {
  const params = useParams<{ uid: string }>();
  return <TraderStorefront uid={params.uid} />;
}
