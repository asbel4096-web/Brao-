import { test } from "node:test";
import assert from "node:assert/strict";
import { providerOtpErrorMessage } from "../../lib/provider-otp-core";

test("the server's Arabic message is shown as is", () => {
  const m = "رمز التحقق غير صحيح.";
  assert.equal(providerOtpErrorMessage({ code: "functions/permission-denied", message: m }), m);
});

test("technical English errors become a clear Arabic connection message", () => {
  for (const e of [{ code: "functions/internal", message: "internal" }, new Error("Failed to fetch"), null, undefined]) {
    assert.match(providerOtpErrorMessage(e), /تعذّر الاتصال بالخادم/);
  }
});
