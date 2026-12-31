"use client";

/** Price offers. What is shown comes from the offer itself, never from a chat message: anyone can write one that looks like an offer. */
import { useState } from "react";
import Link from "next/link";
import { HandCoins, Loader2, MessagesSquare } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useAccount, useBlocked, useMember, useNow, useUntil, useWatch } from "@/hooks/electronics/use-electronics";
import { errorMessage } from "@/lib/electronics/client";
import { OFFER, isOfferAmount, isOfferOpen, offerActions, offerStatusNow, priceNow, type Offer } from "@/lib/electronics/core";
import { OFFER_ACTIONS, OFFER_LABELS, offerLine } from "@/lib/electronics/deals";
import { answerOffer, makeOffer, watchMyOffer, watchOffer, watchOffersOn } from "@/lib/electronics/deals-client";
import { parseAmount } from "@/lib/electronics/form";
import type { Item } from "@/lib/electronics/query";
import { cn, formatPrice } from "@/lib/utils";
import { chatPath } from "./auction";
import { smallButton } from "./owner-tools";

/** Asks for an amount. `most`: the price shown now; null when the page does not know it, and the server checks alone. */
function AmountSheet({ open, title, most, busy, onClose, onSend }: {
  open: boolean; title: string; most: number | null; busy: boolean; onClose: () => void; onSend: (amount: number) => void;
}) {
  const [typed, setTyped] = useState("");
  const amount = parseAmount(typed);
  const good = amount !== null && isOfferAmount(amount, most ?? Number.MAX_VALUE);
  return (
    <Sheet open={open} title={title} onClose={onClose} busy={busy}>
      <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), good && onSend(amount))}>
        {most !== null && <p className="text-sm text-slate-600 dark:text-slate-300">السعر المعروض: <b>{formatPrice(most)}</b></p>}
        <label className="block"><span className="label">المبلغ (د.ل)</span>
          <input className="input" inputMode="decimal" dir="ltr" autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} aria-invalid={!!typed && !good} />
        </label>
        {typed && !good && <p className="text-xs font-bold text-rose-600">{most === null ? "اكتب مبلغاً صحيحاً" : `اكتب مبلغاً من 1 إلى ${formatPrice(most)}`}</p>}
        <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">للرد {OFFER.hours} ساعة. القبول اتفاق على السعر، ولا يحجز المنتج ولا يخصم مالاً.</p>
        <button type="submit" className="btn-primary w-full" disabled={busy || !good}>{busy ? <Loader2 className="animate-spin" size={18} /> : "إرسال العرض"}</button>
      </form>
    </Sheet>
  );
}

/** The buttons of whoever may act now. A new offer is made on the page of the listing, where its price is. */
export function OfferButtons({ offer: o, uid, most = null }: { offer: Offer; uid: string; most?: number | null }) {
  const toast = useToast(), confirm = useConfirm();
  const now = useNow(30_000);
  const [busy, setBusy] = useState(false);
  // The offer as it was when "counter" was pressed.
  const [countering, setCountering] = useState<Offer | null>(null);
  const can = now === null ? [] : offerActions(o, uid, now).filter((a) => a !== "make");
  const send = async (on: Offer, action: string, amount?: number) => {
    setBusy(true);
    try {
      await answerOffer(on, action, amount);
      setCountering(null);
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  const press = async (action: string) => {
    if (action === "counter") return setCountering(o);
    if (action === "accept" && !(await confirm({ title: `قبول ${formatPrice(o.amount)}؟`, message: "يصل قبولك إلى الطرف الآخر، ثم تتفقان على المعاينة والتسليم.", confirmLabel: "قبول" }))) return;
    await send(o, action);
  };
  if (!can.length && !countering) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {can.map((a) => (
        <button key={a} type="button" disabled={busy} onClick={() => void press(a)}
          className={cn(smallButton, a === "accept" && "border-emerald-600 bg-emerald-600 text-white hover:border-emerald-700 dark:border-emerald-600 dark:text-white", (a === "reject" || a === "withdraw") && "text-rose-600 dark:text-rose-400")}>
          {OFFER_ACTIONS[a]}
        </button>
      ))}
      <AmountSheet key={countering?.rev ?? ""} open={countering !== null} title="عرض مقابل" most={most} busy={busy} onClose={() => setCountering(null)}
        onSend={(amount) => countering && send(countering, "counter", amount)} />
    </div>
  );
}

const TONES: Record<string, string> = { accepted: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200", pending: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100", counter: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100" };
export function OfferState({ offer: o, uid }: { offer: Offer; uid: string }) {
  const now = useNow(30_000) ?? Date.now();
  const status = offerStatusNow(o, now);
  return (
    <div className="space-y-1">
      <p className="flex flex-wrap items-center gap-2">
        <b className="text-lg text-slate-950 dark:text-white">{formatPrice(o.amount)}</b>
        <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-black", TONES[status] ?? "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200")} suppressHydrationWarning>{OFFER_LABELS[status]}</span>
      </p>
      <p className="text-xs text-slate-600 dark:text-slate-300" suppressHydrationWarning>{offerLine(o, uid, now)}</p>
    </div>
  );
}

/** For a buyer: their offer on this listing, or the way to make one. */
export function BuyerOffer({ listing: l }: { listing: Item }) {
  const { user } = useAuth();
  const member = useMember();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const { value: o } = useWatch<Offer>(user ? `my offer ${user.uid} ${l.id}` : null, (cb, onErr) => watchMyOffer(user?.uid as string, l.id, cb, onErr));
  useUntil(l.flashUntil);
  const now = Date.now(), price = priceNow(l, now);
  const running = !!o && isOfferOpen(o, now);
  const send = async (amount: number) => {
    setBusy(true);
    try {
      await makeOffer(l.id, amount);
      toast.success("أُرسل عرضك إلى البائع في المحادثة");
      setOpen(false);
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  if (!o && !l.negotiable) return null;
  return (
    <section className="card space-y-3 p-4" aria-label="عرض السعر">
      {o && user && (
        <>
          <p className="flex items-center gap-2 text-sm font-black text-slate-950 dark:text-white"><HandCoins size={17} /> عرضك على هذا المنتج</p>
          <OfferState offer={o} uid={user.uid} />
          <OfferButtons offer={o} uid={user.uid} most={price} />
          <Link href={chatPath(o.chatId)} className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-700 hover:underline dark:text-brand-300"><MessagesSquare size={15} /> المحادثة</Link>
        </>
      )}
      {!running && l.negotiable && (
        <button type="button" className="btn-secondary w-full" onClick={() => member(() => setOpen(true))}><HandCoins size={18} /> {o ? "عرض سعر جديد" : "قدّم عرض سعر"}</button>
      )}
      <AmountSheet open={open} title="عرض سعر" most={price} busy={busy} onClose={() => setOpen(false)} onSend={send} />
    </section>
  );
}

const Buyer = ({ uid }: { uid: string }) => <b className="text-sm">{useAccount(uid)?.name || "مشترٍ"}</b>;

/** For the seller: the open offers on this listing first. */
export function SellerOffers({ listing: l }: { listing: Item }) {
  const { user } = useAuth();
  const blocked = useBlocked();
  const [all, setAll] = useState(false);
  const { value } = useWatch<Offer[]>(user ? `offers ${user.uid} ${l.id}` : null, (cb, onErr) => watchOffersOn(user?.uid as string, l.id, cb, onErr));
  useUntil(l.flashUntil);
  if (!user || !value) return null;
  const now = Date.now(), seen = value.filter((o) => !blocked(o.buyerId));
  const shown = seen.filter((o) => all || isOfferOpen(o, now) || offerStatusNow(o, now) === "accepted");
  if (!seen.length) return null;
  return (
    <section className="card space-y-3 p-4" aria-label="عروض الأسعار">
      <p className="flex items-center gap-2 text-sm font-black text-slate-950 dark:text-white"><HandCoins size={17} /> عروض الأسعار</p>
      {shown.map((o) => (
        <div key={o.id} className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <Buyer uid={o.buyerId} />
            <Link href={chatPath(o.chatId)} className="text-xs font-bold text-brand-700 hover:underline dark:text-brand-300">المحادثة</Link>
          </div>
          <OfferState offer={o} uid={user.uid} />
          <OfferButtons offer={o} uid={user.uid} most={priceNow(l, now)} />
        </div>
      ))}
      {!all && shown.length < seen.length && <button type="button" className={smallButton} onClick={() => setAll(true)}>العروض السابقة ({seen.length - shown.length})</button>}
    </section>
  );
}

/** Under the last message about an offer: how it stands now, and what can be done about it. */
export function ChatOffer({ id, chatId, uid }: { id: string; chatId: string; uid: string }) {
  const { value: o } = useWatch<Offer>(`chat offer ${id} ${uid}`, (cb, onErr) => watchOffer(id, cb, onErr));
  if (!o || o.chatId !== chatId) return null;
  return (
    <div dir="rtl" className="mx-auto my-2 max-w-sm space-y-2 rounded-2xl border border-brand-200 bg-white p-3 dark:border-brand-800 dark:bg-slate-900">
      <p className="flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400"><HandCoins size={14} /> عرض السعر الآن</p>
      <OfferState offer={o} uid={uid} />
      <OfferButtons offer={o} uid={uid} />
    </div>
  );
}
