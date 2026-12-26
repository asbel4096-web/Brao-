"use client";
import { useState } from "react";
import type { Decision } from "@/lib/automation/decide";
import { useI18n } from "@/lib/i18n/client";
import { intentL, platformL, reasonL, sourceL } from "@/lib/i18n/labels";
import { api, useApi } from "@/lib/ui/api";
import { PrivateNote, useShown } from "./comments";
import { useSession } from "./session";
import { Button, Field, Section, Tag, useAction } from "./ui";

type Tried = Decision & { asked: string };
function Outcome({ d }: { d: Tried }) {
  const { t, pick } = useI18n(), shown = useShown();
  return <div className="mt-6 rounded-xl bg-[#f5f7fc] p-5" aria-live="polite">
      <p dir="auto" className="text-lg">{d.asked}</p>
      <div className="thread-reply mt-3">{d.reply ? <p dir="auto" className="w-fit max-w-full whitespace-pre-wrap break-words rounded-xl bg-royal-600 px-4 py-2.5 text-white">{shown(d.reply)}</p> : <p className="pt-1 text-ink-soft">{t("بلا رد", "No reply")}</p>}</div>
      {d.privateReply && <PrivateNote text={shown(d.privateReply)!} status={null} />}
      <div className="mt-4 flex flex-wrap items-center gap-2"><Tag tone={d.action === "publish" ? "ok" : d.action === "review" ? "wait" : "plain"}>{d.action === "publish" ? t("يُنشر مباشرة", "Would be published") : d.action === "review" ? t("ينتظر المراجعة", "Would wait for review") : t("لا نرد عليه", "Would be left alone")}</Tag><Tag>{pick(intentL[d.intent])}</Tag><Tag>{pick(sourceL[d.source])}</Tag></div>
      {d.reasons.length > 0 && <p className="mt-2 text-sm text-ink-soft">{t("السبب: ", "Reason: ")}{d.reasons.map((x) => pick(reasonL(x))).join(t("، ", ", "))}</p>}
  </div>;
}

/** Tries a comment on one post, with its saved settings. */
export function PostTester({ post, disabled }: { post: string; disabled: boolean }) {
  const { t } = useI18n(), { base } = useSession(), a = useAction(), [text, setText] = useState(""), [d, setD] = useState<Tried | null>(null);
  return <section className="border-t border-line pt-6"><h3>{t("جرّب تعليقاً على هذا المنشور", "Try a comment on this post")}</h3><p className="mb-3 text-sm leading-6 text-ink-soft">{disabled ? t("احفظ التغييرات أولاً لتجربها.", "Save your changes first to try them.") : t("يستخدم الإعدادات المحفوظة. لا يُنشر شيء.", "Uses the saved settings. Nothing is published.")}</p>
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void a.run(async () => { const r = await api<{ decision: Decision }>(`${base}/preview`, { method: "POST", body: { text, post } }); setD({ ...r.decision, asked: text }); }); }}><input dir="auto" required maxLength={1000} aria-label={t("التعليق", "Comment")} className="control min-w-0" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("شن سعرها؟", "How much is it?")} /><Button type="submit" disabled={disabled} busy={a.busy}>{t("جرّب", "Try it")}</Button></form>
    {d && <Outcome d={d} />}</section>;
}

/** Try a comment against the live rules. Nothing is stored or published. */
export function Tester({ ai, listings }: { ai: boolean; listings: boolean }) {
  const { t, pick } = useI18n(), { base, can, overview } = useSession(), a = useAction();
  const [text, setText] = useState(""), [accountId, setAccount] = useState(""), [listing, setListing] = useState(""), [useAi, setUseAi] = useState(false), [d, setD] = useState<Tried | null>(null);
  if (!can("moderator")) return null;
  return <Section title={t("جرّب تعليقاً", "Try a comment")} note={t("اكتب تعليقاً كما يكتبه الزبون لترى ماذا سنفعل. لا يُحفظ شيء ولا يُنشر.", "Write a comment the way a customer would, and see what happens. Nothing is saved or published.")}>
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void a.run(async () => { const r = await api<{ decision: Decision }>(`${base}/preview`, { method: "POST", body: { text, useAi, ...(accountId && { accountId }), ...(listing.trim() && { listing }) } }); setD({ ...r.decision, asked: text }); }); }}>
      <Field className="sm:col-span-2" label={t("التعليق", "Comment")}>{(p) => <input {...p} dir="auto" required maxLength={1000} className="control" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("شن سعرها؟", "How much is it?")} />}</Field>
      <Field label={t("كأنه على حساب", "As if on account")}>{(p) => <select {...p} className="control" value={accountId} onChange={(e) => setAccount(e.target.value)}><option value="">{t("إعدادات عامة، وضع مختلط", "General settings, hybrid mode")}</option>{overview?.accounts.map((x) => <option key={x.id} value={x.id}>{`${x.name} (${pick(platformL[x.platform])})`}</option>)}</select>}</Field>
      {listings && <Field label={t("رابط إعلان السيارة (اختياري)", "Car listing link (optional)")}>{(p) => <input {...p} dir="ltr" className="control" value={listing} onChange={(e) => setListing(e.target.value)} />}</Field>}
      {ai && <label className="flex items-center gap-2 sm:col-span-2"><input type="checkbox" className="size-4" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} />{t("اسأل الذكاء الاصطناعي إذا لزم (تُحسب التكلفة)", "Ask AI if needed (this costs money)")}</label>}
      <div><Button type="submit" kind="primary" busy={a.busy}>{t("جرّب", "Try it")}</Button></div>
    </form>
    {d && <Outcome d={d} />}
  </Section>;
}
export interface SettingsData { settings: import("@/types").TenantSettings; prompt: import("@/types").PromptSettings; planAi: boolean; planAiLimitUsd: number; provider: { name: string; model: string } | null }
export const useSettings = () => { const { base } = useSession(); return useApi<SettingsData>(`${base}/settings`); };
