"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Flag, Loader2, MessageCircle, MessagesSquare, Phone, UserCheck, UserPlus } from "lucide-react";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useMember } from "@/hooks/electronics/use-electronics";
import { useFollowTraderState } from "@/hooks/useListingEngagement";
import {
  errorMessage, openListingChat, readAccount, record, revealPhone, sendReport, type PublicAccount, type SellerPhone,
} from "@/lib/electronics/client";
import type { Store } from "@/lib/electronics/core";
import type { Item } from "@/lib/electronics/query";
import { openDirectChat } from "@/lib/part-requests/client";
import { whatsappDigits } from "@/lib/real-estate/core";
import { Chip } from "./ui";

export interface Seller { uid: string; name: string; picture: string; account: PublicAccount | null }

/** Opens the chat about a listing, or without one with the store in general. */
function useChat(seller: Seller, listing?: Item) {
  const router = useRouter();
  const { user, profile } = useAuth();
  const toast = useToast();
  const member = useMember();
  const [opening, setOpening] = useState(false);
  const open = async () => {
    if (!user || user.uid === seller.uid || opening) return;
    setOpening(true);
    try {
      const account = seller.account ?? (await readAccount(seller.uid));
      if (!account.allowMessages) {
        toast.warning("هذا البائع لا يستقبل رسائل حالياً");
        return setOpening(false);
      }
      const me = { uid: user.uid, name: profile?.businessName || profile?.name || user.displayName || "", photo: profile?.photoURL || user.photoURL || "" };
      const other = { uid: seller.uid, name: seller.name || account.name, photo: seller.picture || account.photo };
      const id = listing ? await openListingChat(me, other, listing) : await openDirectChat(user.uid, seller.uid);
      if (listing) record("chat", { listingId: listing.id });
      router.push(`/messages/${id}`);
    } catch {
      toast.error("تعذّر فتح المحادثة. تحقّق من اتصالك ثم حاول مجدداً.");
      setOpening(false);
    }
  };
  return { opening, open: () => member(() => void open()) };
}

const bar =
  "fixed inset-x-3 bottom-[calc(84px+env(safe-area-inset-bottom))] z-40 flex gap-2 rounded-3xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900 md:bottom-4 lg:static lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none lg:dark:bg-transparent [&>*]:min-h-12 [&>*]:flex-1 [&>*]:px-2 [&>*]:py-2";
/** On phones it stays above the bottom menu; the space it takes is kept at the end of the page. */
export const Bar = ({ children }: { children: React.ReactNode }) => (
  <>
    <div className="h-16 lg:hidden" aria-hidden="true" />
    <div className={bar}>{children}</div>
  </>
);
const ChatButton = ({ label, chat }: { label: string; chat: ReturnType<typeof useChat> }) => (
  <button type="button" onClick={chat.open} disabled={chat.opening} className="btn-primary">
    {chat.opening ? <Loader2 size={18} className="animate-spin" /> : <MessagesSquare size={18} />} {label}
  </button>
);
export const WhatsApp = ({ digits, onClick }: { digits: string; onClick: () => void }) => (
  <a href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer" onClick={onClick} className="btn-secondary">
    <MessageCircle size={18} className="text-emerald-600" /> واتساب
  </a>
);

export function ListingContact({ listing: l, seller }: { listing: Item; seller: Seller }) {
  const chat = useChat(seller, l);
  const member = useMember();
  const toast = useToast();
  const [phone, setPhone] = useState<SellerPhone | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const reveal = async () => {
    if (phone) return setOpen(true);
    setBusy(true);
    try {
      setPhone(await revealPhone(l.id));
      setOpen(true);
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  const digits = phone?.whatsapp ? whatsappDigits(phone.number) : null;
  return (
    <>
      <Bar>
        <ChatButton label="محادثة البائع" chat={chat} />
        {(l.contact.phone || l.contact.whatsapp) && (
          <button type="button" onClick={() => member(() => void reveal())} disabled={busy} className="btn-secondary">
            {busy ? <Loader2 size={18} className="animate-spin" /> : <Phone size={18} />} إظهار الرقم
          </button>
        )}
      </Bar>
      <Sheet open={open} title="رقم البائع" onClose={() => setOpen(false)}>
        {phone && (
          <div className="space-y-4 text-center">
            <p dir="ltr" className="select-all text-2xl font-black text-slate-950 dark:text-white">{phone.number}</p>
            <p className="rounded-2xl bg-amber-50 p-3 text-sm font-bold text-amber-900 dark:bg-amber-900/30 dark:text-amber-100">
              لا تحوّل أي مبلغ قبل أن ترى المنتج وتفحصه.
            </p>
            <div className="flex gap-2 [&>*]:flex-1">
              {phone.call && <a href={`tel:${phone.number}`} className="btn-primary"><Phone size={18} /> اتصال</a>}
              {digits && <WhatsApp digits={digits} onClick={() => record("whatsapp", { listingId: l.id })} />}
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}

export function StoreContact({ store: s, seller }: { store: Store; seller: Seller }) {
  const chat = useChat(seller);
  const count = (event: string) => record(event, { storeId: s.uid });
  const digits = whatsappDigits(s.whatsapp);
  return (
    <Bar>
      <ChatButton label="محادثة المتجر" chat={chat} />
      {s.phone && <a href={`tel:${s.phone}`} onClick={() => count("call")} className="btn-secondary"><Phone size={18} /> اتصال</a>}
      {digits && <WhatsApp digits={digits} onClick={() => count("whatsapp")} />}
    </Bar>
  );
}

export function FollowButton({ uid, following = "تتابع هذا المتجر" }: { uid: string; following?: string }) {
  const { isFollowing, loading, toggleFollow } = useFollowTraderState(uid);
  const member = useMember();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    setBusy(true);
    await toggleFollow().catch(() => toast.error("تعذّر تنفيذ المتابعة. حاول مرة أخرى."));
    setBusy(false);
  };
  const Icon = isFollowing ? UserCheck : UserPlus;
  return (
    <button type="button" disabled={loading || busy} onClick={() => member(() => void toggle())} aria-pressed={isFollowing} className={isFollowing ? "btn-secondary" : "btn-primary"}>
      <Icon size={17} /> {isFollowing ? following : "متابعة"}
    </button>
  );
}

const REASONS = ["محتوى مسيء", "احتيال أو نصب", "إزعاج ورسائل متكررة", "حساب وهمي", "سبب آخر"];

export function ReportLink({ label, targetUserId, listingId, about }: { label: string; targetUserId: string; listingId?: string; about?: { targetType: string } & Record<string, string> }) {
  const { user } = useAuth();
  const toast = useToast();
  const member = useMember();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  if (user?.uid === targetUserId) return null;
  const send = async () => {
    if (!user) return;
    setBusy(true);
    try {
      await sendReport(user.uid, { targetUserId, listingId, about, reason, description });
      toast.success("تم إرسال البلاغ، شكرًا لك. ستراجعه الإدارة.");
      setOpen(false);
      setReason("");
      setDescription("");
    } catch {
      toast.error("تعذّر إرسال البلاغ. تحقّق من الاتصال وحاول مجدداً.");
    }
    setBusy(false);
  };
  return (
    <>
      <button type="button" onClick={() => member(() => setOpen(true))} className="btn-ghost text-slate-500 dark:text-slate-400"><Flag size={15} /> {label}</button>
      <Sheet open={open} title="سبب الإبلاغ" onClose={() => setOpen(false)} busy={busy}>
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {REASONS.map((r) => <Chip key={r} selected={reason === r} onClick={() => setReason(r)}>{r}</Chip>)}
          </div>
          <label className="block">
            <span className="label">تفاصيل (اختياري)</span>
            <textarea className="input" rows={3} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <button type="button" className="btn-primary w-full" disabled={!reason || busy} onClick={send}>إرسال البلاغ</button>
        </div>
      </Sheet>
    </>
  );
}
