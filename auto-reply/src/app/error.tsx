"use client";
import { useEffect } from "react";
import { Button } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";
export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  const { t } = useI18n();
  useEffect(() => { console.error(error); }, [error]);
  return <main className="mx-auto max-w-5xl px-5 py-16"><h1>{t("تعذر فتح الصفحة", "This page could not open")}</h1><p className="mb-6 mt-3 text-ink-soft">{t("لم يتغير شيء من بياناتك. حاول فتحها مرة أخرى.", "Nothing in your data changed. Try opening it again.")}</p><Button kind="primary" onClick={reset}>{t("حاول مرة أخرى", "Try again")}</Button></main>;
}
