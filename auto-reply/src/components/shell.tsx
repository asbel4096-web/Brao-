"use client";
import clsx from "clsx";
import { Bot, Building2, ChartColumn, CreditCard, Gauge, Inbox, LayoutDashboard, ListChecks, LogOut, Menu, MessageSquareReply, Octagon, Play, Settings, ShieldCheck, Link2, Users, Hourglass, Newspaper } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { api, useApi } from "@/lib/ui/api";
import { useI18n } from "@/lib/i18n/client";
import { roleL } from "@/lib/i18n/labels";
import { Button, Confirm, Dialog, Empty, Load, PlatformIcon, ToastProvider } from "./ui";
import { type Me, roleAtLeast, SessionCtx, useSession } from "./session";
import type { Role } from "@/types";

type Item = { href: string; ar: string; en: string; icon: React.ReactNode; min?: Role };
const ic = "size-5 shrink-0";
export const NAV: { ar: string; en: string; items: Item[] }[] = [
  { ar: "العمل اليومي", en: "Daily work", items: [
    { href: "/dashboard", ar: "نظرة عامة", en: "Overview", icon: <LayoutDashboard className={ic} /> },
    { href: "/dashboard/pending", ar: "بانتظار موافقتك", en: "Pending approvals", icon: <Hourglass className={ic} /> },
    { href: "/dashboard/comments", ar: "كل التعليقات", en: "Comments inbox", icon: <Inbox className={ic} /> },
    { href: "/dashboard/published", ar: "الردود المنشورة", en: "Published replies", icon: <MessageSquareReply className={ic} /> },
  ] },
  { ar: "الحسابات", en: "Accounts", items: [
    { href: "/dashboard/accounts", ar: "الحسابات المتصلة", en: "Connected accounts", icon: <Link2 className={ic} /> },
    { href: "/dashboard/facebook", ar: "صفحات فيسبوك", en: "Facebook Pages", icon: <PlatformIcon platform="facebook" className={ic} /> },
    { href: "/dashboard/instagram", ar: "حسابات انستغرام", en: "Instagram accounts", icon: <PlatformIcon platform="instagram" className={ic} /> },
  ] },
  { ar: "الردود", en: "Replies", items: [
    { href: "/dashboard/posts", ar: "إدارة المنشورات والردود", en: "Posts and replies", icon: <Newspaper className={ic} /> },
    { href: "/dashboard/rules", ar: "القواعد", en: "Rules", icon: <ListChecks className={ic} /> },
    { href: "/dashboard/ai", ar: "الذكاء الاصطناعي", en: "AI settings", icon: <Bot className={ic} /> },
    { href: "/dashboard/analytics", ar: "التحليلات", en: "Analytics", icon: <ChartColumn className={ic} /> },
  ] },
  { ar: "الإدارة", en: "Management", items: [
    { href: "/dashboard/team", ar: "الفريق", en: "Team", icon: <Users className={ic} />, min: "tenant_admin" },
    { href: "/dashboard/plans", ar: "الباقات", en: "Plans", icon: <CreditCard className={ic} /> },
    { href: "/dashboard/usage", ar: "الاستهلاك والتكلفة", en: "Usage and billing", icon: <Gauge className={ic} />, min: "tenant_admin" },
    { href: "/dashboard/security", ar: "الأمان", en: "Security", icon: <ShieldCheck className={ic} />, min: "tenant_admin" },
    { href: "/dashboard/settings", ar: "إعدادات النشاط", en: "Application settings", icon: <Settings className={ic} /> },
  ] },
];

export const Mark = ({ className = "size-9" }: { className?: string }) => <svg viewBox="0 0 32 32" className={className} aria-hidden><rect width="32" height="32" rx="7" fill="#fff" /><path d="M7 7h17v8H7z" fill="#2048c5" /><path d="M11 18v3a2 2 0 0 0 2 2h3" fill="none" stroke="#5c80ee" strokeWidth="2.4" /><path d="M18 20h8v6h-8z" fill="#000" /></svg>;

function Nav({ onGo }: { onGo?: () => void }) {
  const { t } = useI18n(), path = usePathname(), { can, pending, me } = useSession();
  const link = (i: Item) => {
    const on = path === i.href;
    return <li key={i.href}><Link href={i.href} onClick={onGo} aria-current={on ? "page" : undefined} className={clsx("flex h-10 items-center gap-3 rounded-lg px-3 text-[15px]", on ? "bg-white font-semibold text-royal-700" : "text-white hover:bg-white/10")}>{i.icon}<span className="flex-1">{t(i.ar, i.en)}</span>{i.href === "/dashboard/pending" && pending > 0 && <span className="num rounded-md bg-wait-bg px-1.5 text-sm font-semibold leading-6 text-wait-ink">{pending > 99 ? "99+" : pending}</span>}</Link></li>;
  };
  return (
    <nav aria-label={t("الأقسام", "Sections")} className="space-y-5">
      {me.user.superAdmin && <ul>{link({ href: "/dashboard/platform", ar: "لوحة الأدمن", en: "Admin panel", icon: <Building2 className={ic} /> })}</ul>}
      {NAV.map((g) => { const items = g.items.filter((i) => !i.min || can(i.min)); return items.length ? <div key={g.en}><p className="mb-1 px-3 text-sm text-royal-200">{t(g.ar, g.en)}</p><ul className="space-y-0.5">{items.map(link)}</ul></div> : null; })}
    </nav>
  );
}

function StopButton({ stopped, reload }: { stopped: boolean; reload: () => void }) {
  const { t } = useI18n(), { base, can } = useSession(), [ask, setAsk] = useState(false);
  if (!can(stopped ? "tenant_admin" : "moderator")) return null;
  return <>
    <button type="button" onClick={() => setAsk(true)} className={clsx("inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm font-medium", stopped ? "bg-royal-600 text-white hover:bg-royal-700" : "border border-bad-mark text-bad-ink hover:bg-bad-bg")}>{stopped ? <Play className="size-4" aria-hidden /> : <Octagon className="size-4" aria-hidden />}{stopped ? t("استئناف النشر", "Resume publishing") : t("إيقاف النشر", "Stop publishing")}</button>
    {ask && <Confirm title={stopped ? t("استئناف النشر؟", "Resume publishing?") : t("إيقاف كل الردود الآن؟", "Stop all replies now?")} danger={!stopped} yes={stopped ? t("استئناف النشر", "Resume publishing") : t("إيقاف النشر", "Stop publishing")} onClose={() => setAsk(false)} onYes={async () => { await api(`${base}/settings`, { method: "PATCH", body: { emergencyStop: !stopped } }); reload(); }}>
      {stopped ? t("سيعود كل حساب إلى وضعه السابق. الردود التي توقفت تبقى في قائمة المراجعة.", "Every account returns to its own mode. Held replies stay in the review list.") : t("لن يُنشر أي رد من أي حساب. التعليقات تستمر في الوصول وتنتظر المراجعة.", "No reply will be published from any account. Comments keep arriving and wait for review.")}
    </Confirm>}
  </>;
}

export interface Overview {
  month: Record<string, number | undefined> & { platform?: Record<string, number>; account?: Record<string, number> };
  days: ({ key: string } & Record<string, number | undefined>)[]; pending: number; failed: number; emergencyStop: boolean; platformStopped: boolean; publishing: boolean;
  accounts: { id: string; name: string; platform: "facebook" | "instagram"; status: string; mode: string; automationEnabled: boolean }[];
  plan: { name: { ar: string; en: string }; maxCommentsPerMonth: number; usable: boolean };
}

export function Shell({ children }: { children: React.ReactNode }) {
  return <ToastProvider><Gate>{children}</Gate></ToastProvider>;
}
function Gate({ children }: { children: React.ReactNode }) {
  const q = useApi<Me>("/api/me"), { t } = useI18n(), out = useSignOut(), path = usePathname();
  const [chosen, setChosen] = useState<string | null>(null);
  useEffect(() => { setChosen(localStorage.getItem("tenant")); }, []);
  if (!q.data) return <main className="mx-auto max-w-3xl p-6 pt-16"><Load q={q}>{() => null}</Load></main>;
  const me = q.data, tenant = me.tenants.find((x) => x.id === chosen) ?? me.tenants[0];
  if (!tenant && !(me.user.superAdmin && path === "/dashboard/platform")) return (
    <main className="mx-auto max-w-xl p-6 pt-16">
      <Empty title={me.user.emailVerified ? t("حسابك غير مضاف إلى أي نشاط", "Your account is not part of any business") : t("أكد بريدك الإلكتروني أولاً", "Confirm your email first")} action={<div className="flex flex-wrap gap-2">{me.user.superAdmin && <Link className="inline-flex h-11 items-center rounded-lg bg-royal-600 px-5 font-medium text-white" href="/dashboard/platform">{t("إضافة أول عميل", "Add the first customer")}</Link>}<Button onClick={out}>{t("تسجيل الخروج", "Sign out")}</Button></div>}>
        {me.user.emailVerified ? t(`اطلب من صاحب النشاط أن يدعو ${me.user.email ?? "بريدك"}، ثم سجل الدخول من جديد.`, `Ask the owner to invite ${me.user.email ?? "your email"}, then sign in again.`) : t("افتح رسالة التأكيد في بريدك، ثم سجل الدخول من جديد.", "Open the confirmation message in your inbox, then sign in again.")}
      </Empty>
    </main>
  );
  const current = tenant ?? { id: "", name: t("المنصة", "Platform"), role: "super_admin" as const };
  return <Frame key={current.id} me={me} tenant={current} choose={(id) => { localStorage.setItem("tenant", id); setChosen(id); }}>{children}</Frame>;
}

export function useSignOut() {
  const router = useRouter();
  return async () => { await api("/api/auth/session", { method: "DELETE" }).catch(() => {}); const { auth } = await import("@/lib/firebase/client"); await auth.signOut().catch(() => {}); router.replace("/login"); };
}


function Frame({ me, tenant, choose, children }: { me: Me; tenant: Me["tenants"][number]; choose: (id: string) => void; children: React.ReactNode }) {
  const { t, pick, lang, setLang } = useI18n(), path = usePathname(), out = useSignOut(), [menu, setMenu] = useState(false);
  const base = `/api/t/${tenant.id}`;
  const o = useApi<Overview>(tenant.id ? `${base}/overview` : null, 60000);
  const reload = o.reload;
  useEffect(() => { void reload(true); }, [path, reload]);
  const session = useMemo(() => ({ me, tenant, base, can: (min: Role) => roleAtLeast(tenant.role, min), pending: o.data?.pending ?? 0, overview: o.data, refresh: () => void reload(true) }), [me, tenant, base, o.data, reload]);

  const picker = <div className="mb-6">
    <div className="flex items-center gap-3 px-1"><Mark /><div className="min-w-0"><p className="font-semibold leading-snug text-white">{t("براتشو للرد التلقائي", "Bratsho Auto Reply")}</p><p className="truncate text-sm text-royal-200">{tenant.name}</p></div></div>
    {me.tenants.length > 1 && <select aria-label={t("اختر النشاط", "Choose the business")} value={tenant.id} onChange={(e) => choose(e.target.value)} className="mt-4 h-10 w-full rounded-lg border border-white/40 bg-royal-700 px-3 text-white">{me.tenants.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}
  </div>;
  const foot = <div className="mt-6 border-t border-white/20 pt-4 text-white"><p className="truncate px-3 text-sm" dir="ltr">{me.user.email}</p><p className="px-3 text-sm text-royal-200">{pick(roleL[tenant.role])}</p><div className="mt-2 flex gap-1"><button type="button" onClick={() => setLang(lang === "ar" ? "en" : "ar")} lang={lang === "ar" ? "en" : "ar"} className="h-10 flex-1 rounded-lg px-3 text-start text-sm hover:bg-white/10">{lang === "ar" ? "English" : "العربية"}</button><button type="button" onClick={out} className="flex h-10 items-center gap-2 rounded-lg px-3 text-sm hover:bg-white/10"><LogOut className="size-4" aria-hidden />{t("خروج", "Sign out")}</button></div></div>;
  const tab = (href: string, label: string, icon: React.ReactNode, badge = 0) => <Link href={href} aria-current={path === href ? "page" : undefined} className={clsx("relative flex flex-1 flex-col items-center gap-0.5 py-2 text-xs", path === href ? "font-semibold text-royal-700" : "text-ink-soft")}>{icon}{label}{badge > 0 && <span className="num absolute start-1/2 top-1 ms-2 rounded bg-wait-mark px-1 text-[11px] font-semibold leading-4 text-black">{badge > 99 ? "99+" : badge}</span>}</Link>;

  return (
    <SessionCtx.Provider value={session}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded focus:bg-white focus:p-2">{t("انتقل إلى المحتوى", "Skip to content")}</a>
      <div className="lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
        <aside className="on-blue sticky top-0 hidden h-dvh overflow-y-auto bg-royal-600 p-4 [scrollbar-color:rgb(255_255_255/0.3)_transparent] [scrollbar-width:thin] lg:block">{picker}<Nav />{foot}</aside>
        <div className="min-w-0 pb-24 lg:pb-10">
          <div className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-white px-4 lg:px-8">
            <span className="min-w-0 flex-1 truncate font-semibold lg:hidden">{tenant.name}</span>
            <PublishState o={o.data} />
            {o.data && <StopButton stopped={o.data.emergencyStop} reload={() => void o.reload(true)} />}
          </div>
          <main id="main" className="mx-auto max-w-5xl px-4 pt-7 lg:px-8">{children}</main>
        </div>
      </div>
      <nav aria-label={t("تنقل سريع", "Quick navigation")} className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {tab("/dashboard", t("الرئيسية", "Overview"), <LayoutDashboard className="size-5" aria-hidden />)}
        {tab("/dashboard/pending", t("المراجعة", "Approvals"), <Hourglass className="size-5" aria-hidden />, session.pending)}
        {tab("/dashboard/comments", t("التعليقات", "Comments"), <Inbox className="size-5" aria-hidden />)}
        <button type="button" onClick={() => setMenu(true)} className="flex flex-1 flex-col items-center gap-0.5 py-2 text-xs text-ink-soft"><Menu className="size-5" aria-hidden />{t("القائمة", "Menu")}</button>
      </nav>
      {menu && <Dialog side title={t("القائمة", "Menu")} onClose={() => setMenu(false)}><div className="on-blue -m-5 min-h-full bg-royal-600 p-4">{picker}<Nav onGo={() => setMenu(false)} />{foot}</div></Dialog>}
    </SessionCtx.Provider>
  );
}

/** How near the month's comment limit is. At the limit, new comments get no reply at all. */
export const limitState = (o: Overview): "full" | "near" | null => { const used = (o.month.comments ?? 0) / o.plan.maxCommentsPerMonth; return used >= 1 ? "full" : used >= 0.8 ? "near" : null; };

/** Says, at every moment, whether replies really go out. */
function PublishState({ o }: { o: Overview | null }) {
  const { t } = useI18n();
  if (!o) return <span className="flex-1" />;
  const s = o.platformStopped ? ["bad", t("النشر موقوف من إدارة المنصة", "Stopped by the platform")] : o.emergencyStop ? ["bad", t("النشر موقوف", "Publishing stopped")]
    : !o.publishing ? ["wait", t("وضع التجربة: لا يُنشر شيء", "Test mode: nothing is published")] : !o.plan.usable ? ["wait", t("الاشتراك غير ساري", "Subscription not active")] : limitState(o) === "full" ? ["bad", t("توقف الرد: انتهى حد الشهر", "Replies stopped: monthly limit reached")] : ["ok", t("النشر يعمل", "Publishing is on")];
  return <p className="flex min-w-0 items-center gap-2 text-sm font-medium lg:flex-1"><span className={clsx("size-2.5 shrink-0 rounded-full", { bad: "bg-bad-mark", wait: "bg-wait-mark", ok: "bg-[#1f8a4c]" }[s[0] as "ok"])} aria-hidden /><span className="truncate max-sm:sr-only">{s[1]}</span></p>;
}
