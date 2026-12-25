"use client";
import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/components/session";
import { type SettingsData, useSettings } from "@/components/tester";
import { Button, Field, Load, PageHead, Section, Switch, useAction } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";
import { ApiError, api } from "@/lib/ui/api";

export default function SettingsPage() {
  const { t, lang, setLang } = useI18n(), q = useSettings();
  return <><PageHead title={t("إعدادات النشاط", "Application settings")} />
    <Load q={q}>{(d) => <Forms key={d.prompt.version} d={d} onSaved={() => void q.reload(true)} />}</Load>
    <Section title={t("لغة اللوحة", "Dashboard language")}><div className="flex gap-2"><Button kind={lang === "ar" ? "primary" : "plain"} aria-pressed={lang === "ar"} onClick={() => setLang("ar")} lang="ar">العربية</Button><Button kind={lang === "en" ? "primary" : "plain"} aria-pressed={lang === "en"} onClick={() => setLang("en")} lang="en">English</Button></div></Section>
    <p className="border-t border-line py-5 text-sm">{[["/privacy", t("سياسة الخصوصية", "Privacy policy")], ["/terms", t("شروط الاستخدام", "Terms of service")], ["/data-deletion", t("حذف البيانات", "Data deletion")]].map(([h, l]) => <Link key={h} href={h!} className="me-5 text-royal-700 underline underline-offset-4">{l}</Link>)}</p></>;
}
function Forms({ d, onSaved }: { d: SettingsData; onSaved: () => void }) {
  const { t } = useI18n(), { base, can } = useSession(), off = !can("tenant_admin"), a = useAction(), b = useAction(), [bad, setBad] = useState<string[]>([]);
  const p0 = d.prompt, [p, setP] = useState({ businessName: p0.businessName, description: p0.description, phone: p0.phone, address: p0.address, hours: p0.hours, website: p0.website, appUrl: p0.appUrl });
  const [days, setDays] = useState(d.settings.retentionDays), [domains, setDomains] = useState(d.settings.allowedDomains.join("\n")), [phone, setPhone] = useState(d.settings.shareListingPhone);
  const send = (x: typeof a, body: object, done: string) => x.run(async () => { setBad([]); try { await api(`${base}/settings`, { method: "PATCH", body }); } catch (e) { if (e instanceof ApiError) setBad(e.fields); throw e; } }, done).then((ok) => ok && onSaved());
  const input = (k: keyof typeof p, label: string, o: { hint?: string; ltr?: boolean; max?: number; error?: string } = {}) => <Field label={label} hint={o.hint} error={bad.includes(`prompt.${k}`) && (o.error ?? t("قيمة غير مقبولة.", "This value is not accepted."))}>{(x) => <input {...x} dir={o.ltr ? "ltr" : "auto"} disabled={off} maxLength={o.max ?? 200} className="control" value={p[k]} onChange={(e) => setP({ ...p, [k]: e.target.value })} />}</Field>, url = t("رابط كامل يبدأ بـ https://", "A full link starting with https://");
  return <>
    <Section title={t("معلومات النشاط", "Business information")} note={t("هذه المعلومات المؤكدة هي ما يُسمح للردود بذكره. الحقل الفارغ لا يُذكر أبداً.", "These verified facts are what replies may state. An empty field is never mentioned.")}><div className="grid gap-5 sm:grid-cols-2">
      {input("businessName", t("اسم النشاط", "Business name"), { max: 100 })}{input("phone", t("رقم الهاتف", "Phone number"), { ltr: true, max: 40, error: t("أرقام فقط، ويمكن + و -", "Digits only; + and - are allowed.") })}{input("address", t("العنوان", "Address"))}{input("hours", t("أوقات العمل", "Opening hours"))}{input("website", t("الموقع", "Website"), { ltr: true, hint: url, error: url, max: 300 })}{input("appUrl", t("رابط تحميل التطبيق", "App download link"), { ltr: true, hint: url, error: url, max: 300 })}
      <Field className="sm:col-span-2" label={t("وصف النشاط", "About the business")} hint={t("يساعد الذكاء الاصطناعي على فهم ما تقدمه.", "Helps AI understand what you offer.")}>{(x) => <textarea {...x} dir="auto" disabled={off} maxLength={2000} rows={4} className="control" value={p.description} onChange={(e) => setP({ ...p, description: e.target.value })} />}</Field></div>
      {!off && <Button className="mt-5" kind="primary" busy={a.busy} onClick={() => send(a, { prompt: p }, t("حُفظت المعلومات.", "Information saved."))}>{t("حفظ المعلومات", "Save information")}</Button>}</Section>
    <Section title={t("الروابط والاحتفاظ بالبيانات", "Links and data retention")}><div className="space-y-5">
      <Field label={t("نطاقات مسموحة في الردود", "Domains allowed in replies")} hint={t("نطاق في كل سطر، مثل example.com. موقعك ورابط تطبيقك مسموحان تلقائياً، وأي رابط آخر يوقف الرد للمراجعة.", "One per line, such as example.com. Your website and app link are always allowed; any other link holds the reply for review.")} error={bad.some((x) => x.startsWith("allowedDomains")) && t("اكتب النطاق وحده دون https://", "Enter the domain only, without https://")}>{(x) => <textarea {...x} dir="ltr" disabled={off} rows={3} className="control" value={domains} onChange={(e) => setDomains(e.target.value)} />}</Field>
      <Field className="max-w-xs" label={t("حذف التعليقات من هنا بعد", "Delete comments from here after")} hint={t("ينطبق على التعليقات الجديدة.", "Applies to new comments.")}>{(x) => <select {...x} disabled={off} className="control" value={days} onChange={(e) => setDays(Number(e.target.value))}>{[...new Set([30, 90, 180, 365, days])].sort((m, n) => m - n).map((v) => <option key={v} value={v}>{t(`${v} يوماً`, `${v} days`)}</option>)}</select>}</Field>
      {d.settings.listingSource === "bratsho_car" && <Switch disabled={off} checked={phone} onChange={setPhone} label={t("ذكر رقم صاحب الإعلان", "Share the listing's phone number")} hint={t("عند إيقافه نذكر رقم نشاطك فقط.", "When off, only your business number is given.")} />}
      {!off && <Button kind="primary" busy={b.busy} onClick={() => send(b, { retentionDays: days, allowedDomains: domains.split(/[\s,]+/).filter(Boolean), shareListingPhone: phone }, t("حُفظت الإعدادات.", "Settings saved."))}>{t("حفظ الإعدادات", "Save settings")}</Button>}</div></Section></>;
}
