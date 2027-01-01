"use client";

import { useState } from "react";
import Link from "next/link";
import { Package } from "lucide-react";
import { Chip, LOAD_FAILED, Loading, Message, Retry } from "@/components/electronics/ui";
import { RED, useCanReview } from "@/components/electronics/staff-tools";
import { useToast } from "@/contexts/ToastContext";
import { useNow, useRead } from "@/hooks/electronics/use-electronics";
import { GOODS, cancelText, isLate, type Order } from "@/lib/delivery/core";
import { DESK, asksGoods, orderDecisions, type OrderDecision, type OrderEvent } from "@/lib/delivery/staff";
import { cancelAsStaff, readOrder, resolveIssue } from "@/lib/delivery/staff-client";
import { errorMessage, readAccount } from "@/lib/electronics/client";
import { DeliveryMap } from "../delivery-map";
import { Details, Proofs, WordsSheet } from "../order-page";
import { Card, StatusChip } from "../ui";
import { Back } from "./drivers";

const when = (ms: number | null) => (ms ? new Date(ms).toLocaleString("ar-LY", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "");

/** An order from its beginning to now, and what staff decide about it. */
export function OrderAudit({ id }: { id: string }) {
  const read = useRead(`staff delivery order ${id}`, () => readOrder(id));
  return (
    <div className="max-w-3xl space-y-4" dir="rtl">
      <Back />
      {read.failed ? <Message icon={Package} text={LOAD_FAILED} action={<Retry onClick={read.retry} />} /> : read.loading ? <Loading />
        : !read.value ? <Message icon={Package} text="لا يوجد طلب بهذا الرقم" /> : <AuditBody {...read.value} onDone={read.retry} />}
    </div>
  );
}

const Person = ({ label, uid, href }: { label: string; uid: string; href: string }) => {
  const name = useRead(`account ${uid}`, () => readAccount(uid)).value?.name;
  return <p className="text-sm">{label}: <Link href={href} className="font-bold text-brand-700 underline dark:text-brand-200"><bdi>{name || uid}</bdi></Link></p>;
};

function AuditBody({ order: o, events, onDone }: { order: Order; events: OrderEvent[]; onDone: () => void }) {
  const toast = useToast(), now = useNow(60_000) ?? 0;
  const reviewer = useCanReview(o.customerId);
  const [asking, setAsking] = useState<OrderDecision | null>(null);
  const [goods, setGoods] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async (words: string) => {
    if (asking === "cancel" && asksGoods(o) && !goods) return toast.warning("اختر أين الغرض الآن");
    setBusy(true);
    try {
      await (asking === "resolve" ? resolveIssue(o.id, words) : cancelAsStaff(o.id, words, asksGoods(o) ? goods : null));
      toast.success(asking === "resolve" ? "أُغلقت المشكلة وأُبلغ الطرفان" : "أُلغي الطلب وأُبلغ الطرفان");
      setAsking(null);
      onDone();
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-black text-slate-900 dark:text-white">طلب توصيل</h1><StatusChip order={o} now={now} />
        {isLate(o, now) && <b className="text-sm text-rose-700 dark:text-rose-300">متأخر عن {when(o.dueAt)}</b>}{o.trial && <b className="text-sm text-slate-600 dark:text-slate-300">تجربة</b>}
      </div>
      {o.status === "cancelled" && <p className="text-sm font-bold">{cancelText(o)}{o.cancelNote && <>: <bdi>{o.cancelNote}</bdi></>}{o.goods && ` · ${GOODS[o.goods]}`}</p>}
      {o.issue && (
        <Card title={o.issue.open ? (o.issue.urgent ? "مشكلة مفتوحة عاجلة" : "مشكلة مفتوحة") : "مشكلة أُغلقت"}>
          <bdi className="block whitespace-pre-line break-words text-sm">{o.issue.text}</bdi>{o.issue.answer && <p className="break-words text-sm font-bold">الرد: <bdi>{o.issue.answer}</bdi></p>}
        </Card>
      )}
      {o.delayReason && <p className="text-sm font-bold text-action-700 dark:text-action-200">سبب التأخير: <bdi>{o.delayReason}</bdi></p>}
      <Card title="الطرفان">
        <Person label="صاحب الطلب" uid={o.customerId} href={`/traders/${encodeURIComponent(o.customerId)}`} />
        {o.driverId ? <Person label="السائق" uid={o.driverId} href={`${DESK}?driver=${encodeURIComponent(o.driverId)}`} /> : <p className="text-sm">لا سائق بعد</p>}
        {o.driver?.phone && <p className="text-sm">هاتف السائق: <a href={`tel:${o.driver.phone}`} dir="ltr" className="font-bold text-brand-700 underline dark:text-brand-200">{o.driver.phone}</a></p>}
      </Card>
      {reviewer ? orderDecisions(o).length > 0 && (
        <div className="flex flex-wrap gap-2">
          {orderDecisions(o).map((d) => <button key={d} type="button" onClick={() => setAsking(d)} className={d === "resolve" ? "btn-success" : RED}>{d === "resolve" ? "أغلق المشكلة بردّ" : "ألغِ الطلب"}</button>)}
        </div>
      ) : <p className="text-sm font-bold">هذا طلبك. يتابعه مدير آخر.</p>}
      <Proofs order={o} />
      {(o.pickup.point || o.dropoff.point) && <Card><DeliveryMap pickup={o.pickup.point} dropoff={o.dropoff.point} /></Card>}
      <Details order={o} />
      <Card title="ما حدث">
        <ol className="space-y-3 border-r-2 border-brand-200 pr-4 dark:border-brand-800">
          {events.map((e) => (
            <li key={e.id} className="text-sm">
              <b className="block text-slate-900 dark:text-white">{e.what}</b>{e.reason && <bdi className="block break-words text-slate-800 dark:text-slate-100">{e.reason}</bdi>}
              <span className="text-xs text-slate-600 dark:text-slate-300">{[e.who, when(e.at)].filter(Boolean).join(" · ")}</span>
            </li>
          ))}
        </ol>
      </Card>
      <WordsSheet key={asking ?? ""} open={asking !== null} busy={busy} onClose={() => setAsking(null)} onSend={(w) => void send(w)} danger={asking === "cancel"}
        title={asking === "resolve" ? "إغلاق المشكلة" : "إلغاء الطلب"} label={asking === "resolve" ? "ردّ الإدارة" : "السبب"} note="يصل إلى صاحب الطلب والسائق." yes={asking === "resolve" ? "إغلاق المشكلة" : "إلغاء الطلب"}>
        {asking === "cancel" && asksGoods(o) && (
          <div role="group" aria-label="أين الغرض الآن؟"><p className="label">أين الغرض الآن؟</p><div className="flex flex-wrap gap-2">{Object.entries(GOODS).map(([k, v]) => <Chip key={k} selected={goods === k} onClick={() => setGoods(k)}>{v}</Chip>)}</div></div>
        )}
      </WordsSheet>
    </>
  );
}
