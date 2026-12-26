import type { CategoryPolicy, Plan, PostSettings, PromptSettings, Templates, TenantSettings } from "@/types";

export const DEFAULT_POLICY: CategoryPolicy = {
  price_inquiry: "auto", availability_inquiry: "auto", location_inquiry: "auto", phone_number_request: "auto",
  vehicle_details: "auto", app_download: "auto", purchase_intent: "review", complaint: "review", unknown: "review",
  spam: "ignore", offensive_content: "ignore",
};

/** A placeholder with no verified value makes the whole template unusable: nothing is ever invented. */
export const DEFAULT_TEMPLATES: Templates = {
  price: { ar: "أهلاً بك، سعر {title} هو {price} د.ل. التفاصيل: {url}", en: "Hello, the price of {title} is {price} LYD. Details: {url}" },
  price_unavailable: { ar: "أهلاً بك، السعر غير محدد حالياً. تواصل معنا على {phone} وسنفيدك.", en: "Hello, the price is not set yet. Call us on {phone} and we will help." },
  available: { ar: "أهلاً بك، {title} ما زالت متوفرة. التفاصيل: {url}", en: "Hello, {title} is still available. Details: {url}" },
  reserved: { ar: "أهلاً بك، {title} محجوزة حالياً.", en: "Hello, {title} is currently reserved." },
  sold: { ar: "أهلاً بك، تم بيع هذه السيارة. تابعنا للمزيد من العروض.", en: "Hello, this car has been sold. Follow us for more offers." },
  location: { ar: "أهلاً بك، الموقع: {location}.", en: "Hello, the location is {location}." },
  phone: { ar: "أهلاً بك، يمكنك التواصل معنا على {phone}.", en: "Hello, you can reach us on {phone}." },
  details: { ar: "أهلاً بك، كل تفاصيل {title} هنا: {url}", en: "Hello, all details of {title} are here: {url}" },
  app_download: { ar: "أهلاً بك، يمكنك تحميل التطبيق من هنا: {app_url}", en: "Hello, you can download the app here: {app_url}" },
};

export const DEFAULT_SETTINGS: TenantSettings = {
  emergencyStop: false,
  ai: { enabled: false, dailyLimitUsd: 0.5, monthlyLimitUsd: 5 },
  retentionDays: 90,
  allowedDomains: [],
  shareListingPhone: false,
  replyAll: false,
  privatePrice: false,
  listingSource: "none",
};

export const DEFAULT_PROMPT: PromptSettings = {
  businessName: "", description: "", phone: "", address: "", hours: "", website: "", appUrl: "",
  tone: "ودود ومهني ومختصر", instructions: "", templates: DEFAULT_TEMPLATES, generalReply: "", version: 1,
};

export const DEFAULT_POST: PostSettings = {
  enabled: null, template: "", useKeywords: true, useAi: true, requireApproval: false, maxReplies: null,
  intents: ["price_inquiry", "availability_inquiry", "location_inquiry", "phone_number_request", "vehicle_details", "app_download"],
  vehicleName: "", price: null, listingUrl: "",
};

/** Proposed plans. The platform administrator edits them from the dashboard. */
export const DEFAULT_PLANS: Record<string, Plan> = {
  starter: { name: { ar: "البداية", en: "Starter" }, maxAccounts: 1, maxCommentsPerMonth: 1000, maxMembers: 1, aiEnabled: false, aiMonthlyLimitUsd: 0, advancedAnalytics: false, order: 1 },
  business: { name: { ar: "الأعمال", en: "Business" }, maxAccounts: 3, maxCommentsPerMonth: 5000, maxMembers: 3, aiEnabled: true, aiMonthlyLimitUsd: 5, advancedAnalytics: false, order: 2 },
  enterprise: { name: { ar: "المؤسسات", en: "Enterprise" }, maxAccounts: 10, maxCommentsPerMonth: 20000, maxMembers: 15, aiEnabled: true, aiMonthlyLimitUsd: 20, advancedAnalytics: true, order: 3 },
};

/** Automatic mode, when the answer is not in the facts. True for every business: it promises only a conversation. */
export const HANDOFF_REPLY = { ar: "أهلاً بك، راسلنا على الخاص ونجاوبك على كل استفساراتك.", en: "Hello, please send us a private message and we will answer your questions." };

/** Published only after the private message has really gone out. */
export const PRIVATE_SENT_REPLY = { ar: "أهلاً بك، تم إرسال السعر على الخاص.", en: "Hello, we sent you the price in a private message." };
/** Meta accepts a private reply for seven days after the comment. */
export const PRIVATE_REPLY_MS = 7 * 864e5;

export const REPLY_MAX_CHARS = 500;
/** Automatic replies to one person on one post in 24 hours. Stops loops with other bots. */
export const MAX_AUTO_REPLIES_PER_AUTHOR = 3;
