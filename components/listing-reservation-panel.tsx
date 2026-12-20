"use client";

/**
 * F01 — reservation + waitlist on the listing page (same behaviour as the app's ReservationPanel).
 *  - buyer: «محجوزة مؤقتاً» + «أخبرني إذا عادت متاحة» / «إلغاء التنبيه»
 *  - seller: «حجز مؤقت» on a published listing, or manage the open reservation
 *    (متاحة الآن / تم البيع / تمديد) with the number of waiters.
 * Every write goes through the callables (rules refuse client writes).
 */
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { doc, onSnapshot } from "firebase/firestore";
import { Bell, BellOff, Clock, Lock, LockOpen, AlertCircle, Handshake } from "lucide-react";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import type { Listing } from "@/lib/types";
import { RESERVATION_HOURS, isReservationOpen, reservationDurationLabel } from "@/lib/waitlist/availability";
import {
  listingReserve, listingReservationEnd, listingWaitlistJoin, listingWaitlistLeave, callableMessage,
} from "@/lib/waitlist/callables";

function millis(v: unknown): number | null {
  const x = v as { toMillis?: () => number; seconds?: number } | null;
  if (!x) return null;
  if (typeof x.toMillis === "function") return x.toMillis();
  if (typeof x.seconds === "number") return x.seconds * 1000;
  return null;
}

function fmt(ms: number): string {
  const d = new Date(ms);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getDate()}/${d.getMonth() + 1}  ${two(d.getHours())}:${two(d.getMinutes())}`;
}

export function ListingReservationPanel({ listing: initial }: { listing: Listing }) {
  const { user } = useAuth();
  // The page reads the listing once; the panel follows the live doc so it updates after each action.
  const [listing, setListing] = useState<Listing>(initial);
  useEffect(() => {
    setListing(initial);
    return onSnapshot(
      doc(db, "listings", initial.id),
      (s) => {
        if (s.exists()) setListing({ ...initial, ...(s.data() as Partial<Listing>), id: initial.id });
      },
      () => undefined,
    );
  }, [initial]);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [picking, setPicking] = useState<null | "reserve" | "extend">(null);

  const r = listing.reservation ?? null;
  const open = isReservationOpen(listing);
  const live = listing.status === "approved" && listing.sold !== true;
  const isOwner = !!user && user.uid === listing.ownerId;
  const awaiting = r?.state === "awaiting_confirmation";
  const count = Number(r?.waitlistCount ?? 0);
  const until = millis(r?.until);

  useEffect(() => {
    if (!user || isOwner || !open || !r?.cycleId) {
      setWaiting(false);
      return;
    }
    return onSnapshot(
      doc(db, "listings", listing.id, "waitlist", user.uid),
      (s) => setWaiting(s.exists() && s.get("state") === "waiting" && s.get("cycleId") === r.cycleId),
      () => setWaiting(false),
    );
  }, [user, isOwner, open, r?.cycleId, listing.id]);

  if (!live) return null;
  if (!isOwner && !open) return null;

  const run = async (fn: () => Promise<string>) => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      setMsg(await fn());
    } catch (e) {
      setMsg(callableMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const durations = (onPick: (h: number) => void) => (
    <div className="mt-2 grid grid-cols-4 gap-2">
      {RESERVATION_HOURS.map((h) => (
        <button
          key={h}
          type="button"
          disabled={busy}
          onClick={() => onPick(h)}
          className="rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-black text-slate-700 hover:border-amber-400 disabled:opacity-50"
        >
          {reservationDurationLabel(h)}
        </button>
      ))}
    </div>
  );

  const card = (tone: "amber" | "rose" | "slate", Icon: typeof Clock, title: string, lines: string[], body: React.ReactNode) => (
    <div
      className={`mt-3 rounded-[22px] border bg-white p-4 shadow-sm ${
        tone === "amber" ? "border-amber-200" : tone === "rose" ? "border-rose-200" : "border-slate-200"
      }`}
    >
      <div className="flex items-center gap-2">
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-xl ${
            tone === "amber" ? "bg-amber-50 text-amber-600" : tone === "rose" ? "bg-rose-50 text-rose-600" : "bg-slate-100 text-slate-600"
          }`}
        >
          <Icon size={16} />
        </span>
        <h3 className="text-base font-black text-slate-900">{title}</h3>
      </div>
      {lines.map((t) => (
        <p key={t} className="mt-1.5 text-[13px] leading-6 text-slate-500">
          {t}
        </p>
      ))}
      <div className="mt-3">{body}</div>
      {msg && <p className="mt-2 text-xs font-bold text-slate-600" role="status">{msg}</p>}
    </div>
  );

  // ------------------------------------------------------------ seller
  if (isOwner && !open) {
    return card(
      "slate",
      Handshake,
      "اتفقت مع مشترٍ؟",
      ["احجز الإعلان مؤقتاً حتى تتم الصفقة. يظهر للزوار «محجوزة»، ويمكنهم طلب تنبيه إذا عادت متاحة."],
      picking === "reserve" ? (
        durations((h) =>
          run(async () => {
            await listingReserve({ listingId: listing.id, hours: h });
            setPicking(null);
            return `تم حجز الإعلان لمدة ${reservationDurationLabel(h)}`;
          }),
        )
      ) : (
        <button
          type="button"
          onClick={() => setPicking("reserve")}
          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 py-3 text-sm font-black text-slate-800 hover:bg-slate-50"
        >
          <Lock size={16} /> حجز مؤقت
        </button>
      ),
    );
  }

  if (isOwner) {
    return card(
      awaiting ? "rose" : "amber",
      awaiting ? AlertCircle : Lock,
      awaiting ? "انتهت مدة الحجز: أكّد الحالة" : "إعلانك محجوز",
      [
        ...(!awaiting && until ? [`حتى ${fmt(until)}`] : []),
        ...(awaiting ? ["لن يُبلَّغ المنتظرون حتى تؤكّد: هل ما زالت متاحة؟"] : []),
        count > 0 ? `${count} بانتظارها` : "لا أحد في قائمة الانتظار بعد",
      ],
      <div className="space-y-2">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(async () => {
              const r2 = await listingReservationEnd({ listingId: listing.id, outcome: "available" });
              return r2.notified > 0 ? `عادت متاحة، وأبلغنا ${r2.notified} من المنتظرين` : "عادت متاحة";
            })
          }
          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#2563EB] py-3 text-sm font-black text-white disabled:opacity-60"
        >
          <LockOpen size={16} /> لم تتم الصفقة، متاحة الآن
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (!window.confirm("تعليم الإعلان كمباع؟ سيُغلق الحجز وقائمة الانتظار، ويُبلَّغ المنتظرون أنها بيعت.")) return;
              run(async () => {
                await listingReservationEnd({ listingId: listing.id, outcome: "sold" });
                return "تم تعليم الإعلان كمباع";
              });
            }}
            className="rounded-2xl border border-slate-200 py-2.5 text-sm font-black text-slate-800 disabled:opacity-60"
          >
            تم البيع
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setPicking(picking === "extend" ? null : "extend")}
            className="rounded-2xl border border-slate-200 py-2.5 text-sm font-black text-slate-800 disabled:opacity-60"
          >
            تمديد
          </button>
        </div>
        {picking === "extend" &&
          durations((h) =>
            run(async () => {
              await listingReservationEnd({ listingId: listing.id, outcome: "extend", hours: h });
              setPicking(null);
              return `مُدّد الحجز ${reservationDurationLabel(h)}`;
            }),
          )}
      </div>,
    );
  }

  // ------------------------------------------------------------ buyer
  return card(
    "amber",
    Clock,
    "محجوزة مؤقتاً",
    [
      awaiting
        ? "انتهت مدة الحجز، وننتظر تأكيد البائع لحالتها."
        : until
          ? `محجوزة حتى ${fmt(until)}`
          : "البائع حجزها لمشترٍ آخر.",
      ...(count > 0 ? [`${count} بانتظارها`] : []),
      waiting
        ? "أنت في قائمة الانتظار. سنرسل لك إشعاراً إذا عادت متاحة."
        : "إذا لم تتم الصفقة، نرسل إشعاراً لكل المنتظرين في اللحظة نفسها.",
    ],
    waiting ? (
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          run(async () => {
            await listingWaitlistLeave({ listingId: listing.id });
            return "لن تصلك تنبيهات عن هذا الإعلان";
          })
        }
        className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 py-3 text-sm font-black text-slate-800 disabled:opacity-60"
      >
        <BellOff size={16} /> إلغاء التنبيه
      </button>
    ) : (
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          if (!user) {
            router.push(`/login?redirect=${encodeURIComponent(`/listings/${listing.id}`)}`);
            return;
          }
          run(async () => {
            await listingWaitlistJoin({ listingId: listing.id });
            return "تم. سنخبرك إذا عادت متاحة";
          });
        }}
        className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#2563EB] py-3 text-sm font-black text-white disabled:opacity-60"
      >
        <Bell size={16} /> أخبرني إذا عادت متاحة
      </button>
    ),
  );
}
