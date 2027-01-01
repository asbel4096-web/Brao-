"use client";

import { Package } from "lucide-react";
import { LOAD_FAILED, Loading, Message, Retry } from "@/components/electronics/ui";
import { useTrack } from "@/hooks/delivery/use-delivery";
import { useNow } from "@/hooks/electronics/use-electronics";
import { statusLabel } from "@/lib/delivery/core";
import { timeAgo } from "@/lib/utils";
import { DeliveryMap } from "./delivery-map";
import { Card, Page, clock } from "./ui";

/** What the one who waits for the goods sees: where they are, and nothing about anybody. */
export function TrackPage({ token }: { token: string }) {
  const { track: t, gone, failed, retry } = useTrack(token);
  useNow(30_000);
  if (gone) return <Page><Message icon={Package} text="انتهى هذا الرابط أو أُوقف" /></Page>;
  if (!t) return <Page>{failed ? <Message icon={Package} text={LOAD_FAILED} action={<Retry onClick={retry} />} /> : <Loading />}</Page>;
  return (
    <Page>
      <h1 className="mb-5 text-2xl font-black text-slate-950 dark:text-white">متابعة التوصيل</h1>
      <Card>
        <p className="text-xl font-black text-brand-700 dark:text-brand-200">{statusLabel({ status: t.status, returning: null })}</p>
        {t.driver && <p className="text-sm text-slate-700 dark:text-slate-200">السائق <bdi className="font-bold">{t.driver}</bdi>{t.vehicle && ` · ${t.vehicle}`}</p>}
        {t.dueAt && <p className="text-sm font-bold text-slate-900 dark:text-white">الوصول المتوقع <span dir="ltr">{clock(t.dueAt)}</span></p>}
        {t.point ? <><DeliveryMap driver={t.point} />{t.at && <p className="text-xs text-slate-600 dark:text-slate-300">آخر تحديث لمكان السائق: {timeAgo(t.at)}</p>}</>
          : <p className="text-sm text-slate-700 dark:text-slate-200">{t.status === "pending" ? "لم يقبله سائق بعد" : "لم يصل مكان السائق بعد"}</p>}
        {failed && <p role="alert" className="flex flex-wrap items-center gap-3 text-sm font-bold text-rose-700 dark:text-rose-300">{LOAD_FAILED} <Retry onClick={retry} /></p>}
      </Card>
    </Page>
  );
}
