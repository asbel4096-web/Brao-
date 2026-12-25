"use client";

import { useState } from "react";
import { useToast } from "@/contexts/ToastContext";
import { requestListingInfo } from "@/lib/whatsapp/callables";
import { noteError } from "@/lib/whatsapp/core";

/** Asks the seller for missing information. The listing's status does not change. */
export function ListingInfoDialog({ listing, onClose }: { listing: { id: string; title?: string }; onClose: () => void }) {
  const toast = useToast();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const invalid = noteError(note);

  const send = async () => {
    setBusy(true);
    try {
      const r = await requestListingInfo({ listingId: listing.id, note: note.trim() });
      if (r.notified) toast.success("وصل طلبك إلى البائع.");
      else toast.error("أوقف البائع إشعارات الإعلانات، فلم يصله الطلب.");
      onClose();
    } catch (e: any) {
      toast.error(e?.message || "تعذّر إرسال الطلب.");
      setBusy(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="info-title" onClick={onClose}
      className="fixed inset-0 z-[110] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl bg-white p-5 dark:bg-slate-900 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <h2 id="info-title" className="text-lg font-black dark:text-white">طلب معلومات من البائع</h2>
        <p className="mt-1 text-sm text-slate-500">«{listing.title || "إعلان"}» يبقى معلّقاً حتى يعدّله البائع.</p>
        <label className="label mt-4" htmlFor="info-note">ما المطلوب؟</label>
        <textarea id="info-note" autoFocus className="input min-h-28" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="أضف صورة واضحة للوحة العدادات" />
        {note && invalid && <p className="mt-1 text-xs text-rose-600">{invalid}</p>}
        <div className="mt-4 flex gap-2">
          <button type="button" className="btn-primary flex-1" disabled={busy || !!invalid} onClick={send}>{busy ? "جارٍ الإرسال…" : "إرسال الطلب"}</button>
          <button type="button" className="btn-secondary" onClick={onClose}>إلغاء</button>
        </div>
      </div>
    </div>
  );
}
