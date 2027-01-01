"use client";

/**
 * F08 — «اطلب قطعة»: my requests (buyer), requests open for offers (sellers), my offers.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { MessageSquareQuote, Plus } from "lucide-react";
import { Photo } from "@/components/listing-images/photo";
import { useAuth } from "@/contexts/AuthContext";
import { carLine, OFFER_STATUSES, PART_CONDITIONS, PART_REQUEST_STATUSES, STATUS_TONE, type PartRequest } from "@/lib/part-requests/core";
import { watchMyRequests, watchMySellerOffers, watchOpenRequests, type SellerOfferRow } from "@/lib/part-requests/client";
import { formatPrice } from "@/lib/utils";

type Tab = "mine" | "open" | "offers";
const TABS: [Tab, string][] = [
  ["mine", "طلباتي"],
  ["open", "طلبات التجار"],
  ["offers", "عروضي"],
];

export default function PartRequestsPage() {
  const { user } = useAuth() as any;
  const [tab, setTab] = useState<Tab>("mine");
  const [rows, setRows] = useState<PartRequest[] | null>(null);
  const [offers, setOffers] = useState<SellerOfferRow[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!user) return;
    setError(false);
    if (tab === "offers") {
      setOffers(null);
      return watchMySellerOffers(user.uid, setOffers, () => setError(true));
    }
    setRows(null);
    const fn = tab === "mine" ? watchMyRequests : watchOpenRequests;
    return fn(user.uid, setRows, () => setError(true));
  }, [user, tab]);

  return (
    <section className="container max-w-3xl py-6 sm:py-8" dir="rtl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">اطلب قطعة</h1>
          <p className="mt-1 text-sm text-slate-500">اكتب القطعة التي تبحث عنها، ويرسل لك التجار عروض أسعار تقارن بينها.</p>
        </div>
        {user && (
          <Link href="/part-requests/new" className="btn-primary inline-flex h-11 shrink-0 items-center gap-2 px-4 text-sm">
            <Plus className="h-4 w-4" /> طلب جديد
          </Link>
        )}
      </div>

      {!user ? (
        <div className="mt-8 rounded-3xl border border-slate-200 p-6 text-center dark:border-slate-800">
          <MessageSquareQuote className="mx-auto h-10 w-10 text-blue-600" />
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">سجّل الدخول لطلب قطعة أو لإرسال عروض للمشترين.</p>
          <Link href="/login?redirect=/part-requests" className="btn-primary mt-4 inline-flex h-11 items-center px-5 text-sm">
            تسجيل الدخول
          </Link>
        </div>
      ) : (
        <>
          <div className="mt-5 inline-flex rounded-2xl border border-slate-200 p-1 dark:border-slate-800" role="tablist">
            {TABS.map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={`rounded-xl px-4 py-2 text-sm font-bold ${tab === k ? "bg-blue-600 text-white" : "text-slate-600 dark:text-slate-300"}`}
              >
                {label}
              </button>
            ))}
          </div>

          {error && <p className="mt-4 text-sm text-rose-600">تعذّر التحميل. حاول مجدداً.</p>}

          {tab === "offers" ? (
            offers === null ? (
              !error && <div className="skeleton mt-4 h-24 w-full rounded-3xl" />
            ) : offers.length === 0 ? (
              <p className="mt-6 text-sm text-slate-500">لم ترسل أي عرض بعد. تصفّح «طلبات التجار».</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {offers.map((o) => (
                  <li key={o.requestId}>
                    <Link href={`/part-requests/${o.requestId}`} className="block rounded-3xl border border-slate-200 p-4 hover:border-blue-300 dark:border-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-slate-900 dark:text-white">{o.partName}</span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {OFFER_STATUSES[o.offerStatus] ?? o.offerStatus}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">{[o.car, o.buyerCity].filter(Boolean).join(" · ")}</p>
                      <p className="mt-1 text-sm font-bold text-blue-700 dark:text-blue-300">{formatPrice(o.price)}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            )
          ) : rows === null ? (
            !error && <div className="skeleton mt-4 h-24 w-full rounded-3xl" />
          ) : rows.length === 0 ? (
            <p className="mt-6 text-sm text-slate-500">
              {tab === "mine" ? "لا توجد طلبات بعد. اضغط «طلب جديد»." : "لا توجد طلبات مفتوحة حالياً."}
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {rows.map((r) => (
                <li key={r.id}>
                  <Link href={`/part-requests/${r.id}`} className="flex gap-3 rounded-3xl border border-slate-200 p-4 hover:border-blue-300 dark:border-slate-800">
                    {r.imageUrl && <Photo src={r.imageUrl} size={64} alt="" className="h-16 w-16 shrink-0 rounded-2xl object-cover" />}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-black text-slate-900 dark:text-white">{r.partName}</span>
                        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_TONE[r.status] ?? ""}`}>
                          {PART_REQUEST_STATUSES[r.status] ?? r.status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {[carLine(r), r.city, PART_CONDITIONS[r.condition]].filter(Boolean).join(" · ")}
                      </p>
                      {tab === "mine" && <p className="mt-1 text-xs font-bold text-slate-700 dark:text-slate-300">{r.offersCount} عرض</p>}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
