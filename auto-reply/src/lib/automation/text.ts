import type { Lang } from "@/types";

const DIGITS: Record<string, string> = Object.fromEntries([..."٠١٢٣٤٥٦٧٨٩"].map((d, i) => [d, String(i)]).concat([..."۰۱۲۳۴۵۶۷۸۹"].map((d, i) => [d, String(i)])));
export const latinDigits = (s: string) => s.replace(/[٠-٩۰-۹]/g, (d) => DIGITS[d]!);

/** One spelling for the many ways people type the same Arabic word. */
export function normalizeText(s: string): string {
  return latinDigits(s.normalize("NFKC"))
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/گ|ڨ/g, "ق").replace(/ک/g, "ك").replace(/ی/g, "ي")
    .toLowerCase()
    .replace(/(\p{L})\1{2,}/gu, "$1")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Same text without the attached "و", "ف" and "ال", so «والسعر» and «السعر» match «سعر». */
const stem = (w: string) => {
  let x = w;
  if (x.length > 3 && /^[وف]/.test(x)) x = x.slice(1);
  if (x.length > 3 && x.startsWith("ال")) x = x.slice(2);
  else if (x.length > 4 && /^[بك]ال/.test(x)) x = x.slice(3);
  else if (x.length > 4 && x.startsWith("لل")) x = x.slice(2);
  return x;
};
export const stemText = (normalized: string) => normalized.split(" ").map(stem).join(" ");

export function detectLanguage(s: string): Lang | null {
  const ar = (s.match(/[\u0600-\u06FF]/g) ?? []).length, en = (s.match(/[a-z]/gi) ?? []).length;
  return ar + en === 0 ? null : ar >= en * 0.5 ? "ar" : "en";
}

export function searchTokens(s: string): string[] {
  const n = normalizeText(s);
  return [...new Set([...n.split(" "), ...stemText(n).split(" ")])].filter((w) => w.length > 1).slice(0, 40);
}
