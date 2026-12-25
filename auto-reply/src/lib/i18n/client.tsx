"use client";
import { createContext, useContext, useMemo } from "react";
import type { Lang } from "@/types";

const Ctx = createContext<Lang>("ar");
export const I18nProvider = ({ lang, children }: { lang: Lang; children: React.ReactNode }) => <Ctx.Provider value={lang}>{children}</Ctx.Provider>;

export function useI18n() {
  const lang = useContext(Ctx);
  return useMemo(() => {
    // Latin digits: that is how prices and phone numbers are written in Libya.
    const loc = lang === "ar" ? "ar-LY-u-nu-latn" : "en-GB";
    const tz = { timeZone: "Africa/Tripoli" } as const;
    return {
      lang,
      /** Both languages side by side, so a text cannot exist in only one of them. */
      t: (ar: string, en: string) => (lang === "ar" ? ar : en),
      pick: (x: { ar: string; en: string }) => x[lang],
      n: (v: number | undefined) => (v ?? 0).toLocaleString("en-US"),
      usd: (micros: number | undefined, digits?: number) => { const v = (micros ?? 0) / 1e6; return `$${v.toFixed(digits ?? (v > 0 && v < 1 ? 4 : 2))}`; },
      date: (d: string | Date) => new Date(d).toLocaleDateString(loc, { day: "numeric", month: "short", year: "numeric", ...tz }),
      day: (key: string) => new Date(`${key}T12:00:00Z`).toLocaleDateString(loc, { day: "numeric", month: "short", ...tz }),
      time: (d: string | Date) => new Date(d).toLocaleString(loc, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", ...tz }),
      setLang: (l: Lang) => { document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=lax`; location.reload(); },
    };
  }, [lang]);
}
