"use client";
import { useState } from "react";
import { roleAtLeast, useSession } from "@/components/session";
import { Button, Confirm, Field, Load, Notice, PageHead, Section, Tag, useAction } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";
import { roleHelp, roleL } from "@/lib/i18n/labels";
import { api, useApi } from "@/lib/ui/api";
import type { Role } from "@/types";

type M = { id: string; email: string; role: Role; status: string; me: boolean };
const ALL = ["viewer", "moderator", "tenant_admin", "tenant_owner"] as const;
export default function TeamPage() {
  const { t, pick, n } = useI18n(), { base, tenant } = useSession(), q = useApi<{ members: M[]; max: number }>(`${base}/members`), a = useAction(), c = useAction();
  const [email, setEmail] = useState(""), [role, setRole] = useState<(typeof ALL)[number]>("moderator"), [drop, setDrop] = useState<M | null>(null), roles = ALL.filter((r) => roleAtLeast(tenant.role, r));
  return <><PageHead title={t("الفريق", "Team")} note={t("كل شخص يدخل بحسابه الخاص، ويرى ما تسمح به صلاحيته فقط.", "Everyone signs in with their own account and sees only what their role allows.")} />
    <Load q={q}>{(d) => <>
      <Section title={t("الأعضاء", "Members")} note={t(`${n(d.members.length)} من ${n(d.max)} حسب باقتك`, `${n(d.members.length)} of ${n(d.max)} in your plan`)}><ul>{d.members.map((m) => <li key={m.id} className="flex flex-wrap items-center gap-3 border-b border-line py-3"><span className="min-w-0 flex-1 basis-56 truncate" dir="ltr">{m.email}</span>{m.me && <Tag tone="blue">{t("أنت", "You")}</Tag>}{m.status === "invited" && <Tag tone="wait">{t("لم يدخل بعد", "Not signed in yet")}</Tag>}
        {roleAtLeast(tenant.role, m.role) && !m.me ? <><select aria-label={t(`صلاحية ${m.email}`, `Role of ${m.email}`)} className="control !w-44" disabled={c.busy} value={m.role} onChange={(e) => c.run(() => api(`${base}/members/${m.id}`, { method: "PATCH", body: { role: e.target.value } }), t("تغيرت الصلاحية.", "Role changed.")).then(() => q.reload(true))}>{roles.map((r) => <option key={r} value={r}>{pick(roleL[r])}</option>)}</select><Button small onClick={() => setDrop(m)}>{t("إزالة", "Remove")}</Button></> : <Tag>{pick(roleL[m.role])}</Tag>}</li>)}</ul></Section>
      <Section title={t("دعوة شخص", "Invite someone")}>
        {d.members.length >= d.max && <Notice tone="wait">{t("وصلت إلى عدد أعضاء باقتك.", "Your plan's member limit is reached.")}</Notice>}
        <form className="grid items-start gap-4 sm:grid-cols-[1fr_12rem_auto]" onSubmit={(e) => { e.preventDefault(); void a.run(() => api(`${base}/members`, { method: "POST", body: { email, role } }), t("أُضيفت الدعوة.", "Invitation added.")).then((ok) => { if (ok) { setEmail(""); void q.reload(true); } }); }}>
          <Field label={t("بريده الإلكتروني", "Their email")} hint={t("لا نرسل رسالة. أخبره أن يفتح هذا الموقع ويدخل بالبريد نفسه.", "No message is sent. Ask them to open this site and sign in with this email.")}>{(p) => <input {...p} type="email" required dir="ltr" className="control" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
          <Field label={t("الصلاحية", "Role")}>{(p) => <select {...p} className="control" value={role} onChange={(e) => setRole(e.target.value as typeof role)}>{roles.map((r) => <option key={r} value={r}>{pick(roleL[r])}</option>)}</select>}</Field>
          <Button type="submit" kind="primary" className="sm:mt-[1.85rem]" busy={a.busy} disabled={d.members.length >= d.max}>{t("إضافة الدعوة", "Add invitation")}</Button></form>
        <dl className="mt-6 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">{ALL.map((r) => <div key={r}><dt className="font-medium">{pick(roleL[r])}</dt><dd className="text-ink-soft">{pick(roleHelp[r])}</dd></div>)}</dl></Section></>}</Load>
    {drop && <Confirm danger title={t(`إزالة ${drop.email}؟`, `Remove ${drop.email}?`)} yes={t("إزالة من الفريق", "Remove from team")} onClose={() => setDrop(null)} onYes={async () => { await api(`${base}/members/${drop.id}`, { method: "DELETE" }); void q.reload(true); }}>{t("يفقد الدخول إلى هذا النشاط فوراً.", "They lose access to this business at once.")}</Confirm>}</>;
}
