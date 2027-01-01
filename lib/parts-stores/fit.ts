/**
 * The cars a part fits: reading what a seller writes, and comparing it with a buyer's car. Pure.
 * The same rules run in the app (part_fit.dart) and on the website (a copy of this file), on the cases of the
 * contract. Nothing is guessed: what cannot be compared is "unknown", never a match.
 */
import { CAR_MODELS } from "./carModels";

export interface CarLine { brandId: string; modelId: string | null; model: string | null; from: number | null; to: number | null }
export interface Car { brandId: string | null; modelId: string | null; model: string | null; year: number | null }
export type Fit = "confirmed" | "partial" | "unknown" | "mismatch";
export interface ParsedCars { cars: CarLine[]; universal: boolean; errors: string[]; warnings: string[] }

export const FITS: readonly Fit[] = ["confirmed", "partial", "unknown", "mismatch"];
export const YEAR_MIN = 1950, YEAR_MAX = 2035, CARS_MAX = 20;
const MODEL_TEXT_MAX = 40;
const UNIVERSAL = "كل السيارات";

const LETTERS: Record<string, string> = { "أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ة": "ه", "ى": "ي", "é": "e", "è": "e", "ë": "e", "š": "s" };

/** Arabic and Persian digits as 0-9. */
export const latinDigits = (s: string): string =>
  s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));

/** For comparing: small letters, one form of each Arabic letter, no marks; anything else is a space. */
export function normalize(s: string): string {
  return latinDigits(s.toLowerCase())
    .replace(/[\u064B-\u065F\u0640]/g, "")
    .replace(/[أإآٱةىéèëš]/g, (c) => LETTERS[c])
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
const keyOf = (s: string) => normalize(s).replace(/ /g, "");

const BRANDS = new Map<string, string>(), twice = new Set<string>();
const MODELS = new Map<string, Map<string, string>>();
for (const [id, b] of Object.entries(CAR_MODELS)) {
  for (const n of [id, ...b.names]) {
    const k = keyOf(n);
    if (BRANDS.has(k) && BRANDS.get(k) !== id) twice.add(k);
    BRANDS.set(k, id);
  }
  MODELS.set(id, new Map(b.models.flatMap((m) => m.names.map((n) => [keyOf(n), m.id] as const))));
}
for (const k of twice) BRANDS.delete(k); // a name two makers share says nothing

export const findBrand = (text: string): string | null => BRANDS.get(keyOf(text)) ?? null;
export const findModel = (brandId: string, text: string): string | null => MODELS.get(brandId)?.get(keyOf(text)) ?? null;
export const brandName = (id: string): string => CAR_MODELS[id]?.names[0] ?? id;
export const modelName = (brandId: string, modelId: string): string =>
  CAR_MODELS[brandId]?.models.find((m) => m.id === modelId)?.names[0] ?? modelId;

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** Up to 3 names that are written almost like [text]. */
export function suggestModels(brandId: string, text: string): string[] {
  const k = keyOf(text), near = Math.max(1, Math.floor(k.length / 3));
  return (CAR_MODELS[brandId]?.models ?? [])
    .map((m) => ({ name: m.names[0], d: Math.min(...m.names.map((n) => distance(k, keyOf(n)))) }))
    .filter((m) => m.d <= near)
    .sort((a, b) => a.d - b.d)
    .slice(0, 3)
    .map((m) => m.name);
}

/** The brand at the start of a line, the longest name first, and the text after it. */
function splitBrand(line: string): [string | null, string] {
  const words = line.trim().split(/\s+/);
  for (let n = Math.min(3, words.length); n > 0; n--) {
    const id = findBrand(words.slice(0, n).join(" "));
    if (id) return [id, words.slice(n).join(" ")];
  }
  return [null, line.trim()];
}

const Y = "((?:19|20)\\d{2})", TO = "\\s*(?:[-–—]|الى|إلى|حتى|\\bto\\b)\\s*";
const RANGE = new RegExp(`^(.*?)(?:^|\\s)(?:من\\s+)?${Y}${TO}${Y}$`, "u");
const SINCE = new RegExp(`^(.*?)(?:^|\\s)(?:من\\s+)?${Y}\\s*(?:[-–—+]|فما فوق|وما فوق)$`, "u");
const UNTIL = new RegExp(`^(.*?)(?:^|\\s)(?:[-–—]|الى|إلى|حتى)\\s*${Y}$`, "u");
const SINGLE = new RegExp(`^(.*?)(?:^|\\s)${Y}$`, "u");

/** Model text and years. A model that is itself a year («بيجو 2008») is a model when nothing follows it. */
function splitYears(brandId: string, rest: string): { model: string; from: number | null; to: number | null } {
  const text = latinDigits(rest).trim();
  if (!text || findModel(brandId, text)) return { model: text, from: null, to: null };
  let m = RANGE.exec(text);
  if (m) return { model: m[1].trim(), from: Number(m[2]), to: Number(m[3]) };
  if ((m = SINCE.exec(text))) return { model: m[1].trim(), from: Number(m[2]), to: null };
  if ((m = UNTIL.exec(text))) return { model: m[1].trim(), from: null, to: Number(m[2]) };
  if ((m = SINGLE.exec(text))) return { model: m[1].trim(), from: Number(m[2]), to: Number(m[2]) };
  return { model: text, from: null, to: null };
}

/** «تويوتا كامري 2015-2020؛ كيا ريو 2012», or «كل السيارات». Lines with an error are not in [cars]. */
export function parseCars(text: string): ParsedCars {
  const out: ParsedCars = { cars: [], universal: false, errors: [], warnings: [] };
  const lines = text.split(/[؛;،,\n\r]+/).map((l) => l.trim().replace(/\s+/g, " ")).filter(Boolean);
  const all = lines.filter((l) => ["كل السيارات", "جميع السيارات", "كل السيارت", "all cars", "universal"].some((u) => keyOf(u) === keyOf(l)));
  if (all.length) {
    if (lines.length > 1) out.errors.push(`اكتب «${UNIVERSAL}» وحدها، أو اكتب السيارات دونها`);
    else out.universal = true;
    return out;
  }
  for (const line of lines) {
    const [brandId, rest] = splitBrand(line);
    if (!brandId) {
      out.errors.push(`«${line.slice(0, 60)}»: الماركة غير معروفة. اكتب الماركة ثم الموديل ثم السنوات، مثل: تويوتا كامري 2015-2020`);
      continue;
    }
    const { model, from, to } = splitYears(brandId, rest);
    if ([from, to].some((y) => y !== null && (y < YEAR_MIN || y > YEAR_MAX)) || (from !== null && to !== null && from > to)) {
      out.errors.push(`«${line.slice(0, 60)}»: السنوات غير صحيحة. اكتب الأقدم أولاً، مثل: 2015-2020`);
      continue;
    }
    const modelId = model ? findModel(brandId, model) : null;
    if (model && !modelId) {
      const near = suggestModels(brandId, model);
      out.warnings.push(`الموديل «${model.slice(0, MODEL_TEXT_MAX)}» ليس في قائمة ${brandName(brandId)}.${near.length ? ` هل تقصد: ${near.join("، ")}؟` : ""}`);
    }
    const entry: CarLine = { brandId, modelId, model: model && !modelId ? model.slice(0, MODEL_TEXT_MAX) : null, from, to };
    if (!out.cars.some((c) => JSON.stringify(c) === JSON.stringify(entry))) out.cars.push(entry);
  }
  if (out.cars.length > CARS_MAX) out.errors.push(`لكل قطعة ${CARS_MAX} سيارة على الأكثر`);
  return out;
}

export function formatCar(c: CarLine): string {
  const model = c.modelId ? modelName(c.brandId, c.modelId) : c.model ?? "";
  const brand = brandName(c.brandId);
  const named = model && splitBrand(model)[0] === c.brandId && splitBrand(model)[1] !== ""; // «مازدا 3» names its maker already
  const years = c.from !== null && c.from === c.to ? `${c.from}` : c.from !== null || c.to !== null ? `${c.from ?? ""}-${c.to ?? ""}` : "";
  return [named ? "" : brand, model, years].filter(Boolean).join(" ");
}

export const formatCars = (cars: CarLine[], universal: boolean): string => (universal ? UNIVERSAL : cars.map(formatCar).join("؛ "));

/** Words after a model name that say how the car is equipped, not which car it is. «سبورت» is not one: a Pajero Sport is another car. */
const TRIMS = new Set(["se", "le", "xle", "xse", "sel", "xl", "limited", "ltd", "gl", "gls", "glx", "lx", "ex", "exl", "lt", "ls", "ltz", "sr", "sr5", "sv", "sl", "s", "gt", "premium", "base", "touring", "platinum", "hybrid", "هايبرد", "فل", "فول", "نص", "ستاندر", "اوتوماتيك", "عادي"]);

/** A buyer's car from names as they are stored with it, in either language. */
export function carOf(brand: string, model: string | null | undefined, year: number | null | undefined): Car {
  const brandId = findBrand(brand) ?? splitBrand(brand)[0];
  const text = (model ?? "").trim();
  let modelId: string | null = null;
  if (brandId && text) {
    const [named, rest] = splitBrand(text);
    const words = (named === brandId && rest && !findModel(brandId, text) ? rest : text).split(/\s+/);
    while (words.length && !modelId) {
      modelId = findModel(brandId, words.join(" "));
      if (modelId || !TRIMS.has(normalize(words[words.length - 1]))) break;
      words.pop();
    }
  }
  return { brandId, modelId, model: text && !modelId ? text : null, year: year ?? null };
}

export function lineFit(line: CarLine, car: Car): Fit {
  if (!car.brandId) return "unknown";
  if (line.brandId !== car.brandId) return "mismatch";
  if (line.modelId && car.modelId && line.modelId !== car.modelId) return "mismatch";
  if (car.year !== null && ((line.from !== null && car.year < line.from) || (line.to !== null && car.year > line.to))) return "mismatch";
  const declared = line.modelId ?? line.model, mine = car.modelId ?? car.model;
  if (!declared || !mine) return "partial";
  const same = line.modelId && car.modelId ? true : !line.modelId && !car.modelId && keyOf(declared) === keyOf(mine);
  if (!same) return "unknown";
  return car.year !== null && (line.from !== null || line.to !== null) ? "confirmed" : "partial";
}

/** The best of its lines. A part for every car, or with no car declared, stays "unknown": it is not said to fit this one. */
export function itemFit(item: { cars: CarLine[]; universal: boolean }, car: Car): Fit {
  if (item.universal || !item.cars.length) return "unknown";
  return FITS[Math.min(...item.cars.map((l) => FITS.indexOf(lineFit(l, car))))];
}

/** What a part is found by: b:{brand}, and c:{brand}:{model}:{year} for every declared year of a known model. */
export function fitKeys(cars: CarLine[]): string[] {
  const keys = new Set<string>();
  for (const c of cars) {
    keys.add(`b:${c.brandId}`);
    if (!c.modelId || (c.from === null && c.to === null)) continue;
    for (let y = c.from ?? Math.max(YEAR_MIN, (c.to as number) - 30); y <= (c.to ?? YEAR_MAX); y++) keys.add(`c:${c.brandId}:${c.modelId}:${y}`);
  }
  return [...keys];
}

/** The key of parts confirmed for [car]; null when its model or year is not known. */
export const carKey = (car: Car): string | null => (car.brandId && car.modelId && car.year !== null ? `c:${car.brandId}:${car.modelId}:${car.year}` : null);
