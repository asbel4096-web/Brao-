import { PLACEHOLDERS } from "./placeholders";
import type { Intent, Lang, ListingFacts, PromptSettings, TemplateKey } from "@/types";

export type Values = Record<string, string | null>;
export { PLACEHOLDERS };

export function templateValues(p: PromptSettings, l: ListingFacts | null, shareListingPhone: boolean): Values {
  const num = (n: number | null | undefined) => (n ? n.toLocaleString("en-US") : null);
  return {
    title: l?.title || null, make: l?.make ?? null, model: l?.model ?? null, year: l?.year ? String(l.year) : null,
    price: num(l?.price), mileage: num(l?.mileage), city: l?.city ?? null, url: l?.url ?? null,
    phone: (shareListingPhone && l?.phone) || p.phone || null, location: l?.city || p.address || null,
    app_url: p.appUrl || null, business: p.businessName || null, hours: p.hours || null, website: p.website || null,
  };
}

/** Null when any placeholder has no verified value. */
export function render(template: string, v: Values): string | null {
  let ok = !!template.trim();
  const out = template.replace(/\{([a-z_]+)\}/g, (_, k: string) => { const x = v[k]; if (!x) ok = false; return x ?? ""; });
  return ok ? out.trim() : null;
}

export function templateFor(intent: Intent, l: ListingFacts | null, p: PromptSettings): TemplateKey | null {
  // A sold car is never priced or offered, whatever was asked about it.
  if (l?.availability === "sold" && ["price_inquiry", "availability_inquiry", "vehicle_details", "purchase_intent"].includes(intent)) return "sold";
  switch (intent) {
    case "price_inquiry": return l ? (l.price ? "price" : "price_unavailable") : null;
    case "availability_inquiry": return l ? (l.availability === "reserved" ? "reserved" : "available") : null;
    case "location_inquiry": return l?.city || p.address ? "location" : null;
    case "phone_number_request": return "phone";
    case "vehicle_details": return l ? "details" : null;
    case "app_download": return "app_download";
    default: return null;
  }
}

/** Answers up to two questions from one comment. Null unless every question can be answered from verified facts. */
export function composeReply(intents: Intent[], l: ListingFacts | null, p: PromptSettings, lang: Lang, v: Values): string | null {
  if (!intents.length || intents.length > 2) return null;
  const parts: string[] = [];
  for (const [i, intent] of intents.entries()) {
    const key = templateFor(intent, l, p);
    const text = key && render(p.templates[key][lang] || p.templates[key].ar, v);
    if (!text) return null;
    const next = i === 0 ? text : text.replace(/^(أهلاً بك،|Hello,)\s*/, "");
    // The second sentence now starts the line.
    if (!parts.includes(text) && !parts.includes(next)) parts.push(next.charAt(0).toUpperCase() + next.slice(1));
  }
  return parts.join("\n");
}
