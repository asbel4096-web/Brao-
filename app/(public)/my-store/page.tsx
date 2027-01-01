"use client";

/**
 * F06 — «متجري»: the showroom's store link (bratshocar.com/@handle) and its figures.
 * Figures come from getStoreStats (server); a showroom sees only its own.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Eye, MessageCircle, Share2, Store, TrendingUp } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { MerchantDashboard } from "@/components/merchant/dashboard";
import { MyMerchant } from "@/components/merchant/form";
import { useFeatureFlag } from "@/hooks/features/use-feature-flag";
import { useDashboardOpen } from "@/hooks/merchant/use-dashboard";
import { useMerchant } from "@/hooks/merchant/use-merchant";
import { isShowroomAccount } from "@/lib/merchant/form";
import { formatNumber } from "@/lib/utils";
import { normalizeHandle, storePath, type StoreStats } from "@/lib/storefront/core";
import { claimStoreHandle, fetchStoreStats, ownedHandle } from "@/lib/storefront/client";

export default function MyStorePage() {
  const { user, profile, loading, isAdmin } = useAuth() as any;
  // The merchant store: when it is open, and before that for staff only. Everybody else has this page as before.
  const merchants = useFeatureFlag("unified_merchant") || isAdmin === true;
  const record = useMerchant(merchants && user ? user.uid : null), merchant = record.value;
  // The dashboard replaces the figures below, for an account that has a store record.
  const open = useDashboardOpen(), dashboard = open && !!merchant, deciding = open && record.loading;
  const router = useRouter();
  const toast = useToast();
  const [handle, setHandle] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState<StoreStats | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) router.push("/login?redirect=/my-store");
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    ownedHandle(user.uid, profile?.username).then(setHandle);
  }, [user, profile?.username]);

  useEffect(() => {
    if (!user || dashboard || deciding) return;
    fetchStoreStats()
      .then(setStats)
      .catch((e) => setStatsError(e?.message || "تعذّر تحميل الإحصاءات"));
  }, [user, profile?.username, dashboard, deciding]);

  if (!user) return null;
  const showroom = isShowroomAccount(profile) || merchant?.status === "approved";
  const url = typeof window !== "undefined" ? `${window.location.origin}${storePath(user.uid, handle)}` : "";

  const claim = async () => {
    const h = normalizeHandle(input);
    if (!h) {
      toast.error("الرابط من 3 إلى 20 حرفاً: حروف إنجليزية صغيرة وأرقام و _ و . فقط");
      return;
    }
    setBusy(true);
    try {
      setHandle(await claimStoreHandle(h));
      toast.success("تم حجز الرابط");
    } catch (e: any) {
      toast.error(e?.message || "تعذّر حجز الرابط");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("تم نسخ الرابط");
    } catch {
      toast.info(url);
    }
  };

  return (
    <section className="container max-w-3xl py-6 sm:py-8" dir="rtl">
      <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900 dark:text-white">
        <Store size={22} /> متجري
      </h1>

      {merchants && <div className="mt-5"><MyMerchant key={user.uid} uid={user.uid} profile={profile} handle={handle}
        dashboard={open ? (m, onEdit) => <MerchantDashboard uid={m.uid} departments={m.departments} onEdit={onEdit} /> : undefined} /></div>}

      <div className="mt-5 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="text-sm font-black text-slate-900 dark:text-white">{merchant ? "رابط متجرك" : "رابط معرضك"}</div>
        {handle ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Link href={storePath(user.uid, handle)} className="font-bold text-blue-600" dir="ltr">
              bratshocar.com/@{handle}
            </Link>
            <button type="button" onClick={copy} className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-black">
              <Copy size={13} /> نسخ
            </button>
          </div>
        ) : showroom ? (
          <div className="mt-3">
            <p className="text-xs text-slate-500">اختر اسماً قصيراً {merchant ? "لمتجرك" : "لمعرضك"} — يظهر في الرابط ولا يتكرّر.</p>
            <div className="mt-2 flex gap-2" dir="ltr">
              <span className="self-center text-sm font-bold text-slate-500">bratshocar.com/@</span>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="noor.motors"
                maxLength={21}
                className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              <button type="button" disabled={busy} onClick={claim} className="btn-primary h-10 px-4 text-sm">
                {busy ? "..." : "احجز"}
              </button>
            </div>
          </div>
        ) : (
          <p className="mt-2 text-xs text-slate-500">
            رابط المتجر متاح لحسابات المعارض والشركات. رابط صفحتك الحالي:{" "}
            <Link href={storePath(user.uid)} className="font-bold text-blue-600">
              صفحتي
            </Link>
          </p>
        )}
      </div>

      {!dashboard && !deciding && <>
      <h2 className="mt-8 text-lg font-black text-slate-900 dark:text-white">إحصاءات آخر 30 يوماً وإجمالي المعرض</h2>
      {statsError && <p className="mt-3 text-sm text-rose-600">{statsError}</p>}
      {!stats && !statsError && <div className="skeleton mt-3 h-28 w-full rounded-3xl" />}
      {stats && (
        <>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Kpi icon={Eye} label="زيارات المعرض" value={stats.totals.visits} />
            <Kpi icon={TrendingUp} label="مشاهدات السيارات" value={stats.carViews} />
            <Kpi icon={MessageCircle} label="نقرات واتساب" value={stats.totals.whatsappClicks} />
            <Kpi icon={Share2} label="المشاركات" value={stats.totals.shares} />
          </div>
          {stats.daily.length > 0 && (
            <div className="mt-4 rounded-3xl border border-slate-200 p-4 dark:border-slate-800">
              <div className="text-xs font-black text-slate-600 dark:text-slate-300">الزيارات يومياً</div>
              <div className="mt-3 flex h-24 items-end gap-1" aria-label="الزيارات يومياً">
                {(() => {
                  const max = Math.max(1, ...stats.daily.map((d) => d.visits));
                  return stats.daily.map((d) => (
                    <div
                      key={d.day}
                      title={`${d.day}: ${d.visits}`}
                      className="flex-1 rounded-t bg-blue-500/80"
                      style={{ height: `${Math.max(4, (d.visits / max) * 100)}%` }}
                    />
                  ));
                })()}
              </div>
            </div>
          )}
          <h3 className="mt-6 text-base font-black text-slate-900 dark:text-white">الأكثر مشاهدة</h3>
          {stats.top.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">لا مشاهدات بعد.</p>
          ) : (
            <ol className="mt-2 space-y-2">
              {stats.top.map((r, i) => (
                <li key={r.id}>
                  <Link href={`/listings/${r.id}`} className="flex items-center justify-between rounded-2xl border border-slate-200 p-3 text-sm dark:border-slate-800">
                    <span className="font-bold">{i + 1}. {r.title || "إعلان"}</span>
                    <span className="text-slate-500">{formatNumber(r.views)} مشاهدة</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
          <h3 className="mt-6 text-base font-black text-slate-900 dark:text-white">كل السيارات المعروضة</h3>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th className="py-2">السيارة</th>
                  <th>مشاهدات</th>
                  <th>واتساب</th>
                  <th>مشاركات</th>
                </tr>
              </thead>
              <tbody>
                {stats.listings.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-2">
                      <Link href={`/listings/${r.id}`} className="font-bold">{r.title || "إعلان"}</Link>
                    </td>
                    <td>{formatNumber(r.views)}</td>
                    <td>{formatNumber(r.whatsappClicks)}</td>
                    <td>{formatNumber(r.shares)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      </>}
    </section>
  );
}

function Kpi({ icon: Icon, label, value }: { icon: any; label: string; value: number }) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <Icon size={18} className="text-blue-600" />
      <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{formatNumber(value)}</div>
      <div className="text-xs text-slate-500">{label}</div>
    </div>
  );
}
