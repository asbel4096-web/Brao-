/** Facts a reply may contain. Shared by the engine and the rule editor. */
export const PLACEHOLDERS = ["title", "make", "model", "year", "price", "mileage", "city", "url", "phone", "location", "app_url", "business", "hours", "website", "customer_name", "vehicle_name", "listing_url"] as const;
/** The four offered for post templates. */
export const POST_PLACEHOLDERS = ["customer_name", "vehicle_name", "price", "listing_url"] as const;

export const NAME_TOKEN = "{customer_name}";
/**
 * The commenter's name is never stored. Replies are saved with the token, and the name replaces it only in the text sent to the platform.
 * Without a name the token goes, together with the space before it.
 */
export function fillName(text: string, name: string | null): string {
  if (!text.includes(NAME_TOKEN)) return text;
  if (name) return text.split(NAME_TOKEN).join(name);
  return text.replace(/[ \t]*\{customer_name\}/g, "").replace(/^[\s،,:!.-]+/, "").trim();
}
