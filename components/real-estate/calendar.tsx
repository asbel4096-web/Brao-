"use client";

/** The days of a daily rental: what the advertiser marked as booked. Nothing is booked or paid here. */
import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import { useToast } from "@/contexts/ToastContext";
import { addDays, bookedChanges, CALENDAR_DAYS_AHEAD, dayKey, monthDays } from "@/lib/real-estate/calendar";
import { errorMessage, setBookedDays } from "@/lib/real-estate/client";
import type { Property } from "@/lib/real-estate/core";
import { cn, timeAgo } from "@/lib/utils";

const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const WEEKDAYS = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];

/** One month at a time, from this month to a year ahead. With `onToggle` a click marks or frees a day. */
function Month({ booked, onToggle }: { booked: ReadonlySet<string>; onToggle?: (day: string) => void }) {
  const [ahead, setAhead] = useState(0);
  const now = new Date(), today = dayKey(now), last = addDays(now, CALENDAR_DAYS_AHEAD), lastKey = dayKey(last);
  const month = new Date(now.getFullYear(), now.getMonth() + ahead, 1);
  const arrow = "grid h-10 w-10 place-items-center rounded-full text-brand-700 transition hover:bg-brand-50 disabled:opacity-30 dark:text-brand-300 dark:hover:bg-brand-900/30";
  return (
    <div>
      <div className="flex items-center justify-between">
        <button type="button" className={arrow} aria-label="الشهر السابق" disabled={ahead === 0} onClick={() => setAhead(ahead - 1)}><ChevronRight size={20} /></button>
        <p aria-live="polite" className="font-black text-slate-950 dark:text-white">{MONTHS[month.getMonth()]} {month.getFullYear()}</p>
        <button type="button" className={arrow} aria-label="الشهر التالي" disabled={new Date(month.getFullYear(), month.getMonth() + 1, 1) > last} onClick={() => setAhead(ahead + 1)}>
          <ChevronLeft size={20} />
        </button>
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((d) => <span key={d} className="truncate py-1 text-[10px] font-bold text-slate-500 sm:text-xs">{d}</span>)}
        {monthDays(month.getFullYear(), month.getMonth()).map((day, i) => {
          if (!day) return <span key={i} />;
          const taken = booked.has(day), open = day >= today && day <= lastKey, date = Number(day.slice(8));
          const look = cn("grid h-10 place-items-center rounded-xl text-sm font-bold",
            !open ? "text-slate-300 dark:text-slate-600"
              : taken ? "bg-rose-600 text-white line-through" : "bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200");
          const label = `${date} ${MONTHS[month.getMonth()]}، ${taken ? "محجوز" : "متاح"}`;
          return onToggle && open
            ? <button key={day} type="button" aria-pressed={taken} aria-label={label} onClick={() => onToggle(day)} className={cn(look, "transition hover:ring-2 hover:ring-brand-400")}>{date}</button>
            : <span key={day} aria-label={open ? label : undefined} className={look}>{date}</span>;
        })}
      </div>
      <p className="mt-3 flex gap-4 text-xs font-bold text-slate-600 dark:text-slate-300">
        <span className="inline-flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-emerald-200 dark:bg-emerald-700" /> متاح</span>
        <span className="inline-flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-rose-600" /> محجوز</span>
      </p>
    </div>
  );
}

/** On the page of a listing. A calendar that was never filled says so: its days are not known, not free. */
export function StayCalendar({ property: p, mine }: { property: Property; mine: boolean }) {
  return (
    <div className="card space-y-3 p-4">
      {p.calendarUpdatedAt === null ? (
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {mine ? "حدّد الأيام المحجوزة ليعرف المهتمون متى العقار متاح." : "لم يحدد المعلن الأيام المحجوزة. اسأله عن الأيام التي تريدها."}
        </p>
      ) : (
        <>
          <Month booked={new Set(p.bookedDays)} />
          <p className="text-xs text-slate-500">حدّثه المعلن {timeAgo(p.calendarUpdatedAt)}</p>
        </>
      )}
      {mine ? <CalendarButton property={p} className="btn-secondary" />
        : <p className="text-xs text-slate-500">أكّد الأيام مع المعلن قبل أي دفع. لا حجز ولا دفع داخل الموقع.</p>}
    </div>
  );
}

/** Opens the owner's editor. */
export function CalendarButton({ property: p, className, onSaved }: { property: Property; className: string; onSaved?: () => Promise<void> }) {
  const toast = useToast();
  const [days, setDays] = useState<Set<string> | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      // Also without a change: it says that the calendar is up to date.
      const today = dayKey(new Date());
      await setBookedDays(p.id, bookedChanges(p.bookedDays.filter((d) => d >= today), days!));
      toast.success("حُفظ التقويم");
      setDays(null);
      await onSaved?.().catch(() => {});
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  const toggle = (d: string) => setDays((old) => {
    const next = new Set(old);
    if (!next.delete(d)) next.add(d);
    return next;
  });
  return (
    <>
      <button type="button" className={className} onClick={() => setDays(new Set(p.bookedDays.filter((d) => d >= dayKey(new Date()))))}>
        <CalendarDays size={15} /> تعديل التقويم
      </button>
      <Sheet open={days !== null} title="الأيام المحجوزة" onClose={() => setDays(null)} busy={busy}>
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">اضغط على اليوم لتجعله محجوزاً، واضغط عليه مرة أخرى ليعود متاحاً.</p>
          {days && <Month booked={days} onToggle={toggle} />}
          <button type="button" className="btn-primary w-full" disabled={busy} onClick={save}>
            {busy ? <Loader2 size={18} className="animate-spin" /> : "حفظ التقويم"}
          </button>
        </div>
      </Sheet>
    </>
  );
}
