/**
 * F07 — VIN-to-Part (website). Same rules as the app (lib/features/parts_finder/parts_match.dart);
 * both run contracts/bratsho_contracts.json "partsFinder.cases".
 * A part is "compatible" only from what its seller declared (compatibleBrand/compatibleModel/
 * compatibleYear from the app, compatibleCar from the website). Nothing is inferred; no image AI.
 * Pure: no Firebase imports.
 */
import { CAR_BRANDS } from "../car-brands";

export const PART_CATEGORIES = [
  { slug: "car-parts", name: "قطع غيار سيارات" },
  { slug: "truck-parts", name: "قطع غيار شاحنات" },
  { slug: "electric-parts", name: "قطع غيار كهربائية" },
  { slug: "used-parts", name: "قطع غيار مستعملة" },
  { slug: "moto-bus-parts", name: "قطع غيار دراجات نارية وحافلات" },
  { slug: "lighting", name: "إضاءة السيارات" },
  { slug: "body-parts", name: "قطع الهيكل الخارجي" },
  { slug: "suspension-brakes", name: "التعليق والفرامل" },
];
export const PART_CATEGORY_VALUES = PART_CATEGORIES.flatMap((c) => [c.slug, c.name]);
export const COMPATIBILITY_FIELDS = ["compatibleBrand", "compatibleModel", "compatibleYear", "compatibleCar"];
export const PART_FITS = ["confirmed", "partial", "unknown", "mismatch"] as const;
export type PartFit = (typeof PART_FITS)[number];
export const YEAR_MIN = 1950;
export const YEAR_MAX = 2035;
export const PARTS_SEARCH_LIMIT = 200;

export interface FinderCar {
  brandNames: string[];
  modelNames: string[];
  year: number | null;
  engine?: string;
  label?: string;
  vin?: string;
}

/** Every known spelling of a brand: as typed + Arabic/English/aliases from the brand list. */
export function brandVariants(value: string): string[] {
  const v = (value || "").trim();
  const q = v.toLowerCase();
  const b = CAR_BRANDS.find(
    (x) => x.id === q || x.nameEn.toLowerCase() === q || x.nameAr === v || x.aliases.some((a) => a.toLowerCase() === q),
  );
  const out = new Set<string>();
  if (v) out.add(v);
  if (b) [b.nameAr, b.nameEn, ...b.aliases].forEach((s) => out.add(s));
  return [...out].filter((s) => s.trim() && s !== "other" && s !== "أخرى");
}

export function arabicBrandName(value: string): string | null {
  const q = (value || "").trim().toLowerCase();
  const b = CAR_BRANDS.find((x) => x.id === q || x.nameEn.toLowerCase() === q || x.aliases.some((a) => a.toLowerCase() === q));
  return b ? b.nameAr : null;
}

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function normalizeForMatch(s: string): string {
  let out = "";
  for (const raw of (s || "").toLowerCase()) {
    let ch = raw;
    const d = AR_DIGITS.indexOf(ch);
    if (d >= 0) ch = String(d);
    if ("أإآٱ".includes(ch)) ch = "ا";
    if (ch === "ة") ch = "ه";
    if (ch === "ى") ch = "ي";
    const code = ch.codePointAt(0)!;
    if ((code >= 0x064b && code <= 0x065f) || ch === "ـ") continue;
    out += /[\p{L}\p{N}]/u.test(ch) ? ch : " ";
  }
  return out.split(" ").filter(Boolean).join(" ");
}

const tokens = (s: string) => normalizeForMatch(s).split(" ").filter(Boolean);

function containsTokens(hay: string[], needle: string): boolean {
  const n = tokens(needle);
  if (!n.length) return false;
  for (let i = 0; i + n.length <= hay.length; i++) {
    if (n.every((t, k) => hay[i + k] === t)) return true;
  }
  return false;
}

export function parseYears(text: string): [number, number] | null {
  const ys = (normalizeForMatch(text).match(/\d{4}/g) || [])
    .map(Number)
    .filter((y) => y >= YEAR_MIN && y <= YEAR_MAX)
    .sort((a, b) => a - b);
  return ys.length ? [ys[0], ys[ys.length - 1]] : null;
}

const str = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");

export function partFit(fields: Record<string, unknown>, car: FinderCar): PartFit {
  const brandT = str(fields.compatibleBrand).trim();
  const modelT = str(fields.compatibleModel).trim();
  const yearT = str(fields.compatibleYear).trim();
  const carT = str(fields.compatibleCar).trim();
  if (!brandT && !modelT && !yearT && !carT) return "unknown";

  const carTokens = tokens(carT);
  const hits = (hay: string[], names: string[]) => names.some((n) => containsTokens(hay, n));

  let brandOk: boolean | null = null;
  if (brandT) brandOk = hits(tokens(brandT), car.brandNames);
  if (carT && brandOk !== true) brandOk = hits(carTokens, car.brandNames);
  if (brandOk === false) return "mismatch";

  let modelOk: boolean | null = null;
  if (modelT) {
    modelOk = hits(tokens(modelT), car.modelNames);
  } else if (carT) {
    const rest = carTokens
      .filter((t) => !/^\d+$/.test(t))
      .filter((t) => !car.brandNames.some((b) => tokens(b).includes(t)));
    if (rest.length) modelOk = hits(carTokens, car.modelNames);
  }
  if (modelOk === false) return "mismatch";

  const years = parseYears(yearT || carT);
  let yearOk: boolean | null = null;
  if (years && car.year != null) yearOk = car.year >= years[0] && car.year <= years[1];
  if (yearOk === false) return "mismatch";

  if (brandOk && modelOk && yearOk) return "confirmed";
  if (brandOk || modelOk) return "partial";
  return "unknown";
}

export function partNameMatches(fields: Record<string, unknown>, query: string): boolean {
  const q = tokens(query);
  if (!q.length) return true;
  const hay = normalizeForMatch(
    `${str(fields.title)} ${str(fields.partCategory)} ${str(fields.description)} ${str(fields.subcategory)}`,
  );
  return q.every((t) => hay.includes(t));
}

const ORDER: Record<string, number> = { confirmed: 0, partial: 1, unknown: 2 };
const timeOf = (l: Record<string, any>) => {
  const c = l.createdAt;
  if (!c) return 0;
  if (typeof c.toMillis === "function") return c.toMillis();
  if (typeof c.seconds === "number") return c.seconds * 1000;
  return 0;
};

/** Confirmed first, then partial, then undeclared; parts contradicting the car are dropped. */
export function rankParts<T extends Record<string, any>>(items: T[], car: FinderCar, partName: string) {
  const out: { listing: T; fit: PartFit }[] = [];
  for (const l of items) {
    if (!partNameMatches(l, partName)) continue;
    const fit = partFit(l, car);
    if (fit !== "mismatch") out.push({ listing: l, fit });
  }
  return out.sort((a, b) => ORDER[a.fit] - ORDER[b.fit] || timeOf(b.listing) - timeOf(a.listing));
}
