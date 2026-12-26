/** WhatsApp admin page: shapes returned by the us-central1 callables, labels, and the readiness steps. No imports. */

export const KINDS = [
  "otp", "listing_review", "listing_approved", "listing_rejected", "listing_info",
  "new_message", "listing_activity", "account_notice", "service_update", "marketing",
] as const;
export type Kind = (typeof KINDS)[number];

export const KIND_LABELS: Record<Kind, { title: string; desc: string }> = {
  otp: { title: "رمز الدخول", desc: "يُرسل بواتساب أولاً، وعند أي مشكلة برسالة SMS" },
  listing_review: { title: "إعلان بانتظار المراجعة", desc: "للمراجعين في الإدارة" },
  listing_approved: { title: "اعتماد إعلان", desc: "للبائع" },
  listing_rejected: { title: "رفض إعلان", desc: "للبائع مع السبب" },
  listing_info: { title: "طلب معلومات إضافية", desc: "للبائع مع المطلوب" },
  new_message: { title: "رسالة جديدة", desc: "مرة واحدة كل 6 ساعات لكل محادثة" },
  listing_activity: { title: "تعليق على إعلان", desc: "مرة واحدة كل 12 ساعة لكل إعلان" },
  account_notice: { title: "تنبيهات الحساب", desc: "التوثيق وقرارات الإدارة" },
  service_update: { title: "المحفظة والخدمات", desc: "الشحن والمواعيد والطلبات" },
  marketing: { title: "العروض", desc: "لمن وافق عليها فقط" },
};

export type Settings = { enabled: boolean; testMode: boolean; dailyCap: number; kinds: Record<Kind, boolean> };
export type MetaError = { code: number; status: number } | null;
export type TemplateRow = {
  kind: Kind; name: string; category: string; status: string; metaCategory: string | null; rejectedReason: string | null;
};
export type Meta = {
  configured: Record<"accessToken" | "appSecret" | "verifyToken" | "appId" | "businessAccountId" | "phoneNumberId", boolean>;
  graphVersion: string;
  phone: { number: string | null; name: string | null; quality: string | null; verification: string | null; nameStatus: string | null } | null;
  account: { name: string | null; review: string | null; businessVerification: string | null } | null;
  /** Missing while an older function version is live. */
  health?: { status: string; reasons: { entity: string; code: number; text: string; fix: string }[] } | null;
  webhookSubscribed: boolean | null;
  templates: TemplateRow[];
  errors: { phone?: MetaError; account?: MetaError; webhook?: MetaError; templates?: MetaError; health?: MetaError };
};
export type CategoryStats = {
  category: "authentication" | "utility" | "marketing";
  accepted: number; sent: number; delivered: number; read: number; failed: number; retry: number; unknown: number;
  deliveredTotal: number; costUsd: number;
};
export type Failure = { id: string; kind: Kind; phone: string; code: number; title: string; attempts: number; atMs: number };
export type Overview = {
  settings: Settings;
  meta: Meta;
  stats: { days: number; byCategory: CategoryStats[]; ratesEffective: string };
  failures: Failure[];
};

export const CATEGORY_LABELS: Record<CategoryStats["category"], string> = {
  authentication: "رموز الدخول", utility: "إشعارات الخدمة", marketing: "العروض",
};

export type Tone = "ok" | "wait" | "bad" | "off";
export function templateStatus(status: string): { label: string; tone: Tone } {
  switch (status) {
    case "APPROVED": return { label: "معتمد", tone: "ok" };
    case "PENDING": case "IN_APPEAL": return { label: "قيد مراجعة Meta", tone: "wait" };
    case "REJECTED": return { label: "مرفوض", tone: "bad" };
    case "PAUSED": case "DISABLED": return { label: "موقوف من Meta", tone: "bad" };
    case "NOT_SUBMITTED": return { label: "لم يُرسل للمراجعة", tone: "off" };
    default: return { label: "غير معروف", tone: "off" };
  }
}

/** The usual reasons, in words a manager can act on. */
export function failureReason(code: number): string {
  switch (code) {
    case 131026: return "الرقم لا يستقبل رسائل واتساب";
    case 131049: return "حدّت Meta من رسائل العروض لهذا الشخص";
    case 131050: return "أوقف الشخص رسائل العروض";
    case 132001: return "القالب غير موجود أو غير معتمد";
    case 131042: return "مشكلة في وسيلة الدفع لدى Meta";
    case 190: return "رمز الوصول منتهٍ أو ملغى";
    case 130429: case 131056: case 80007: return "تجاوز سرعة الإرسال المسموحة";
    case 131031: return "قفلت Meta حساب واتساب";
    case 368: return "قيّدت Meta الحساب مؤقتاً";
    default: return code ? "خطأ من Meta" : "لم يصل رد من Meta";
  }
}

export type Step = { title: string; detail: string; tone: Tone };
/** Order matters: each step needs the one before it. */
export function readiness(o: Pick<Overview, "meta" | "settings">): Step[] {
  const { configured: c, phone, webhookSubscribed, templates, errors } = o.meta;
  const names: [keyof typeof c, string][] = [
    ["accessToken", "رمز الوصول"], ["appSecret", "سر التطبيق"], ["verifyToken", "رمز تحقق Webhook"],
    ["appId", "معرّف التطبيق"], ["businessAccountId", "معرّف حساب واتساب"], ["phoneNumberId", "معرّف الرقم"],
  ];
  const missing = names.filter(([k]) => !c[k]).map(([, n]) => n);
  const approved = templates.filter((t) => t.status === "APPROVED").length;
  const err = (e: MetaError | undefined) => (e ? `رد Meta: خطأ ${e.code || e.status}` : "بانتظار الخطوات السابقة");
  return [
    missing.length
      ? { title: "بيانات الربط", detail: `ينقص: ${missing.join("، ")}`, tone: "bad" }
      : { title: "بيانات الربط", detail: "كلها محفوظة في الخادم", tone: "ok" },
    phone
      ? phone.verification === "VERIFIED"
        ? { title: "رقم الهاتف", detail: "موثّق", tone: "ok" }
        : { title: "رقم الهاتف", detail: "متصل، والرقم غير موثّق بعد", tone: "wait" }
      : { title: "رقم الهاتف", detail: err(errors.phone), tone: errors.phone ? "bad" : "off" },
    webhookSubscribed
      ? { title: "استقبال التحديثات", detail: "التطبيق مشترك في أحداث الحساب", tone: "ok" }
      : { title: "استقبال التحديثات", detail: webhookSubscribed === false ? "التطبيق غير مشترك بعد" : err(errors.webhook), tone: webhookSubscribed === false ? "wait" : errors.webhook ? "bad" : "off" },
    templates.length && approved === templates.length
      ? { title: "القوالب", detail: "كلها معتمدة", tone: "ok" }
      : { title: "القوالب", detail: templates.length ? `${approved} من ${templates.length} معتمدة` : err(errors.templates), tone: templates.length ? "wait" : errors.templates ? "bad" : "off" },
    !o.settings.enabled
      ? { title: "الإرسال", detail: "متوقف", tone: "off" }
      : o.settings.testMode
        ? { title: "الإرسال", detail: "تجريبي: لحسابات الإدارة فقط", tone: "wait" }
        // Meta can say BLOCKED while messages still arrive (seen 2026-12-26), so this is a warning, never "stopped".
        : o.meta.health?.status === "BLOCKED"
          ? { title: "الإرسال", detail: "مفتوح للعملاء، ولدى Meta متطلبات ناقصة", tone: "wait" }
          : { title: "الإرسال", detail: "يعمل للعملاء", tone: "ok" },
  ];
}

export const usd = (n: number) => `$${n.toFixed(n > 0 && n < 1 ? 3 : 2)}`;

/** One id per text and month: sending the same offer again finishes it, and never reaches a person twice. */
export function campaignIdFor(text: string, now = new Date()): string {
  let h = 0x811c9dc5;
  for (const ch of text.trim()) h = Math.imul(h ^ ch.codePointAt(0)!, 0x01000193) >>> 0;
  return `m${now.toISOString().slice(0, 7).replace("-", "")}-${h.toString(16).padStart(8, "0")}`;
}

/** Same rule as the server: Libyan mobile 091 to 094, in Arabic or Latin digits. Null when it is not one. */
export function testPhone(input: string): string | null {
  let d = input.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/\D/g, "");
  d = d.replace(/^00/, "").replace(/^218/, "").replace(/^0/, "");
  return /^9[1-4]\d{7}$/.test(d) ? `0${d}` : null;
}

/** Same limits as the server. Returns the message to show, or null. */
export function noteError(note: string): string | null {
  const n = note.trim().length;
  return n < 5 ? "اكتب المطلوب بوضوح (5 أحرف على الأقل)" : n > 200 ? "النص أطول من 200 حرف" : null;
}
