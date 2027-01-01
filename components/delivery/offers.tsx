"use client";

import { useState } from "react";
import { HandCoins, Star } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { LOAD_FAILED, Loading } from "@/components/electronics/ui";
import { useToast } from "@/contexts/ToastContext";
import { useOffers } from "@/hooks/delivery/use-delivery";
import { acceptOffer } from "@/lib/delivery/client";
import type { Offer } from "@/lib/delivery/core";
import { errorMessage } from "@/lib/electronics/client";
import { formatPrice } from "@/lib/utils";
import { Card } from "./ui";

/** What drivers ask for a pending order, the cheapest first. */
export function Offers({ orderId }: { orderId: string }) {
  const offers = useOffers(orderId, true), confirm = useConfirm(), toast = useToast();
  const [busy, setBusy] = useState(false);
  const accept = async (o: Offer) => {
    if (!(await confirm({ title: "قبول هذا العرض؟", message: `تدفع للسائق ${formatPrice(o.amount)}، وتُغلق العروض الأخرى.`, confirmLabel: "قبول العرض", tone: "info" }))) return;
    setBusy(true);
    try {
      await acceptOffer(orderId, o);
      toast.success("قُبل العرض. السائق في الطريق إلى الاستلام.");
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  return (
    <Card title="عروض السائقين">
      {offers.failed ? <p role="alert" className="text-sm font-bold text-rose-700 dark:text-rose-300">{LOAD_FAILED}</p> : offers.loading ? <Loading />
        : !offers.value?.length ? <p className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200"><HandCoins size={18} aria-hidden="true" /> لا عروض بعد</p> : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {offers.value.map((o) => (
              <li key={o.driverId} className="flex flex-wrap items-center gap-3 py-3">
                <span className="min-w-0 flex-1">
                  <bdi className="block break-words font-black text-slate-900 dark:text-white">{o.name}</bdi>
                  <span className="flex flex-wrap items-center gap-x-2 text-xs text-slate-600 dark:text-slate-300">
                    {o.vehicle}<Rating value={o.rating} /><span>يصل خلال {o.minutes} د</span>
                  </span>
                </span>
                <b className="text-brand-700 dark:text-brand-200">{formatPrice(o.amount)}</b>
                <button type="button" disabled={busy} onClick={() => void accept(o)} className="btn-primary min-h-11" aria-label={`قبول عرض ${o.name}`}>قبول</button>
              </li>
            ))}
          </ul>
        )}
    </Card>
  );
}
export const Rating = ({ value }: { value: number | null }) => value === null ? null : (
  <span className="inline-flex items-center gap-1 font-bold" aria-label={`التقييم ${value.toFixed(1)}`}><Star size={13} className="fill-amber-400 text-amber-500" aria-hidden="true" /> {value.toFixed(1)}</span>
);
