"use client";

/** Prices of the paid services, and reports about auction winners who did not buy. */
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Gavel, Smartphone } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { useToast } from "@/contexts/ToastContext";
import { useAccount, useRead } from "@/hooks/electronics/use-electronics";
import { errorMessage } from "@/lib/electronics/client";
import { PRICE_DEFAULTS, isPrice, latinDigits, type Priced } from "@/lib/electronics/core";
import { PRICE_LABELS } from "@/lib/electronics/deals";
import { readPrices, type PriceList, type Result } from "@/lib/electronics/deals-client";
import { readWinnerReports, reviewWinner, savePrices } from "@/lib/electronics/staff-client";
import { listingPath } from "@/lib/electronics/text";
import { formatPrice } from "@/lib/utils";
import { formatDay } from "../owner-tools";
import { LOAD_FAILED, Loading, Message, Retry } from "../ui";

const SERVICES = Object.keys(PRICE_DEFAULTS) as Priced[];
const amountOf = (s: string): number | null => {
  const t = latinDigits(s).trim();
  const n = /^[0-9]+$/.test(t) ? Number(t) : null;
  return n !== null && isPrice(n) ? n : null;
};

export function PricesTab() {
  const read = useRead("staff prices", readPrices);
  if (read.loading) return <Loading />;
  if (!read.value) return <Message icon={Smartphone} text={LOAD_FAILED} action={<Retry onClick={read.retry} />} />;
  return <PricesForm initial={read.value} />;
}

function PricesForm({ initial }: { initial: PriceList }) {
  const toast = useToast(), confirm = useConfirm();
  const [typed, setTyped] = useState(() => Object.fromEntries(SERVICES.map((k) => [k, String(initial.prices[k])])) as Record<Priced, string>);
  const [auctions, setAuctions] = useState(initial.auctions);
  const [busy, setBusy] = useState(false);
  const good = SERVICES.every((k) => amountOf(typed[k]) !== null);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!good || !(await confirm({ title: "حفظ الأسعار؟", message: "تُطبّق على كل شراء جديد من الآن. ما اشتُري قبلها لا يتغيّر.", confirmLabel: "حفظ" }))) return;
    setBusy(true);
    try {
      await savePrices(Object.fromEntries(SERVICES.map((k) => [k, amountOf(typed[k])])) as Record<Priced, number>, auctions);
      toast.success("حُفظت الأسعار");
    } catch (err) {
      toast.error(errorMessage(err));
    }
    setBusy(false);
  };
  return (
    <form onSubmit={save} className="card max-w-2xl space-y-4 p-5">
      <h2 className="text-lg font-black">أسعار الخدمات بالدينار</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {SERVICES.map((k) => (
          <label key={k} className="block"><span className="label">{PRICE_LABELS[k]}</span>
            <input className="input" inputMode="numeric" dir="ltr" value={typed[k]} onChange={(e) => setTyped({ ...typed, [k]: e.target.value })} aria-invalid={amountOf(typed[k]) === null} />
          </label>
        ))}
      </div>
      {!good && <p role="alert" className="text-xs font-bold text-rose-600">اكتب كل سعر رقماً صحيحاً</p>}
      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border border-slate-200 px-4 py-2 dark:border-slate-700">
        <input type="checkbox" className="h-5 w-5 accent-brand-700" checked={auctions} onChange={(e) => setAuctions(e.target.checked)} />
        <span className="text-sm font-bold">المزادات متاحة<span className="block text-xs font-normal text-slate-500 dark:text-slate-400">إيقافها يمنع المزادات الجديدة. ما بدأ منها يكمل حتى نهايته.</span></span>
      </label>
      <button type="submit" className="btn-primary w-full" disabled={busy || !good}>حفظ</button>
    </form>
  );
}

export function WinnersTab() {
  const read = useRead("staff winners", readWinnerReports);
  const [done, setDone] = useState<string[]>([]);
  if (read.loading) return <Loading />;
  if (!read.value) return <Message icon={Gavel} text={LOAD_FAILED} action={<Retry onClick={read.retry} />} />;
  const waiting = read.value.filter((r) => !done.includes(r.id));
  return (
    <>
      <p className="text-sm leading-7 text-slate-600 dark:text-slate-300">بلاغات البائعين عن فائز لم يشترِ. تأكيد البلاغ يوقف مزايدة الفائز، ويمكن للمدير السماح له من جديد من صفحة «الحصص».</p>
      {waiting.length ? <div className="grid gap-4 lg:grid-cols-2">{waiting.map((r) => <Report key={r.id} result={r} onDone={() => setDone((d) => [...d, r.id])} />)}</div>
        : <Message icon={Gavel} text="لا توجد بلاغات تنتظر" />}
    </>
  );
}

function Person({ label, uid }: { label: string; uid: string }) {
  return <p>{label}: <Link className="font-bold text-brand-700 hover:underline dark:text-brand-300" href={`/admin/users/${encodeURIComponent(uid)}`}>{useAccount(uid)?.name || uid}</Link></p>;
}

function Report({ result: r, onDone }: { result: Result; onDone: () => void }) {
  const toast = useToast();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const decide = async (decision: "confirm" | "dismiss") => {
    setBusy(true);
    try {
      await reviewWinner(r.id, decision, note.trim());
      toast.success(decision === "confirm" ? "أُوقفت مزايدة الفائز" : "رُدّ البلاغ");
      onDone();
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  return (
    <section className="card space-y-3 p-5 text-sm">
      <Link href={listingPath(r.listingId)} className="font-black hover:underline">{r.title}</Link>
      <p>انتهى بمبلغ <b>{formatPrice(r.amount)}</b>{r.endedAt && ` في ${formatDay(r.endedAt)}`}</p>
      <Person label="البائع" uid={r.sellerId} />
      {r.winnerId && <Person label="الفائز" uid={r.winnerId} />}
      <p className="whitespace-pre-line break-words rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60">{r.report?.note}</p>
      <label className="block"><span className="label">سبب القرار</span>
        <textarea className="input" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-danger" disabled={busy || note.trim().length < 3} onClick={() => decide("confirm")}>إيقاف مزايدة الفائز</button>
        <button type="button" className="btn-secondary" disabled={busy || note.trim().length < 3} onClick={() => decide("dismiss")}>ردّ البلاغ</button>
      </div>
    </section>
  );
}
