"use client";

/** Hiding, featuring and ordering trusted stores. Accepting and rejecting stay on each activity's own screen. */
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw, Store as StoreIcon } from "lucide-react";
import { smallButton } from "@/components/electronics/owner-tools";
import { Chip, FeedGrid, Loading, Message, Retry } from "@/components/electronics/ui";
import { SmartImage } from "@/components/listing-images/smart-image";
import { useToast } from "@/contexts/ToastContext";
import { useAdminRole } from "@/hooks/admin/use-admin-role";
import { useFeed, useRead } from "@/hooks/electronics/use-electronics";
import { errorMessage } from "@/lib/electronics/client";
import {
  ACTIVITIES, ACTIVITY_IDS, POSITION_MAX, STATUSES, changeOf, countLabel, parsePosition, storePath, type Activity, type Choice, type TrustedStore,
} from "@/lib/trusted-stores/core";
import { fetchStaffStores, fetchStatusCounts, findReview, manageStore, refreshStores } from "@/lib/trusted-stores/staff-client";
import { ACTIVITY_ICONS } from "./card";

export function TrustedStoresAdmin() {
  const { can, loading } = useAdminRole();
  if (loading) return <Loading />;
  if (!can("listings.approve")) return <Message icon={StoreIcon} text="هذه الصفحة للمراجعين فقط" />;
  return <Lists />;
}

function Lists() {
  const toast = useToast();
  const { role, isSuperAdmin } = useAdminRole();
  const [status, setStatus] = useState("pending");
  const [activity, setActivity] = useState<Activity | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const counts = useRead("trusted counts", fetchStatusCounts);
  const feed = useFeed<TrustedStore>(`trusted staff ${status} ${activity}`, (c) => fetchStaffStores(status, activity, c), (s) => s.id, () => true);
  const again = () => (feed.refresh(), counts.retry());
  const refresh = async () => {
    setRefreshing(true);
    try {
      await refreshStores();
      toast.success("حُدّثت المتاجر من مصادرها");
      again();
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setRefreshing(false);
  };
  return (
    <div className="space-y-5" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-black text-slate-900 dark:text-white">المتاجر الموثوقة</h1>
        <div className="flex flex-wrap gap-2">
          <Retry onClick={again} label="تحديث" />
          {isSuperAdmin && (
            <button type="button" className={smallButton} disabled={refreshing} onClick={() => void refresh()} title="يقرأ كل المتاجر من مصادرها">
              {refreshing ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} تحديث الآن
            </button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {Object.entries(STATUSES).map(([id, label]) => (
          <Chip key={id} selected={status === id} onClick={() => setStatus(id)}>{counts.value ? `${label} (${counts.value[id]})` : label}</Chip>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Chip selected={activity === null} onClick={() => setActivity(null)}>الكل</Chip>
        {ACTIVITY_IDS.map((a) => <Chip key={a} icon={ACTIVITY_ICONS[a]} selected={activity === a} onClick={() => setActivity(a)}>{ACTIVITIES[a].label}</Chip>)}
      </div>
      <FeedGrid feed={feed} idOf={(s) => s.id} className="grid grid-cols-1 gap-4 xl:grid-cols-2"
        card={(s) => <StaffRow key={`${s.id} ${s.hidden} ${s.featured} ${s.position}`} store={s} manages={role === "super_admin" || role === "admin"} />}
        empty={<Message icon={StoreIcon} text="لا توجد متاجر هنا" />} />
    </div>
  );
}

const MARK = "rounded-lg px-2.5 py-1 text-xs font-bold";

export function StaffRow({ store: s, manages }: { store: TrustedStore; manages: boolean }) {
  const toast = useToast();
  const router = useRouter();
  // What the server took last.
  const [now, setNow] = useState<Choice>({ hidden: s.hidden, featured: s.featured, position: s.position });
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Two quick presses come before the button is disabled.
  const sending = useRef(false);
  const once = async (action: () => Promise<void>) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      await action();
    } catch (e) {
      toast.error(errorMessage(e));
    }
    sending.current = false;
    setBusy(false);
  };
  const change = (next: Choice) => once(async () => {
    const sent = changeOf(now, next);
    if (sent) {
      await manageStore(s.id, sent);
      setNow(next);
      toast.success("حُفظ التغيير");
    }
    setTyped(null);
  });
  const review = () => once(async () => {
    const path = await findReview(s);
    if (path) router.push(path);
    else toast.info("طلب توثيق هذا المعرض يُراجع من التطبيق");
  });
  const position = typed === null ? null : parsePosition(typed);
  const Icon = ACTIVITY_ICONS[s.activity];
  return (
    <article className="card space-y-3 p-4">
      <div className="flex items-start gap-3">
        <span className="relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-700 text-white">
          {s.logo ? <SmartImage src={s.logo} alt="" boxRatio={1} sizes="48px" /> : <Icon size={22} aria-hidden="true" />}
        </span>
        <div className="min-w-0">
          <bdi className="block break-words font-black text-slate-900 dark:text-white">{s.name}</bdi>
          <p className="text-xs text-slate-600 dark:text-slate-300">{[ACTIVITIES[s.activity].label, s.city, countLabel(s)].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      {(s.incomplete || now.hidden || now.featured || now.position !== null) && (
        <div className="flex flex-wrap gap-2">
          {s.incomplete && <span className={`${MARK} bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100`}>لم يكمل بطاقته</span>}
          {now.hidden && <span className={`${MARK} bg-rose-100 text-rose-900 dark:bg-rose-900/40 dark:text-rose-100`}>مخفي</span>}
          {now.featured && <span className={`${MARK} bg-brand-600 text-white`}>مميّز</span>}
          {now.position !== null && <span className={`${MARK} bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100`}>الترتيب {now.position}</span>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={smallButton} disabled={busy} onClick={() => void review()}>مراجعة</button>
        {manages && (
          <>
            <button type="button" className={smallButton} disabled={busy} onClick={() => void change({ ...now, hidden: !now.hidden })}>{now.hidden ? "إظهار" : "إخفاء"}</button>
            <button type="button" className={smallButton} disabled={busy} onClick={() => void change({ ...now, featured: !now.featured })}>{now.featured ? "إلغاء التمييز" : "تمييز"}</button>
            <button type="button" className={smallButton} disabled={busy} aria-expanded={typed !== null} onClick={() => setTyped(typed === null ? String(now.position ?? "") : null)}>الترتيب</button>
          </>
        )}
        <Link href={storePath(s)} className="px-2 text-xs font-bold text-brand-700 hover:underline dark:text-brand-300">صفحة المتجر</Link>
      </div>
      {typed !== null && (
        <form className="space-y-1.5" onSubmit={(e) => {
          e.preventDefault();
          if (position !== undefined) void change({ ...now, position });
        }}>
          <div className="flex gap-2">
            <input className="input h-11 max-w-40" inputMode="numeric" autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="ترتيب المتجر في الرئيسية" aria-invalid={position === undefined} />
            <button type="submit" className="btn-primary h-11" disabled={busy || position === undefined}>حفظ</button>
          </div>
          <p role={position === undefined ? "alert" : undefined} className={position === undefined ? "text-xs font-bold text-rose-600 dark:text-rose-400" : "text-xs text-slate-600 dark:text-slate-300"}>
            {position === undefined ? `اكتب رقماً من 1 إلى ${POSITION_MAX}` : "الأصغر أولاً. اتركه فارغاً ليرتَّب تلقائياً."}
          </p>
        </form>
      )}
    </article>
  );
}
