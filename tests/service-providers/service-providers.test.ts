// F09 — website labels/limits match contracts "serviceProviders"; parsing and sorting match the app.
import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "fs";
import * as path from "path";
import { DAY_LABELS, distanceKm, parseProvider, PROVIDER_ACCOUNT_TYPES, SERVICE_CATEGORIES, SERVICE_DAYS, SERVICE_LIMITS, sortProviders, waDigits } from "../../lib/service-providers/core";

const k = JSON.parse(fs.readFileSync(path.join(process.cwd(), "contracts/bratsho_contracts.json"), "utf8")).serviceProviders;
const p = (uid: string, d: Record<string, unknown> = {}) => parseProvider(uid, { name: uid, visible: true, categories: ["mechanic"], ...d });

test("constants match the contract", () => {
  assert.deepEqual(SERVICE_CATEGORIES, Object.fromEntries(k.categories.map((c: any) => [c.id, c.label])));
  assert.deepEqual(SERVICE_DAYS, k.days);
  assert.deepEqual(PROVIDER_ACCOUNT_TYPES, k.providerAccountTypes);
  assert.deepEqual(SERVICE_LIMITS, k.limits);
  assert.deepEqual(Object.keys(DAY_LABELS), SERVICE_DAYS);
});

test("a card parses with logo fallback, services, hours and rating", () => {
  const c = p("a", {
    accountPhoto: "https://x/acc.jpg",
    services: [{ name: "تغيير زيت", price: 35 }, { name: "فحص" }, { price: 3 }],
    hours: { sat: { open: "08:00", close: "17:00" }, fri: { closed: true }, xyz: { closed: true } },
    location: { lat: 32.9, lng: 13.2 },
    rating: { avg: 4.5, count: 2, verifiedCount: 1 },
  });
  assert.equal(c.logo, "https://x/acc.jpg");
  assert.equal(c.ownLogo, null);
  assert.deepEqual(c.services, [{ name: "تغيير زيت", price: 35 }, { name: "فحص", price: null }]);
  assert.deepEqual(Object.keys(c.hours), ["sat", "fri"]);
  assert.equal(c.rating.verifiedCount, 1);
  assert.ok(Math.abs(distanceKm(c, 32.9, 13.3)! - 9.3) < 0.3);
  assert.equal(distanceKm(p("b"), 32.9, 13.2), null);
});

test("sorting: nearest, then verified, then rating — same as the app", () => {
  const list = [
    p("plain"),
    p("far", { location: { lat: 32.1, lng: 20 } }),
    p("best", { rating: { avg: 5, count: 4 } }),
    p("ver", { verified: true, rating: { avg: 3, count: 1 } }),
    p("near", { location: { lat: 32.9, lng: 13.2 } }),
  ];
  assert.deepEqual(sortProviders(list, 32.9, 13.2).map((x) => x.uid), ["near", "far", "ver", "best", "plain"]);
  assert.deepEqual(sortProviders(list.filter((x) => !x.lat)).map((x) => x.uid), ["ver", "best", "plain"]);
});

test("wa.me numbers", () => {
  assert.equal(waDigits("0912345678"), "218912345678");
  assert.equal(waDigits("+218 91 234 5678"), "218912345678");
  assert.equal(waDigits("00218912345678"), "218912345678");
});
