"use client";

/** What a running package gives, where it is used: the mark on a listing, the tile of the office, the offices on the home page. */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, Star } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useWatch } from "@/hooks/real-estate/use-real-estate";
import { errorMessage } from "@/lib/real-estate/client";
import { agentPath, type Property, type PropertyAgent } from "@/lib/real-estate/core";
import { PACKAGE_FEATURE_DAYS, PACKAGE_PATH, periodsNow, type PackagePeriod } from "@/lib/real-estate/packages";
import { featureFromPackage, fetchOffices, watchPeriods } from "@/lib/real-estate/packages-client";
import { attemptKey, attemptSignature, keyAfter, type KeptKey } from "@/lib/wallet/user-wallet";
import { Avatar } from "./contact";
import { formatDay } from "./owner-tools";

export const usePeriods = (uid: string) => useWatch<PackagePeriod[]>(`package:${uid}`, uid ? (cb, err) => watchPeriods(uid, cb, err) : null);

/** Kept outside the button: another try after a lost answer must not use the quota twice. */
let kept: KeptKey | null = null;

/** Nothing without a running package that has some left. */
export function FeatureFromPackage({ property: p, className, onDone }: { property: Property; className: string; onDone?: () => Promise<void> }) {
  const toast = useToast(), confirm = useConfirm();
  const { value } = usePeriods(p.ownerId);
  const [running] = periodsNow(value ?? [], Date.now());
  const busy = useRef(false);
  if (!running?.left) return null;
  const use = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (!(await confirm({
        title: "تمييز من الباقة؟", confirmLabel: "تمييز",
        message: `يظهر الإعلان مميزاً ${PACKAGE_FEATURE_DAYS} أيام. بقي لك ${running.left} من ${running.featured} في هذه المدة.`,
      }))) return;
      kept = attemptKey(kept, attemptSignature("real_estate_package_use", p.ownerId, p.id));
      const { left } = await featureFromPackage(p.id, kept.key);
      kept = keyAfter(kept, "success");
      toast.success(`إعلانك مميز الآن. بقي لك ${left}.`);
      await onDone?.().catch(() => {});
    } catch (e) {
      kept = keyAfter(kept, "failure");
      toast.error(errorMessage(e));
    } finally {
      busy.current = false;
    }
  };
  return <button type="button" className={className} onClick={use}><Star size={15} /> تمييز من الباقة</button>;
}

/** In "my listings": what is left of the package. Nothing without one. */
export function PackageTile({ uid }: { uid: string }) {
  const { value } = usePeriods(uid);
  const [p] = periodsNow(value ?? [], Date.now());
  if (!p) return null;
  return (
    <Link href={PACKAGE_PATH} className="card flex items-center gap-3 p-3 transition hover:border-brand-300">
      <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-action-50 text-action-600 dark:bg-action-700/20"><Star size={24} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-black text-slate-900 dark:text-white">باقة «{p.name}»</span>
        <span className="block text-xs text-slate-500 dark:text-slate-400">بقي {p.left} من {p.featured} إعلانات مميزة، حتى {formatDay(p.until)}</span>
      </span>
      <ChevronLeft size={18} className="text-slate-400" />
    </Link>
  );
}

/** Offices and companies with a package. Paid, so each carries the mark. Nothing while loading or without any. */
export function FeaturedOffices() {
  const { user } = useAuth();
  const [offices, setOffices] = useState<PropertyAgent[]>([]);
  useEffect(() => {
    let alive = true;
    if (user) fetchOffices().then((v) => alive && setOffices(v)).catch(() => {});
    return () => void (alive = false);
  }, [user]);
  if (!offices.length) return null;
  return (
    <section>
      <h2 className="mb-3 text-lg font-black text-slate-950 dark:text-white">مكاتب وشركات عقارية</h2>
      <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        {offices.map((a) => (
          <Link key={a.uid} href={agentPath(a.uid)} className="card flex w-44 shrink-0 snap-start flex-col items-center gap-2 p-4 text-center transition hover:border-brand-300">
            <Avatar name={a.name} src={a.logo ?? ""} />
            <span className="line-clamp-2 text-sm font-black text-slate-950 dark:text-white">{a.name}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400">{[a.typeLabel, a.city].filter(Boolean).join("، ")}</span>
            <span className="badge-action mt-auto">مميز</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
