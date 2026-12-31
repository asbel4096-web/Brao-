/**
 * Monthly packages of offices and companies. Same values as contracts/bratsho_contracts.json → realEstate.packages; the
 * server checks again. Names, prices and quotas come from the admins, never from code. Pure code.
 */
import { has, isObj, millis, missing, str, type Doc } from "./core";
import { problemsOf, textProblem } from "./requests";

export const PACKAGE_DAYS = 30;
/** How long one use of the quota features a listing. */
export const PACKAGE_FEATURE_DAYS = 3;
export const PACKAGE_LIMITS = {
  max: 6, nameMin: 2, nameMax: 40, priceMax: 100000, featuredMax: 200, priorityMax: 5, noteMin: 5, noteMax: 500,
};
/**
 * Where a package is bought. Kept out of /real-estate/: phones open those addresses in the app, which must not sell
 * anything. /real-estate/package, which the notices name, shows what is left.
 */
export const BUY_PACKAGE_PATH = "/office-package";
export const PACKAGE_PATH = "/real-estate/package";

/** Problems of one package: field → code. */
export function validatePackage(d: Doc): Record<string, string> {
  const whole = (v: unknown, min: number, max: number) =>
    missing(v) || v === "" ? "required" : !Number.isInteger(v) ? "invalid" : (v as number) < min || (v as number) > max ? "out_of_range" : null;
  return problemsOf({
    name: textProblem(d.name, PACKAGE_LIMITS.nameMin, PACKAGE_LIMITS.nameMax, true),
    price: whole(d.price, 1, PACKAGE_LIMITS.priceMax),
    featured: whole(d.featured, 0, PACKAGE_LIMITS.featuredMax),
    priority: whole(d.priority, 0, PACKAGE_LIMITS.priorityMax),
  });
}

export interface OfficePackage { id: string; name: string; price: number; featured: number; priority: number; active: boolean }

/** The list in config/realEstatePackages; a broken entry is left out. */
export const parsePackages = (config: unknown): OfficePackage[] =>
  (isObj(config) && Array.isArray(config.packages) ? config.packages : [])
    .filter((d): d is Doc => isObj(d) && has(d, "id") && str(d.id) !== "" && !Object.keys(validatePackage(d)).length)
    .map((d) => ({
      id: str(d.id), name: str(d.name).trim(), price: d.price as number, featured: d.featured as number, priority: d.priority as number, active: d.active === true,
    }));

/** 30 days of a package, with the terms it had when it was bought. */
export interface PackagePeriod { packageId: string; name: string; featured: number; left: number; startsAt: number; until: number }

/** `real_estate_subscriptions/{uid}`: the running period, and at most one that starts after it. */
export function parsePeriods(d: Doc): PackagePeriod[] {
  const count = (v: unknown) => (Number.isInteger(v) && (v as number) > 0 ? (v as number) : 0);
  return (Array.isArray(d.periods) ? d.periods : []).filter(isObj).flatMap((p) => {
    const startsAt = millis(p.startsAt), until = millis(p.until), featured = count(p.featured);
    return startsAt === null || until === null ? []
      : [{ packageId: str(p.packageId), name: str(p.name), featured, left: Math.max(0, featured - count(p.used)), startsAt, until }];
  }).sort((a, b) => a.startsAt - b.startsAt);
}
/** The one that runs now, then the one after it. */
export const periodsNow = (all: PackagePeriod[], now: number): [PackagePeriod | null, PackagePeriod | null] => {
  const left = all.filter((p) => p.until > now);
  return [left[0] ?? null, left[1] ?? null];
};

/** Offices with a package: a higher priority first, those of the same one in a new order each time. */
export function orderOffices<T extends { packagePriority: number }>(offices: T[], random: () => number = Math.random): T[] {
  return offices.map((o) => ({ o, r: random() })).sort((a, b) => b.o.packagePriority - a.o.packagePriority || a.r - b.r).map((x) => x.o);
}
