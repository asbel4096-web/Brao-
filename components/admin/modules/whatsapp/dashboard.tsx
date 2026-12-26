"use client";

import { useEffect, useState } from "react";
import { Check, Clock, Minus, RefreshCw, Send, X } from "lucide-react";
import {
  CATEGORY_LABELS, failureReason, KIND_LABELS, KINDS, readiness, templateStatus, testPhone, usd,
  type Kind, type Overview, type Settings, type Tone,
} from "@/lib/whatsapp/core";
import { useAdminRole } from "@/hooks/admin/use-admin-role";
import { Switch } from "./switch";

export interface DashboardActions {
  refresh: () => void;
  setDays: (d: number) => void;
  save: (s: Settings) => Promise<void>;
  /** Without a number, the test goes to the admin's own verified phone. */
  test: (k: Kind, testPhone?: string) => Promise<void>;
  submitTemplates: () => Promise<void>;
  /** Asks the server for the audience, confirms with the admin, then sends. */
  campaign: (text: string) => Promise<void>;
}

const BADGE: Record<Tone, string> = {
  ok: "badge-status-approved", wait: "badge-status-pending", bad: "badge-status-rejected",
  off: "inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};
const STEP_ICON = { ok: Check, wait: Clock, bad: X, off: Minus } as const;
const STEP_STYLE: Record<Tone, string> = {
  ok: "bg-white text-brand-700", wait: "bg-amber-300 text-ink", bad: "bg-rose-500 text-white", off: "bg-white/15 text-white",
};

function Section({ title, hint, action, children }: { title: string; hint?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="card p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-ink dark:text-white">{title}</h2>
          {hint && <p className="mt-1 max-w-xl text-sm text-slate-500 dark:text-slate-400">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function WhatsappDashboard({ data, busy, actions }: { data: Overview; busy: string | null; actions: DashboardActions }) {
  const { meta, stats, failures } = data;
  const [draft, setDraft] = useState<Settings>(data.settings);
  const [offer, setOffer] = useState("");
  const [typed, setTyped] = useState("");
  const { role } = useAdminRole();
  useEffect(() => setDraft(data.settings), [data.settings]);

  const changed = JSON.stringify(draft) !== JSON.stringify(data.settings);
  const connected = !!meta.phone;
  // Saved test mode, not the draft: the server checks the saved one.
  const canType = role === "super_admin" && data.settings.testMode;
  const target = canType && typed.trim() ? testPhone(typed) : undefined; // null = typed but not valid
  const n = (v: number) => v.toLocaleString("ar-LY");

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="section-title">واتساب</h1>
          <p className="section-subtitle">حالة الربط مع Meta، وما أُرسل، ومن يستقبل ماذا.</p>
        </div>
        <button type="button" className="btn-secondary !py-2.5" onClick={actions.refresh} disabled={!!busy}>
          <RefreshCw size={16} className={busy === "refresh" ? "animate-spin motion-reduce:animate-none" : ""} /> تحديث
        </button>
      </div>

      {/* Connection: number on one side, the five steps to a working channel on the other */}
      <section className="overflow-hidden rounded-3xl bg-brand-700 text-white shadow-card">
        <div className="grid lg:grid-cols-[2fr_3fr]">
          <div className="p-5 sm:p-7">
            <p className="text-sm font-bold text-brand-100">{connected ? "الرقم المتصل" : "لا يوجد رقم متصل"}</p>
            <p dir="ltr" className="mt-2 text-right text-2xl font-black tabular-nums sm:text-3xl">{meta.phone?.number ?? "—"}</p>
            <dl className="mt-5 space-y-2 text-sm">
              {[
                ["الاسم الظاهر", meta.phone?.name],
                ["جودة الرقم", meta.phone?.quality && ({ GREEN: "عالية", YELLOW: "متوسطة", RED: "منخفضة" }[meta.phone.quality] ?? "لم تُحدَّد")],
                ["توثيق النشاط", meta.account && (meta.account.businessVerification === "verified" ? "موثّق" : "غير موثّق")],
                ["إصدار Graph API", meta.graphVersion],
              ].map(([k, v]) => (
                <div key={k as string} className="flex justify-between gap-4 border-b border-white/15 pb-2 last:border-0">
                  <dt className="text-brand-100">{k}</dt>
                  <dd className="font-bold">{v || "—"}</dd>
                </div>
              ))}
            </dl>
          </div>
          <ol className="bg-ink p-5 sm:p-7">
            {readiness(data).map((s, i, all) => {
              const Icon = STEP_ICON[s.tone];
              return (
                <li key={s.title} className="relative flex gap-3 pb-5 last:pb-0">
                  {i < all.length - 1 && <span aria-hidden className="absolute right-[15px] top-8 h-[calc(100%-2rem)] w-0.5 bg-white/15" />}
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${STEP_STYLE[s.tone]}`}><Icon size={16} strokeWidth={3} aria-hidden /></span>
                  <div className="min-w-0">
                    <p className="font-black">{s.title}</p>
                    <p className="text-sm text-slate-300">{s.detail}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {(meta.health?.status === "BLOCKED" || meta.health?.status === "LIMITED") && (
        <section role="alert" className={`rounded-3xl border p-5 text-sm leading-7 ${meta.health.status === "BLOCKED" ? "border-red-200 bg-red-50 text-red-900 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-100" : "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100"}`}>
          <h2 className="font-black">{meta.health.status === "BLOCKED" ? "تمنع Meta الإرسال من هذا الحساب" : "الإرسال متاح بقيود من Meta"}</h2>
          <p>{meta.health.reasons.length ? "نص Meta كما وصل:" : "لم تذكر Meta السبب. راجع صفحة دعم الأعمال في حساب Meta."}</p>
          <ul className="mt-2 space-y-2">
            {meta.health.reasons.map((r, i) => (
              <li key={i} dir="ltr" className="break-words text-left">
                <span className="font-bold">{r.entity}{r.code ? ` ${r.code}` : ""}:</span> {r.text} {r.fix}
              </li>
            ))}
          </ul>
        </section>
      )}

      <Section
        title="ما أُرسل"
        hint={`التكلفة تقدير بسعر Meta لليبيا الساري من \u2066${stats.ratesEffective}\u2069. الفاتورة الفعلية في حساب Meta.`}
        action={
          <select className="input !w-auto !py-2" value={stats.days} onChange={(e) => actions.setDays(Number(e.target.value))} aria-label="الفترة" disabled={!!busy}>
            <option value={1}>اليوم</option><option value={7}>آخر 7 أيام</option><option value={30}>آخر 30 يوماً</option>
          </select>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-right text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                {["النوع", "في الطريق", "وصلت", "قُرئت", "فشلت", "التكلفة"].map((h) => <th key={h} scope="col" className="py-2 pl-2 font-bold">{h}</th>)}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {stats.byCategory.map((c) => (
                <tr key={c.category} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <th scope="row" className="py-3 pl-2 text-right font-bold text-ink dark:text-white">{CATEGORY_LABELS[c.category]}</th>
                  <td>{n(c.accepted + c.sent + c.retry + c.unknown)}</td>
                  <td className="font-black text-brand-700 dark:text-brand-300">{n(c.deliveredTotal)}</td>
                  <td>{n(c.read)}</td>
                  <td className={c.failed ? "font-black text-rose-600 dark:text-rose-400" : ""}>{n(c.failed)}</td>
                  <td dir="ltr" className="text-right font-bold">{usd(c.costUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="الإعدادات" hint="الإشعارات والعروض تصل فقط لمن وافق عليها من إعدادات حسابه، وتتوقف فور كتابته «إيقاف». رمز الدخول يصل لمن يطلبه.">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
            <span className="text-sm font-black">الإرسال عبر واتساب</span>
            <Switch label="الإرسال عبر واتساب" on={draft.enabled} onChange={(enabled) => setDraft({ ...draft, enabled })} />
          </label>
          <label className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
            <span className="text-sm font-black">الوضع التجريبي<span className="block text-xs font-normal text-slate-500">حسابات الإدارة فقط</span></span>
            <Switch label="الوضع التجريبي" on={draft.testMode} onChange={(testMode) => setDraft({ ...draft, testMode })} />
          </label>
          <label className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
            <span className="text-sm font-black">الحد اليومي<span className="block text-xs font-normal text-slate-500">كل الرسائل معاً</span></span>
            <input type="number" inputMode="numeric" min={0} max={20000} className="input !w-24 !px-3 !py-2 text-center" value={draft.dailyCap}
              onChange={(e) => setDraft({ ...draft, dailyCap: Math.min(20000, Math.max(0, Math.trunc(Number(e.target.value) || 0))) })} />
          </label>
        </div>
        <ul className="mt-4 grid gap-x-8 sm:grid-cols-2">
          {KINDS.map((k) => (
            <li key={k} className="flex items-center justify-between gap-3 border-b border-slate-100 py-3 dark:border-slate-800">
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink dark:text-white">{KIND_LABELS[k].title}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{KIND_LABELS[k].desc}</p>
              </div>
              <Switch label={KIND_LABELS[k].title} on={draft.kinds[k]} onChange={(v) => setDraft({ ...draft, kinds: { ...draft.kinds, [k]: v } })} />
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" className="btn-primary" disabled={!changed || !!busy} onClick={() => actions.save(draft)}>{busy === "save" ? "جارٍ الحفظ…" : "حفظ الإعدادات"}</button>
          {changed && <button type="button" className="btn-ghost" onClick={() => setDraft(data.settings)}>تراجع</button>}
        </div>
      </Section>

      <Section
        title="القوالب"
        hint="زر التجربة يعمل مع القوالب المعتمدة فقط، ويرسل إلى رقمك الموثّق أو إلى رقم التجربة."
        action={
          <button type="button" className="btn-secondary !py-2.5" disabled={!!busy || !connected || !meta.templates.some((t) => t.status === "NOT_SUBMITTED")} onClick={actions.submitTemplates}>
            {busy === "templates" ? "جارٍ الإرسال…" : "إرسال القوالب الناقصة للمراجعة"}
          </button>
        }
      >
        {canType && meta.templates.length > 0 && (
          <div className="mb-4 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800">
            <label className="label" htmlFor="wa-test-phone">رقم التجربة</label>
            <input id="wa-test-phone" type="tel" inputMode="tel" dir="ltr" maxLength={20} autoComplete="off" className="input max-w-xs text-right" placeholder="0912345678"
              value={typed} onChange={(e) => setTyped(e.target.value)} aria-invalid={target === null} aria-describedby="wa-test-hint" />
            <p id="wa-test-hint" className={`mt-2 text-xs ${target === null ? "text-rose-600 dark:text-rose-400" : "text-slate-500 dark:text-slate-400"}`}>
              {target === null
                ? "اكتب رقماً ليبياً صحيحاً مثل 0912345678."
                : "اكتب رقماً تملكه أنت. ما دام المتصل هو رقم Meta التجريبي، يجب أن يكون مضافاً إلى أرقام التجربة في Meta. اتركه فارغاً للإرسال إلى رقم حسابك."}
            </p>
          </div>
        )}
        {meta.templates.length === 0 ? (
          <p className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">تظهر القوالب بعد إكمال بيانات الربط.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {meta.templates.map((t) => {
              const s = templateStatus(t.status);
              const moved = t.metaCategory && t.metaCategory !== t.category;
              return (
                <li key={t.kind} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="text-sm font-bold text-ink dark:text-white">{KIND_LABELS[t.kind].title}</p>
                    <p dir="ltr" className="truncate text-right text-xs text-slate-500">{t.name}</p>
                    {t.rejectedReason && <p className="mt-1 text-xs text-rose-600">سبب الرفض: <span dir="ltr">{t.rejectedReason}</span></p>}
                    {moved && <p className="mt-1 text-xs text-amber-700">نقلته Meta إلى تصنيف {t.metaCategory}، وقد يتغيّر سعره.</p>}
                  </div>
                  <span className={BADGE[s.tone]}>{s.label}</span>
                  <button type="button" className="btn-secondary !px-3 !py-2 !text-xs" disabled={!!busy || t.status !== "APPROVED" || target === null} onClick={() => actions.test(t.kind, target ?? undefined)}>
                    <Send size={13} /> {busy === `test:${t.kind}` ? "جارٍ الإرسال…" : target ? "إرسال تجربة" : "تجربة على رقمي"}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title="رسائل لم تصل" hint="آخر 7 أيام. الأرقام مخفية، ولا يُحفظ نص الرسالة.">
        {failures.length === 0 ? (
          <p className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">لا توجد رسائل فاشلة في آخر 7 أيام.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {failures.map((f) => (
              <li key={f.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3 text-sm">
                <div>
                  <p className="font-bold text-ink dark:text-white">{failureReason(f.code)}</p>
                  <p className="text-xs text-slate-500">{KIND_LABELS[f.kind]?.title ?? f.kind} · <span dir="ltr">{f.phone}</span>{f.code ? ` · رمز ${f.code}` : ""}</p>
                </div>
                <time className="text-xs tabular-nums text-slate-500" dateTime={new Date(f.atMs).toISOString()}>
                  {new Date(f.atMs).toLocaleString("ar-LY", { dateStyle: "short", timeStyle: "short" })}
                </time>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="إرسال عرض" hint="لمن وافق على العروض فقط، بين 9 صباحاً و9 مساءً، وبحد أقصى عرضان للشخص كل 7 أيام. يظهر العدد والتكلفة قبل الإرسال. إعادة النص نفسه خلال الشهر تكمل الإرسال ولا تكرره لأحد.">
        <label className="label" htmlFor="wa-offer">نص العرض</label>
        <textarea id="wa-offer" className="input min-h-24" maxLength={200} value={offer} onChange={(e) => setOffer(e.target.value)} placeholder="خصم على تمييز الإعلانات هذا الأسبوع" />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">{offer.length} / 200</p>
          <button type="button" className="btn-primary" disabled={!!busy || offer.trim().length < 5 || !data.settings.enabled || !data.settings.kinds.marketing} onClick={() => actions.campaign(offer.trim())}>
            {busy === "campaign" ? "جارٍ العمل…" : "حساب العدد والتكلفة"}
          </button>
        </div>
        {!(data.settings.enabled && data.settings.kinds.marketing) && <p className="mt-2 text-xs text-slate-500">فعّل الإرسال ونوع «العروض» في الإعدادات أولاً.</p>}
      </Section>
    </div>
  );
}
