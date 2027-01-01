import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { isGuestAllowed } from "../../lib/guest-access";
import { categories } from "../../lib/categories";

test("guests read public pages", () => {
  for (const p of ["/", "/listings", "/listings/abc", "/cars", "/cars/tripoli", "/cars/brand/kia/rio", "/spare-parts/tripoli",
    "/car-services", "/guides/engine-oil-guide", "/traders", "/traders/u1", "/@noor.motors", "/store/noor", "/categories",
    "/service-providers", "/service-providers/u1", "/reels/watch/r1", "/login", "/terms", "/contact"]) assert.ok(isGuestAllowed(p), p);
});

test("private and closed pages still need a sign-in", () => {
  for (const p of ["/admin", "/admin/users", "/wallet", "/messages/x", "/profile", "/my-listings", "/add-listing", "/favorites",
    "/notifications", "/settings", "/real-estate", "/real-estate/x", "/friday-market", "/tow-trucks", "/pricing",
    "/service-providers/edit", "/carsx", "/guidesx"]) assert.ok(!isGuestAllowed(p), p);
});

/** Every page of the site: a real address with "x" in place of each parameter. */
function pages(dir: string, at = ""): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (!statSync(full).isDirectory()) return name === "page.tsx" ? [at || "/"] : [];
    if (name === "api") return [];
    return pages(full, /^\(.*\)$/.test(name) ? at : `${at}/${name.replace(/^\[.*\]$/, "x")}`);
  });
}

test("every page a guest cannot open is kept out of search engines, and no open page is", async () => {
  const { pathToFileURL } = await import("node:url");
  const load = new Function("u", "return import(u)");
  const cfg = (await load(pathToFileURL("next.config.mjs").href)).default;
  const rules = (await cfg.headers()).filter((h: any) => h.headers.some((x: any) => x.key === "X-Robots-Tag"));
  const hidden = (path: string) => rules.some((r: any) => {
    const m = /^(\/electronics|\/parts|\/delivery)?\/:section\((.+)\)\/:path\*$/.exec(r.source);
    if (!m) return r.source === path;
    const rest = path.startsWith(`${m[1] ?? ""}/`) ? path.slice((m[1] ?? "").length) : "";
    return m[2].split("|").includes(rest.split("/")[1]);
  });
  const all = pages("app");
  assert.ok(all.length > 90);
  for (const p of all) {
    const signIn = p === "/login" || p === "/verify-phone";
    assert.equal(hidden(p), signIn || !isGuestAllowed(p), p);
  }
});

test("the categories page imports every icon the categories name", () => {
  const page = readFileSync("app/(public)/categories/page.tsx", "utf8");
  const known = /const ICONS[^{]*\{([^}]*)\}/.exec(page)![1].split(",").map((s) => s.trim());
  for (const c of categories) assert.ok(known.includes(c.icon), c.icon);
});
