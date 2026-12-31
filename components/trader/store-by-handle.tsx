"use client";

/**
 * F06 — bratshocar.com/@{handle} (next.config rewrite → /store/{handle}). The handle is a reserved
 * username (usernames/{handle} → uid); the page is the same showroom store as /traders/{uid}.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { StaffMerchant } from "@/components/merchant/page";
import { TraderStorefront } from "@/components/trader/trader-storefront";
import { normalizeHandle } from "@/lib/storefront/core";
import { resolveStoreHandle } from "@/lib/storefront/client";

/** Used when the server could not look the handle up; the browser then does it, as before. */
export function StoreByHandle() {
  const params = useParams<{ handle: string }>();
  const handle = normalizeHandle(params.handle);
  const [state, setState] = useState<{ uid: string | null; done: boolean }>({ uid: null, done: false });

  useEffect(() => {
    let live = true;
    if (!handle) {
      setState({ uid: null, done: true });
      return;
    }
    resolveStoreHandle(handle)
      .then((uid) => live && setState({ uid, done: true }))
      .catch(() => live && setState({ uid: null, done: true }));
    return () => {
      live = false;
    };
  }, [handle]);

  if (!state.done) {
    return (
      <section className="container py-6 sm:py-8">
        <div className="space-y-6">
          <div className="skeleton h-64 w-full rounded-[32px]" />
          <div className="skeleton h-96 w-full rounded-[32px]" />
        </div>
      </section>
    );
  }

  if (!state.uid || !handle) {
    return (
      <section className="container py-16 sm:py-24" dir="rtl">
        <div className="mx-auto flex max-w-md flex-col items-center text-center">
          <h1 className="text-xl font-black text-slate-900 dark:text-white sm:text-2xl">لم يتم العثور على المعرض</h1>
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            تأكّد من الرابط — قد يكون المعرض غيّر اسمه أو لم يعد متاحاً.
          </p>
          <Link href="/traders" className="btn-primary mt-6 inline-flex">
            تصفّح المعارض
          </Link>
        </div>
      </section>
    );
  }

  return <StaffMerchant uid={state.uid}><TraderStorefront uid={state.uid} handle={handle} /></StaffMerchant>;
}
