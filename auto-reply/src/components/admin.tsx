"use client";
import Link from "next/link";
import { useState } from "react";
import { type Json, api, useApi } from "@/lib/ui/api";
import { useI18n } from "@/lib/i18n/client";
import { accountStatusL, actionL, errorClassL, modeL } from "@/lib/i18n/labels";
import type { platformLog, platformOverview } from "@/lib/services/admin";
import { MODES, type Mode } from "@/types";
import { Columns } from "./charts";
import { useSession } from "./session";
import { NAV } from "./shell";
import { btn, Button, Confirm, Load, PlatformIcon, Section, Switch, Tag, useAction } from "./ui";

export type AdminData = Json<Awaited<ReturnType<typeof platformOverview>>>;
type Row = AdminData["accounts"][number];

/** Every page works on the chosen customer, so choosing one and going there opens that customer's tools. */
export const openCustomer = (id: string, href: string) => { localStorage.setItem("tenant", id); location.assign(href); };

function RunNow() {
  const { t } = useI18n(), a = useAction();
  return <Button small busy={a.busy} onClick={() => void a.run(() => api("/api/admin/run", { method: "POST" }), t("انتهى الفحص.", "The check is done."))}>{t("فحص التعليقات الآن", "Check comments now")}</Button>;
}

export function Home({ d }: { d: AdminData }) {
  const { t, n, usd, day, date } = useI18n(), { tenant } = useSession();
  const broken = d.accounts.filter((a) => a.status === "needs_reconnect"), on = d.accounts.filter((a) => a.status === "active");
  const issues = [
    ...broken.map((a) => ({ key: a.id, text: t(`انتهى ربط «${a.name}» وتوقفت ردوده`, `“${a.name}” needs reconnecting; its replies stopped`), go: () => openCustomer(a.tenantId, "/dashboard/accounts"), label: t("إعادة الربط", "Reconnect") })),
    ...d.ending.map((s) => ({ key: s.id, text: +new Date(s.renewsAt) < Date.now() ? t(`انتهى اشتراك «${s.name}» في ${date(s.renewsAt)}`, `The subscription of “${s.name}” ended on ${date(s.renewsAt)}`) : t(`ينتهي اشتراك «${s.name}» في ${date(s.renewsAt)}`, `The subscription of “${s.name}” ends on ${date(s.renewsAt)}`), go: () => { location.hash = "customers"; }, label: t("فتح العملاء", "Open customers") })),
    ...(d.failed ? [{ key: "failed", text: t(`ردود فشل نشرها: ${n(d.failed)}`, `Replies that failed: ${n(d.failed)}`), go: () => { location.hash = "problems"; }, label: t("عرض المشاكل", "Show problems") }] : []),
  ];
  const figure = (label: string, value: string) => <div className="border-s-2 border-royal-200 ps-4"><dt className="text-sm text-ink-soft">{label}</dt><dd className="num text-2xl font-semibold leading-9">{value}</dd></div>;
  return <>
    <Section title={t("يحتاج انتباهك", "Needs your attention")} aside={<RunNow />}>{issues.length ? <ul>{issues.map((x) => <li key={x.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line py-2.5"><span className="min-w-0 flex-1 basis-60">{x.text}</span><Button small onClick={x.go}>{x.label}</Button></li>)}</ul> : <p className="text-ink-soft">{t("لا توجد مشكلة الآن.", "There is no problem right now.")}</p>}</Section>
    <Section title={t("كل العملاء هذا الشهر", "All customers this month")}><dl className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4">
      {figure(t("العملاء العاملون", "Active customers"), `${n(d.tenants.active)} / ${n(d.tenants.total)}`)}{figure(t("الحسابات المتصلة", "Connected accounts"), n(on.length))}{figure(t("تعليقات وصلت", "Comments received"), n(d.month.comments))}{figure(t("ردود تلقائية", "Automatic replies"), n(d.month.autoReplies))}
      {figure(t("تنتظر المراجعة الآن", "Waiting for review"), n(d.pending))}{figure(t("قيد المعالجة الآن", "Being processed"), n(d.queued))}{figure(t("مرات الذكاء الاصطناعي", "AI calls"), n(d.month.aiCalls))}{figure(t("تكلفة الذكاء الاصطناعي", "AI cost"), usd(d.month.aiMicros))}</dl></Section>
    <Section title={t("آخر 14 يوماً", "Last 14 days")}><Columns title={t("الردود المنشورة كل يوم", "Replies published each day")} series={[t("تلقائية", "Automatic"), t("بموافقة شخص", "Approved by a person")]} format={(v) => (v % 1 ? "" : n(v))} rows={d.days.map((x) => ({ key: x.key, label: day(x.key), values: [x.autoReplies, x.approvedReplies] }))} /></Section>
    {tenant.id && <Section title={t("كل الأدوات", "All tools")} note={t(`تفتح على «${tenant.name}». لتغيير النشاط افتحه من قسم العملاء.`, `These open for “${tenant.name}”. To work on another customer, open it from Customers.`)}><div className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">{NAV.map((g) => <div key={g.en}><h3 className="mb-2 text-sm font-medium text-ink-soft">{t(g.ar, g.en)}</h3><ul>{g.items.map((i) => <li key={i.href}><Link href={i.href} className="flex min-h-11 items-center gap-3 rounded-lg px-2 text-royal-700 hover:bg-royal-50">{i.icon}{t(i.ar, i.en)}</Link></li>)}</ul></div>)}</div></Section>}
  </>;
}

export function Accounts({ d, reload }: { d: AdminData; reload: () => void }) {
  const { t, n, pick } = useI18n(), a = useAction(), [auto, setAuto] = useState<Row | null>(null);
  const save = (x: Row, body: object) => api(`/api/t/${x.tenantId}/accounts/${x.id}`, { method: "PATCH", body }).then(reload);
  return <Section title={t("حسابات كل العملاء", "Accounts of all customers")} note={t("شغّل الرد أو أوقفه وغيّر وضعه من هنا مباشرة.", "Turn replies on or off and change their mode right here.")}>
    {d.accounts.length ? <ul>{d.accounts.map((x) => <li key={x.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-line py-4">
      <PlatformIcon platform={x.platform} className="size-5 shrink-0 text-royal-600" /><div className="min-w-0 flex-1 basis-52"><p className="truncate font-medium">{x.name}</p><p className="num text-sm text-ink-soft">{x.tenantName}{t("، ", ", ")}{t(`تعليقات الشهر: ${n(x.comments)}`, `comments this month: ${n(x.comments)}`)}</p></div>
      {x.status === "active" ? <><select aria-label={t(`وضع الرد في ${x.name}`, `Reply mode of ${x.name}`)} className="control !w-auto" value={x.mode} disabled={a.busy} onChange={(e) => { const mode = e.target.value as Mode; if (mode === "automatic") setAuto(x); else void a.run(() => save(x, { mode }), t("تغيّر الوضع.", "Mode changed.")); }}>{MODES.map((m) => <option key={m} value={m}>{pick(modeL[m])}</option>)}</select>
        <Switch checked={x.automationEnabled} disabled={a.busy} label={t("الرد", "Replies")} onChange={(v) => void a.run(() => save(x, { automationEnabled: v }), v ? t("الرد يعمل.", "Replies are on.") : t("توقف الرد.", "Replies are off."))} /></>
      : <Tag tone={x.status === "needs_reconnect" ? "bad" : "plain"}>{pick(accountStatusL[x.status])}</Tag>}
      <Button small onClick={() => openCustomer(x.tenantId, "/dashboard/accounts")}>{t("كل الإعدادات", "All settings")}</Button></li>)}</ul> : <p className="text-ink-soft">{t("لم يربط أي عميل حساباً بعد.", "No customer has connected an account yet.")}</p>}
    {auto && <Confirm title={t(`رد تلقائي على ${auto.name}؟`, `Reply automatically on ${auto.name}?`)} yes={t("تشغيل الوضع التلقائي", "Switch to automatic")} onClose={() => setAuto(null)} onYes={() => save(auto, { mode: "automatic" })}>{t("تُنشر الردود للناس مباشرة دون موافقة أحد.", "Replies are published to people directly, without anyone approving them.")}</Confirm>}
  </Section>;
}

export function Problems({ d, reload }: { d: AdminData; reload: () => void }) {
  const { t, n, pick, time } = useI18n();
  return <Section title={t("ردود فشل نشرها", "Replies that failed")} note={t("افتح النشاط لقراءة التعليق وإعادة المحاولة.", "Open the customer to read the comment and retry.")} aside={<div className="flex gap-2"><RunNow /><Button small onClick={reload}>{t("تحديث", "Refresh")}</Button></div>}>
    {d.failures.length ? <><ul>{d.failures.map((x) => <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line py-3"><PlatformIcon platform={x.platform} className="size-5 shrink-0 text-royal-600" /><div className="min-w-0 flex-1 basis-60"><p className="font-medium">{x.accountName}</p><p className="text-sm leading-6 text-ink-soft">{pick(errorClassL[x.errorClass ?? "internal"] ?? errorClassL.internal!)}</p></div><time className="num text-sm text-ink-soft">{time(x.at)}</time><Button small onClick={() => openCustomer(x.tenantId, "/dashboard/comments?processingStatus=failed")}>{t("فتح", "Open")}</Button></li>)}</ul>{d.failed > d.failures.length && <p className="mt-3 text-sm text-ink-soft">{t(`يظهر ${n(d.failures.length)} من ${n(d.failed)}.`, `Showing ${n(d.failures.length)} of ${n(d.failed)}.`)}</p>}</> : <p className="text-ink-soft">{t("لم يفشل أي رد.", "No reply has failed.")}</p>}
  </Section>;
}

export function Log() {
  const { t, pick, time } = useI18n(), q = useApi<{ logs: Json<Awaited<ReturnType<typeof platformLog>>> }>("/api/admin/logs");
  return <Section title={t("ما فعله الناس في المنصة", "What people did on the platform")} note={t("آخر 100 عملية عند كل العملاء.", "The last 100 actions across all customers.")} aside={<Link href="/dashboard/security" className={btn("quiet", true)}>{t("أمان النشاط", "Customer security")}</Link>}><Load q={q}>{(d) => d.logs.length ? <ol>{d.logs.map((l) => <li key={l.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 border-b border-line py-2.5"><span className="min-w-0 flex-1 basis-48">{actionL[l.action] ? pick(actionL[l.action]!) : l.action}{l.tenantName && <span className="text-sm text-ink-soft"> {t("في", "in")} {l.tenantName}</span>}</span><span className="text-sm text-ink-soft"><bdi>{l.by === "meta" ? t("ميتا", "Meta") : l.by === "platform" ? t("إدارة المنصة", "Platform") : l.by}</bdi></span><time className="num text-sm text-ink-soft">{time(l.at)}</time></li>)}</ol> : <p className="text-ink-soft">{t("لا توجد عمليات بعد.", "Nothing yet.")}</p>}</Load></Section>;
}
