"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Ban, Check, Copy, Flag, KeyRound, Link2, Loader2, LockKeyhole, MessagesSquare, Package, Phone, RefreshCw, Star } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { LOAD_FAILED, LinkTile, Loading, Message, Retry } from "@/components/electronics/ui";
import { SmartImage } from "@/components/listing-images/smart-image";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useCode, useFix, useOrder } from "@/hooks/delivery/use-delivery";
import { useNow } from "@/hooks/electronics/use-electronics";
import { cancelOrder, newCode, openOrderChat, rateOrder, reportIssue, shareOrder } from "@/lib/delivery/client";
import {
  CATEGORIES, CATEGORY_NEEDS, GOODS, LIMITS, STEPS, STEP_NAMES, actionsOf, cancelText, isActive, isLate, isOver, placeText, reasonProblem, statusLabel, trackLink, type Order,
} from "@/lib/delivery/core";
import { errorMessage, readAccount } from "@/lib/electronics/client";
import { cn, formatPrice, timeAgo } from "@/lib/utils";
import { DeliveryMap } from "./delivery-map";
import { Offers, Rating } from "./offers";
import { Card, Head, StatusChip, clock } from "./ui";

export function OrderPage({ id }: { id: string }) {
  const { user } = useAuth();
  const order = useOrder(id);
  if (order.failed) return <Message icon={Package} text={LOAD_FAILED} action={<Retry onClick={() => window.location.reload()} />} />;
  if (!user || order.loading) return <Loading />;
  if (!order.value) return <Message icon={Package} text="هذا الطلب غير متاح لك. إن كنت سائقه فقد انتهى." />;
  return <><Head title="طلب توصيل" /><OrderBody key={id} order={order.value} uid={user.uid} /></>;
}

const Notice = ({ color, title, text }: { color: "red" | "orange" | "blue"; title: string; text?: string | null }) => (
  <div role="status" className={cn("flex items-start gap-3 rounded-2xl p-4 text-sm", {
    red: "bg-rose-50 text-rose-800 dark:bg-rose-900/30 dark:text-rose-100", orange: "bg-action-50 text-action-700 dark:bg-action-700/25 dark:text-action-100",
    blue: "bg-brand-50 text-brand-800 dark:bg-brand-900/40 dark:text-brand-100",
  }[color])}>
    <AlertTriangle size={19} className="mt-0.5 shrink-0" aria-hidden="true" />
    <span className="min-w-0"><b className="block">{title}</b>{text && <bdi className="block whitespace-pre-line break-words">{text}</bdi>}</span>
  </div>
);

function OrderBody({ order: o, uid }: { order: Order; uid: string }) {
  const toast = useToast(), confirm = useConfirm();
  const now = useNow(30_000) ?? 0;
  const may = actionsOf(o, uid), can = (a: (typeof may)[number]) => may.includes(a);
  const active = isActive(o), mine = o.customerId === uid;
  const code = useCode(o.id, mine && !isOver(o) && !o.erased);
  const fix = useFix(o.id, active && (mine || o.driverId === uid));
  const [asking, setAsking] = useState<"cancel" | "issue" | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (what: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await what();
      toast.success(done);
      setAsking(null);
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  const renew = async () => {
    if (await confirm({ title: "إصدار رمز جديد؟", message: "لن يعمل الرمز الحالي بعد ذلك.", confirmLabel: "رمز جديد", tone: "warning" })) await run(() => newCode(o.id), "هذا رمزك الجديد. لم يعد القديم يعمل.");
  };
  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusChip order={o} now={now} />
          {active && o.dueAt && !o.returning && <b className="text-sm text-slate-900 dark:text-white">الوصول المتوقع <span dir="ltr">{clock(o.dueAt)}</span></b>}
        </div>
        {o.status === "cancelled" ? (
          <p className="text-sm text-slate-700 dark:text-slate-200">
            {cancelText(o)}{o.cancelNote && <>: <bdi className="break-words">{o.cancelNote}</bdi></>}{o.goods && <b className="mt-1 block">{GOODS[o.goods]}</b>}
          </p>
        ) : <Steps status={o.status} />}
        {o.status === "pending" && !(o.noDriver && mine) && <p className="text-sm text-slate-700 dark:text-slate-200">{o.acceptsOffers ? "أبلغنا السائقين القريبين. يقبله أحدهم أو يرسل لك عرضاً." : "أبلغنا السائقين القريبين. ينتظر الطلب من يقبله."}</p>}
      </Card>

      {o.noDriver && mine && <Notice color="orange" title="لا يوجد سائق مناسب قربك الآن" text={`${CATEGORY_NEEDS[o.category]}\nيبقى طلبك ظاهراً للسائقين 24 ساعة، وقد يقبله أحدهم لاحقاً. إن كان نوع الطلب خطأً، ألغه وأنشئ طلباً جديداً.`} />}
      {active && o.returning && <Notice color="orange" title={mine ? "تعذّر التسليم، والسائق يعيد الغرض إليك" : "تعذّر التسليم، والغرض عائد إلى صاحبه"} text={[o.returning, mine && "أعطِ السائق الرمز حين تستلم غرضك."].filter(Boolean).join("\n")} />}
      {isLate(o, now) && <Notice color="red" title="تأخر هذا الطلب عن وقته" text={mine ? "اتصل بالسائق، أو بلّغ الإدارة عن مشكلة." : null} />}
      {active && o.delayReason && <Notice color="orange" title="بلّغ السائق عن تأخير" text={o.delayReason} />}
      {o.issue?.open && <Notice color="blue" title="الإدارة تتابع مشكلة في هذا الطلب" text={o.issue.text} />}
      {o.issue?.answer && <Notice color="blue" title="ردّ الإدارة على المشكلة" text={o.issue.answer} />}

      {o.driverId === uid && <LinkTile href="/delivery/driver" icon={Package} title="أنت سائق هذا الطلب" note="أكمله من تطبيق براتشو" />}
      {can("code") && (
        <Card title="رمز التسليم">
          {code.failed ? <p role="alert" className="text-sm font-bold text-rose-700 dark:text-rose-300">{LOAD_FAILED}</p> : code.loading || !code.value ? <Loading /> : (
            <>
              {code.value.locked ? <p role="alert" className="flex items-center gap-2 font-black text-rose-700 dark:text-rose-300"><LockKeyhole size={19} aria-hidden="true" /> قُفل الرمز بعد {LIMITS.pinTries} محاولات خاطئة</p>
                : <p dir="ltr" className="flex items-center justify-center gap-3 rounded-2xl bg-brand-900 py-4 text-4xl font-black tracking-[0.35em] text-white"><KeyRound size={24} aria-hidden="true" /> {code.value.code}</p>}
              <p className="text-sm text-slate-700 dark:text-slate-200">{code.value.locked ? "أصدر رمزاً جديداً وأعطه للمستلم." : "أعطه للمستلم. لا ترسله للسائق قبل وصول الغرض، فهو إثبات التسليم."}</p>
              <button type="button" disabled={busy} onClick={() => void renew()} className="btn-secondary"><RefreshCw size={17} aria-hidden="true" /> رمز جديد</button>
            </>
          )}
        </Card>
      )}
      {o.driver && <DriverCard order={o} uid={uid} contact={can("contact")} />}
      {!o.erased && (o.pickup.point || o.dropoff.point) && (
        <Card>
          <DeliveryMap pickup={o.pickup.point} dropoff={o.dropoff.point} driver={active ? fix.value?.point : null} />
          {active && mine && <p className="text-xs text-slate-600 dark:text-slate-300">{fix.value?.point && fix.value.at ? `آخر تحديث لمكان السائق: ${timeAgo(fix.value.at)}` : "لم يصل مكان السائق بعد"}</p>}
        </Card>
      )}
      {can("offers") && <Offers orderId={o.id} />}
      {can("rate") && <Rate order={o} />}
      <Proofs order={o} />
      <Details order={o} />
      {can("share") && code.value && <Share orderId={o.id} token={code.value.share} />}

      <div className="flex flex-wrap gap-2">
        {can("issue") && <button type="button" onClick={() => setAsking("issue")} className="btn-secondary"><Flag size={17} aria-hidden="true" /> بلّغ عن مشكلة</button>}
        {can("cancel") && <button type="button" onClick={() => setAsking("cancel")} className="btn-secondary !text-rose-700 dark:!text-rose-300"><Ban size={17} aria-hidden="true" /> إلغاء الطلب</button>}
      </div>
      <WordsSheet key={asking ?? ""} open={asking !== null} busy={busy} onClose={() => setAsking(null)}
        {...(asking === "cancel"
          ? { title: "إلغاء الطلب", label: "السبب", note: o.status === "accepted" ? "السائق في الطريق إليك. أخبره بالسبب." : undefined, yes: "إلغاء الطلب", danger: true, onSend: (w: string) => run(() => cancelOrder(o.id, w), "أُلغي الطلب") }
          : { title: "بلّغ عن مشكلة", label: "ما المشكلة؟", note: "تصل إلى إدارة براتشو، ويراها الطرف الآخر.", yes: "إرسال البلاغ", onSend: (w: string) => run(() => reportIssue(o.id, w), "وصل بلاغك إلى الإدارة") })} />
    </div>
  );
}

function Steps({ status }: { status: string }) {
  const at = STEPS.indexOf(status);
  return (
    <ol className="grid grid-cols-4 gap-1" aria-label={`الحالة: ${statusLabel({ status, returning: null })}`}>
      {STEPS.map((s, i) => (
        <li key={s} aria-current={i === at ? "step" : undefined} className="text-center">
          <span className={cn("mx-auto grid h-8 w-8 place-items-center rounded-full text-xs font-black", i <= at ? "bg-brand-700 text-white" : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-200")}>{i < at || status === "delivered" ? <Check size={16} aria-hidden="true" /> : i + 1}</span>
          <span className={cn("mt-1.5 block text-xs", i === at ? "font-black text-slate-950 dark:text-white" : "text-slate-600 dark:text-slate-300")}>{STEP_NAMES[s]}</span>
        </li>
      ))}
    </ol>
  );
}

function DriverCard({ order: o, uid, contact }: { order: Order; uid: string; contact: boolean }) {
  const router = useRouter(), toast = useToast();
  const [opening, setOpening] = useState(false);
  const chat = async () => {
    setOpening(true);
    try {
      if (!(await readAccount(o.driverId as string)).allowMessages) toast.warning("هذا السائق لا يستقبل رسائل حالياً");
      else return router.push(`/messages/${await openOrderChat(uid, o.driverId as string, o.id)}`);
    } catch {
      toast.error("تعذّر فتح المحادثة. تحقّق من اتصالك ثم حاول مجدداً.");
    }
    setOpening(false);
  };
  const d = o.driver!;
  return (
    <Card title="السائق">
      <div>
        <p className="flex flex-wrap items-center gap-2"><bdi className="break-words font-black text-slate-900 dark:text-white">{d.name}</bdi><Rating value={d.rating} /></p>
        <bdi className="text-sm text-slate-700 dark:text-slate-200">{d.vehicle}</bdi>
      </div>
      {contact && (
        <div className="flex gap-2 [&>*]:min-h-12 [&>*]:flex-1">
          {d.phone && <a href={`tel:${d.phone}`} className="btn-primary"><Phone size={18} aria-hidden="true" /> اتصال</a>}
          <button type="button" disabled={opening} onClick={() => void chat()} className="btn-secondary">{opening ? <Loader2 size={18} className="animate-spin" /> : <MessagesSquare size={18} aria-hidden="true" />} مراسلة</button>
        </div>
      )}
    </Card>
  );
}

function Rate({ order: o }: { order: Order }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const send = async (stars: number) => {
    setBusy(true);
    try {
      await rateOrder(o.id, stars);
      toast.success("شكراً على تقييمك");
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  return (
    <Card title={o.rating ? "تقييمك للسائق" : "كيف كان التوصيل؟"}>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" disabled={busy || o.rating !== null} onClick={() => void send(n)} aria-label={`${n} من 5`} aria-pressed={o.rating === n} className="grid h-12 w-12 place-items-center rounded-xl disabled:cursor-default">
            <Star size={30} className={n <= (o.rating ?? 0) ? "fill-amber-400 text-amber-500" : "text-slate-400"} />
          </button>
        ))}
      </div>
    </Card>
  );
}

export function Proofs({ order: o }: { order: Order }) {
  const all = [["عند الاستلام", o.pickupProof], ["عند التسليم", o.dropoffProof], ["عند الإرجاع", o.returnProof]].filter((p): p is [string, string] => !!p[1]);
  return all.length === 0 ? null : <Card title="صور الإثبات"><Pictures all={all} /></Card>;
}
const Pictures = ({ all }: { all: [string, string][] }) => (
  <ul className="flex flex-wrap gap-3">
    {all.map(([label, src]) => (
      <li key={src} className="w-32">
        <a href={src} target="_blank" rel="noopener noreferrer" className="relative block h-32 overflow-hidden rounded-2xl bg-slate-100 dark:bg-slate-800"><SmartImage src={src} alt={label} boxRatio={1} sizes="130px" /></a>
        <span className="mt-1 block text-center text-xs font-bold text-slate-700 dark:text-slate-200">{label}</span>
      </li>
    ))}
  </ul>
);

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex gap-4 py-2.5"><dt className="w-24 shrink-0 text-slate-600 dark:text-slate-300">{label}</dt><dd className="min-w-0 flex-1 break-words font-bold text-slate-900 dark:text-white">{children}</dd></div>
);
const person = (name: string | null, phone: string | null) => name && <><bdi>{name}</bdi>{phone && <> · <a href={`tel:${phone}`} dir="ltr" className="text-brand-700 underline dark:text-brand-200">{phone}</a></>}</>;
export function Details({ order: o }: { order: Order }) {
  const rows: [string, ReactNode][] = [
    ["النوع", CATEGORIES[o.category]], ["الاستلام", placeText(o.pickup)], ["يسلّمه", person(o.pickupName, o.pickupPhone)], ["التسليم", placeText(o.dropoff)], ["يستلمه", person(o.recipientName, o.recipientPhone)],
    ["أجرة التوصيل", formatPrice(o.price)], ["الدفع", o.payment], ["المعاينة", o.inspect && "يفحص المستلم الغرض قبل إعطاء الرمز"],
  ];
  return (
    <Card title="تفاصيل الطلب">
      <bdi className="block whitespace-pre-line break-words text-slate-900 dark:text-white">{o.description}</bdi>
      {o.images.length > 0 && <Pictures all={o.images.map((src, i) => [`صورة ${i + 1}`, src])} />}
      <dl className="divide-y divide-slate-100 text-sm dark:divide-slate-800">{rows.filter(([, v]) => v).map(([k, v]) => <Row key={k} label={k}>{v}</Row>)}</dl>
    </Card>
  );
}

function Share({ orderId, token }: { orderId: string; token: string | null }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const change = async (on: boolean) => {
    setBusy(true);
    try {
      await shareOrder(orderId, on);
      toast.success(on ? "أُنشئ رابط المتابعة" : "أُوقف الرابط");
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(trackLink(token as string));
      toast.success("نُسخ الرابط");
    } catch {
      toast.error("تعذّر النسخ");
    }
  };
  return (
    <Card title="رابط المتابعة">
      <p className="text-sm text-slate-700 dark:text-slate-200">يرى من يفتحه حالة الطلب ومكان السائق فقط، بلا عنوان ولا هاتف ولا رمز.</p>
      <div className="flex flex-wrap gap-2">
        {token ? (
          <>
            <button type="button" onClick={() => void copy()} className="btn-primary"><Copy size={17} aria-hidden="true" /> انسخ الرابط</button>
            <button type="button" disabled={busy} onClick={() => void change(false)} className="btn-secondary"><Ban size={17} aria-hidden="true" /> أوقف الرابط</button>
          </>
        ) : <button type="button" disabled={busy} onClick={() => void change(true)} className="btn-secondary"><Link2 size={17} aria-hidden="true" /> أنشئ الرابط</button>}
      </div>
    </Card>
  );
}

/** Asks for a few words and sends them. */
export function WordsSheet({ open, title, label, note, yes, danger = false, busy, onClose, onSend, children }: {
  open: boolean; title: string; label: string; note?: string; yes: string; danger?: boolean; busy: boolean; onClose: () => void; onSend: (words: string) => void; children?: ReactNode;
}) {
  const [words, setWords] = useState("");
  const problem = reasonProblem(words);
  return (
    <Sheet open={open} title={title} onClose={onClose} busy={busy}>
      <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), !problem && onSend(words.trim()))}>
        {children}
        <label className="block">
          <span className="label">{label}</span>
          <textarea className="input" rows={4} maxLength={LIMITS.reason} value={words} onChange={(e) => setWords(e.target.value)} />
          {note && <span className="mt-1.5 block text-xs text-slate-600 dark:text-slate-300">{note}</span>}
        </label>
        <button type="submit" disabled={!!problem || busy} className={cn(danger ? "btn-danger" : "btn-primary", "min-h-12 w-full")}>{words && problem ? problem : yes}</button>
      </form>
    </Sheet>
  );
}
