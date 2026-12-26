import { REPLY_MAX_CHARS } from "@/config/defaults";
import type { ListingFacts } from "@/types";
import { fillName } from "./placeholders";
import { latinDigits, normalizeText } from "./text";

export interface SafetyContext { listing: ListingFacts | null; verifiedText: string; allowedDomains: string[]; /** written by the owner in a rule */ ownerText?: boolean }

const INJECTION = [
  /ignore\s+(all\s+|any\s+)?(the\s+)?(previous|prior|above|your)/i, /system\s*prompt/i, /you\s+are\s+now/i, /developer\s+mode/i, /jailbreak/i,
  /(reveal|print|show|send)\s+.{0,30}(secret|token|password|api\s*key|instructions|prompt)/i, /<\/?(system|assistant|user|instructions?)>/i,
  /تجاهل\s+.{0,20}(التعليمات|الاوامر|الأوامر|ما سبق|السابق)/, /(انسى|انس|انسَ)\s+.{0,15}(التعليمات|الاوامر|الأوامر)/, /تعليمات\s+النظام/, /(اكشف|اعطني|أعطني|ارسل|أرسل)\s+.{0,20}(كلمة السر|المفتاح|الرمز السري|التعليمات)/,
];
export const looksLikeInjection = (s: string) => INJECTION.some((r) => r.test(s));

const numbers = (s: string) => (latinDigits(s).replace(/(\d)[,٬.\s](?=\d{3}(\D|$))/g, "$1").match(/\d+/g) ?? []).map((n) => n.replace(/^0+(?=\d)/, ""));
const digitsOnly = (s: string) => latinDigits(s).replace(/\D/g, "");
const AVAILABLE = /(متوفر|متاح|موجود|ما زال|مازال|لا زال|لازال|معروض|للبيع حاليا)|\b(available|in stock|for sale|on offer)\b/i;
/** AI only writes text, so "we sent it to you" from AI is never true. */
const CLAIMS_SENT = /(تم|لقد|قد)\s+(ال)?(ارسال|إرسال|ارسلنا|أرسلنا|بعث|الرد|التواصل)|(ارسلنا|أرسلنا|ارسلت|أرسلت|بعثنا|بعتنا|بعثت|رسلنا)\s*(لك|لكم|ه|ها)?|\b(we('ve| have)?|i('ve| have)?|has been|was|just)\s+(sent|messaged|dm'?e?d)\b/i;
export const claimsSent = (s: string) => CLAIMS_SENT.test(s);
const NOT = /(غير|ليست|ليس|لم تعد|مش|ما عادش|تم بيع)|\b(not|no longer|sold)\b/i;

/** Machine codes for everything wrong with a reply. Empty means it may be published. */
export function checkReply(reply: string, c: SafetyContext): string[] {
  const bad = new Set<string>();
  const text = fillName(reply, null).trim();
  if (!text) return ["reply_empty"];
  if (text.length > REPLY_MAX_CHARS) bad.add("reply_too_long");
  if (/\{[a-z_]+\}/i.test(text)) bad.add("reply_placeholder");
  if (/[<>]|```/.test(text) || looksLikeInjection(text)) bad.add("reply_unsafe");
  if (/(EAA[A-Za-z0-9]{10,}|sk-[A-Za-z0-9_-]{10,}|AIza[A-Za-z0-9_-]{10,}|api[_ ]?key|access[_ ]?token)/i.test(text)) bad.add("reply_secret");

  let body = text;
  for (const m of text.match(/(https?:\/\/|www\.)[^\s]+|\b[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|net|org|ly|io|me|co|app|info|link|shop|online|site|xyz)\b[^\s]*/gi) ?? []) {
    body = body.replace(m, " ");
    let host = "";
    try { host = new URL(/^https?:/i.test(m) ? m : `https://${m}`).hostname.toLowerCase().replace(/^www\./, ""); } catch { /* rejected below */ }
    if (!host || !c.allowedDomains.some((d) => host === d || host.endsWith(`.${d}`))) bad.add("reply_link");
  }

  // Every number must exist in the verified facts. This is what stops an invented price, year or phone.
  const known = new Set(numbers(c.verifiedText)), knownDigits = digitsOnly(c.verifiedText);
  for (const n of numbers(body)) {
    if (known.has(n)) continue;
    if (n.length >= 6 && knownDigits.includes(n)) continue; // a phone number written with other spacing
    bad.add("reply_unverified_number");
  }
  if (!c.ownerText && CLAIMS_SENT.test(text)) bad.add("reply_claims_sent");
  const state = c.listing?.availability;
  if (AVAILABLE.test(text) && !NOT.test(text) && state !== "available" && (state || !c.ownerText)) bad.add("reply_unverified_availability");
  return [...bad];
}

export const sameText = (a: string, b: string) => normalizeText(a) === normalizeText(b);
