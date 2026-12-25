import type { Intent } from "@/types";
import { normalizeText, stemText } from "./text";

/** Built-in vocabulary: Libyan dialect, standard Arabic, English. Tenant rules always run first. */
const WORDS: Record<Exclude<Intent, "unknown">, string[]> = {
  price_inquiry: [
    "السعر", "سعر", "سعرها", "سعره", "شن سعرها", "شن سعر", "بكم", "بكام", "بقداش", "قداش", "قداش سعرها", "قداه", "كم", "كم سعرها", "كم السعر",
    "كم تبي فيها", "كم تبي فيه", "شن تبي فيها", "كم حقها", "كم ثمنها", "الثمن", "ثمنها", "اخر سعر", "كم اخر", "سومتها", "السومه", "كم وصلت", "بكم تبيعها", "حقها",
    "price", "how much", "cost", "last price", "whats the price", "what is the price",
  ],
  availability_inquiry: [
    "متوفره", "متوفر", "موجوده", "موجود", "مازالت", "ما زالت", "مازال", "مزال", "مزالت", "مازالت موجوده", "لازالت", "لا زالت", "انباعت", "تباعت", "اتباعت", "انباع", "بعتوها", "بعتها", "مبيوعه", "باقيه", "محجوزه",
    "available", "still available", "is it sold", "sold",
  ],
  location_inquiry: [
    "وين", "وينها", "وينكم", "وين مكانها", "وين المكان", "وين موجوده", "المكان", "مكانها", "مكانكم", "الموقع", "موقعكم", "العنوان", "عنوانكم", "في اي مدينه", "اي مدينه", "فين", "اين",
    "where", "location", "address", "which city",
  ],
  phone_number_request: [
    "رقم", "الرقم", "رقمك", "رقمكم", "رقم الهاتف", "رقم تلفون", "رقم التليفون", "نمره", "نمرتك", "نمرتكم", "التلفون", "تليفون", "هاتفك", "واتساب", "واتس", "كيف نتواصل", "كيف نكلمك", "نتواصل", "للتواصل",
    "phone", "phone number", "your number", "contact", "whatsapp", "call you",
  ],
  vehicle_details: [
    "المواصفات", "مواصفات", "مواصفاتها", "التفاصيل", "تفاصيل", "تفاصيل اكثر", "الموديل", "موديل", "شن موديلها", "كم موديلها", "ماشيه", "كم ماشيه", "قداش ماشيه", "كم مشت", "الممشي", "المسافه", "كيلو", "كم كيلو", "العداد", "المحرك", "محركها", "اوتوماتيك", "عادي ولا اوتوماتيك", "كمبيو", "حالتها", "شن حالتها", "حاله السياره", "فيها ضرب", "مضروبه", "مرشوشه", "صبغ", "بنزين ولا نافطه", "ورقها", "اوراقها", "جمرك", "مجمركه",
    "details", "specs", "mileage", "engine", "condition", "what year", "which model", "automatic or manual",
  ],
  app_download: ["التطبيق", "تطبيقكم", "تحميل التطبيق", "نحمل التطبيق", "رابط التطبيق", "وين نحمل", "كيف نحمل", "app", "download", "app link"],
  complaint: ["نصب", "نصابين", "نصاب", "كذب", "كذابين", "غش", "غشاشين", "محتالين", "احتيال", "حراميه", "سرقه", "شكوي", "نشتكي", "خدمه سييه", "اسوا", "ما تردوش", "محدش يرد", "ماحد يرد", "علاش ما تردوا", "scam", "fraud", "liar", "complaint", "worst", "nobody answers"],
  purchase_intent: ["نبي نشريها", "نبي نشري", "نبيها", "انا نبيها", "نشريها", "احجزها", "احجزلي", "نبي نحجزها", "جاهز نشري", "كاش توا", "i want to buy", "ill take it", "i want it", "reserve it"],
  spam: ["زياده متابعين", "متابعين بلاش", "اربح", "ربح من النت", "قروض", "قرض", "بيتكوين", "استثمر معنا", "اضغط الرابط", "followers", "earn money", "crypto", "loan", "click the link", "check my page"],
  offensive_content: ["كلب", "كلاب", "حمار", "حمير", "حيوان", "حيوانات", "تافه", "تافهين", "قذر", "قذرين", "حقير", "حقيرين", "زباله", "idiot", "stupid", "fuck", "bitch"],
};

/** Friendly remarks that need no answer and no AI call. */
const SMALL_TALK = ["ماشاء الله", "ما شاء الله", "تبارك الله", "ماشاء الله تبارك الله", "بالتوفيق", "موفقين", "موفق", "مبروك", "الف مبروك", "الله يبارك", "روعه", "جميله", "حلوه", "تحفه", "متابع", "رفع", "up", "nice", "wow", "beautiful", "الله يرزقكم", "ربي يوفقكم", "بالتوفيق ان شاء الله", "شكرا", "يعطيك الصحه", "thanks"]
  .map((s) => normalizeText(s));

const TABLE = (Object.entries(WORDS) as [Exclude<Intent, "unknown">, string[]][])
  .flatMap(([intent, words]) => words.map((w) => ({ intent, phrase: stemText(normalizeText(w)) })))
  .sort((a, b) => b.phrase.length - a.phrase.length);

export interface KeywordResult { intents: Intent[]; confidence: number; smallTalk: boolean; empty: boolean }

export function classifyByKeywords(raw: string): KeywordResult {
  const norm = normalizeText(raw.replace(/https?:\/\/\S+/g, " "));
  const hasLink = /https?:\/\/|www\.|t\.me\/|wa\.me\//i.test(raw);
  if (!norm) return { intents: hasLink ? ["spam"] : ["unknown"], confidence: hasLink ? 0.8 : 1, smallTalk: false, empty: !hasLink };
  if (SMALL_TALK.includes(norm)) return { intents: ["unknown"], confidence: 1, smallTalk: true, empty: false };

  // Longest phrase first, and each word counts once: «كم ماشية» is mileage, not price.
  let rest = ` ${stemText(norm)} `;
  const found: Intent[] = [];
  let matched = 0;
  for (const { intent, phrase } of TABLE) {
    const needle = ` ${phrase} `;
    if (!phrase || !rest.includes(needle)) continue;
    rest = rest.replace(needle, " · ");
    matched += phrase.split(" ").length;
    if (!found.includes(intent)) found.push(intent);
  }
  if (hasLink && !found.includes("spam")) return { intents: ["spam"], confidence: 0.8, smallTalk: false, empty: false };
  if (!found.length) return { intents: ["unknown"], confidence: 0, smallTalk: false, empty: false };

  // Anything hostile outranks the question next to it.
  for (const top of ["offensive_content", "complaint", "spam"] as const)
    if (found.includes(top)) return { intents: [top], confidence: 0.9, smallTalk: false, empty: false };

  const words = norm.split(" ").length;
  const coverage = matched / words;
  // A short question is clear. A long text with one known word in it is not.
  let confidence = words <= 6 ? 0.92 : coverage >= 0.3 ? 0.85 : words <= 12 ? 0.75 : 0.55;
  if (found.length > 2) confidence -= 0.15;
  return { intents: found, confidence, smallTalk: false, empty: false };
}
