"use client";

/** Visits that customers asked for. The seller accepts, declines or offers another time. */
import { useState } from "react";
import Link from "next/link";
import { CalendarClock, CalendarDays, Clock, Phone } from "lucide-react";
import { LOAD_FAILED, Loading, Message, Retry } from "@/components/electronics/ui";
import { useToast } from "@/contexts/ToastContext";
import { useWatch } from "@/hooks/electronics/use-electronics";
import { setAppointment, watchAppointments } from "@/lib/appointments/client";
import { patchOf, statusLabel, type Answer, type Appointment } from "@/lib/appointments/core";
import { storePath } from "@/lib/storefront/core";
import { cn } from "@/lib/utils";

const TONES: Record<string, string> = {
  pending: "bg-brand-50 text-brand-800 dark:bg-brand-900/40 dark:text-brand-200",
  accepted: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200",
  rejected: "bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200",
  rescheduled: "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200",
};
const when = (d: Date) => d.toLocaleString("ar-LY-u-nu-latn", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });

export function Appointments({ uid }: { uid: string }) {
  const [tries, setTries] = useState(0);
  const s = useWatch<Appointment[]>(`appointments ${uid} ${tries}`, (cb, onErr) => watchAppointments(uid, cb, onErr));
  if (s.failed) return <Message icon={CalendarDays} text={LOAD_FAILED} action={<Retry onClick={() => setTries(tries + 1)} />} />;
  if (!s.value) return <Loading />;
  if (!s.value.length) return <Message icon={CalendarDays} text="لا توجد طلبات مواعيد بعد" />;
  return <ul className="space-y-3">{s.value.map((a) => <Card key={a.id} appointment={a} />)}</ul>;
}

function Card({ appointment: a }: { appointment: Appointment }) {
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [at, setAt] = useState("");
  // The list is live: it shows the answer at once, and takes it back if the server refuses it.
  const answer = (action: Answer) => {
    let patch;
    try {
      patch = patchOf(action, at ? new Date(at) : null, new Date());
    } catch {
      return toast.warning("اختر موعداً لم يأتِ بعد");
    }
    setAsking(false);
    setAppointment(a.id, patch).catch(() => toast.error("تعذّر حفظ ردك. تحقّق من اتصالك ثم حاول مجدداً."));
  };
  return (
    <li className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <Link href={storePath(a.userId)} className="min-w-0 break-words font-black text-slate-900 hover:underline dark:text-white">{a.name}</Link>
        <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-bold", TONES[a.status])}>{statusLabel(a.status)}</span>
      </div>
      <div className="mt-2 space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
        <p className="flex items-center gap-2"><CalendarDays size={16} className="shrink-0 text-slate-400" aria-hidden="true" />
          {a.listingId ? <Link href={`/listings/${encodeURIComponent(a.listingId)}`} className="hover:underline">{a.type}</Link> : a.type}</p>
        <p className="flex items-center gap-2"><Clock size={16} className="shrink-0 text-slate-400" aria-hidden="true" /> {a.date ? when(a.date) : "لم يُحدّد موعد"}</p>
        {a.proposedDate && <p className="flex items-center gap-2"><CalendarClock size={16} className="shrink-0 text-slate-400" aria-hidden="true" /> اقتراحك: {when(a.proposedDate)}</p>}
        {a.phone && <p className="flex items-center gap-2"><Phone size={16} className="shrink-0 text-slate-400" aria-hidden="true" /> <a href={`tel:${a.phone}`} dir="ltr" className="hover:underline">{a.phone}</a></p>}
        {a.note && <p className="whitespace-pre-line break-words rounded-xl bg-slate-50 p-2.5 leading-6 dark:bg-slate-800/60">{a.note}</p>}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {a.status !== "accepted" && <button type="button" className="btn-primary" onClick={() => answer("accept")}>قبول</button>}
        {a.status !== "rejected" && <button type="button" className="btn-secondary" onClick={() => answer("reject")}>رفض</button>}
        <button type="button" aria-expanded={asking} className="btn-secondary" onClick={() => setAsking(!asking)}>اقتراح موعد آخر</button>
      </div>
      {asking && (
        <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => (e.preventDefault(), answer("propose"))}>
          <label className="min-w-0 flex-1"><span className="label">الموعد المقترح</span>
            <input type="datetime-local" className="input" dir="ltr" value={at} onChange={(e) => setAt(e.target.value)} /></label>
          <button type="submit" className="btn-primary">إرسال الاقتراح</button>
        </form>
      )}
    </li>
  );
}
