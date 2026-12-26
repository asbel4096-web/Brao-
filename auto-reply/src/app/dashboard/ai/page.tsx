"use client";
import { useState } from "react";
import { useSession } from "@/components/session";
import { type SettingsData, Tester, useSettings } from "@/components/tester";
import { Button, Field, Load, Notice, PageHead, Section, Switch, useAction } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";
import { templateL } from "@/lib/i18n/labels";
import { api, useApi } from "@/lib/ui/api";
import { TEMPLATE_KEYS } from "@/types";

export default function AiPage() {
  const { t } = useI18n(), q = useSettings();
  return <><PageHead title={t("الذكاء الاصطناعي", "AI settings")} note={t("يُستخدم فقط عندما لا تكفي قواعدك والكلمات المعروفة، حتى تبقى التكلفة منخفضة.", "Used only when your rules and the known words are not enough, which keeps the cost low.")} />
    <Load q={q}>{(d) => <Forms key={d.prompt.version + JSON.stringify([d.settings.ai, d.settings.replyAll, d.settings.privatePrice])} d={d} onSaved={() => void q.reload(true)} />}</Load></>;
}
function Forms({ d, onSaved }: { d: SettingsData; onSaved: () => void }) {
  const { t, pick } = useI18n(), { base, can } = useSession(), off = !can("tenant_admin"), a = useAction(), b = useAction(), c = useAction(), e = useAction();
  const [all, setAll] = useState(d.settings.replyAll), [priv, setPriv] = useState(d.settings.privatePrice);
  const accounts = useApi<{ accounts: { id: string; name: string; status: string; canMessage?: boolean }[] }>(`${base}/accounts`).data?.accounts.filter((x) => x.status === "active" && !x.canMessage) ?? [];
  const [ai, setAi] = useState(d.settings.ai), [tone, setTone] = useState(d.prompt.tone), [ins, setIns] = useState(d.prompt.instructions), [tpl, setTpl] = useState(d.prompt.templates);
  const put = (x: typeof a, body: object, done: string) => x.run(() => api(`${base}/settings`, { method: "PATCH", body }), done).then((ok) => ok && onSaved());
  const ready = d.planAi && !!d.provider;
  return <>
    {!d.planAi ? <Notice tone="wait">{t("باقتك الحالية تعمل بالقواعد فقط، دون ذكاء اصطناعي.", "Your current plan works with rules only, without AI.")}</Notice> : !d.provider && <Notice tone="wait">{t("لا يوجد مزود ذكاء اصطناعي مضبوط على الخادم. تعمل القواعد والكلمات المعروفة كالمعتاد، وما لا تعرفه ينتظر المراجعة.", "No AI provider is set up on the server. Rules and known words work as usual, and everything else waits for review.")}</Notice>}
    <Section title={t("التشغيل وحدود الإنفاق", "Use and spending limits")} note={d.provider ? t(`النموذج المستخدم: ${d.provider.model}`, `Model in use: ${d.provider.model}`) : undefined}>
      <div className="space-y-5"><Switch disabled={off || !ready} checked={ai.enabled && ready} onChange={(v) => setAi({ ...ai, enabled: v })} label={t("استخدام الذكاء الاصطناعي", "Use AI")} hint={t("لا يستطيع ذكر سعر أو رقم أو رابط غير مؤكد: كل رد يُفحص قبل النشر.", "It cannot state an unverified price, number or link: every reply is checked before publishing.")} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t("حد اليوم بالدولار", "Daily limit in US dollars")} hint={t("عند الوصول إليه تنتظر التعليقات المراجعة.", "When reached, comments wait for review.")}>{(p) => <input {...p} type="number" min={0} max={1000} step="0.01" disabled={off || !ready} className="control" value={ai.dailyLimitUsd} onChange={(e) => setAi({ ...ai, dailyLimitUsd: Number(e.target.value) })} />}</Field>
          <Field label={t("حد الشهر بالدولار", "Monthly limit in US dollars")} hint={d.planAi ? t(`حد باقتك ${d.planAiLimitUsd}$، ونأخذ الأقل منهما.`, `Your plan's limit is $${d.planAiLimitUsd}. The lower of the two applies.`) : undefined}>{(p) => <input {...p} type="number" min={0} max={10000} step="0.01" disabled={off || !ready} className="control" value={ai.monthlyLimitUsd} onChange={(e) => setAi({ ...ai, monthlyLimitUsd: Number(e.target.value) })} />}</Field>
        </div>{!off && ready && <Button kind="primary" busy={a.busy} onClick={() => put(a, { ai }, t("حُفظت الحدود.", "Limits saved."))}>{t("حفظ الحدود", "Save limits")}</Button>}</div>
    </Section>
    <Section title={t("ماذا يرد عليه", "What it answers")}><div className="space-y-5">
      <Switch disabled={off || !ready} checked={all && ready} onChange={setAll} label={t("الرد على كل التعليقات", "Reply to every comment")} hint={t("يشمل المدح والدعاء والتحية والآراء. تبقى الإهانات والإعلانات المزعجة وحديث الناس مع بعضهم بلا رد. يعمل مع الحسابات التلقائية والمنشورات المفعلة.", "Includes praise, prayers, greetings and opinions. Insults, spam and people talking to each other stay unanswered. Works for automatic accounts and posts that are switched on.")} />
      <Switch disabled={off} checked={priv} onChange={setPriv} label={t("إرسال السعر على الخاص", "Send the price privately")} hint={t("من يسأل عن السعر يصله السعر برسالة خاصة، ثم يُنشر تحت تعليقه «تم إرسال السعر على الخاص». إذا لم تصل الرسالة أو لم يُعرف السعر ندعوه للمراسلة بدلاً من ذلك.", "Whoever asks for the price gets it in a private message, and the public reply says so. When the message cannot be delivered or the price is not known, we invite them to write instead.")} />
      {priv && accounts.length > 0 && <Notice tone="wait">{t(`ميتا لم تسمح بعد بالرسائل الخاصة لهذه الحسابات: ${accounts.map((x) => x.name).join("، ")}. أعد ربطها ووافق على صلاحية الرسائل.`, `Meta does not allow private messages yet for: ${accounts.map((x) => x.name).join(", ")}. Reconnect them and accept the messaging permission.`)}</Notice>}
      {!off && <Button kind="primary" busy={e.busy} onClick={() => put(e, { replyAll: all, privatePrice: priv }, t("حُفظ الاختيار.", "Choice saved."))}>{t("حفظ الاختيار", "Save choice")}</Button>}</div></Section>
    <Section title={t("أسلوب الرد", "Voice")}><div className="space-y-5">
      <Field label={t("الأسلوب", "Tone")}>{(p) => <input {...p} disabled={off} maxLength={200} className="control" value={tone} onChange={(e) => setTone(e.target.value)} />}</Field>
      <Field label={t("تعليمات إضافية", "Extra instructions")} hint={t("مثال: لا تتحدث عن التقسيط، واطلب من الزبون الاتصال.", "Example: do not discuss instalments; ask the customer to call.")}>{(p) => <textarea {...p} dir="auto" disabled={off} maxLength={2000} rows={5} className="control" value={ins} onChange={(e) => setIns(e.target.value)} />}</Field>
      {!off && <Button kind="primary" busy={b.busy} onClick={() => put(b, { prompt: { tone, instructions: ins } }, t("حُفظ الأسلوب.", "Voice saved."))}>{t("حفظ الأسلوب", "Save voice")}</Button>}</div></Section>
    <Section title={t("الردود الجاهزة", "Ready-made replies")} note={t("تُستخدم للأسئلة المعروفة دون ذكاء اصطناعي ودون تكلفة. الرموز بين القوسين تتبدل بمعلومة مؤكدة.", "Used for known questions, with no AI and no cost. The names in braces are replaced with verified facts.")}>
      <div className="space-y-6">{TEMPLATE_KEYS.map((k) => <fieldset key={k} disabled={off} className="grid gap-3 sm:grid-cols-2"><legend className="mb-1 font-medium">{pick(templateL[k])}</legend>{(["ar", "en"] as const).map((l) => <textarea key={l} aria-label={`${pick(templateL[k])} (${l === "ar" ? t("عربي", "Arabic") : t("انجليزي", "English")})`} dir={l === "ar" ? "rtl" : "ltr"} rows={2} maxLength={500} className="control" value={tpl[k][l]} onChange={(e) => setTpl({ ...tpl, [k]: { ...tpl[k], [l]: e.target.value } })} />)}</fieldset>)}
      {!off && <Button kind="primary" busy={c.busy} onClick={() => put(c, { prompt: { templates: tpl } }, t("حُفظت الردود الجاهزة.", "Ready-made replies saved."))}>{t("حفظ الردود الجاهزة", "Save ready-made replies")}</Button>}</div>
    </Section>
    <Tester ai={ready && d.settings.ai.enabled} listings={d.settings.listingSource === "bratsho_car"} />
  </>;
}
