import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const json = (f: string) => JSON.parse(readFileSync(`public/.well-known/${f}`, "utf8"));

test("android: the release key may open links, the debug key may not", () => {
  const all = json("assetlinks.json");
  assert.equal(all.length, 1);
  assert.deepEqual(all[0].relation, ["delegate_permission/common.handle_all_urls"]);
  assert.equal(all[0].target.package_name, "com.bratshocar.app");
  const keys: string[] = all[0].target.sha256_cert_fingerprints;
  for (const k of keys) assert.match(k, /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
  assert.ok(keys.includes("3F:F1:8E:F4:4F:0D:CA:61:E8:C6:5E:B8:14:CB:7C:65:B1:D2:59:C8:39:FC:06:FF:E7:4D:F2:AD:A1:15:EE:64"));
  assert.ok(!keys.some((k) => k.startsWith("64:D0:B3:E2")));
});

test("iphone: the same pages as the android manifest", () => {
  const d = json("apple-app-site-association").applinks.details[0];
  assert.deepEqual(d.appIDs, ["F32MBHW677.com.bratshocar.app"]);
  assert.deepEqual(d.components.map((c: { "/": string }) => c["/"]), [
    "/listings/*", "/listing/*", "/traders/*", "/trader/*", "/friday-market/post/*", "/friday-market/product/*",
    "/reels/watch/*", "/real-estate/*", "/electronics/*", "/listings", "/traders", "/friday-market", "/real-estate", "/electronics",
  ]);
});

test("the iphone file is sent as json", async () => {
  const { pathToFileURL } = await import("node:url");
  const load = new Function("u", "return import(u)");
  const cfg = (await load(pathToFileURL("next.config.mjs").href)).default;
  const row = (await cfg.headers()).find((h: { source: string }) => h.source === "/.well-known/apple-app-site-association");
  assert.deepEqual(row.headers, [{ key: "Content-Type", value: "application/json" }]);
});
