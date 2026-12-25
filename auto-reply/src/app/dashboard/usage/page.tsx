"use client";
import { Meter } from "@/components/charts";
import { useSession } from "@/components/session";
import { Load, Notice, PageHead, Section, Tag } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";
import { subscriptionL } from "@/lib/i18n/labels";
import { type Json, useApi } from "@/lib/ui/api";
import type { Plan, Subscription } from "@/types";

type U = Record<string, number | undefined>;
type D = { plan: Plan; subscription: Json<Subscription> | null; usable: boolean; month: U; lastMonth: U; day: U; ai: { enabled: boolean; dailyLimitUsd: number; monthlyLimitUsd: number }; accounts: number; members: number };
export default function UsagePage() {
  const { t, n, pick, usd, date } = useI18n(), { base } = useSession(), q = useApi<D>(`${base}/usage`), money = (v: number) => usd(v * 1e6);
  return <><PageHead title={t("الاستهلاك والتكلفة", "Usage and billing")} />
    <Load q={q}>{(d) => { const replies = (d.month.autoReplies ?? 0) + (d.month.approvedReplies ?? 0), rows: [string, string, string][] = [[t("تعليقات", "Comments"), n(d.month.comments), n(d.lastMonth.comments)], [t("ردود منشورة", "Published replies"), n(replies), n((d.lastMonth.autoReplies ?? 0) + (d.lastMonth.approvedReplies ?? 0))], [t("مرات الذكاء الاصطناعي", "AI calls"), n(d.month.aiCalls), n(d.lastMonth.aiCalls)], [t("إجابات محفوظة بلا تكلفة", "Saved answers, no cost"), n(d.month.aiCacheHits), n(d.lastMonth.aiCacheHits)], [t("كلمات مرسلة (token)", "Tokens sent"), n(d.month.aiInputTokens), n(d.lastMonth.aiInputTokens)], [t("كلمات مستلمة (token)", "Tokens received"), n(d.month.aiOutputTokens), n(d.lastMonth.aiOutputTokens)], [t("تكلفة الذكاء الاصطناعي", "AI cost"), usd(d.month.aiMicros), usd(d.lastMonth.aiMicros)]];
      return <>{!d.usable && <Notice tone="bad">{t("الاشتراك غير ساري، لذلك توقفت معالجة التعليقات. تواصل مع إدارة المنصة.", "The subscription is not active, so comments are not processed. Contact the platform team.")}</Notice>}
        <Section title={t(`باقة ${pick(d.plan.name)}`, `${pick(d.plan.name)} plan`)} note={d.subscription ? t(`حتى ${date(d.subscription.renewsAt)}`, `Until ${date(d.subscription.renewsAt)}`) : undefined} aside={d.subscription && <Tag tone={d.usable ? "ok" : "bad"}>{pick(subscriptionL[d.subscription.status])}</Tag>}>
          <div className="grid gap-x-10 gap-y-6 md:grid-cols-2"><Meter label={t("تعليقات الشهر", "Comments this month")} used={d.month.comments ?? 0} max={d.plan.maxCommentsPerMonth} format={n} /><Meter label={t("الحسابات", "Accounts")} used={d.accounts} max={d.plan.maxAccounts} format={n} /><Meter label={t("أعضاء الفريق", "Team members")} used={d.members} max={d.plan.maxMembers} format={n} />
            {d.plan.aiEnabled && <><Meter label={t("إنفاق الذكاء الاصطناعي هذا الشهر", "AI spending this month")} used={(d.month.aiMicros ?? 0) / 1e6} max={Math.min(d.ai.monthlyLimitUsd, d.plan.aiMonthlyLimitUsd)} format={money} /><Meter label={t("إنفاق الذكاء الاصطناعي اليوم", "AI spending today")} used={(d.day.aiMicros ?? 0) / 1e6} max={d.ai.dailyLimitUsd} format={money} /></>}</div></Section>
        <Section title={t("مقارنة بالشهر الماضي", "Compared with last month")} note={t("تكلفة الذكاء الاصطناعي محسوبة من عدد الكلمات وسعر المزود المضبوط على الخادم.", "AI cost is worked out from the tokens used and the provider price set on the server.")}><table className="w-full max-w-2xl"><thead><tr>{["", t("هذا الشهر", "This month"), t("الشهر الماضي", "Last month")].map((h, i) => <th key={i} scope="col" className="border-b border-line py-2 text-start text-sm font-medium text-ink-soft">{h}</th>)}</tr></thead><tbody>{rows.map(([a, b, c]) => <tr key={a}><th scope="row" className="border-b border-line py-2.5 text-start font-normal">{a}</th><td className="num border-b border-line font-medium">{b}</td><td className="num border-b border-line text-ink-soft">{c}</td></tr>)}</tbody></table></Section></>; }}</Load></>;
}
