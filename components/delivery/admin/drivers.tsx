"use client";

import { useState } from "react";
import Link from "next/link";
import { CircleCheck, Truck } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { Papers, RED, ReasonSheet, useCanReview, type Look, type Why } from "@/components/electronics/staff-tools";
import { Chip, FeedGrid, LOAD_FAILED, Loading, Message, Retry } from "@/components/electronics/ui";
import { useToast } from "@/contexts/ToastContext";
import { useFeed, useRead } from "@/hooks/electronics/use-electronics";
import { DESK, DRIVER_TABS, KYC, PAPERS, driverDecisions, needsReason, type Driver, type DriverDecision, type DriverFile, type DriverTab } from "@/lib/delivery/staff";
import { fetchDrivers, openDriverPaper, readDriver, reviewDriver } from "@/lib/delivery/staff-client";
import { errorMessage } from "@/lib/electronics/client";
import { formatPrice } from "@/lib/utils";
import { Rating } from "../offers";
import { Card } from "../ui";

export const LIST = "grid gap-3 md:grid-cols-2 xl:grid-cols-3";
export const Back = () => <Link href={DESK} className="text-xs font-bold text-brand-700 hover:underline dark:text-brand-300">توصيل براتشو</Link>;
const stateOf = (d: Driver) => (d.suspended ? "موقوف" : KYC[d.kyc]);

export function Drivers() {
  const [tab, setTab] = useState<DriverTab>("pending");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">{(Object.keys(DRIVER_TABS) as DriverTab[]).map((t) => <Chip key={t} selected={tab === t} onClick={() => setTab(t)}>{DRIVER_TABS[t]}</Chip>)}</div>
      <DriverList key={tab} tab={tab} />
    </div>
  );
}
function DriverList({ tab }: { tab: DriverTab }) {
  const feed = useFeed<Driver>(`staff delivery drivers ${tab}`, (c) => fetchDrivers(tab, c), (d) => d.uid, () => true);
  return (
    <>
      <Retry onClick={feed.refresh} label="تحديث" />
      <FeedGrid feed={feed} idOf={(d) => d.uid} className={LIST} empty={<Message icon={CircleCheck} text={tab === "pending" ? "لا يوجد سائقون ينتظرون التوثيق" : "لا يوجد سائقون هنا"} />} card={(d) => (
        <Link href={`${DESK}?driver=${encodeURIComponent(d.uid)}`} className="card block space-y-1 p-4 transition hover:border-brand-300">
          <bdi className="block break-words font-black text-slate-900 dark:text-white">{d.name}</bdi>
          <span className="block text-sm text-slate-700 dark:text-slate-200">{d.vehicle} · <bdi>{d.plate}</bdi></span>
          <span className="flex flex-wrap gap-x-3 text-xs text-slate-600 dark:text-slate-300"><b>{stateOf(d)}</b>{d.online && <span className="font-bold text-emerald-700 dark:text-emerald-300">متصل الآن</span>}<span>{d.completed} توصيلة</span><Rating value={d.rating} /></span>
        </Link>
      )} />
    </>
  );
}

const LOOKS: Record<DriverDecision, Look> = {
  approve: { label: "اعتماد السائق", done: "اعتُمد السائق وأُبلغ", className: "btn-success" },
  reject: { label: "رفض التوثيق", done: "رُفض الطلب وأُبلغ صاحبه", className: "btn-secondary" },
  suspend: { label: "إيقاف السائق", done: "أُوقف السائق وأُبلغ", className: RED },
  restore: { label: "إعادة السائق", done: "عاد السائق وأُبلغ", className: "btn-success" },
};

export function DriverAudit({ uid }: { uid: string }) {
  const read = useRead(`staff delivery driver ${uid}`, () => readDriver(uid));
  return (
    <div className="max-w-3xl space-y-4" dir="rtl">
      <Back />
      {read.failed ? <Message icon={Truck} text={LOAD_FAILED} action={<Retry onClick={read.retry} />} /> : read.loading ? <Loading />
        : !read.value ? <Message icon={Truck} text="لا يوجد سائق بهذا الحساب" /> : <DriverBody key={read.value.driver.revision} {...read.value} onDone={read.retry} />}
    </div>
  );
}
function DriverBody({ driver: d, file, onDone }: { driver: Driver; file: DriverFile; onDone: () => void }) {
  const toast = useToast(), confirm = useConfirm();
  const reviewer = useCanReview(d.uid);
  const [seen, setSeen] = useState<string[]>([]);
  const [asking, setAsking] = useState<DriverDecision | null>(null);
  const [busy, setBusy] = useState(false);
  const allSeen = Object.keys(PAPERS).every((p) => seen.includes(p));
  const send = async (a: DriverDecision, why: Why | null) => {
    setBusy(true);
    try {
      await reviewDriver(d, a, why);
      toast.success(LOOKS[a].done);
      setAsking(null);
      onDone();
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  const decide = async (a: DriverDecision) => {
    if (needsReason(a)) return setAsking(a);
    if (await confirm({ title: `${LOOKS[a].label}؟`, message: a === "approve" ? "تأكد أن الاسم واللوحة يطابقان الأوراق. بعد الاعتماد يستقبل الطلبات." : "يعود إلى استقبال الطلبات.", confirmLabel: LOOKS[a].label, tone: "info" })) await send(a, null);
  };
  const facts: [string, React.ReactNode][] = [
    ["الحالة", stateOf(d)], ["المركبة", d.vehicle], ["رقم اللوحة", <bdi key="p">{d.plate}</bdi>], ["الهاتف", file.phone && <a key="t" href={`tel:${file.phone}`} dir="ltr" className="text-brand-700 underline dark:text-brand-200">{file.phone}</a>],
    ["توصيلات مكتملة", d.completed], ["أجور التوصيل", d.earned > 0 ? formatPrice(d.earned) : "0 د.ل"], ["آخر رد من الإدارة", file.answer],
  ];
  return (
    <>
      <h1 className="break-words text-xl font-black text-slate-900 dark:text-white"><bdi>{d.name}</bdi></h1>
      <Card>
        <dl className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
          {facts.filter(([, v]) => v !== null && v !== "").map(([k, v]) => <div key={k} className="flex gap-4 py-2"><dt className="w-32 shrink-0 text-slate-600 dark:text-slate-300">{k}</dt><dd className="min-w-0 break-words font-bold text-slate-900 dark:text-white">{v}</dd></div>)}
        </dl>
        <div className="flex flex-wrap gap-3">
          <Link href={`/traders/${encodeURIComponent(d.uid)}`} className="text-sm font-bold text-brand-700 underline dark:text-brand-200">حساب السائق</Link>
          {d.activeOrderId && <Link href={`${DESK}?order=${encodeURIComponent(d.activeOrderId)}`} className="text-sm font-bold text-brand-700 underline dark:text-brand-200">طلبه الحالي</Link>}
        </div>
      </Card>
      {!reviewer ? <p className="text-sm font-bold text-slate-700 dark:text-slate-200">لا يمكنك مراجعة حسابك. يراجعه مدير آخر.</p> : (
        <Card title="الأوراق والقرار">
          <p className="text-sm text-slate-700 dark:text-slate-200">يُسجَّل كل فتح لورقة باسمك.</p>
          <div className="flex flex-wrap gap-2">
            {file.papers.map((p) => (
              <Papers key={p} count={1} label={PAPERS[p]} open={async () => {
                const src = await openDriverPaper(d.uid, p);
                setSeen((x) => [...x, p]);
                return src;
              }} />
            ))}
          </div>
          {!allSeen && !d.suspended && d.kyc !== "approved" && <p className="text-sm font-bold text-action-700 dark:text-action-200">افتح الأوراق الثلاث لتظهر أزرار القرار.</p>}
          <div className="flex flex-wrap gap-2">
            {driverDecisions(d, allSeen).map((a) => <button key={a} type="button" disabled={busy} onClick={() => void decide(a)} className={LOOKS[a].className}>{LOOKS[a].label}</button>)}
          </div>
        </Card>
      )}
      <ReasonSheet key={asking ?? ""} title={asking ? LOOKS[asking].label : ""} decision={asking} busy={busy} onClose={() => setAsking(null)} onSend={(w) => asking && void send(asking, w)} />
    </>
  );
}
