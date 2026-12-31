"use client";

/** The auction of a listing, and what is left to do after it. No money is held: the winner and the seller finish the sale between them. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { Gavel, Loader2, MessagesSquare, PhoneCall, Trophy } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useMember, useNow, useWatch } from "@/hooks/electronics/use-electronics";
import { CallError, errorMessage } from "@/lib/electronics/client";
import { AUCTION, bidRange, bidStep, isAuctionLive, isWholeAmount, type Auction } from "@/lib/electronics/core";
import { bidChoices } from "@/lib/electronics/deals";
import { bid, cancelAuction, reportWinner, watchAuction, watchLastResult, watchMyBids, type MyBid, type Result } from "@/lib/electronics/deals-client";
import { parseAmount } from "@/lib/electronics/form";
import type { Item } from "@/lib/electronics/query";
import { listingPath } from "@/lib/electronics/text";
import { formatNumber, formatPrice } from "@/lib/utils";
import { Countdown } from "./card";
import { smallButton } from "./owner-tools";
import { Chip, LOAD_FAILED, Loading } from "./ui";

export const chatPath = (chatId: string) => `/messages/${encodeURIComponent(chatId)}`;
export const verifyPhonePath = (listingId: string) => `/verify-phone?redirect=${encodeURIComponent(listingPath(listingId))}`;
const box = "card space-y-4 p-4";
const fact = "rounded-2xl bg-slate-50 p-3 text-center dark:bg-slate-800/60";

const useMyBids = (listingId: string, mine: boolean) => {
  const { user } = useAuth();
  return useWatch<MyBid[]>(user && !mine ? `my bids ${user.uid} ${listingId}` : null, (cb, onErr) => watchMyBids(user?.uid as string, listingId, cb, onErr)).value ?? [];
};

export function AuctionPanel({ listing: l, mine }: { listing: Item; mine: boolean }) {
  const id = l.auctionId as string;
  const { value: a, loading, failed } = useWatch<Auction>(`auction ${id}`, (cb, onErr) => watchAuction(id, cb, onErr));
  const own = useMyBids(l.id, mine).find((b) => b.auctionId === id);
  const now = useNow();
  if (loading || now === null) return <div className={box}><Loading /></div>;
  if (!a) return <p className={box} role="alert">{failed ? LOAD_FAILED : "لم يعد هذا المزاد متاحاً"}</p>;
  const live = isAuctionLive(a, now);
  return (
    <section className={box} aria-label="المزاد">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-black text-slate-950 dark:text-white"><Gavel size={20} className="text-action-600" /> مزاد</h2>
        {live && <span className="text-sm font-bold text-slate-600 dark:text-slate-300">ينتهي بعد <Countdown until={a.endsAt} className="font-black text-rose-600 dark:text-rose-400" /></span>}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className={fact}>
          <p className="text-xs text-slate-500 dark:text-slate-400">{a.current === null ? "سعر البداية" : "أعلى مزايدة"}</p>
          <p className="text-xl font-black text-brand-700 dark:text-brand-300" aria-live="polite">{formatPrice(a.current ?? a.startPrice)}</p>
        </div>
        <div className={fact}>
          <p className="text-xs text-slate-500 dark:text-slate-400">المزايدات</p>
          <p className="text-xl font-black text-slate-900 dark:text-white">{formatNumber(a.bids)}</p>
          {a.bidders > 0 && <p className="text-xs text-slate-500 dark:text-slate-400">عدد المزايدين {formatNumber(a.bidders)}</p>}
        </div>
      </div>
      {!live ? <p className="text-sm font-bold text-slate-600 dark:text-slate-300">انتهى المزاد. تظهر النتيجة خلال دقائق.</p>
        : mine ? <SellerSide auction={a} />
        : <BidForm auction={a} listing={l} leading={!!own && own.n === a.leader} bidBefore={!!own} />}
      {a.recent.length > 0 && (
        <ol className="space-y-1.5 border-t border-slate-100 pt-3 text-sm dark:border-slate-800" aria-label="آخر المزايدات">
          {a.recent.slice(0, 5).map((b) => (
            <li key={`${b.n} ${b.amount}`} className="flex justify-between gap-3">
              <span className="text-slate-600 dark:text-slate-300">{own?.n === b.n ? "أنت" : `مزايد ${formatNumber(b.n)}`}</span>
              <b>{formatPrice(b.amount)}</b>
            </li>
          ))}
        </ol>
      )}
      <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">
        المزايدة في آخر 3 دقائق تمدّد المزاد. المنصة لا تستلم ثمن المنتج ولا تضمنه: افحصه قبل أن تدفع للبائع.
      </p>
    </section>
  );
}

function BidForm({ auction: a, listing: l, leading, bidBefore }: { auction: Auction; listing: Item; leading: boolean; bidBefore: boolean }) {
  const { user } = useAuth();
  const member = useMember();
  const toast = useToast(), confirm = useConfirm();
  const { min, max } = bidRange(a);
  const [typed, setTyped] = useState(String(min));
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState(false);
  // Someone bid meanwhile: an amount that is too low now goes up to the least. A higher one stays.
  useEffect(() => setTyped((t) => ((parseAmount(t) ?? 0) < min ? String(min) : t)), [min]);
  if (leading) return <p className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-3 text-sm font-black text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200"><Trophy size={17} /> مزايدتك هي الأعلى الآن</p>;
  const amount = parseAmount(typed);
  const problem = !isWholeAmount(amount) ? "اكتب رقماً صحيحاً بالدينار" : amount < min ? `أقل مزايدة الآن ${formatPrice(min)}` : amount > max ? `أعلى مزايدة مقبولة الآن ${formatPrice(max)}` : null;
  const send = async () => {
    if (problem || amount === null) return;
    const ok = await confirm({
      title: `المزايدة بمبلغ ${formatPrice(amount)}؟`, confirmLabel: "زايد", tone: "warning",
      message: "المزايدة التزام بالشراء إن فزت. من يفوز ولا يشتري قد تُوقَف مزايداته.",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await bid(a.id, amount);
      toast.success("سُجّلت مزايدتك");
    } catch (e) {
      if (e instanceof CallError && e.reason === "phone") setPhone(true);
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  if (phone || (user && !user.phoneNumber)) {
    return (
      <div className="space-y-3">
        <p className="text-sm font-bold text-slate-700 dark:text-slate-200">أكّد رقم هاتفك مرة واحدة لتزايد.</p>
        <Link href={verifyPhonePath(l.id)} className="btn-primary w-full"><PhoneCall size={17} /> تأكيد رقم الهاتف</Link>
      </div>
    );
  }
  return (
    <form className="space-y-3" onSubmit={(e) => (e.preventDefault(), member(() => void send()))}>
      {bidBefore && <p className="text-sm font-black text-rose-600 dark:text-rose-400">زايد غيرك عليك</p>}
      <div className="flex flex-wrap gap-2">
        {bidChoices(a).map((n) => <Chip key={n} selected={amount === n} onClick={() => setTyped(String(n))}>{formatNumber(n)}</Chip>)}
      </div>
      <label className="block">
        <span className="label">مزايدتك (د.ل)، بزيادة {formatNumber(bidStep(a.current ?? a.startPrice))} على الأقل</span>
        <input className="input" inputMode="numeric" dir="ltr" value={typed} onChange={(e) => setTyped(e.target.value)} aria-invalid={!!problem} />
      </label>
      {problem && <p className="text-xs font-bold text-rose-600">{problem}</p>}
      <button type="submit" disabled={busy || !!problem} className="btn-action w-full">{busy ? <Loader2 className="animate-spin" size={18} /> : <><Gavel size={18} /> زايد الآن</>}</button>
    </form>
  );
}

function SellerSide({ auction: a }: { auction: Auction }) {
  const toast = useToast(), confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const cancel = async () => {
    if (!(await confirm({ title: "إلغاء المزاد؟", message: "يعود الإعلان إلى سعره المعروض. لا تُعاد رسوم المزاد.", confirmLabel: "إلغاء المزاد", cancelLabel: "رجوع", tone: "danger" }))) return;
    setBusy(true);
    try {
      await cancelAuction(a.id);
      toast.success("أُلغي المزاد");
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  return a.bids > 0
    ? <p className="text-sm text-slate-600 dark:text-slate-300">لا يُلغى المزاد بعد أول مزايدة، ولا يتغيّر الإعلان حتى ينتهي.</p>
    : <button type="button" disabled={busy} onClick={cancel} className={`${smallButton} text-rose-600 dark:text-rose-400`}>إلغاء المزاد</button>;
}

/** After an auction: the winner for the seller, and the news for whoever won. */
export function AuctionOutcome({ listing: l, mine }: { listing: Item; mine: boolean }) {
  const { user } = useAuth();
  const won = useMyBids(l.id, mine).filter((b) => b.won).sort((a, b) => (b.at ?? 0) - (a.at ?? 0))[0];
  const last = useWatch<Result>(mine && user ? `result ${user.uid} ${l.id}` : null, (cb, onErr) => watchLastResult(user?.uid as string, l.id, cb, onErr)).value;
  const chat = (id: string | null, label: string) => id && <Link href={chatPath(id)} className="btn-primary"><MessagesSquare size={17} /> {label}</Link>;
  if (won) {
    return (
      <section className={box}>
        <p className="flex items-center gap-2 font-black text-emerald-700 dark:text-emerald-300"><Trophy size={18} /> فزت بالمزاد بمبلغ {formatPrice(won.amount)}</p>
        <p className="text-sm text-slate-600 dark:text-slate-300">افحص المنتج قبل أن تدفع للبائع.</p>
        {chat(won.chatId, "محادثة البائع")}
      </section>
    );
  }
  if (!last?.winnerId) return null;
  return (
    <section className={box}>
      <p className="flex items-center gap-2 font-black text-slate-950 dark:text-white"><Trophy size={18} className="text-action-600" /> انتهى مزادك بمبلغ {formatPrice(last.amount)}</p>
      <p className="text-sm text-slate-600 dark:text-slate-300">راسل الفائز لإتمام البيع، ثم علّم الإعلان «تم البيع».</p>
      <div className="flex flex-wrap gap-2">{chat(last.chatId, "محادثة الفائز")}<ReportWinner result={last} /></div>
      {last.report && <p className="text-sm font-bold text-slate-600 dark:text-slate-300">{REPORT_LINES[last.report.status]}</p>}
    </section>
  );
}
const REPORT_LINES: Record<string, string> = {
  pending: "أبلغت أن الفائز لم يشترِ. تراجع الإدارة بلاغك.", confirmed: "أوقفت الإدارة مزايدة هذا الفائز.", dismissed: "راجعت الإدارة بلاغك ولم يثبت.",
};

function ReportWinner({ result: r }: { result: Result }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  if (r.report || (r.endedAt ?? 0) < Date.now() - AUCTION.reportDays * 86_400_000) return null;
  const send = async () => {
    setBusy(true);
    try {
      await reportWinner(r.id, note.trim());
      toast.success("أُرسل البلاغ إلى الإدارة");
      setOpen(false);
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  return (
    <>
      <button type="button" className="btn-secondary" onClick={() => setOpen(true)}>الفائز لم يشترِ</button>
      <Sheet open={open} title="الفائز لم يُتمّ الشراء" onClose={() => setOpen(false)} busy={busy}>
        <div className="space-y-4">
          <p className="text-sm leading-7 text-slate-600 dark:text-slate-300">تراجع الإدارة البلاغ، وإن ثبت أوقفت مزايدة الفائز. لك {AUCTION.reportDays} يوماً من نهاية المزاد.</p>
          <label className="block"><span className="label">ماذا حدث؟</span>
            <textarea className="input" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <button type="button" className="btn-primary w-full" disabled={busy || note.trim().length < 3} onClick={send}>إرسال البلاغ</button>
        </div>
      </Sheet>
    </>
  );
}
