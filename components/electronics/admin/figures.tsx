"use client";

import { useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { BadgeCheck, CircleCheckBig, Clock, Crown, Flag, Gavel, Plus, Smartphone, Star, Store as StoreIcon, Zap } from "lucide-react";
import { StatCard } from "@/components/admin/ui/stat-card";
import { useToast } from "@/contexts/ToastContext";
import { useCatalog, useRead } from "@/hooks/electronics/use-electronics";
import { errorMessage } from "@/lib/electronics/client";
import { latinDigits } from "@/lib/electronics/core";
import { PROMO_KINDS, PROMO_LABELS } from "@/lib/electronics/staff";
import { PLAN_LABELS } from "@/lib/electronics/deals";
import { accountQuota, liftBidBan, readFigures, readQuotas, saveQuotas, type AccountQuota, type Quotas } from "@/lib/electronics/staff-client";
import { STATUS_LABELS } from "@/lib/electronics/text";
import { formatNumber } from "@/lib/utils";
import { formatDay } from "../owner-tools";
import { Block, LOAD_FAILED, Loading, Message, Retry } from "../ui";

/** Zero is an amount here, unlike in a price. */
const money = (n: number) => `${formatNumber(n)} د.ل`;

export function FiguresTab() {
  const { categories } = useCatalog();
  const read = useRead("staff figures", readFigures);
  const f = read.value;
  if (read.loading) return <Loading />;
  if (!f) return <Message icon={Smartphone} text={LOAD_FAILED} action={<Retry onClick={read.retry} />} />;
  const rows = Object.entries(f.categories).map(([id, n]) => ({ id, name: categories.find((c) => c.id === id)?.nameAr ?? id, ...n }))
    .sort((a, b) => b.live - a.live || b.sold - a.sold);
  const most = Math.max(1, ...rows.map((r) => r.live));
  const cell = "px-3 py-2.5 text-start";
  return (
    <div className="space-y-8">
      <Block title="الإعلانات">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="منشور الآن" value={formatNumber(f.statuses.approved)} icon={Smartphone} />
          <StatCard label="ينتظر المراجعة" value={formatNumber(f.statuses.pending)} icon={Clock} tone="amber" href="/admin/electronics?tab=listings" />
          <StatCard label="أُضيف في 7 أيام" value={formatNumber(f.added.days7)} icon={Plus} />
          <StatCard label="أُضيف في 30 يوماً" value={formatNumber(f.added.days30)} icon={Plus} />
        </div>
        <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
          {["changesRequested", "rejected", "paused", "expired", "removed"].map((s) => (
            <div key={s} className="flex gap-1.5"><dt>{STATUS_LABELS[s]}:</dt><dd className="font-bold">{formatNumber(f.statuses[s] ?? 0)}</dd></div>
          ))}
        </dl>
      </Block>
      <Block title="المبيعات">
        <div className="grid gap-3 sm:grid-cols-2">
          <StatCard label="بيع في 30 يوماً" value={formatNumber(f.sold.days30.count)} icon={CircleCheckBig} tone="emerald" />
          <StatCard label="بيع منذ البداية" value={formatNumber(f.sold.all.count)} icon={CircleCheckBig} tone="emerald" />
        </div>
        <p className="mt-3 text-sm leading-7 text-slate-600 dark:text-slate-300">
          مجموع الأسعار المعروضة لما بيع: {money(f.sold.days30.value)} في 30 يوماً، و{money(f.sold.all.value)} منذ البداية.
          هذه أسعار الإعلانات التي وضع أصحابها عليها «تم البيع»، لا مبالغ مرّت بالمنصة.
        </p>
      </Block>
      <Block title="حسب التصنيف">
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[420px] text-sm">
            <thead className="text-xs text-slate-500 dark:text-slate-400">
              <tr><th scope="col" className={cell}>التصنيف</th><th scope="col" className={`${cell} w-1/2`}>منشور الآن</th><th scope="col" className={cell}>تم بيعه</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-slate-100 dark:border-slate-800">
                  <th scope="row" className={`${cell} font-bold`}>{r.name}</th>
                  <td className={cell}>
                    <span className="flex items-center gap-2">
                      <span className="w-10 shrink-0 font-bold tabular-nums">{formatNumber(r.live)}</span>
                      <span aria-hidden="true" className="h-2.5 flex-1"><span className="block h-full rounded-e bg-brand-600 dark:bg-brand-400" style={{ width: `${(r.live / most) * 100}%` }} /></span>
                    </span>
                  </td>
                  <td className={`${cell} tabular-nums`}>{formatNumber(r.sold)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Block>
      <Block title="المتاجر والترويج والبلاغات">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="متاجر منشورة" value={formatNumber(f.stores.approved)} icon={StoreIcon} />
          <StatCard label="متاجر تنتظر المراجعة" value={formatNumber(f.stores.pending + f.stores.changes)} icon={Clock} tone="amber" />
          <StatCard label="متاجر موثّقة" value={formatNumber(f.stores.verified)} icon={BadgeCheck} />
          <StatCard label="طلبات توثيق" value={formatNumber(f.stores.badges)} icon={BadgeCheck} tone="amber" />
          {PROMO_KINDS.map((k) => <StatCard key={k} label={`ترويج: ${PROMO_LABELS[k]}`} value={formatNumber(f.promos[k] ?? 0)} icon={Star} tone="action" />)}
          <StatCard label="عروض فلاش الآن" value={formatNumber(f.promos.flashUntil ?? 0)} icon={Zap} tone="action" />
          {Object.keys(PLAN_LABELS).map((p) => <StatCard key={p} label={`متاجر في ${PLAN_LABELS[p]}`} value={formatNumber(f.plans[p] ?? 0)} icon={Crown} />)}
          <StatCard label="مزادات جارية" value={formatNumber(f.auctions)} icon={Gavel} />
          <StatCard label="بلاغات عن فائزين" value={formatNumber(f.winners)} icon={Gavel} tone="rose" href="/admin/electronics?tab=winners" />
          <StatCard label="بلاغات مفتوحة" value={formatNumber(f.reports)} icon={Flag} tone="rose" href="/admin/moderation/reports?type=electronics" />
        </div>
      </Block>
      <Retry onClick={read.retry} label="تحديث" />
    </div>
  );
}

/** Whole numbers only; null when it is not one. */
const whole = (s: string): number | null => (/^[0-9]{1,5}$/.test(latinDigits(s).trim()) ? Number(latinDigits(s).trim()) : null);

export function QuotasTab() {
  const read = useRead("staff quotas", readQuotas);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {read.loading ? <Loading /> : !read.value ? <Message icon={Smartphone} text={LOAD_FAILED} action={<Retry onClick={read.retry} />} />
        : <GeneralQuotas initial={read.value} />}
      <OneAccount />
    </div>
  );
}

function GeneralQuotas({ initial }: { initial: Quotas }) {
  const toast = useToast();
  const [typed, setTyped] = useState({ individual: String(initial.individual), store: String(initial.store) });
  const [busy, setBusy] = useState(false);
  const individual = whole(typed.individual), store = whole(typed.store);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (individual === null || store === null) return;
    setBusy(true);
    try {
      await saveQuotas({ individual, store });
      toast.success("حُفظت الحصص");
    } catch (err) {
      toast.error(errorMessage(err));
    }
    setBusy(false);
  };
  const box = (k: keyof Quotas, label: string) => (
    <label className="block"><span className="label">{label}</span>
      <input className="input" inputMode="numeric" dir="ltr" value={typed[k]} onChange={(e) => setTyped({ ...typed, [k]: e.target.value })} aria-invalid={whole(typed[k]) === null} />
    </label>
  );
  return (
    <form onSubmit={save} className="card space-y-4 p-5">
      <h2 className="text-lg font-black">الحصة العامة</h2>
      <p className="text-sm leading-7 text-slate-600 dark:text-slate-300">أكبر عدد من الإعلانات القائمة للحساب الواحد: ما ينتظر المراجعة والمنشور والمخفي وما يحتاج تعديلاً.</p>
      {box("individual", "للبائع الفرد")}
      {box("store", "للمتجر")}
      <button type="submit" className="btn-primary w-full" disabled={busy || individual === null || store === null}>حفظ</button>
    </form>
  );
}

function OneAccount() {
  const toast = useToast();
  const [uid, setUid] = useState(useSearchParams().get("uid") ?? "");
  const [found, setFound] = useState<AccountQuota | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState("");
  const own = whole(typed);
  const lift = async (id: string) => {
    setBusy(true);
    try {
      await liftBidBan(id, why.trim());
      setWhy("");
      toast.success("يمكنه المزايدة من جديد");
      await ask(id);
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  const ask = async (id: string, quota?: number | null) => {
    setBusy(true);
    try {
      const a = await accountQuota(id, quota);
      setFound(a);
      setTyped(a.own === null ? "" : String(a.own));
      if (quota !== undefined) toast.success("حُفظت حصة الحساب");
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  return (
    <div className="card space-y-4 p-5">
      <h2 className="text-lg font-black">حصة حساب واحد</h2>
      <form className="flex gap-2" onSubmit={(e) => (e.preventDefault(), void ask(uid.trim()))}>
        <input className="input" dir="ltr" value={uid} onChange={(e) => (setUid(e.target.value), setFound(null))} placeholder="UID" aria-label="معرّف الحساب (UID)" />
        <button type="submit" className="btn-secondary" disabled={busy || !uid.trim()}>عرض</button>
      </form>
      {!found ? <p className="text-sm text-slate-500 dark:text-slate-400">تجد المعرّف في صفحة المستخدم، أو افتح هذه الصفحة من إعلانه.</p> : (
        <>
          <p className="text-sm leading-7"><b>{found.name || found.uid}</b>، {found.isStore ? "متجر" : "بائع فرد"}. لديه {formatNumber(found.used)} من {formatNumber(found.limit)}.
            {found.own === null ? " يتبع الحصة العامة." : " له حصة خاصة."}
            {found.planUntil && ` ${PLAN_LABELS[found.plan] ?? found.plan} حتى ${formatDay(found.planUntil)}.`}</p>
          {found.bidBanned && (
            <div className="space-y-2 rounded-2xl bg-rose-50 p-3 dark:bg-rose-900/20">
              <p className="text-sm font-bold text-rose-700 dark:text-rose-300">هذا الحساب موقوف عن المزايدة.</p>
              <input className="input" value={why} maxLength={500} onChange={(e) => setWhy(e.target.value)} placeholder="سبب السماح له من جديد" aria-label="سبب السماح له من جديد" />
              <button type="button" className="btn-secondary" disabled={busy || why.trim().length < 3} onClick={() => lift(found.uid)}>السماح بالمزايدة</button>
            </div>
          )}
          <label className="block"><span className="label">حصة خاصة</span>
            <input className="input" inputMode="numeric" dir="ltr" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" disabled={busy || own === null || own === found.own} onClick={() => ask(found.uid, own)}>حفظ</button>
            {found.own !== null && <button type="button" className="btn-secondary" disabled={busy} onClick={() => ask(found.uid, null)}>العودة إلى الحصة العامة</button>}
          </div>
        </>
      )}
    </div>
  );
}
