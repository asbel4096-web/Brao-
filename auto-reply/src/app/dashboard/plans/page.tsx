"use client";
import { Check, Minus } from "lucide-react";
import { useSession } from "@/components/session";
import { Load, PageHead, Tag } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";
import { useApi } from "@/lib/ui/api";
import type { Plan } from "@/types";

export default function PlansPage() {
  const { t, pick, n } = useI18n(), { overview } = useSession(), q = useApi<{ plans: (Plan & { id: string })[] }>("/api/admin/plans"), mine = overview?.plan.name.en;
  const yes = (v: boolean) => v ? <Check className="size-5 text-royal-600" aria-label={t("نعم", "Yes")} /> : <Minus className="size-5 text-ink-faint" aria-label={t("لا", "No")} />;
  return <><PageHead title={t("الباقات", "Plans")} note={t("لتغيير باقتك تواصل مع إدارة المنصة. لا يوجد دفع إلكتروني هنا بعد.", "Contact the platform team to change plan. There is no online payment here yet.")} />
    <Load q={q}>{({ plans }) => <div className="-mx-4 overflow-x-auto px-4"><table className="w-full min-w-[34rem] text-start"><thead><tr><td className="w-1/4" />{plans.map((p) => <th key={p.id} scope="col" className={`px-4 py-4 text-start align-bottom ${p.name.en === mine ? "rounded-t-xl bg-royal-50" : ""}`}><span className="block text-lg font-semibold">{pick(p.name)}</span>{p.name.en === mine && <Tag tone="blue">{t("باقتك الآن", "Your plan")}</Tag>}</th>)}</tr></thead>
      <tbody>{([[t("الحسابات", "Accounts"), (p) => n(p.maxAccounts)], [t("التعليقات في الشهر", "Comments per month"), (p) => n(p.maxCommentsPerMonth)], [t("أعضاء الفريق", "Team members"), (p) => n(p.maxMembers)], [t("القواعد والردود الجاهزة", "Rules and ready-made replies"), () => yes(true)], [t("الذكاء الاصطناعي", "AI"), (p) => yes(p.aiEnabled)], [t("حد الذكاء الاصطناعي في الشهر", "AI limit per month"), (p) => p.aiEnabled ? `$${n(p.aiMonthlyLimitUsd)}` : yes(false)], [t("تحليلات 90 يوماً", "90-day analytics"), (p) => yes(p.advancedAnalytics)]] as [string, (p: Plan) => React.ReactNode][]).map(([label, f]) => <tr key={label}><th scope="row" className="border-t border-line py-3 pe-4 text-start text-sm font-normal text-ink-soft">{label}</th>{plans.map((p) => <td key={p.id} className={`num border-t border-line px-4 py-3 font-medium ${p.name.en === mine ? "bg-royal-50" : ""}`}>{f(p)}</td>)}</tr>)}</tbody></table></div>}</Load></>;
}
