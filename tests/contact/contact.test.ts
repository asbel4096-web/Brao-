import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { callHref, resolveContact, resolveOwnContact, storyNumbers, whatsappHref, withTimeout } from "../../lib/contact-core";

// Invented numbers.
const PUBLIC = { phone: "0910000001", whatsapp: "0910000002" };
const STORED = { ownerId: "u1", phone: "0920000001", whatsapp: "" };
const never = async () => assert.fail("no request expected");
const failing = (code: string) => async () => { throw Object.assign(new Error(code), { code }); };

test("the contact document wins over the public fields", async () => {
  assert.deepEqual(await resolveContact(true, async () => STORED, PUBLIC), { phone: "0920000001", whatsapp: "" });
});

test("no contact document yet: the public fields are used, numeric values too", async () => {
  assert.deepEqual(await resolveContact(true, async () => null, PUBLIC), PUBLIC);
  assert.deepEqual(await resolveContact(true, async () => null, { phone: 910000001, whatsapp: null }), { phone: "910000001", whatsapp: "" });
  assert.deepEqual(await resolveContact(true, async () => null, {}), { phone: "", whatsapp: "" });
});

test("signed out: nothing, and no request", async () => {
  assert.deepEqual(await resolveContact(false, never, PUBLIC), { phone: "", whatsapp: "" });
});

test("a lost connection is an error, never 'no number'", async () => {
  await assert.rejects(resolveContact(true, failing("unavailable"), PUBLIC), /unavailable/);
  await assert.rejects(resolveContact(true, failing("permission-denied"), {}), /permission-denied/);
});

test("rules without the contact collections do not take the numbers away", async () => {
  assert.deepEqual(await resolveContact(true, failing("permission-denied"), PUBLIC), PUBLIC);
});

test("an owner's form starts from what they last saved, then from the contact document", async () => {
  assert.deepEqual(await resolveOwnContact(never, PUBLIC), PUBLIC);
  assert.deepEqual(await resolveOwnContact(never, { phone: "", whatsapp: "0910000002" }), { phone: "", whatsapp: "0910000002" });
  assert.deepEqual(await resolveOwnContact(async () => STORED, {}), { phone: "0920000001", whatsapp: "" });
  await assert.rejects(resolveOwnContact(failing("unavailable"), {}), /unavailable/);
});

test("links: WhatsApp falls back to the phone, a call never goes to a WhatsApp-only number", () => {
  assert.equal(whatsappHref(PUBLIC), "https://wa.me/218910000002");
  assert.equal(whatsappHref(STORED), "https://wa.me/218920000001");
  assert.equal(whatsappHref({ phone: "", whatsapp: "" }), "");
  assert.equal(callHref(STORED), "tel:0920000001");
  assert.equal(callHref({ phone: "", whatsapp: "0910000002" }), "");
});

test("stories: app stories keep the number at the top, older website ones in payload", () => {
  assert.deepEqual(storyNumbers({ phone: "0910000001", payload: { phone: "x", whatsapp: "y" } }), { phone: "0910000001", whatsapp: undefined });
  assert.deepEqual(storyNumbers({ payload: PUBLIC }), PUBLIC);
  assert.deepEqual(storyNumbers({}), { phone: undefined, whatsapp: undefined });
});

test("no screen that shows a seller's number builds the link from the public document", () => {
  const files = ["components/listing-card.tsx", "components/listing-details.tsx", "components/sponsored-spotlight.tsx",
    "components/community/post-card.tsx", "components/stories/story-viewer.tsx", "components/tow-trucks/tow-truck-card.tsx",
    "components/tow-trucks/nearest-tow-card.tsx", "components/tow-trucks/favorites-strip.tsx", "components/tow-trucks/mini-map.tsx",
    "app/(public)/parts-finder/page.tsx", "app/(public)/tow-trucks/page.tsx", "app/(public)/tow-trucks/[id]/page.tsx",
    "app/(public)/friday-market/[itemId]/page.tsx"];
  for (const f of files) assert.doesNotMatch(readFileSync(f, "utf8"), /`tel:|"tel:|https:\/\/wa\.me|waLink\(/, f);
});

test("a read that never answers ends as an error", async () => {
  await assert.rejects(withTimeout(() => new Promise(() => {}), 20)(), /timeout/);
  assert.equal(await withTimeout(async () => 7, 1000)(), 7);
});
