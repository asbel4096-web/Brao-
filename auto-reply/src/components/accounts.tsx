"use client";
import clsx from "clsx";
import { useEffect, useState } from "react";
import { INTENTS, POLICIES, type CategoryPolicy, type Intent, type Mode, type Platform, type Policy } from "@/types";
import { useI18n } from "@/lib/i18n/client";
import { accountStatusL, intentL, modeHelp, modeL, platformL, policyL } from "@/lib/i18n/labels";
import { api, useApi } from "@/lib/ui/api";
import type { AccountRow } from "./comments";
import { ConnectLink } from "./comments";
import { useSession } from "./session";
import { Button, btn, Confirm, Empty, Field, Load, Notice, PageHead, PlatformIcon, Section, Switch, Tag, useAction } from "./ui";

type Data = { accounts: AccountRow[]; providers: { facebook: boolean; instagram: boolean } };

const CONNECT: Record<string, ["ok" | "wait" | "bad", string, string]> = {
  found: ["ok", "تم الربط. فعّل الحسابات التي تريد الرد منها.", "Connected. Switch on the accounts you want to reply from."],
  taken: ["bad", "هذا الحساب مستخدم في نشاط آخر على المنصة.", "This account is already used by another business here."],
  none_found: ["wait", "لم نجد صفحة أو حساباً مهنياً تملك صلاحية إدارة تعليقاته. تأكد من صلاحيتك على الصفحة، ومن اختيارها في نافذة ميتا.", "No Page or professional account was found whose comments you can manage. Check your Page role, and that you selected it in Meta's window."],
  cancelled: ["wait", "أُلغي الربط ولم يتغير شيء.", "Connecting was cancelled. Nothing changed."],
  expired: ["bad", "انتهت مهلة الربط. ابدأ من جديد.", "The connection request expired. Start again."],
  forbidden: ["bad", "ربط الحسابات يحتاج صلاحية مدير.", "Connecting accounts needs an administrator."],
  not_configured: ["bad", "تطبيق ميتا لم يُضبط على الخادم بعد.", "The Meta app is not set up on the server yet."],
  signed_out: ["bad", "انتهت الجلسة أثناء الربط. ابدأ من جديد.", "Your session ended while connecting. Start again."],
  failed: ["bad", "لم تكتمل عملية الربط عند ميتا. حاول بعد قليل.", "Meta did not complete the connection. Try again shortly."],
};

export function ConnectedAccounts() {
  const { t, pick } = useI18n(), { base, tenant, can, refresh } = useSession(), q = useApi<Data>(`${base}/accounts`), a = useAction();
  const [drop, setDrop] = useState<AccountRow | null>(null), [wipe, setWipe] = useState(false), [result, setResult] = useState<string | null>(null), [busyId, setBusyId] = useState("");
  useEffect(() => { const c = new URLSearchParams(location.search).get("connect"); if (c) { setResult(c); history.replaceState(null, "", location.pathname); } }, []);
  const admin = can("tenant_admin"), r = result ? CONNECT[result] : null, done = () => { void q.reload(true); refresh(); };
  const activate = async (x: AccountRow) => { setBusyId(x.id); if (await a.run(async () => { const d = await api<{ subscribed: boolean }>(`${base}/accounts/${x.id}`, { method: "PATCH", body: { activate: true } }); if (!d.subscribed) setResult("failed"); }, t("الحساب يعمل الآن على وضعه المختار.", "The account is on."))) done(); setBusyId(""); };
  const go = (p: string, title: string, note: string, on: boolean, icons: Platform[]) => <li className="flex flex-wrap items-center gap-4 border-t border-line py-4 first:border-t-0"><span className="flex gap-1.5 text-royal-600">{icons.map((i) => <PlatformIcon key={i} platform={i} className="size-6" />)}</span><div className="min-w-0 flex-1 basis-60"><p className="font-medium">{title}</p><p className="text-sm leading-6 text-ink-soft">{note}</p></div>{on ? <a className={btn("primary")} href={`/api/meta/oauth/start?tenant=${tenant.id}&provider=${p}`}>{t("ربط", "Connect")}</a> : <Tag>{t("بانتظار ضبط الخادم", "Not set up on the server")}</Tag>}</li>;
  return <>
    <PageHead title={t("الحسابات المتصلة", "Connected accounts")} note={t("اربط عن طريق نافذة ميتا الرسمية. لا نطلب كلمة سرك ولا نراها.", "Connect through Meta's official window. We never ask for or see your password.")} />
    {r && <Notice tone={r[0]}>{t(r[1], r[2])}</Notice>}
    <Load q={q}>{(d) => <>
      <Section title={t("حساباتك", "Your accounts")}>
        {!d.accounts.length ? <Empty title={t("لا يوجد حساب متصل", "No account is connected")}>{t("اختر طريقة الربط من الأسفل.", "Choose how to connect below.")}</Empty> : <ul>{d.accounts.map((x) => <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line py-4">
          <PlatformIcon platform={x.platform} className="size-7 text-royal-600" />
          <div className="min-w-0 flex-1 basis-48"><p className="truncate font-medium">{x.name}</p><p className="text-sm text-ink-soft">{pick(platformL[x.platform])}{x.username && <bdi dir="ltr" className="ms-2">@{x.username}</bdi>}</p></div>
          <Tag tone={x.status === "active" ? "ok" : x.status === "needs_reconnect" ? "bad" : "plain"}>{pick(accountStatusL[x.status])}</Tag>
          {admin && <div className="flex gap-2">
            {(x.status === "pending_selection" || (x.status === "active" && !x.webhookSubscribed)) && <Button small kind="primary" busy={busyId === x.id} onClick={() => activate(x)}>{x.status === "active" ? t("تفعيل استقبال التعليقات", "Turn on receiving") : t("تفعيل", "Switch on")}</Button>}
            {x.status !== "disconnected" ? <Button small onClick={() => { setWipe(false); setDrop(x); }}>{t("فصل", "Disconnect")}</Button> : null}
          </div>}
          {x.status === "active" && !x.webhookSubscribed && <p className="basis-full text-sm text-bad-ink">{t("ميتا لم تؤكد إرسال التعليقات لهذا الحساب، فلن يصل شيء حتى تضغط التفعيل.", "Meta has not confirmed sending comments for this account. Nothing arrives until you turn it on.")}</p>}
        </li>)}</ul>}
      </Section>
      {admin && <Section title={t("ربط حساب جديد أو إعادة ربط", "Connect or reconnect")} note={t("تعمل الردود مع صفحات فيسبوك وحسابات انستغرام المهنية فقط (نشاط تجاري أو صانع محتوى). الحسابات الشخصية غير مدعومة من ميتا.", "Works with Facebook Pages and Instagram professional accounts (business or creator). Meta does not support personal accounts.")}>
        <ul>{go("facebook", t("صفحة فيسبوك", "Facebook Page"), t("تحتاج صلاحية إدارة التعليقات على الصفحة.", "You need permission to moderate the Page's comments."), d.providers.facebook, ["facebook"])}
          {go("facebook_instagram", t("صفحة فيسبوك مع حساب انستغرام المرتبط بها", "Facebook Page with its linked Instagram account"), t("الأنسب إذا كان حساب انستغرام مرتبطاً بالصفحة.", "Best when the Instagram account is linked to the Page."), d.providers.facebook, ["facebook", "instagram"])}
          {go("instagram", t("حساب انستغرام وحده", "Instagram account on its own"), t("لحساب مهني غير مرتبط بصفحة فيسبوك.", "For a professional account that is not linked to a Page."), d.providers.instagram, ["instagram"])}</ul>
      </Section>}
    </>}</Load>
    {drop && <Confirm danger title={t(`فصل ${drop.name}؟`, `Disconnect ${drop.name}?`)} yes={wipe ? t("فصل وحذف التعليقات", "Disconnect and delete") : t("فصل الحساب", "Disconnect")} onClose={() => setDrop(null)} onYes={async () => { await api(`${base}/accounts/${drop.id}${wipe ? "?data=delete" : ""}`, { method: "DELETE" }); done(); }}>
      <p>{t("يتوقف الرد فوراً ونحذف مفتاح الوصول. الردود المنشورة تبقى على فيسبوك وانستغرام.", "Replies stop at once and the access key is deleted. Published replies stay on Facebook and Instagram.")}</p>
      <label className="mt-4 flex items-start gap-2 text-ink"><input type="checkbox" className="mt-1.5 size-4" checked={wipe} onChange={(e) => setWipe(e.target.checked)} />{t("احذف أيضاً تعليقات هذا الحساب وسجلها من هنا. لا يمكن التراجع عن ذلك.", "Also delete this account's comments and history from here. This cannot be undone.")}</label>
    </Confirm>}
  </>;
}

function AccountSettings({ a, comments, onSaved }: { a: AccountRow; comments: number; onSaved: () => void }) {
  const { t, pick, n } = useI18n(), { base, can } = useSession(), save = useAction(), off = !can("tenant_admin");
  const start = { automationEnabled: a.automationEnabled, mode: a.mode, minConfidence: a.minConfidence, nestedComments: a.nestedComments, categoryPolicy: a.categoryPolicy as CategoryPolicy };
  const [f, setF] = useState(start), dirty = JSON.stringify(f) !== JSON.stringify(start);
  return <Section title={a.name} note={t(`${n(comments)} تعليق هذا الشهر`, `${n(comments)} comments this month`)} aside={<Tag tone={a.status === "active" ? "ok" : "bad"}>{pick(accountStatusL[a.status])}</Tag>}>
    <div className="space-y-6">
      <Switch disabled={off} checked={f.automationEnabled} onChange={(v) => setF({ ...f, automationEnabled: v })} label={t("الرد التلقائي", "Automatic replies")} hint={t("عند إيقافه تستمر التعليقات في الوصول وينتظر كل رد موافقتك.", "When off, comments still arrive and every reply waits for you.")} />
      <fieldset disabled={off || !f.automationEnabled}><legend className="mb-2 text-sm font-medium">{t("طريقة العمل", "How it works")}</legend><div className="grid gap-2 sm:grid-cols-3">{(["manual", "hybrid", "automatic"] satisfies Mode[]).map((m) => <label key={m} className={clsx("cursor-pointer rounded-lg border-2 p-3 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-royal-600", f.mode === m ? "border-royal-600 bg-royal-50" : "border-line", (off || !f.automationEnabled) && "cursor-not-allowed opacity-60")}><input type="radio" className="sr-only" name={`mode-${a.id}`} checked={f.mode === m} onChange={() => setF({ ...f, mode: m })} /><span className="font-semibold">{pick(modeL[m])}</span><span className="mt-0.5 block text-sm leading-6 text-ink-soft">{pick(modeHelp[m])}</span></label>)}</div></fieldset>
      {f.mode === "hybrid" && <fieldset disabled={off || !f.automationEnabled}><legend className="mb-1 text-sm font-medium">{t("ماذا نفعل بكل نوع من التعليقات", "What to do with each kind of comment")}</legend><div className="grid gap-x-10 sm:grid-cols-2">{INTENTS.map((i: Intent) => <label key={i} className="flex items-center justify-between gap-3 border-b border-line py-2"><span>{pick(intentL[i])}</span><select className="control !h-9 !w-36 text-sm" value={f.categoryPolicy[i]} onChange={(e) => setF({ ...f, categoryPolicy: { ...f.categoryPolicy, [i]: e.target.value as Policy } })}>{POLICIES.map((p) => <option key={p} value={p}>{pick(policyL[p])}</option>)}</select></label>)}</div></fieldset>}
      {f.mode !== "automatic" && <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t("أقل ثقة للنشر دون مراجعة", "Lowest confidence to publish without review")} hint={t("كلما ارتفعت النسبة زادت المراجعة وقلت الأخطاء.", "Higher means more reviews and fewer mistakes.")}>{(p) => <select {...p} className="control" disabled={off} value={f.minConfidence} onChange={(e) => setF({ ...f, minConfidence: Number(e.target.value) })}>{[...new Set([0.6, 0.75, 0.85, 0.95, f.minConfidence])].sort().map((v) => <option key={v} value={v}>{Math.round(v * 100)}%</option>)}</select>}</Field>
        <Field label={t("الردود داخل محادثات الناس", "Replies inside other conversations")}>{(p) => <select {...p} className="control" disabled={off} value={f.nestedComments} onChange={(e) => setF({ ...f, nestedComments: e.target.value as "review" | "ignore" })}><option value="review">{t("مراجعة", "Review")}</option><option value="ignore">{t("تجاهل", "Ignore")}</option></select>}</Field>
      </div>}
      {!off && <div className="flex gap-2"><Button kind="primary" disabled={!dirty} busy={save.busy} onClick={() => save.run(() => api(`${base}/accounts/${a.id}`, { method: "PATCH", body: f }), t("حُفظت إعدادات الحساب.", "Account settings saved.")).then((ok) => ok && onSaved())}>{t("حفظ الإعدادات", "Save settings")}</Button>{dirty && <Button onClick={() => setF(start)}>{t("تراجع", "Undo")}</Button>}</div>}
    </div>
  </Section>;
}

export function PlatformAccounts({ platform }: { platform: Platform }) {
  const { t } = useI18n(), { base, overview, refresh } = useSession(), q = useApi<Data>(`${base}/accounts`), fb = platform === "facebook";
  return <><PageHead title={fb ? t("صفحات فيسبوك", "Facebook Pages") : t("حسابات انستغرام", "Instagram accounts")} note={t("اختر كيف يرد كل حساب، ومتى ينتظر موافقتك.", "Choose how each account replies, and when it waits for you.")} />
    <Load q={q}>{(d) => { const list = d.accounts.filter((x) => x.platform === platform && (x.status === "active" || x.status === "needs_reconnect")); return list.length ? <>{list.map((a) => <AccountSettings key={a.id + String(a.updatedAt)} a={a} comments={overview?.month.account?.[a.id] ?? 0} onSaved={() => { void q.reload(true); refresh(); }} />)}</> : <Empty title={fb ? t("لا توجد صفحة مفعلة", "No Page is switched on") : t("لا يوجد حساب انستغرام مفعل", "No Instagram account is switched on")} action={<ConnectLink />}>{t("اربط الحساب ثم فعّله، وستظهر إعداداته هنا.", "Connect the account and switch it on. Its settings then appear here.")}</Empty>; }}</Load></>;
}
