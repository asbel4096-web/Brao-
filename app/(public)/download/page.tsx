import type { Metadata } from "next";
import Image from "next/image";
import { ShieldCheck } from "lucide-react";
import { androidLabel, formatSize } from "@/lib/app-release/core";
import { getLatestRelease } from "@/lib/app-release/server";
import { DownloadButton } from "./download-button";

export const revalidate = 300;

const DESCRIPTION =
  "سوق السيارات وقطع الغيار في ليبيا على هاتفك: تصفّح الإعلانات، انشر سيارتك، وراسل البائعين مباشرة.";

export const metadata: Metadata = {
  title: { absolute: "حمّل تطبيق براتشو كار لأندرويد" },
  description: DESCRIPTION,
  alternates: { canonical: "/download" },
};

const STEPS = [
  "اضغط «تحميل التطبيق APK» وانتظر حتى يكتمل التنزيل.",
  "افتح الملف من إشعار التنزيل أو من مجلد «التنزيلات».",
  "إذا ظهرت رسالة أمان، اختر «الإعدادات» ثم فعّل «السماح من هذا المصدر» للمتصفح.",
  "ارجع واضغط «تثبيت»، ثم «فتح».",
];

export default async function DownloadPage() {
  const release = await getLatestRelease();

  const facts = release
    ? [
        { label: "رقم الإصدار", value: release.versionName },
        { label: "حجم الملف", value: formatSize(release.sizeBytes) },
        {
          label: "آخر تحديث",
          value: new Intl.DateTimeFormat("ar-LY-u-nu-latn", {
            dateStyle: "long",
            timeZone: "Africa/Tripoli",
          }).format(new Date(release.publishedAt)),
        },
        { label: "يتطلّب", value: androidLabel(release.minSdk) },
      ]
    : [];

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:py-10">
      <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-bl from-brand-500 via-brand-700 to-ink p-6 text-white shadow-blue sm:p-10">
        {/* خطوط سرعة: لمسة سيّارات دون صور إضافية */}
        <div
          aria-hidden
          className="pointer-events-none absolute -left-24 top-0 h-full w-72 -skew-x-[24deg] border-x border-white/15 bg-white/5"
        />
        <div className="relative grid items-center gap-8 md:grid-cols-[1fr_auto]">
          <div className="space-y-5">
            <Image
              src="/brand/bratsho-logo.png"
              alt="شعار Bratsho Car"
              width={539}
              height={200}
              priority
              className="h-auto w-52 rounded-2xl bg-ink px-4 py-2 ring-1 ring-white/20"
            />
            <h1 className="text-3xl font-black leading-tight sm:text-5xl">حمّل تطبيق براتشو كار</h1>
            <p className="max-w-xl text-base leading-8 text-brand-100 sm:text-lg">{DESCRIPTION}</p>

            {release ? (
              <DownloadButton versionCode={release.versionCode} versionName={release.versionName} />
            ) : (
              <p role="status" className="inline-block rounded-2xl bg-white/10 px-5 py-4 font-bold">
                نسخة أندرويد غير متاحة للتحميل حالياً. عُد قريباً.
              </p>
            )}

            <p className="flex items-center gap-2 text-sm text-brand-100">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden />
              حمّل التطبيق من bratshocar.com فقط.
            </p>
          </div>

          <figure className="hidden flex-col items-center gap-3 rounded-3xl bg-white p-4 text-ink md:flex">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/download-qr.svg" alt="رمز QR لصفحة تحميل التطبيق" width={180} height={180} />
            <figcaption className="text-sm font-bold">امسح الرمز بهاتفك</figcaption>
          </figure>
        </div>
      </section>

      {release && (
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {facts.map((f) => (
            <div key={f.label} className="rounded-2xl border border-brand-100 bg-white p-4 shadow-card dark:border-white/10 dark:bg-ink">
              <dt className="text-xs text-slate-500 dark:text-slate-400">{f.label}</dt>
              <dd className="mt-1 font-extrabold text-ink dark:text-white">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {release && release.notes.length > 0 && (
        <section className="rounded-3xl border border-brand-100 bg-white p-6 dark:border-white/10 dark:bg-ink">
          <h2 className="mb-3 text-xl font-black text-ink dark:text-white">الجديد في هذا الإصدار</h2>
          <ul className="list-inside list-disc space-y-2 text-slate-700 dark:text-slate-300">
            {release.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-3xl border border-brand-100 bg-white p-6 shadow-card dark:border-white/10 dark:bg-ink">
        <h2 className="mb-4 text-xl font-black text-ink dark:text-white">طريقة التثبيت</h2>
        <ol className="space-y-4">
          {STEPS.map((step, i) => (
            <li key={step} className="flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 font-black text-white">
                {i + 1}
              </span>
              <p className="leading-8 text-slate-700 dark:text-slate-300">{step}</p>
            </li>
          ))}
        </ol>
        <p className="mt-5 rounded-2xl bg-brand-50 p-4 text-sm leading-7 text-brand-900 dark:bg-white/5 dark:text-brand-100">
          للتحديث: ثبّت الملف الجديد فوق التطبيق دون حذفه حتى تبقى بياناتك. وإذا رفض الهاتف التثبيت
          لأن نسختك الحالية من مصدر آخر، تواصل معنا قبل حذفها.
        </p>
      </section>

      {release && (
        <p dir="ltr" className="break-all text-center text-xs text-slate-400">
          SHA-256: {release.sha256}
        </p>
      )}
    </div>
  );
}
