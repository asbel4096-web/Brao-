"use client";

/**
 * F10 — «توثيق الحساب» (stage 1). The badge is never granted by uploading: staff review first.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { libyaCities } from "@/lib/categories";
import { BADGES, LIMITS, REGISTRY_REQUIRED_FOR, TYPE_LABELS, VERIFICATION_TYPES, accountFolder, canSubmit, type VType } from "@/lib/seller-verification/core";
import { submitApplication, verificationError, watchDoc, type Row } from "@/lib/seller-verification/client";
import { DocsPicker, History, StatusChip } from "@/components/seller-verification/parts";

const input = "h-11 w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950";

export default function VerificationPage() {
  const { user, loading } = useAuth() as any;
  const [app, setApp] = useState<Row | null | undefined>(undefined);
  useEffect(() => (user ? watchDoc(`verificationApplications/${user.uid}`, setApp) : undefined), [user]);

  if (loading || (user && app === undefined)) return <div className="container max-w-2xl py-8"><div className="skeleton h-40 w-full rounded-3xl" /></div>;
  if (!user) {
    return <p className="container py-10 text-center text-sm" dir="rtl"><Link className="font-bold text-blue-600" href="/login?redirect=/verification">سجّل الدخول</Link> لتوثيق حسابك.</p>;
  }
  const status = app?.status ?? "unverified";
  const reason = app?.decisionReason ? `: ${app.decisionReason}` : "";
  const text: Record<string, string> = {
    unverified: "وثّق حسابك لتحصل على شارة «بائع موثّق» أو «معرض موثّق» وتزيد ثقة المشترين.",
    pending: "استلمنا طلبك وسيراجعه فريق Bratsho. لا تُمنح الشارة إلا بعد المراجعة.",
    under_review: "طلبك قيد المراجعة الآن.",
    verified: `حسابك موثّق — تظهر شارة «${BADGES[app?.type ?? "account"]}» على حسابك وإعلاناتك.`,
    rejected: `لم يُقبل الطلب${reason}. يمكنك التعديل وإعادة الإرسال.`,
    suspended: `التوثيق موقوف${reason}. تواصل مع الدعم.`,
  };

  return (
    <section className="container max-w-2xl space-y-4 py-6 sm:py-8" dir="rtl">
      <h1 className="text-2xl font-black text-slate-900 dark:text-white">توثيق الحساب</h1>
      <div className="rounded-3xl border border-slate-200 p-4 dark:border-slate-800">
        <div className="flex items-center justify-between"><h2 className="font-black">حالة التوثيق</h2><StatusChip status={status} /></div>
        <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">{text[status]}</p>
      </div>
      {canSubmit(status) ? <Form uid={user.uid} previous={app ?? null} /> : app && <Summary app={app} />}
      <History path={`verificationApplications/${user.uid}`} />
    </section>
  );
}

function Summary({ app }: { app: Row }) {
  const rows: [string, string][] = [
    ["النوع", TYPE_LABELS[app.type as VType] ?? app.type],
    ["الاسم", app.businessName],
    ["السجل التجاري", app.registryNumber],
    ["الرقم الضريبي", app.taxNumber],
    ["الهاتف", app.phone],
    ["المدينة", app.city],
    ["المستندات", String(app.docs?.length ?? 0)],
  ];
  return (
    <div className="rounded-3xl border border-slate-200 p-4 text-sm dark:border-slate-800">
      <h2 className="font-black">بيانات الطلب</h2>
      <dl className="mt-2 space-y-1">
        {rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-slate-500">{k}</dt><dd>{v}</dd></div>)}
      </dl>
    </div>
  );
}

function Form({ uid, previous }: { uid: string; previous: Row | null }) {
  const toast = useToast();
  const [type, setType] = useState<VType>((previous?.type as VType) ?? "account");
  const [name, setName] = useState(previous?.businessName ?? "");
  const [registry, setRegistry] = useState(previous?.registryNumber ?? "");
  const [tax, setTax] = useState(previous?.taxNumber ?? "");
  const [phone, setPhone] = useState(previous?.phone ?? "");
  const [city, setCity] = useState(previous?.city ?? "");
  const [note, setNote] = useState(previous?.note ?? "");
  const [docs, setDocs] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const business = REGISTRY_REQUIRED_FOR.includes(type);

  const submit = async () => {
    if (name.trim().length < LIMITS.businessNameMin) return toast.error("اكتب الاسم");
    if (business && !registry.trim()) return toast.error("رقم السجل التجاري مطلوب");
    if (!phone.trim()) return toast.error("رقم الهاتف مطلوب");
    if (!city) return toast.error("اختر المدينة");
    if (!docs.length) return toast.error("أرفق مستنداً واحداً على الأقل");
    setBusy(true);
    try {
      await submitApplication({ type, businessName: name.trim(), registryNumber: registry.trim(), taxNumber: tax.trim(), phone: phone.trim(), city, note: note.trim(), docs });
      toast.success("أُرسل طلبك للمراجعة.");
    } catch (e) {
      toast.error(verificationError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <h2 className="text-lg font-black">المرحلة الأولى: التحقق من الحساب</h2>
      <div className="inline-flex rounded-xl border border-slate-200 p-1 dark:border-slate-700" role="radiogroup">
        {VERIFICATION_TYPES.map((t) => (
          <button key={t} type="button" role="radio" aria-checked={type === t} onClick={() => setType(t)}
            className={`rounded-lg px-3 py-1.5 text-sm font-bold ${type === t ? "bg-blue-600 text-white" : ""}`}>{TYPE_LABELS[t]}</button>
        ))}
      </div>
      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={LIMITS.businessNameMax} placeholder={business ? "اسم النشاط التجاري *" : "الاسم الكامل كما في الهوية *"} className={input} />
      {business && <input value={registry} onChange={(e) => setRegistry(e.target.value)} maxLength={LIMITS.registryMax} placeholder="رقم السجل التجاري *" className={input} />}
      <input value={tax} onChange={(e) => setTax(e.target.value)} maxLength={LIMITS.taxMax} placeholder="الرقم الضريبي (إن وُجد)" className={input} />
      <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="رقم الهاتف *" className={input} />
      <select value={city} onChange={(e) => setCity(e.target.value)} aria-label="المدينة" className={input}>
        <option value="">المدينة *</option>
        {libyaCities.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={LIMITS.noteMax} rows={2} placeholder="ملاحظة للمراجع (اختياري)"
        className="w-full rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
      <DocsPicker folder={accountFolder(uid)} paths={docs} onChange={setDocs}
        hint={business ? "صورة السجل التجاري، وصورة الرخصة أو الشهادة الضريبية إن وُجدت." : "صورة بطاقة الهوية أو جواز السفر."} />
      <button type="button" disabled={busy} onClick={submit} className="btn-primary h-12 w-full text-sm">{busy ? "جارٍ الإرسال..." : "إرسال للمراجعة"}</button>
    </div>
  );
}
