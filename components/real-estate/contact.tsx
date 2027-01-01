"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, Flag, Loader2, MessageCircle, MessagesSquare, Phone } from "lucide-react";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useAdvertiser } from "@/hooks/real-estate/use-real-estate";
import { openDirectChat } from "@/lib/part-requests/client";
import { openPropertyChat, recordProperty, sendReport } from "@/lib/real-estate/client";
import { ADVERTISER_TYPES, agentPath, whatsappDigits, type Property } from "@/lib/real-estate/core";
import { cn } from "@/lib/utils";
import { Chip } from "./ui";

export type Advertiser = ReturnType<typeof useAdvertiser>;

export function Avatar({ name, src, className }: { name: string; src: string; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- account photos come from hosts next/image does not allow
    <img src={src} alt="" referrerPolicy="no-referrer" className={cn("h-14 w-14 shrink-0 rounded-full bg-white object-cover", className)} />
  ) : (
    <span aria-hidden="true" className={cn("grid h-14 w-14 shrink-0 place-items-center rounded-full bg-brand-100 text-xl font-black text-brand-700", className)}>
      {name.trim().charAt(0) || "م"}
    </span>
  );
}

/** Who published a listing; opens their page. */
export function AdvertiserTile({ uid, advertiser, advertiserType, line }: {
  uid: string;
  advertiser: Advertiser;
  /** The type written on the listing, shown while the advertiser has no card. */
  advertiserType?: string;
  line?: string;
}) {
  const under = line ?? advertiser.card?.typeLabel ?? ADVERTISER_TYPES[advertiserType ?? ""];
  return (
    <Link href={agentPath(uid)} className="card flex items-center gap-3 p-3 transition hover:border-brand-300">
      <Avatar name={advertiser.name} src={advertiser.picture} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-black text-slate-900 dark:text-white">{advertiser.name}</span>
        {under && <span className="block text-xs text-slate-500 dark:text-slate-400">{under}</span>}
      </span>
      <ChevronLeft size={18} className="text-slate-400" />
    </Link>
  );
}

/** Opens a chat with an advertiser, about a listing when one is given. */
function useChat(ownerId: string, advertiser: Advertiser, property?: Property) {
  const router = useRouter();
  const { user, profile } = useAuth();
  const toast = useToast();
  const [opening, setOpening] = useState(false);
  const chat = async () => {
    if (!user || user.uid === ownerId || opening) return;
    if (advertiser.account?.allowMessages === false) return toast.warning("هذا المعلن لا يستقبل رسائل حالياً");
    if (property) recordProperty("chat", property.id);
    setOpening(true);
    try {
      const me = { uid: user.uid, name: profile?.businessName || profile?.name || user.displayName || "", photo: profile?.photoURL || user.photoURL || "" };
      const other = { uid: ownerId, name: advertiser.name, photo: advertiser.picture };
      router.push(`/messages/${property ? await openPropertyChat(me, other, property) : await openDirectChat(user.uid, ownerId)}`);
    } catch {
      toast.error("تعذّر فتح المحادثة. تحقّق من اتصالك ثم حاول مجدداً.");
      setOpening(false);
    }
  };
  return { opening, chat };
}

export function ChatButton({ ownerId, advertiser, property }: { ownerId: string; advertiser: Advertiser; property?: Property }) {
  const { opening, chat } = useChat(ownerId, advertiser, property);
  return (
    <button type="button" onClick={chat} disabled={opening} className="btn-primary">
      {opening ? <Loader2 size={18} className="animate-spin" /> : <MessagesSquare size={18} />} محادثة
    </button>
  );
}

/** Chat with an advertiser, and call and WhatsApp when they chose to show a number. */
export function ContactBar({ ownerId, advertiser, property, phone }: {
  ownerId: string;
  advertiser: Advertiser;
  /** The listing the chat is about; without one it is with the advertiser in general. */
  property?: Property;
  phone: string | null;
}) {
  const digits = whatsappDigits(phone);
  const { user } = useAuth();
  const count = (event: string) => {
    if (property && user) recordProperty(event, property.id);
  };
  return (
    // On phones it stays above the bottom menu; the space it takes is kept at the end of the page.
    <>
    <div className="h-16 lg:hidden" aria-hidden="true" />
    <div className="fixed inset-x-3 bottom-[calc(84px+env(safe-area-inset-bottom))] z-40 flex gap-2 rounded-3xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900 md:bottom-4 lg:static lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none lg:dark:bg-transparent [&>*]:min-h-12 [&>*]:flex-1 [&>*]:px-2 [&>*]:py-2">
      <ChatButton ownerId={ownerId} advertiser={advertiser} property={property} />
      {phone && <a href={`tel:${phone}`} onClick={() => count("phone")} className="btn-secondary"><Phone size={18} /> اتصال</a>}
      {digits && (
        <a href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer" onClick={() => count("whatsapp")} className="btn-secondary">
          <MessageCircle size={18} className="text-emerald-600" /> واتساب
        </a>
      )}
    </div>
    </>
  );
}

const REASONS = ["محتوى مسيء", "احتيال أو نصب", "إزعاج ورسائل متكررة", "حساب وهمي", "سبب آخر"];

export function ReportLink({ label, targetUserId, propertyId, projectId }: {
  label: string;
  targetUserId: string;
  propertyId?: string;
  projectId?: string;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  if (!user || user.uid === targetUserId) return null;
  const send = async () => {
    setBusy(true);
    try {
      await sendReport(user.uid, { targetUserId, propertyId, projectId, reason, description });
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
      <button type="button" onClick={() => setOpen(true)} className="btn-ghost text-slate-500 dark:text-slate-400">
        <Flag size={15} /> {label}
      </button>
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
