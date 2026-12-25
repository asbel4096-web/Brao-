"use client";
import Link from "next/link";
import { Mark } from "./shell";
import { useI18n } from "@/lib/i18n/client";

export function PublicPage({ children }: { children: React.ReactNode }) {
  const { t, lang, setLang } = useI18n();
  return <div className="flex min-h-dvh flex-col">
    <header className="on-blue bg-royal-600 text-white"><div className="mx-auto flex max-w-5xl items-center gap-4 px-5 py-4"><Link href="/" className="flex flex-1 items-center gap-3 font-semibold"><Mark />{t("براتشو للرد التلقائي", "Bratsho Auto Reply")}</Link><button type="button" className="rounded px-2 text-sm" lang={lang === "ar" ? "en" : "ar"} onClick={() => setLang(lang === "ar" ? "en" : "ar")}>{lang === "ar" ? "English" : "العربية"}</button><Link href="/login" className="inline-flex h-10 items-center rounded-lg bg-white px-4 text-sm font-medium text-royal-700">{t("تسجيل الدخول", "Sign in")}</Link></div></header>
    <div className="flex-1">{children}</div>
    <footer className="border-t border-line"><nav className="mx-auto flex max-w-5xl flex-wrap gap-x-6 gap-y-2 px-5 py-6 text-sm">{[["/privacy", t("سياسة الخصوصية", "Privacy policy")], ["/terms", t("شروط الاستخدام", "Terms of service")], ["/data-deletion", t("حذف البيانات", "Data deletion")]].map(([h, l]) => <Link key={h} href={h!} className="text-royal-700 underline-offset-4 hover:underline">{l}</Link>)}</nav></footer>
  </div>;
}
/** `body` alternates: a heading, then its paragraphs. A paragraph given as a list becomes bullets. */
export type Legal = { title: string; intro: string; parts: [string, ...(string | string[])[]][] };
export function LegalPage({ ar, en, children }: { ar: Legal; en: Legal; children?: React.ReactNode }) {
  const { t, lang } = useI18n(), d = lang === "ar" ? ar : en;
  return <PublicPage><main className="prose-legal mx-auto max-w-3xl px-5 py-10"><h1 className="mb-4">{d.title}</h1>
    <p className="!mb-6 rounded-lg bg-wait-bg px-4 py-3 text-wait-ink">{t("مسودة تنتظر مراجعة صاحب المنصة قبل اعتمادها.", "Draft. The platform owner must review it before it takes effect.")}</p>
    {children}<p>{d.intro}</p>{d.parts.map(([h, ...ps]) => <section key={h}><h2>{h}</h2>{ps.map((p, i) => Array.isArray(p) ? <ul key={i}>{p.map((x) => <li key={x}>{x}</li>)}</ul> : <p key={i}>{p}</p>)}</section>)}</main></PublicPage>;
}
