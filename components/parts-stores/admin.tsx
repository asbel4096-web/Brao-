"use client";

/** Parts shops for staff. Decisions are made on the page of the shop or the part. */
import { useState } from "react";
import Link from "next/link";
import { CircleCheck, Store as StoreIcon, Wrench, X } from "lucide-react";
import { Chip, FeedGrid, LOAD_FAILED, Loading, Message, Retry } from "@/components/electronics/ui";
import { useToast } from "@/contexts/ToastContext";
import { useAdminRole } from "@/hooks/admin/use-admin-role";
import { useFeed, useRead } from "@/hooks/electronics/use-electronics";
import { useAllFeatureFlags } from "@/hooks/features/use-feature-flag";
import { errorMessage, readAccount, type Cursor, type Page } from "@/lib/electronics/client";
import { FLAG, REPORT_TARGETS, STATUSES, reportedPath, type PartsItem, type PartsShop } from "@/lib/parts-stores/core";
import { fetchChanges, fetchRecent, fetchStaffShops, readReports, readTrials, setTrial } from "@/lib/parts-stores/staff-client";
import { ITEMS_GRID, PartCard, ShopTile } from "./card";

const TABS = { requests: "بانتظار المراجعة", changes: "تعديل اسم أو صور", all: "كل المحلات", recent: "أضيف حديثاً", reports: "البلاغات", trial: "حسابات التجربة" };
type Tab = keyof typeof TABS;

export function PartsStoresAdmin() {
  const { can, role, loading } = useAdminRole();
  const { flags, loaded } = useAllFeatureFlags();
  const [tab, setTab] = useState<Tab>("requests");
  if (loading) return <Loading />;
  if (!can("listings.approve")) return <Message icon={StoreIcon} text="هذه الصفحة للمراجعين فقط" />;
  // Once the section is open everybody uses it, so there is nobody to let in.
  const trials = (role === "super_admin" || role === "admin") && loaded && flags.get(FLAG)?.enabled !== true;
  const now = tab === "trial" && !trials ? "requests" : tab;
  return (
    <div className="space-y-5" dir="rtl">
      <h1 className="text-xl font-black text-slate-900 dark:text-white">محلات قطع الغيار</h1>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(TABS) as Tab[]).filter((t) => t !== "trial" || trials).map((t) => <Chip key={t} selected={now === t} onClick={() => setTab(t)}>{TABS[t]}</Chip>)}
      </div>
      {now === "requests" ? <Shops key={now} id={now} fetch={(c) => fetchStaffShops("pending", c)} none="لا توجد محلات تنتظر المراجعة" />
        : now === "changes" ? <Shops key={now} id={now} fetch={fetchChanges} none="لا توجد تعديلات تنتظر المراجعة" />
        : now === "all" ? <Shops key={now} id={now} fetch={(c) => fetchStaffShops(null, c)} none="لا توجد محلات بعد" withStatus />
        : now === "recent" ? <Recent /> : now === "reports" ? <Reports /> : <Trials />}
    </div>
  );
}

function Shops({ id, fetch, none, withStatus = false }: { id: string; fetch: (c: Cursor) => Promise<Page<PartsShop>>; none: string; withStatus?: boolean }) {
  const feed = useFeed<PartsShop>(`staff parts shops ${id}`, fetch, (s) => s.uid, () => true);
  return (
    <>
      <Retry onClick={feed.refresh} label="تحديث" />
      <FeedGrid feed={feed} idOf={(s) => s.uid} className={ITEMS_GRID} empty={<Message icon={CircleCheck} text={none} />} card={(s) => (
        <div>
          <ShopTile shop={s} />
          {withStatus && <p className="mt-1 px-2 text-xs font-bold text-slate-600 dark:text-slate-300">{s.status === "approved" && s.closed ? "مغلق مؤقتاً" : STATUSES[s.status]}</p>}
        </div>
      )} />
    </>
  );
}

function Recent() {
  const feed = useFeed<PartsItem>("staff parts recent", fetchRecent, (i) => i.id, () => true);
  return (
    <>
      <Retry onClick={feed.refresh} label="تحديث" />
      <FeedGrid feed={feed} idOf={(i) => i.id} className={ITEMS_GRID} empty={<Message icon={CircleCheck} text="لا توجد قطع بعد" />} card={(i) => (
        <div>
          <PartCard item={i} withShop />
          {i.removed && <p className="mt-1 px-2 text-xs font-bold text-rose-700 dark:text-rose-300">أزالتها الإدارة</p>}
        </div>
      )} />
    </>
  );
}

function Reports() {
  const read = useRead("staff parts reports", readReports);
  if (read.failed) return <Message icon={StoreIcon} text={LOAD_FAILED} action={<Retry onClick={read.retry} />} />;
  if (read.loading || !read.value) return <Loading />;
  if (!read.value.length) return <Message icon={CircleCheck} text="لا توجد بلاغات مفتوحة" />;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {read.value.map((r) => {
        const item = r.targetType === REPORT_TARGETS.item, Icon = item ? Wrench : StoreIcon, path = reportedPath(r, r.id);
        const body = (
          <>
            <Icon size={20} aria-hidden="true" className="mt-1 shrink-0 text-rose-600 dark:text-rose-400" />
            <span className="min-w-0">
              <span className="block text-xs text-slate-600 dark:text-slate-300">{item ? "بلاغ عن قطعة" : "بلاغ عن محل"}</span>
              <bdi className="block break-words font-black text-slate-900 dark:text-white">{r.reason}</bdi>
              {r.description && <bdi className="line-clamp-4 break-words text-sm text-slate-700 dark:text-slate-200">{r.description}</bdi>}
            </span>
          </>
        );
        const className = "card flex h-full items-start gap-3 p-4";
        return <li key={r.id}>{path ? <Link href={path} className={`${className} transition hover:border-brand-300`}>{body}</Link> : <div className={className}>{body}</div>}</li>;
      })}
    </ul>
  );
}

function Trials() {
  const toast = useToast();
  const read = useRead("staff parts trials", readTrials);
  const [uid, setUid] = useState("");
  const [busy, setBusy] = useState(false);
  const change = async (id: string, on: boolean) => {
    setBusy(true);
    try {
      await setTrial(id, on);
      toast.success(on ? "أُضيف الحساب إلى التجربة" : "أُزيل الحساب من التجربة");
      if (on) setUid("");
      read.retry();
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  return (
    <div className="max-w-xl space-y-4">
      <p className="text-sm leading-7 text-slate-600 dark:text-slate-300">تفتح هذه الحسابات محلاتها وتجرّب القسم وهو مغلق. انسخ UID الحساب من شاشة المستخدمين.</p>
      <form className="space-y-3" onSubmit={(e) => (e.preventDefault(), void change(uid.trim(), true))}>
        <label className="block"><span className="label">معرّف الحساب UID</span><input className="input" dir="ltr" maxLength={128} value={uid} onChange={(e) => setUid(e.target.value)} /></label>
        <button type="submit" disabled={busy || !uid.trim()} className="btn-primary">أضف الحساب</button>
      </form>
      {read.failed ? <Message icon={StoreIcon} text={LOAD_FAILED} action={<Retry onClick={read.retry} />} /> : read.loading ? <Loading />
        : !read.value?.length ? <Message icon={CircleCheck} text="لا توجد حسابات تجربة" /> : (
          <ul className="card divide-y divide-slate-100 px-4 dark:divide-slate-800">
            {read.value.map((id) => <Trial key={id} uid={id} busy={busy} onRemove={() => void change(id, false)} />)}
          </ul>
        )}
    </div>
  );
}
function Trial({ uid, busy, onRemove }: { uid: string; busy: boolean; onRemove: () => void }) {
  const name = useRead(`account ${uid}`, () => readAccount(uid)).value?.name;
  return (
    <li className="flex items-center justify-between gap-3 py-2">
      <span className="min-w-0">{name && <bdi className="block break-words font-black">{name}</bdi>}<bdi dir="ltr" className="block break-all text-xs text-slate-600 dark:text-slate-300">{uid}</bdi></span>
      <button type="button" disabled={busy} onClick={onRemove} aria-label={`إزالة ${name || uid}`} className="grid h-11 w-11 shrink-0 place-items-center text-slate-500"><X size={18} /></button>
    </li>
  );
}
