"use client";
import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/components/session";
import { useSignOut } from "@/components/shell";
import { btn, Button, Field, Load, PageHead, Section, useAction } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";
import { actionL } from "@/lib/i18n/labels";
import { api, useApi } from "@/lib/ui/api";

export default function SecurityPage() {
  const { t, pick, time } = useI18n(), { base, tenant, can } = useSession(), out = useSignOut(), a = useAction(), all = useAction(), [name, setName] = useState("");
  const q = useApi<{ logs: { id: string; action: string; at: string; by: string }[] }>(`${base}/logs`);
  return <><PageHead title={t("الأمان", "Security")} />
    <Section title={t("دخولك", "Your sign-in")} note={t("إذا فقدت جهازاً أو شككت في أحد، اخرج من كل الأجهزة ثم غيّر كلمة سرك. هذا هو حساب براتشو كار نفسه، فستخرج أيضاً من موقعه وتطبيقه.", "If you lost a device or suspect someone, sign out everywhere and then change your password. This is your Bratsho Car account, so its website and app are signed out too.")}><div className="flex flex-wrap gap-2"><Button busy={all.busy} onClick={() => all.run(() => api("/api/auth/session?everywhere=1", { method: "DELETE" })).then((ok) => { if (ok) void out(); })}>{t("الخروج من كل الأجهزة", "Sign out everywhere")}</Button><Link href="/dashboard/team" className={btn("plain")}>{t("من يملك الدخول؟", "Who has access?")}</Link></div></Section>
    <Section title={t("مفاتيح فيسبوك وانستغرام", "Facebook and Instagram keys")} note={t("نحفظها مشفرة ولا تظهر لأحد، ولا حتى في هذه اللوحة. عند فصل حساب يُحذف مفتاحه مباشرة.", "They are stored encrypted and shown to nobody, not even in this dashboard. Disconnecting an account deletes its key.")}><Link href="/dashboard/accounts" className={btn("plain")}>{t("إدارة الحسابات", "Manage accounts")}</Link></Section>
    <Section title={t("سجل العمليات", "Activity log")} note={t("آخر 100 عملية مهمة.", "The last 100 important actions.")}><Load q={q}>{(d) => d.logs.length ? <ol className="max-h-[28rem] overflow-y-auto">{d.logs.map((l) => <li key={l.id} className="flex flex-wrap justify-between gap-x-4 border-b border-line py-2 text-sm"><span>{actionL[l.action] ? pick(actionL[l.action]!) : l.action}</span><span className="text-ink-soft"><bdi>{l.by === "meta" ? t("ميتا", "Meta") : l.by === "platform" ? t("إدارة المنصة", "Platform") : l.by}</bdi> <time className="num ms-3">{time(l.at)}</time></span></li>)}</ol> : <p className="text-ink-soft">{t("لا توجد عمليات بعد.", "Nothing yet.")}</p>}</Load></Section>
    {can("tenant_owner") && <Section title={t("حذف كل البيانات", "Delete all data")} note={t("يفصل كل الحسابات ويحذف التعليقات والردود المحفوظة والقواعد ومفاتيح الوصول. لا يمكن التراجع. الردود المنشورة تبقى على فيسبوك وانستغرام.", "Disconnects every account and deletes the stored comments, replies, rules and access keys. This cannot be undone. Published replies stay on Facebook and Instagram.")}>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void a.run(() => api(`${base}/data`, { method: "DELETE", body: { confirm: name } }), t("حُذفت البيانات.", "The data is deleted.")).then((ok) => { if (ok) location.assign("/dashboard"); }); }}><Field className="w-full max-w-sm" label={t(`اكتب «${tenant.name}» للتأكيد`, `Type “${tenant.name}” to confirm`)}>{(p) => <input {...p} dir="auto" autoComplete="off" className="control" value={name} onChange={(e) => setName(e.target.value)} />}</Field><Button type="submit" kind="danger" busy={a.busy} disabled={name.trim() !== tenant.name}>{t("حذف كل البيانات", "Delete all data")}</Button></form></Section>}</>;
}
