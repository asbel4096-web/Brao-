import test from "node:test";
import assert from "node:assert/strict";
import { campaignIdFor, KIND_LABELS, KINDS, noteError, readiness, templateStatus, testPhone, usd, type Overview } from "../../lib/whatsapp/core";

const off = Object.fromEntries(KINDS.map((k) => [k, false])) as Overview["settings"]["kinds"];
const base = (): Pick<Overview, "meta" | "settings"> => ({
  settings: { enabled: false, testMode: true, dailyCap: 500, kinds: off },
  meta: {
    configured: { accessToken: false, appSecret: false, verifyToken: false, appId: false, businessAccountId: false, phoneNumberId: false },
    graphVersion: "v27.0", phone: null, account: null, webhookSubscribed: null, templates: [], errors: {},
  },
});
const tones = (o: Pick<Overview, "meta" | "settings">) => readiness(o).map((s) => s.tone);

test("nothing configured: only the first step is a problem, the rest wait", () => {
  assert.deepEqual(tones(base()), ["bad", "off", "off", "off", "off"]);
});

test("ready only when every step is done, and never green in test mode", () => {
  const o = base();
  Object.keys(o.meta.configured).forEach((k) => { (o.meta.configured as any)[k] = true; });
  o.meta.phone = { number: "+1", name: "x", quality: "GREEN", verification: "VERIFIED", nameStatus: null };
  o.meta.webhookSubscribed = true;
  o.meta.templates = [{ kind: "otp", name: "n", category: "AUTHENTICATION", status: "APPROVED", metaCategory: null, rejectedReason: null }];
  o.settings.enabled = true;
  assert.deepEqual(tones(o), ["ok", "ok", "ok", "ok", "wait"]);
  o.settings.testMode = false;
  assert.deepEqual(tones(o), ["ok", "ok", "ok", "ok", "ok"]);
  o.meta.templates[0].status = "PENDING";
  assert.equal(tones(o)[3], "wait");
});

test("open requirements at Meta keep the last step from being green, but never call it stopped", () => {
  const o = base();
  o.meta.health = { status: "BLOCKED", reasons: [] };
  assert.equal(readiness(o)[4].tone, "off");
  o.settings.enabled = true;
  o.settings.testMode = false;
  assert.equal(readiness(o)[4].tone, "wait");
  o.meta.health.status = "AVAILABLE";
  assert.equal(readiness(o)[4].tone, "ok");
});

test("a Meta error is shown with its code", () => {
  const o = base();
  o.meta.errors.phone = { code: 190, status: 401 };
  assert.match(readiness(o)[1].detail, /190/);
  assert.equal(readiness(o)[1].tone, "bad");
});

test("labels, statuses, amounts and the note limits", () => {
  for (const k of KINDS) assert.ok(KIND_LABELS[k].title);
  const d = new Date("2026-12-25T10:00:00Z");
  assert.match(campaignIdFor("عرض", d), /^m202612-[0-9a-f]{8}$/);
  assert.equal(campaignIdFor("عرض ", d), campaignIdFor("عرض", d));
  assert.notEqual(campaignIdFor("عرض 2", d), campaignIdFor("عرض", d));
  assert.equal(templateStatus("APPROVED").tone, "ok");
  assert.equal(templateStatus("SOMETHING_NEW").tone, "off");
  assert.deepEqual([usd(0), usd(0.004), usd(22.5)], ["$0.00", "$0.004", "$22.50"]);
  assert.ok(noteError("abc") && noteError("x".repeat(201)));
  assert.equal(noteError("صورة العداد"), null);
});

test("test number: Libyan mobiles only, in any usual spelling", () => {
  for (const ok of ["0910000001", "910000001", "+218 91 000 0001", "00218910000001", "٠٩١٠٠٠٠٠٠١"]) assert.equal(testPhone(ok), "0910000001");
  for (const bad of ["", "091", "0610000001", "+201000000000", "09100000011"]) assert.equal(testPhone(bad), null);
});
