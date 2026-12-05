const test = require("node:test");
const { equal } = require("node:assert/strict");
const { callableErrorText } = require("../../.unit-build/callable-error.js");

const NEED_HTTPS = "الرابط الخارجي يجب أن يبدأ بـ https://";
const S3 = "تغيّر البانر منذ فتحته. أعد فتحه";
const NETWORK = "تحقّق من الاتصال بالإنترنت ثم أعد المحاولة.";

test("an Arabic message that contains a colon comes back whole", () => {
  equal(callableErrorText({ code: "functions/invalid-argument", message: NEED_HTTPS }), NEED_HTTPS);
});

test("an Arabic message without a prefix comes back unchanged", () => {
  equal(callableErrorText({ code: "functions/failed-precondition", message: S3 }), S3);
});

test("a leading Latin 'Name: ' prefix is stripped", () => {
  equal(callableErrorText({ message: "FirebaseError: نص عربي" }), "نص عربي");
  equal(callableErrorText({ message: "INTERNAL: نص عربي" }), "نص عربي");
  equal(callableErrorText({ message: `Error: ${NEED_HTTPS}` }), NEED_HTTPS);
});

test("code mappings are unchanged", () => {
  equal(
    callableErrorText({ code: "functions/permission-denied", message: "Missing or insufficient permissions." }),
    "صلاحية إدارية مطلوبة"
  );
  equal(callableErrorText({ code: "functions/unauthenticated", message: "" }), "يجب تسجيل الدخول");
  equal(callableErrorText({ code: "functions/unavailable", message: "unavailable" }), NETWORK);
  equal(callableErrorText({ code: "functions/deadline-exceeded", message: "" }), NETWORK);
  equal(callableErrorText({ code: "functions/internal", message: "internal" }), "تعذّر تنفيذ الطلب. تحقّق من اتصالك وحاول مجدداً.");
  equal(callableErrorText(null), "تعذّر تنفيذ الطلب. تحقّق من اتصالك وحاول مجدداً.");
});
