"use client";

import { useEffect, useState } from "react";
import { Flame, LayoutDashboard, Video } from "lucide-react";
import { cardClass, num, percent } from "@/components/admin/bratsho-analytics/use-report";
import { auth } from "@/lib/firebase";
import { CLARITY_PROJECT_ID } from "@/lib/clarity/consent";
import { change, clarityLinks, PERIODS, type BehaviorReport, type ClaritySnapshot, type Period, type Share } from "@/lib/clarity/report";

const PERIOD_LABEL: Record<Period, string> = { 7: "7 أيام", 30: "30 يوماً", 90: "90 يوماً" };
const DEVICE_LABEL: Record<string, string> = { mobile: "هاتف", pc: "كمبيوتر", desktop: "كمبيوتر", tablet: "جهاز لوحي", other: "أخرى" };
const CLARITY_MESSAGE = {
  not_configured: "أضف المتغير CLARITY_API_TOKEN على الخادم لعرض أرقام Clarity هنا. الروابط أعلاه تعمل بدونه.",
  unauthorized: "رفض Clarity رمز الوصول. أنشئ رمزاً جديداً من Settings ثم Data Export، وحدّث CLARITY_API_TOKEN.",
  limit: "بلغ المشروع حد Clarity اليومي (10 طلبات). تعود الأرقام لاحقاً، ويمكنك فتح لوحة Clarity الآن.",
  error: "تعذّر الوصول إلى Clarity الآن. ستُعاد المحاولة بعد ربع ساعة.",
} as const;

const count = (n: number | null) => (n === null ? "—" : num(n));
const share = (n: number | null) => (n === null ? "—" : `${n.toFixed(1)}%`);
const duration = (seconds: number | null) => {
  if (seconds === null) return "—";
  const s = Math.round(seconds);
  return s < 60 ? `${s} ث` : `${Math.floor(s / 60)} د ${s % 60} ث`;
};

export function UserBehaviorPanel() {
  const [period, setPeriod] = useState<Period>(7);
  const [attempt, setAttempt] = useState(0);
  const [report, setReport] = useState<BehaviorReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    setReport(null);
    setError(null);
    (async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        const response = await fetch(`/api/admin/user-behavior?days=${period}`, {
          headers: { Authorization: `Bearer ${token ?? ""}` }, cache: "no-store", signal: abort.signal,
        });
        const body = await response.json();
        if (!response.ok || !body.ok) throw new Error(body.error);
        if (!abort.signal.aborted) setReport(body);
      } catch (e) {
        if (!abort.signal.aborted) setError((e instanceof Error && e.message) || "تعذّر تحميل البيانات");
      }
    })();
    return () => abort.abort();
  }, [period, attempt]);

  return (
    <div dir="rtl" className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">سلوك المستخدمين</h1>
          <p dir="ltr" className="text-right text-sm text-slate-500">User Behavior Analytics</p>
        </div>
        <div role="group" aria-label="المدة" className="flex gap-1.5">
          {PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={period === p}
              onClick={() => setPeriod(p)}
              className={`h-10 rounded-xl px-3 text-sm font-bold ${period === p
                ? "bg-[#1D4ED8] text-white"
                : "border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"}`}
            >
              {PERIOD_LABEL[p]}
            </button>
          ))}
        </div>
      </header>

      <ClarityLinks period={period} />

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-300">
          <span>{error}</span>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-white">إعادة المحاولة</button>
        </div>
      )}
      {!report && !error && <div className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-900" aria-label="جارٍ التحميل" />}
      {report && <Comparison report={report} />}
      {report && (report.clarity.status === "ok"
        ? <Live day={report.clarity.day} threeDays={report.clarity.threeDays} />
        : <section className={cardClass}><h2 className="mb-1 font-extrabold">جلسات Clarity</h2><p className="text-sm text-slate-600 dark:text-slate-300">{CLARITY_MESSAGE[report.clarity.status]}</p></section>)}
    </div>
  );
}

function ClarityLinks({ period }: { period: Period }) {
  if (!CLARITY_PROJECT_ID) {
    return <p className={`${cardClass} text-sm`}>تسجيل الجلسات غير مفعّل: المتغير <code dir="ltr">NEXT_PUBLIC_CLARITY_PROJECT_ID</code> غير موجود.</p>;
  }
  const links = clarityLinks(CLARITY_PROJECT_ID, period);
  const items = [
    { href: links.recordings, label: "تسجيلات الجلسات", Icon: Video },
    { href: links.heatmaps, label: "الخرائط الحرارية", Icon: Flame },
    { href: links.dashboard, label: "لوحة Clarity", Icon: LayoutDashboard },
  ];
  return (
    <nav aria-label="Microsoft Clarity" className="grid gap-2 sm:grid-cols-3">
      {items.map(({ href, label, Icon }) => (
        <a key={label} href={href} target="_blank" rel="noopener noreferrer" className={`${cardClass} flex items-center gap-3 font-bold text-[#1D4ED8] hover:border-[#1D4ED8] dark:text-blue-300`}>
          <Icon size={20} aria-hidden="true" /> {label}
        </a>
      ))}
    </nav>
  );
}

function Comparison({ report: { period, current, previous } }: { report: BehaviorReport }) {
  const comparable = current.countedDays === period && previous.countedDays === period;
  const rows = [
    { label: "متوسط النشطين يومياً", now: current.dailyVisitors, before: previous.dailyVisitors, show: count },
    { label: "ظهور الإعلانات", now: current.impressions, before: previous.impressions, show: count },
    { label: "فتح الإعلانات", now: current.opens, before: previous.opens, show: count },
    { label: "معدل فتح الإعلان بعد ظهوره", now: current.openRate, before: previous.openRate, show: percent },
    { label: "التواصل مع البائع", now: current.contacts, before: previous.contacts, show: count },
    { label: "معدل التواصل بعد المشاهدة", now: current.contactRate, before: previous.contactRate, show: percent },
  ];
  return (
    <section className={cardClass}>
      <h2 className="font-extrabold">آخر {PERIOD_LABEL[period]} مقارنة بما قبلها</h2>
      <p className="mb-2 text-xs text-slate-500">من تحليلات براتشو، للموقع والتطبيق معاً، حتى نهاية أمس.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-xs sm:text-sm">
          <thead className="text-xs text-slate-500">
            <tr><th scope="col" className="py-2 text-right">المؤشر</th><th scope="col">هذه الفترة</th><th scope="col">السابقة</th><th scope="col">التغيّر</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-center tabular-nums dark:divide-slate-800">
            {rows.map(({ label, now, before, show }) => {
              const delta = change(now, before, comparable);
              return (
                <tr key={label}>
                  <th scope="row" className="py-2.5 text-right font-bold">{label}</th>
                  <td>{current.countedDays ? show(now) : "—"}</td>
                  <td>{previous.countedDays ? show(before) : "—"}</td>
                  <td dir="ltr" className={!delta ? "text-slate-500" : delta < 0 ? "font-bold text-rose-700 dark:text-rose-300" : "font-bold text-emerald-700 dark:text-emerald-300"}>
                    {delta === null ? "—" : `${delta > 0 ? "+" : ""}${(delta * 100).toFixed(1)}%`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!comparable && (
        <p className="mt-3 text-xs text-slate-500">
          لا نحسب التغيّر لأن الأرقام المتوفرة {current.countedDays} من {period} يوماً في هذه الفترة، و{previous.countedDays} من {period} في السابقة.
        </p>
      )}
    </section>
  );
}

function Live({ day, threeDays }: { day: ClaritySnapshot; threeDays: ClaritySnapshot }) {
  const rows: [string, (s: ClaritySnapshot) => string][] = [
    ["إجمالي الجلسات", (s) => count(s.sessions)],
    ["مشاهدات الصفحات (تقديري)", (s) => count(s.pageViews)],
    ["متوسط مدة الجلسة", (s) => duration(s.avgSeconds)],
    ["منها وقت نشط", (s) => duration(s.activeSeconds)],
    ["جلسات فيها نقر بلا استجابة", (s) => share(s.issues.deadClicks)],
    ["جلسات فيها نقر غاضب متكرر", (s) => share(s.issues.rageClicks)],
    ["جلسات فيها رجوع سريع", (s) => share(s.issues.quickBacks)],
    ["جلسات فيها خطأ برمجي", (s) => share(s.issues.scriptErrors)],
  ];
  return (
    <>
      <section className={cardClass}>
        <h2 className="font-extrabold">جلسات الموقع في Clarity</h2>
        <p className="mb-2 text-xs text-slate-500">للزوار الذين وافقوا على التسجيل فقط. يتيح Clarity هنا آخر 3 أيام، وللمدد الأطول افتح لوحته. تتحدّث كل 6 ساعات.</p>
        <table className="w-full text-sm">
          <thead className="text-xs text-slate-500">
            <tr><th scope="col" className="py-2 text-right">المؤشر</th><th scope="col">آخر 24 ساعة</th><th scope="col">آخر 3 أيام</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-center tabular-nums dark:divide-slate-800">
            {rows.map(([label, value]) => (
              <tr key={label}><th scope="row" className="py-2.5 text-right font-bold">{label}</th><td>{value(day)}</td><td>{value(threeDays)}</td></tr>
            ))}
          </tbody>
        </table>
      </section>
      <div className="grid gap-4 lg:grid-cols-3">
        <Ranking title="أكثر الصفحات زيارة" rows={threeDays.pages} ltr />
        <Ranking title="الأجهزة" rows={threeDays.devices.map((d) => ({ ...d, name: DEVICE_LABEL[d.name.toLowerCase()] ?? d.name }))} />
        <Ranking title="مصادر الزيارات" rows={threeDays.sources} ltr />
      </div>
    </>
  );
}

function Ranking({ title, rows, ltr = false }: { title: string; rows: Share[]; ltr?: boolean }) {
  const top = Math.max(1, ...rows.map((r) => r.sessions));
  return (
    <section className={cardClass}>
      <h2 className="font-extrabold">{title}</h2>
      <p className="mb-3 text-xs text-slate-500">آخر 3 أيام</p>
      {rows.length === 0 && <p className="text-sm text-slate-500">لا توجد بيانات بعد.</p>}
      <ol className="space-y-2.5 text-sm">
        {rows.map((r) => (
          <li key={r.name}>
            <div className="flex justify-between gap-3">
              <span dir={ltr ? "ltr" : undefined} className="truncate font-bold" title={r.name}>{r.name}</span>
              <span className="tabular-nums">{num(r.sessions)}</span>
            </div>
            <div aria-hidden="true" className="mt-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800">
              <div className="h-full rounded-full bg-[#1D4ED8]" style={{ width: `${(r.sessions / top) * 100}%` }} />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
