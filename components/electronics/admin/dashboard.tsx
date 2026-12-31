"use client";

/** The staff pages of the electronics section. Each tab needs its own permission; the server checks it again. */
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Flag, Smartphone, Store as StoreIcon } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useAdminRole } from "@/hooks/admin/use-admin-role";
import { useCatalog, useFeed, type Feed } from "@/hooks/electronics/use-electronics";
import { errorMessage, type MyStore } from "@/lib/electronics/client";
import type { Item } from "@/lib/electronics/query";
import { LOG_LABELS, PROMO_LABELS, logPath, runningPromos, staffStorePath, type PromoKind } from "@/lib/electronics/staff";
import { fetchByStatus, fetchLog, fetchPromoted, fetchStoreRequests, fetchStoresByStatus } from "@/lib/electronics/staff-client";
import { STATUS_LABELS } from "@/lib/electronics/text";
import { PRODUCT_GRID, ProductCard } from "../card";
import { formatDay, smallButton } from "../owner-tools";
import { Promos } from "../staff-tools";
import { Avatar, Chips, FeedGrid, Loading, Message, Retry, VerifiedMark } from "../ui";
import { BrandsEditor } from "./brands";
import { CategoriesEditor } from "./categories";
import { FiguresTab, QuotasTab } from "./figures";
import { PricesTab, WinnersTab } from "./money";

const TABS = {
  listings: { label: "الإعلانات", permission: "listings.approve", page: ListingsQueue },
  stores: { label: "المتاجر", permission: "listings.approve", page: StoresQueue },
  categories: { label: "التصنيفات", permission: "brands.edit", page: CategoriesEditor },
  brands: { label: "الماركات", permission: "brands.edit", page: BrandsEditor },
  promos: { label: "الإعلانات المميزة", permission: "listings.feature", page: PromotedTab },
  winners: { label: "بلاغات المزادات", permission: "listings.approve", page: WinnersTab },
  figures: { label: "التقارير", permission: "analytics.view", page: FiguresTab },
  prices: { label: "الأسعار", permission: "settings.edit", page: PricesTab },
  quotas: { label: "الحصص", permission: "settings.edit", page: QuotasTab },
  log: { label: "سجل الإدارة", permission: "logs.view", page: LogTab },
};
type Tab = keyof typeof TABS;

export function ElectronicsAdmin() {
  const { can, loading } = useAdminRole();
  const { user } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const mine = (Object.keys(TABS) as Tab[]).filter((t) => can(TABS[t].permission));
  const asked = params.get("tab") as Tab | null;
  const tab = asked && mine.includes(asked) ? asked : mine[0];
  if (loading || !user) return <Loading />;
  if (!tab) return <Message icon={Smartphone} text="لا تملك صلاحية إدارة الإلكترونيات" />;
  const Page = TABS[tab].page;
  return (
    <div className="space-y-5" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-black text-slate-900 dark:text-white">إدارة الإلكترونيات</h1>
        {can("reports.view") && <Link href="/admin/moderation/reports?type=electronics" className={smallButton}><Flag size={15} /> بلاغات الإلكترونيات</Link>}
      </div>
      <Chips options={Object.fromEntries(mine.map((t) => [t, TABS[t].label]))} value={tab} onChange={(t) => t && router.replace(`/admin/electronics?tab=${t}`, { scroll: false })} />
      <Page key={tab} />
    </div>
  );
}

const Head = ({ text, feed }: { text: string; feed: Feed<unknown> }) => (
  <div className="flex flex-wrap items-center justify-between gap-3">
    <p className="text-sm text-slate-500 dark:text-slate-400">{text}</p>
    <Retry onClick={feed.refresh} label="تحديث" />
  </div>
);
const Why = ({ text }: { text: string | null }) =>
  text ? <p className="whitespace-pre-line break-words border-t border-slate-100 p-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">{text}</p> : null;

function ListingsQueue() {
  const [status, setStatus] = useState("pending");
  const { categories } = useCatalog();
  // What an owner deleted is theirs: nothing to decide.
  const feed = useFeed<Item>(`staff listings ${status}`, (c) => fetchByStatus(status, c), (l) => l.id, (l) => status !== "removed" || l.removedBy === "staff");
  return (
    <>
      <Chips options={{ ...STATUS_LABELS, removed: "أزالته الإدارة" }} value={status} onChange={(s) => s && setStatus(s)} />
      <Head text="الأقدم أولاً. افتح الإعلان لاتخاذ القرار." feed={feed} />
      <FeedGrid feed={feed} idOf={(l) => l.id} className={PRODUCT_GRID}
        card={(l) => <ProductCard listing={l} category={categories.find((c) => c.id === l.categoryId)} footer={<Why text={l.reviewReason} />} />}
        empty={<Message icon={Smartphone} text={status === "pending" ? "لا توجد إعلانات تنتظر المراجعة" : "لا توجد إعلانات هنا"} />} />
    </>
  );
}

const STORE_LISTS = {
  pending: "متاجر جديدة", changes: "تعديل اسم أو صور", badges: "طلبات التوثيق", approved: "منشورة", rejected: "مرفوضة", suspended: "موقوفة",
};
function StoresQueue() {
  const [list, setList] = useState<string>("pending");
  const feed = useFeed<MyStore>(`staff stores ${list}`, (c) => (list === "changes" || list === "badges" ? fetchStoreRequests(list, c) : fetchStoresByStatus(list, c)),
    (s) => s.uid, () => true);
  return (
    <>
      <Chips options={STORE_LISTS} value={list} onChange={(s) => s && setList(s)} />
      <Head text="الأقدم أولاً. افتح المتجر لاتخاذ القرار." feed={feed} />
      <FeedGrid feed={feed} idOf={(s) => s.uid} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
        card={(s) => (
          <div className="card overflow-hidden p-0">
            <Link href={staffStorePath(s.uid)} className="flex items-center gap-3 p-4 hover:bg-slate-50 dark:hover:bg-slate-800">
              <Avatar name={s.name} src={s.logo ?? ""} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5"><b className="truncate">{s.name}</b>{s.verified && <VerifiedMark label={false} />}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">{s.city}{s.createdAt ? `، ${formatDay(s.createdAt)}` : ""}</span>
              </span>
            </Link>
            <Why text={s.reviewReason} />
          </div>
        )}
        empty={<Message icon={StoreIcon} text="لا توجد متاجر هنا" />} />
    </>
  );
}

function PromotedTab() {
  const { user } = useAuth();
  const toast = useToast();
  const [kind, setKind] = useState<PromoKind>("featuredUntil");
  const [busy, setBusy] = useState(false);
  const { categories } = useCatalog();
  const feed = useFeed<Item>(`staff promos ${kind}`, (c) => fetchPromoted(kind, c), (l) => l.id, (l) => runningPromos(l, Date.now()).some((p) => p.kind === kind));
  const run = async (what: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await what();
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  return (
    <>
      <Chips options={PROMO_LABELS} value={kind} onChange={(k) => k && setKind(k as PromoKind)} />
      <Head text="ما ينتهي أولاً يظهر أولاً. لترويج إعلان آخر افتح صفحته." feed={feed} />
      <FeedGrid feed={feed} idOf={(l) => l.id} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        card={(l) => (
          <ProductCard listing={l} category={categories.find((c) => c.id === l.categoryId)}
            footer={<div className="border-t border-slate-100 p-3 dark:border-slate-800"><Promos listing={l} mine={l.ownerId === user?.uid} busy={busy} run={run} onChanged={feed.refresh} /></div>} />
        )}
        empty={<Message icon={Smartphone} text="لا توجد إعلانات مروّجة من هذا النوع" />} />
    </>
  );
}

function LogTab() {
  const feed = useFeed(`staff log`, fetchLog, (e) => e.id, () => true);
  return (
    <>
      <Head text="كل قرار اتخذه فريق الإدارة في الإلكترونيات، الأحدث أولاً." feed={feed} />
      <FeedGrid feed={feed} idOf={(e) => e.id} className="space-y-2"
        card={(e) => {
          const path = logPath(e);
          return (
            <div className="card flex flex-wrap items-start justify-between gap-x-4 gap-y-1 p-3 text-sm">
              <div className="min-w-0">
                <p className="font-black text-slate-900 dark:text-white">{LOG_LABELS[e.action] ?? e.action}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">بواسطة <bdi>{e.by}</bdi></p>
                {e.reason && <p className="break-words text-xs text-slate-600 dark:text-slate-300">{e.reason}</p>}
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                {e.at && <time dateTime={new Date(e.at).toISOString()}>{formatDay(e.at)} <bdi>{new Date(e.at).toTimeString().slice(0, 5)}</bdi></time>}
                {path ? <Link href={path} className="font-bold text-brand-700 hover:underline dark:text-brand-300">فتح</Link> : <bdi>{e.targetId}</bdi>}
              </div>
            </div>
          );
        }}
        empty={<Message icon={Smartphone} text="لا توجد إجراءات بعد" />} />
    </>
  );
}
