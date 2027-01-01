"use client";

import { Suspense, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loading } from "@/components/electronics/ui";
import { MerchantListings } from "@/components/merchant/listings";
import { useAuth } from "@/contexts/AuthContext";
import { useAllFeatureFlags } from "@/hooks/features/use-feature-flag";
import { useDashboardOpen } from "@/hooks/merchant/use-dashboard";

/** Every listing of the seller. While the dashboard is closed this page sends back to «متجري». */
export default function MerchantListingsPage() {
  const { user, loading } = useAuth();
  const open = useDashboardOpen(), { loaded } = useAllFeatureFlags();
  const router = useRouter();
  const away = loading ? null : !user ? "/login?redirect=/my-store/listings" : !open && loaded ? "/my-store" : null;
  useEffect(() => {
    if (away) router.replace(away);
  }, [away, router]);
  return (
    <section className="container max-w-3xl py-6 sm:py-8" dir="rtl">
      {user && open ? <Suspense fallback={<Loading />}><MerchantListings key={user.uid} uid={user.uid} /></Suspense> : <Loading />}
    </section>
  );
}
