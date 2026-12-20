"use client";

/**
 * F02 — the listing's 60-day lifetime, for its owner (my-listings card + listing page).
 * «تجديد» writes renewedAt like the app; the server (onListingExpiryWrite) restarts the 60 days and
 * republishes an expired listing. The end date itself is server-only (rules).
 */
import { useState } from "react";
import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { CalendarClock, CalendarX, RefreshCw } from "lucide-react";
import { db } from "@/lib/firebase";
import type { Listing } from "@/lib/types";
import { expiryView, toMillis } from "@/lib/listing-expiry/expiry";

export function ListingExpiryBar({ listing, variant = "card" }: { listing: Listing; variant?: "card" | "panel" }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const v = expiryView(listing as Listing & { expiresAt?: unknown }, Date.now());
  if (!v) return null;
  // On the listing page only the renew prompt matters; the card always shows the end date.
  if (variant === "panel" && !v.prompt) return null;

  const end = toMillis((listing as { expiresAt?: unknown }).expiresAt);
  const endText = end ? new Date(end).toLocaleDateString("ar-LY", { day: "numeric", month: "long" }) : "";

  const renew = async () => {
    if (busy || done) return;
    setBusy(true);
    setMsg(null);
    try {
      await updateDoc(doc(db, "listings", listing.id), { renewedAt: serverTimestamp(), updatedAt: serverTimestamp() });
      setDone(true);
      setMsg(v.expired ? "جُدِّد الإعلان، ويعود للظهور 60 يوماً" : "جُدِّد الإعلان 60 يوماً");
    } catch {
      setMsg("تعذّر التجديد، حاول مرة أخرى");
    } finally {
      setBusy(false);
    }
  };

  const tone = v.expired ? "rose" : v.urgent ? "amber" : "slate";
  const Icon = v.expired ? CalendarX : CalendarClock;

  return (
    <div
      className={`mt-3 rounded-2xl border p-3 ${
        tone === "rose"
          ? "border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30"
          : tone === "amber"
            ? "border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30"
            : "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/40"
      }`}
    >
      <div className="flex items-center gap-2 text-sm font-black text-slate-800 dark:text-slate-100">
        <Icon size={16} className={tone === "rose" ? "text-rose-600" : tone === "amber" ? "text-amber-600" : "text-slate-500"} />
        {v.prompt ? v.title : `ينتهي الإعلان ${endText}`}
      </div>
      {v.prompt && (
        <p className="mt-1 text-xs leading-6 text-slate-600 dark:text-slate-300">
          {v.expired ? "لا يظهر للزوار الآن. جدّده ليعود للظهور 60 يوماً." : "جدّده الآن ليبقى ظاهراً 60 يوماً من اليوم."}
        </p>
      )}
      {v.prompt && (
        <button
          type="button"
          disabled={busy || done}
          onClick={renew}
          className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] py-2.5 text-sm font-black text-white disabled:opacity-60"
        >
          <RefreshCw size={15} /> {done ? "تم التجديد" : "تجديد الإعلان 60 يوماً"}
        </button>
      )}
      {msg && <p className="mt-2 text-xs font-bold text-slate-700 dark:text-slate-200" role="status">{msg}</p>}
    </div>
  );
}
