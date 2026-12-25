"use client";
import Link from "next/link";
import { PublicPage } from "@/components/public";
import { useI18n } from "@/lib/i18n/client";
export default function NotFound() {
  const { t } = useI18n();
  return <PublicPage><main className="mx-auto max-w-5xl px-5 py-16"><h1>{t("هذه الصفحة غير موجودة", "This page does not exist")}</h1><p className="mt-3 text-ink-soft">{t("تأكد من الرابط، أو ارجع إلى لوحة التحكم.", "Check the address, or go back to the dashboard.")}</p><Link href="/dashboard" className="mt-6 inline-flex h-11 items-center rounded-lg bg-royal-600 px-5 font-medium text-white">{t("لوحة التحكم", "Dashboard")}</Link></main></PublicPage>;
}
