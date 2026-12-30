"use client";
import Link from "next/link";
import { Columns } from "@/components/charts";
import { type CommentRow, ConnectLink, Review, Thread } from "@/components/comments";
import { useSession } from "@/components/session";
import { limitState } from "@/components/shell";
import { btn, Empty, Load, Notice, PageHead, PlatformIcon, Section, Tag } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";
import { accountStatusL, modeL } from "@/lib/i18n/labels";
import { useApi } from "@/lib/ui/api";
import type { AccountStatus, Mode } from "@/types";

export default function OverviewPage() {
  const { t, n, usd, pick, day } = useI18n(), { overview: o, base, refresh } = useSession();
  const q = useApi<{ comments: CommentRow[] }>(`${base}/comments?processingStatus=awaiting_review`, 60000);
  if (!o) return <Load q={{ data: null, error: null, loading: true, reload: refresh }}>{() => null}</Load>;
  const m = o.month, active = o.accounts.filter((a) => a.status === "active"), broken = o.accounts.filter((a) => a.status === "needs_reconnect");
  const limit = limitState(o), max = n(o.plan.maxCommentsPerMonth), see = <Link className={btn("plain", true)} href="/dashboard/usage">{t("عرض الاستخدام", "See usage")}</Link>;
  const figure = (label: string, value: string, href?: string) => <div className="border-s-2 border-royal-200 ps-4"><dt className="text-sm text-ink-soft">{label}</dt><dd className="num text-2xl font-semibold leading-9">{href ? <Link href={href} className="underline decoration-royal-200 underline-offset-4 hover:decoration-royal-600">{value}</Link> : value}</dd></div>;
  return <>
    <PageHead title={o.pending ? t(`${o.pending === 1 ? "تعليق واحد ينتظر" : o.pending === 2 ? "تعليقان ينتظران" : o.pending < 11 ? `${n(o.pending)} تعليقات تنتظر` : `${n(o.pending)} تعليقاً ينتظر`} موافقتك`, `${n(o.pending)} ${o.pending === 1 ? "comment is" : "comments are"} waiting for you`) : t("لا شيء ينتظرك الآن", "Nothing is waiting for you")} />
    {(o.emergencyStop || o.platformStopped) && <Notice tone="bad">{t("النشر موقوف: لن يُنشر أي رد حتى تستأنفه. التعليقات تستمر في الوصول.", "Publishing is stopped: no reply goes out until it is resumed. Comments keep arriving.")}</Notice>}
    {!o.publishing && <Notice tone="wait">{t("وضع التجربة يعمل على الخادم: نقرأ التعليقات ونجهز الردود، لكن لا يُنشر شيء على فيسبوك أو انستغرام.", "The server is in test mode: comments are read and replies are prepared, but nothing is published to Facebook or Instagram.")}</Notice>}
    {limit === "full" && <Notice tone="bad" action={see}>{t(`انتهى حد الباقة لهذا الشهر (${max} تعليق)، لذلك لا يُرد على التعليقات الجديدة. يلزم رفع الحد.`, `This month's limit of ${max} comments is used up, so new comments get no reply. The limit must be raised.`)}</Notice>}
    {limit === "near" && <Notice tone="wait" action={see}>{t(`وصلت ${n(m.comments)} تعليق من حد ${max} لهذا الشهر. عند اكتماله يتوقف الرد.`, `${n(m.comments)} of this month's ${max} comments are used. Replies stop when the limit is reached.`)}</Notice>}
    {broken.length > 0 && <Notice tone="bad" action={<Link className={btn("plain", true)} href="/dashboard/accounts">{t("إعادة الربط", "Reconnect")}</Link>}>{t("توقف الرد لأن الربط انتهى: ", "Replies stopped because the connection expired: ")}{broken.map((a) => a.name).join(t("، ", ", "))}</Notice>}
    {!o.accounts.length ? <Empty title={t("ابدأ بربط صفحة أو حساب", "Start by connecting a Page or account")} action={<ConnectLink />}>{t("بعد الربط تصل التعليقات الجديدة هنا مباشرة. كل حساب جديد يبدأ على الوضع اليدوي، فلا يُنشر رد قبل موافقتك.", "New comments then arrive here directly. Every new account starts in manual mode, so nothing is published before you approve it.")}</Empty>
    : o.pending > 0 && <div className="mb-9">{q.data?.comments.slice(0, 3).map((c) => <Thread key={c.id} c={c}><Review key={c.commentText} c={c} onDone={() => { void q.reload(true); refresh(); }} /></Thread>)}{o.pending > 3 && <Link href="/dashboard/pending" className={btn("plain")}>{t("عرض كل التعليقات المنتظرة", "Show all waiting comments")}</Link>}</div>}
    <Section title={t("هذا الشهر", "This month")}>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4">
        {figure(t("تعليقات وصلت", "Comments received"), n(m.comments), "/dashboard/comments")}{figure(t("تعليقات عولجت", "Comments processed"), n(m.processed))}{figure(t("ردود تلقائية", "Automatic replies"), n(m.autoReplies), "/dashboard/published")}{figure(t("ردود وافقت عليها", "Replies you approved"), n(m.approvedReplies))}
        {figure(t("تنتظر المراجعة الآن", "Waiting now"), n(o.pending), "/dashboard/pending")}{figure(t("فشل نشرها", "Failed now"), n(o.failed), "/dashboard/comments?processingStatus=failed")}{figure(t("مرات الذكاء الاصطناعي", "AI calls"), n(m.aiCalls))}{figure(t("تكلفة الذكاء الاصطناعي", "AI cost"), usd(m.aiMicros))}
      </dl>
    </Section>
    <Section title={t("آخر 14 يوماً", "Last 14 days")}>
      <Columns title={t("الردود المنشورة كل يوم", "Replies published each day")} series={[t("تلقائية", "Automatic"), t("بموافقة شخص", "Approved by a person")]} format={(v) => (v % 1 ? "" : n(v))} rows={o.days.map((d) => ({ key: d.key, label: day(d.key), values: [d.autoReplies ?? 0, d.approvedReplies ?? 0] }))} />
    </Section>
    {o.accounts.length > 0 && <Section title={t("فيسبوك وانستغرام", "Facebook and Instagram")} note={t("تعليقات هذا الشهر لكل حساب.", "Comments this month, by account.")} aside={<Link className={btn("quiet", true)} href="/dashboard/accounts">{t("إدارة الحسابات", "Manage accounts")}</Link>}>
      <p className="mb-3 flex flex-wrap gap-x-6 gap-y-1">{(["facebook", "instagram"] as const).map((p) => <span key={p} className="inline-flex items-center gap-2"><PlatformIcon platform={p} className="size-5 text-royal-600" /><span>{p === "facebook" ? t("فيسبوك", "Facebook") : t("انستغرام", "Instagram")}</span><strong className="num font-semibold">{n(m.platform?.[p])}</strong></span>)}</p>
      <ul>{o.accounts.map((a) => <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line py-3"><PlatformIcon platform={a.platform} className="size-5 text-royal-600" /><span className="min-w-0 flex-1 truncate">{a.name}</span><span className="num">{n(m.account?.[a.id])}</span><Tag tone={a.status === "active" ? "ok" : a.status === "needs_reconnect" ? "bad" : "plain"}>{a.status === "active" ? (a.automationEnabled ? pick(modeL[a.mode as Mode]) : t("الرد متوقف", "Replies off")) : pick(accountStatusL[a.status as AccountStatus])}</Tag></li>)}</ul>
      {!active.length && <p className="mt-3 text-sm text-ink-soft">{t("لا يوجد حساب يعمل الآن.", "No account is working right now.")}</p>}
    </Section>}
  </>;
}
