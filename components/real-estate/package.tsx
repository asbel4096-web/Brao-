"use client";

/** The package of an office: what is left and the short link of its page, and on its own page the purchase from the wallet. */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Building2, Check, CheckCircle2, FileX, Link2, Loader2, Star, Wallet } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { ShareButton } from "@/components/share-button";
import { TopupMethodsSheet } from "@/components/wallet/topup-methods-sheet";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useAllFeatureFlags, useFeatureFlag } from "@/hooks/features/use-feature-flag";
import { useAdvertiser, useMyBusiness, useWatch } from "@/hooks/real-estate/use-real-estate";
import { errorMessage, PropertyCallError } from "@/lib/real-estate/client";
import { officePath } from "@/lib/real-estate/core";
import { BUY_PACKAGE_PATH, PACKAGE_DAYS, PACKAGE_FEATURE_DAYS, PACKAGE_PATH, periodsNow, type OfficePackage } from "@/lib/real-estate/packages";
import { claimHandle, officeByHandle, watchPackages } from "@/lib/real-estate/packages-client";
import { SITE_URL } from "@/lib/seo";
import { formatBC } from "@/lib/wallet/types";
import { attemptKey, attemptSignature, keyAfter, type KeptKey } from "@/lib/wallet/user-wallet";
import { Field } from "./fields";
import { AdvertiserPage } from "./lists";
import { formatDay } from "./owner-tools";
import { usePeriods } from "./package-use";
import { Loading, Message, Retry, SectionHead } from "./ui";

const FAILED = "تعذّر تحميل الباقة. تحقّق من اتصالك.";
const reload = () => window.location.reload();

export function PackagePage() {
  const { user } = useAuth();
  const uid = user?.uid ?? "";
  const { value, loading, failed } = usePeriods(uid);
  const walletOn = useFeatureFlag("wallet");
  const [p, next] = periodsNow(value ?? [], Date.now());
  const buy = walletOn && !next && <Link href={BUY_PACKAGE_PATH} className="btn-action">{p ? "شراء المدة التالية" : "عرض الباقات"}</Link>;
  return (
    <>
      <SectionHead title="باقة مكتبك" />
      {loading ? <Loading />
        : failed ? <Message icon={FileX} text={FAILED} action={<Retry onClick={reload} />} />
        : !p ? <Message icon={Star} text="لا توجد باقة سارية لمكتبك" action={buy} />
        : (
          <div className="mx-auto max-w-2xl space-y-4">
            <section className="rounded-[28px] bg-gradient-to-bl from-brand-600 via-brand-800 to-ink p-6 text-white">
              <h2 className="text-xl font-black">باقة «{p.name}»</h2>
              <p className="mt-1 text-sm text-brand-100">سارية حتى {formatDay(p.until)}، ولا تتجدد تلقائياً</p>
              {p.featured > 0 && (
                <>
                  <p className="mt-5 font-black">بقي {p.left} من {p.featured} إعلانات مميزة</p>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/25"><div className="h-full rounded-full bg-action-500" style={{ width: `${(p.left / p.featured) * 100}%` }} /></div>
                  <p className="mt-3 text-sm leading-7 text-brand-100">
                    افتح «إعلاناتي العقارية» واختر «تمييز من الباقة» في الإعلان. يظهر الإعلان مميزاً {PACKAGE_FEATURE_DAYS} أيام. ما لا تستعمله لا ينتقل إلى المدة التالية.
                  </p>
                </>
              )}
            </section>
            {next && (
              <div className="card p-4 text-sm">
                <p className="font-black text-slate-950 dark:text-white">بعدها: باقة «{next.name}»</p>
                <p className="mt-1 text-slate-500">من {formatDay(next.startsAt)} حتى {formatDay(next.until)}</p>
              </div>
            )}
            <ShortLink uid={uid} />
            {buy}
          </div>
        )}
    </>
  );
}

function ShortLink({ uid }: { uid: string }) {
  const { card, loading } = useAdvertiser(uid);
  const toast = useToast();
  const [wanted, setWanted] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (loading) return null;
  const save = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await claimHandle(wanted.trim().toLowerCase());
      toast.success("حُفظ رابط مكتبك");
    } catch (e) {
      if (e instanceof PropertyCallError && e.fields.handle) setProblem(e.message);
      else toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  const link = card?.handle && `${SITE_URL}${officePath(card.handle)}`;
  return (
    <section className="card space-y-3 p-4">
      <h2 className="flex items-center gap-2 font-black text-slate-950 dark:text-white"><Link2 size={18} /> رابط مباشر لصفحة مكتبك</h2>
      {!card ? (
        <>
          <p className="text-sm text-slate-600 dark:text-slate-300">أضف بطاقة مكتبك أولاً، ثم اختر رابطها.</p>
          <Link href="/real-estate/card" className="btn-secondary">أضف بطاقتك</Link>
        </>
      ) : link ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <a href={link} dir="ltr" className="break-all text-sm font-bold text-brand-700 underline dark:text-brand-300">{link}</a>
          <ShareButton title={card.name} text={card.name} url={link} />
        </div>
      ) : (
        <form className="space-y-3" onSubmit={(e) => (e.preventDefault(), void save())}>
          <Field label="اسم الرابط بالإنجليزية" problem={problem}>
            <input className="input" dir="ltr" maxLength={20} autoCapitalize="none" spellCheck={false} value={wanted} onChange={(e) => setWanted(e.target.value)} />
          </Field>
          <p className="text-xs text-slate-500">من 3 إلى 20: حروف وأرقام و _ و . فقط. يصبح اسم حسابك أيضاً، فلا تغيّره بعد نشره.</p>
          <button type="submit" className="btn-primary" disabled={busy || wanted.trim().length < 3}>{busy ? <Loader2 size={18} className="animate-spin" /> : "حفظ الرابط"}</button>
        </form>
      )}
    </section>
  );
}

/** /real-estate/office/{handle} */
export function OfficePage({ handle }: { handle: string }) {
  const { user } = useAuth();
  const [uid, setUid] = useState<string | "failed" | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    setUid(undefined);
    if (user) officeByHandle(decodeURIComponent(handle).trim().toLowerCase()).then((v) => alive && setUid(v)).catch(() => alive && setUid("failed"));
    return () => void (alive = false);
  }, [handle, user]);
  if (uid === undefined) return <Loading />;
  if (uid === "failed") return <Message icon={FileX} text="تعذّر تحميل الصفحة. تحقّق من اتصالك." action={<Retry onClick={reload} />} />;
  if (uid === null)
    return <Message icon={Building2} text="لا توجد صفحة مكتب بهذا الرابط" action={<Link href="/real-estate" className="btn-primary">تصفّح العقارات</Link>} />;
  return <AdvertiserPage uid={uid} />;
}

/* -------------------------------- buying -------------------------------- */
/** Kept outside the page: leaving it and coming back after a lost answer must not charge twice. */
let kept: KeptKey | null = null;

export function BuyPackagePage() {
  const { user, profile } = useAuth();
  const { flags, loaded } = useAllFeatureFlags();
  const proof = useMyBusiness();
  const uid = user?.uid ?? "";
  const mine = usePeriods(uid);
  const offers = useWatch<OfficePackage[]>("package-offers", (cb, err) => watchPackages(cb, err));
  const toast = useToast(), confirm = useConfirm();
  const [buying, setBuying] = useState<string | null>(null);
  const [bought, setBought] = useState<{ name: string; startsAt: number; until: number } | null>(null);
  const [topup, setTopup] = useState(false);
  const locked = useRef(false);
  const balance = Number((profile as { balance?: unknown } | null)?.balance) || 0;
  const [running, next] = periodsNow(mine.value ?? [], Date.now());

  const buy = async (o: OfficePackage) => {
    if (!user || locked.current) return;
    locked.current = true;
    try {
      const ok = await confirm({
        title: `شراء باقة «${o.name}»؟`, confirmLabel: "تأكيد الشراء",
        message: `سيُخصم ${formatBC(o.price)} من رصيدك مقابل ${PACKAGE_DAYS} يوماً${running ? `، تبدأ بعد انتهاء باقتك الحالية في ${formatDay(running.until)}` : ""}. لا تتجدد الباقة تلقائياً.`,
      });
      if (!ok) return;
      setBuying(o.id);
      kept = attemptKey(kept, attemptSignature("real_estate_package", user.uid, o.id, o.price));
      const res = await fetch("/api/real-estate/package/purchase", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${await user.getIdToken()}` },
        body: JSON.stringify({ packageId: o.id, price: o.price, idempotencyKey: kept.key }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        kept = keyAfter(kept, "failure");
        toast.error(data?.error || "تعذّر إتمام الشراء. حاول مجدداً.");
        return;
      }
      kept = keyAfter(kept, "success");
      setBought({ name: o.name, startsAt: Date.parse(data.startsAt), until: Date.parse(data.until) });
    } catch {
      kept = keyAfter(kept, "failure");
      toast.error("تعذّر الاتصال. أعد المحاولة، ولن يُخصم المبلغ مرتين.");
    } finally {
      locked.current = false;
      setBuying(null);
    }
  };

  const body = () => {
    if (bought)
      return (
        <div role="status" className="py-14 text-center">
          <CheckCircle2 size={60} className="mx-auto text-emerald-500" />
          <h2 className="mt-4 text-2xl font-black text-slate-950 dark:text-white">اشتريت باقة «{bought.name}»</h2>
          <p className="mt-2 text-slate-600 dark:text-slate-300">من {formatDay(bought.startsAt)} حتى {formatDay(bought.until)}</p>
          <Link href={PACKAGE_PATH} className="btn-primary mt-6">باقة مكتبك</Link>
        </div>
      );
    if (!loaded || !user || proof.loading || mine.loading || offers.loading) return <Loading />;
    if (proof.failed || mine.failed || offers.failed) return <Message icon={FileX} text={FAILED} action={<Retry onClick={reload} />} />;
    if (flags.get("wallet")?.enabled !== true) return <Message icon={Wallet} text="المحفظة غير متاحة حالياً" />;
    if (proof.value?.status !== "verified")
      return <Message icon={Building2} text="الباقات للمكاتب والشركات العقارية التي قُبلت مستندات نشاطها." action={<Link href="/real-estate/business" className="btn-primary">مستندات النشاط التجاري</Link>} />;
    if (!offers.value?.length) return <Message icon={Star} text="لا توجد باقات معروضة حالياً" />;
    return (
      <div className="space-y-5">
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <span className="text-slate-500">رصيدك <b className="mr-1 text-lg text-slate-950 dark:text-white">{formatBC(balance)}</b></span>
          <button type="button" onClick={() => setTopup(true)} className="btn-secondary"><Wallet size={16} /> شحن الرصيد</button>
        </div>
        {running && (
          <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
            باقتك الحالية «{running.name}» سارية حتى {formatDay(running.until)}. {next ? `وتنتظر بعدها باقة «${next.name}»، ويمكنك الشراء من جديد بعد انتهاء الأولى.` : "ما تشتريه الآن يبدأ بعد انتهائها."}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {offers.value.map((o) => (
            <article key={o.id} className="card flex flex-col gap-4 p-5">
              <h2 className="text-lg font-black text-slate-950 dark:text-white">{o.name}</h2>
              <p><b className="text-2xl font-black text-brand-700 dark:text-brand-300">{formatBC(o.price)}</b> <span className="text-sm text-slate-500">لمدة {PACKAGE_DAYS} يوماً</span></p>
              <ul className="space-y-2 text-sm leading-6 text-slate-700 dark:text-slate-200">
                {o.featured > 0 && <Gives>تمييز {o.featured} إعلانات، {PACKAGE_FEATURE_DAYS} أيام لكل إعلان</Gives>}
                <Gives>ظهور مكتبك في «مكاتب وشركات عقارية» بعلامة «مميز»</Gives>
                <Gives>رابط مباشر لصفحة مكتبك</Gives>
              </ul>
              <button type="button" className="btn-action mt-auto w-full" disabled={buying !== null || !!next || balance < o.price} onClick={() => buy(o)}>
                {buying === o.id ? <Loader2 className="animate-spin" size={18} /> : balance < o.price ? "الرصيد غير كافٍ" : "شراء الباقة"}
              </button>
            </article>
          ))}
        </div>
        <TopupMethodsSheet open={topup} onClose={() => setTopup(false)} />
      </div>
    );
  };
  return <><SectionHead title="باقات المكاتب والشركات" />{body()}</>;
}
const Gives = ({ children }: { children: React.ReactNode }) => (
  <li className="flex gap-2"><Check size={17} className="mt-0.5 shrink-0 text-emerald-600" /> <span>{children}</span></li>
);
