"use client";

/** Buys days as a featured listing from the wallet. On the website only: the app sells nothing. */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Building2, CheckCircle2, Loader2, Star, Wallet } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { TopupMethodsSheet } from "@/components/wallet/topup-methods-sheet";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useAllFeatureFlags } from "@/hooks/features/use-feature-flag";
import { useProperty } from "@/hooks/real-estate/use-real-estate";
import { FEATURE_DAYS, isFeatured, isPropertyVisible } from "@/lib/real-estate/core";
import { attemptKey, attemptSignature, keyAfter, type KeptKey } from "@/lib/wallet/user-wallet";
import { formatBC } from "@/lib/wallet/types";
import { formatDay, StatusStrip } from "./owner-tools";
import { PropertyCard } from "./property-card";
import { Loading, Message, Retry, SectionHead } from "./ui";

/** Kept outside the page: leaving it and coming back after a lost answer must not charge twice. */
let kept: KeptKey | null = null;

/** The price now, not a default: the server refuses any other. */
function useFeaturePrice() {
  const [price, setPrice] = useState<number | "failed" | null>(null);
  const load = useCallback(() => {
    setPrice(null);
    fetch("/api/pricing", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setPrice(Number.isFinite(d?.pricing?.featured) && d.pricing.featured > 0 ? d.pricing.featured : "failed"))
      .catch(() => setPrice("failed"));
  }, []);
  useEffect(load, [load]);
  return { price, reload: load };
}

export function PromoteProperty({ id }: { id: string }) {
  const { user, profile } = useAuth();
  const { flags, loaded } = useAllFeatureFlags();
  const { value: p, loading, failed } = useProperty(id);
  const { price, reload } = useFeaturePrice();
  const toast = useToast(), confirm = useConfirm();
  const [buying, setBuying] = useState(false);
  const [until, setUntil] = useState<number | null>(null);
  const [topup, setTopup] = useState(false);
  const locked = useRef(false);
  const balance = Number((profile as { balance?: unknown } | null)?.balance) || 0;

  const buy = async () => {
    if (!user || !p || typeof price !== "number" || locked.current) return;
    locked.current = true;
    try {
      const more = isFeatured(p, Date.now());
      const ok = await confirm({
        title: more ? "تمديد التمييز؟" : "تمييز الإعلان؟", confirmLabel: "تأكيد الشراء",
        message: `سيُخصم ${formatBC(price)} من رصيدك مقابل ${FEATURE_DAYS} أيام${more ? " إضافية" : ""}.`,
      });
      if (!ok) return;
      setBuying(true);
      kept = attemptKey(kept, attemptSignature("real_estate_feature", user.uid, p.id, price));
      const res = await fetch("/api/real-estate/feature/purchase", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${await user.getIdToken()}` },
        body: JSON.stringify({ listingId: p.id, price, idempotencyKey: kept.key }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        kept = keyAfter(kept, "failure");
        toast.error(data?.error || "تعذّر إتمام الشراء. حاول مجدداً.");
        reload(); // it may be the price that changed
        return;
      }
      kept = keyAfter(kept, "success");
      setUntil(new Date(data.until).getTime());
    } catch {
      kept = keyAfter(kept, "failure");
      toast.error("تعذّر الاتصال. أعد المحاولة، ولن يُخصم المبلغ مرتين.");
    } finally {
      locked.current = false;
      setBuying(false);
    }
  };

  const body = () => {
    if (loading || !loaded) return <Loading />;
    if (failed) return <Message icon={Building2} text="تعذّر تحميل العقارات. تحقّق من اتصالك." action={<Retry onClick={() => window.location.reload()} />} />;
    if (!p || p.ownerId !== user?.uid)
      return <Message icon={Building2} text="يمكنك تمييز إعلاناتك فقط" action={<Link href="/real-estate/mine" className="btn-primary">إعلاناتي</Link>} />;
    if (flags.get("wallet")?.enabled !== true) return <Message icon={Wallet} text="المحفظة غير متاحة حالياً" />;
    if (until !== null)
      return (
        <div role="status" className="py-14 text-center">
          <CheckCircle2 size={60} className="mx-auto text-emerald-500" />
          <h2 className="mt-4 text-2xl font-black text-slate-950 dark:text-white">إعلانك مميز الآن</h2>
          {Number.isFinite(until) && <p className="mt-2 text-slate-600 dark:text-slate-300">حتى {formatDay(until)}</p>}
          <Link href="/real-estate/mine" className="btn-primary mt-6">إعلاناتي العقارية</Link>
        </div>
      );
    const visible = isPropertyVisible(p.status, p.expiresAt, Date.now());
    return (
      <div className="mx-auto grid max-w-3xl gap-6 sm:grid-cols-2">
        <PropertyCard property={p} />
        <div className="space-y-4">
          {!visible ? (
            <>
              <StatusStrip property={p} />
              <p className="text-sm font-bold text-slate-600 dark:text-slate-300">يمكنك تمييز الإعلان عندما يكون منشوراً.</p>
            </>
          ) : (
            <div className="card space-y-4 p-5">
              <h2 className="flex items-center gap-2 text-lg font-black text-slate-950 dark:text-white">
                <Star className="text-action-500" fill="currentColor" size={20} /> إعلان مميز
              </h2>
              <p className="text-sm leading-7 text-slate-600 dark:text-slate-300">
                يظهر إعلانك في قسم «عقارات مميزة» وبعلامة «مميز» لمدة {FEATURE_DAYS} أيام. إن أُخفي الإعلان تتوقف المدة وتكمل عند ظهوره.
              </p>
              {isFeatured(p, Date.now()) && <p className="badge-action">مميز حتى {formatDay(p.featuredUntil!)}، والشراء يمدّدها</p>}
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500">السعر</dt>
                  <dd className="font-black text-slate-950 dark:text-white">{typeof price === "number" ? formatBC(price) : price === null ? "…" : "غير متاح"}</dd>
                </div>
                <div className="flex justify-between"><dt className="text-slate-500">رصيدك</dt><dd className="font-black text-slate-950 dark:text-white">{formatBC(balance)}</dd></div>
              </dl>
              {price === "failed" ? <Retry onClick={reload} />
                : typeof price === "number" && balance < price ? (
                  <>
                    <p className="text-sm font-bold text-rose-600">الرصيد غير كافٍ</p>
                    <button type="button" onClick={() => setTopup(true)} className="btn-primary w-full"><Wallet size={17} /> شحن الرصيد</button>
                  </>
                ) : (
                  <button type="button" onClick={buy} disabled={buying || price === null} className="btn-action w-full">
                    {buying ? <Loader2 className="animate-spin" size={18} /> : "شراء التمييز"}
                  </button>
                )}
            </div>
          )}
        </div>
        <TopupMethodsSheet open={topup} onClose={() => setTopup(false)} />
      </div>
    );
  };
  return <><SectionHead title="تمييز الإعلان" />{body()}</>;
}
