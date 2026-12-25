"use client";
import { useState } from "react";
import { Bars, Columns } from "@/components/charts";
import { useSession } from "@/components/session";
import { Load, PageHead, PlatformIcon, Section } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";
import { intentL, platformL } from "@/lib/i18n/labels";
import { useApi } from "@/lib/ui/api";
import { INTENTS, PLATFORMS } from "@/types";

type Day = { key: string; comments?: number; processed?: number; autoReplies?: number; approvedReplies?: number; failed?: number; skipped?: number; aiCalls?: number; aiCacheHits?: number; aiMicros?: number; platform?: Record<string, number>; intents?: Record<string, number>; account?: Record<string, number> };
export default function AnalyticsPage() {
  const { t, n, pick, day, usd } = useI18n(), { base } = useSession(), [days, setDays] = useState(30), q = useApi<{ days: Day[]; maxDays: number; accounts: Record<string, string> }>(`${base}/analytics?days=${days}`);
  const maxDays = q.data?.maxDays ?? 30;
  return <><PageHead title={t("التحليلات", "Analytics")}><div role="group" aria-label={t("الفترة", "Period")} className="flex rounded-lg border border-[#8a91a3] p-1">{[7, 30, 90].filter((d) => d <= Math.max(maxDays, days)).map((d) => <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)} className={`num h-9 rounded-md px-3 text-sm font-medium ${days === d ? "bg-royal-600 text-white" : "hover:bg-royal-50"}`}>{d === 7 ? t("7 أيام", "7 days") : t(`${d} يوماً`, `${d} days`)}</button>)}</div></PageHead>
    <Load q={q}>{(d) => {
      const sum = (f: (x: Day) => number | undefined) => d.days.reduce((a, x) => a + (f(x) ?? 0), 0), group = (g: "platform" | "intents" | "account") => (k: string) => sum((x) => x[g]?.[k]);
      const got = sum((x) => x.comments), auto = sum((x) => x.autoReplies), ok = sum((x) => x.approvedReplies), calls = sum((x) => x.aiCalls), done = sum((x) => x.processed);
      const rows = (f: (x: Day) => number[]) => d.days.map((x) => ({ key: x.key, label: day(x.key), values: f(x) })), whole = (v: number) => (v % 1 ? "" : n(v)), none = t("لا توجد أرقام في هذه الفترة بعد.", "No numbers for this period yet.");
      return <>
        <p className="mb-8 max-w-3xl text-xl leading-9">{got ? t(`وصل ${n(got)} تعليق، ونُشر ${n(auto + ok)} رد: ${n(auto)} تلقائياً و${n(ok)} بموافقة شخص. ${done ? `احتاج ${Math.round((calls / done) * 100)}% من التعليقات إلى الذكاء الاصطناعي، بتكلفة ${usd(sum((x) => x.aiMicros))}.` : ""}`, `${n(got)} comments arrived and ${n(auto + ok)} replies went out: ${n(auto)} automatic and ${n(ok)} approved by a person. ${done ? `${Math.round((calls / done) * 100)}% of comments needed AI, at a cost of ${usd(sum((x) => x.aiMicros))}.` : ""}`) : none}</p>
        <Section title={t("التعليقات", "Comments")}><Columns title={t("التعليقات كل يوم", "Comments each day")} series={[t("تعليقات", "Comments")]} format={whole} rows={rows((x) => [x.comments ?? 0])} /></Section>
        <Section title={t("الردود", "Replies")}><Columns title={t("الردود المنشورة كل يوم", "Replies published each day")} series={[t("تلقائية", "Automatic"), t("بموافقة شخص", "Approved by a person")]} format={whole} rows={rows((x) => [x.autoReplies ?? 0, x.approvedReplies ?? 0])} /></Section>
        <Section title={t("عمّا يسأل الناس", "What people ask about")}><Bars empty={none} format={n} rows={INTENTS.map((i) => ({ key: i, label: pick(intentL[i]), value: group("intents")(i) }))} /></Section>
        <div className="grid gap-x-10 border-t border-line pt-7 md:grid-cols-2"><div className="pb-7"><h2 className="mb-4">{t("حسب المنصة", "By platform")}</h2><Bars empty={none} format={n} rows={PLATFORMS.map((p) => ({ key: p, label: <span className="inline-flex items-center gap-2"><PlatformIcon platform={p} className="size-4 text-royal-600" />{pick(platformL[p])}</span>, value: group("platform")(p) }))} /></div>
          <div className="pb-7"><h2 className="mb-4">{t("حسب الحساب", "By account")}</h2><Bars empty={none} format={n} rows={Object.entries(d.accounts).map(([id, name]) => ({ key: id, label: <span className="inline-flex items-center gap-2"><PlatformIcon platform={id.startsWith("instagram") ? "instagram" : "facebook"} className="size-4 text-royal-600" />{name}</span>, value: group("account")(id) }))} /></div></div>
        <Section title={t("تكلفة الذكاء الاصطناعي", "AI cost")}><Columns title={t("التكلفة كل يوم بالدولار", "Cost each day in US dollars")} series={[t("التكلفة", "Cost")]} format={(v) => usd(v * 1e6)} rows={rows((x) => [(x.aiMicros ?? 0) / 1e6])} /></Section>
        {maxDays < 90 && <p className="text-sm text-ink-soft">{t("عرض 90 يوماً متاح في باقة المؤسسات.", "The 90-day view is part of the Enterprise plan.")}</p>}
      </>;
    }}</Load></>;
}
