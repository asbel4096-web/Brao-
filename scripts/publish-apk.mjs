#!/usr/bin/env node
/**
 * نشر APK جديد إلى Cloudflare R2 دون إعادة نشر الموقع.
 *
 *   node scripts/publish-apk.mjs <path\to\app.apk> [--note "..."]... [--upload]
 *
 * دون --upload يفحص الملف ويطبع latest.json فقط. الرفع يتطلّب `npx wrangler login` مرة واحدة.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, mkdtempSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const PACKAGE_ID = "com.bratshocar.app";
// بصمة مفتاح الإصدار (ليست سرّاً). أي APK موقّع بغيره يُرفض: لن يقبله الهاتف كتحديث.
const SIGNER_SHA256 = "3ff18ef44f0dca61e8c65eb814cb7c65b1d259c839fc06ffe74df2ada115ee64";
const BUCKET = process.env.R2_BUCKET || "bratsho-downloads";
const BASE_URL = (process.env.APP_DOWNLOAD_BASE_URL || "https://downloads.bratshocar.com").replace(/\/$/, "");
// wrangler 3 يعمل على Node 20 ويرفع إلى الحساب الحقيقي افتراضياً (v4 يطلب Node 22).
const WRANGLER = "wrangler@3.114.17";
const WRANGLER_MAX_BYTES = 315 * 1000 * 1000;

const fail = (msg) => {
  console.error(`✗ ${msg}`);
  process.exit(1);
};

const args = process.argv.slice(2);
const upload = args.includes("--upload");
// أول نشر فقط: النطاق لم يُربط بعد فلا يوجد latest.json نقارن به.
const first = args.includes("--first");
const notes = args.flatMap((a, i) => (a === "--note" && args[i + 1] ? [args[i + 1]] : []));
const apkArg = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--note");
if (!apkArg) fail('الاستعمال: node scripts/publish-apk.mjs <app.apk> [--note "..."] [--upload]');
const apk = resolve(apkArg);

const sdk = process.env.ANDROID_HOME || join(process.env.LOCALAPPDATA || "", "Android", "Sdk");
const buildTools = readdirSync(join(sdk, "build-tools")).sort((a, b) =>
  a.localeCompare(b, undefined, { numeric: true }),
);
const toolDir = join(sdk, "build-tools", buildTools.at(-1));

const quote = (s) => `"${s}"`;
function run(cmd, cmdArgs, opts = {}) {
  // "npx" بين علامتي تنصيص يكسر npx.cmd على ويندوز (يبحث عن npm داخل المجلد الحالي).
  const program = /[\\/ ]/.test(cmd) ? quote(cmd) : cmd;
  const r = spawnSync([program, ...cmdArgs.map(quote)].join(" "), {
    shell: true,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    ...opts,
  });
  if (r.status !== 0) fail(`فشل الأمر: ${cmd}\n${r.stderr || r.stdout || ""}`);
  return r.stdout || "";
}

const win = process.platform === "win32";
const badging = run(join(toolDir, win ? "aapt2.exe" : "aapt2"), ["dump", "badging", apk]);
const certs = run(join(toolDir, win ? "apksigner.bat" : "apksigner"), ["verify", "--print-certs", apk]);

const pkg = badging.match(/^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/m);
if (!pkg) fail("تعذّرت قراءة بيانات الحزمة");
const [, name, code, versionName] = pkg;
const minSdk = Number(badging.match(/^(?:sdkVersion|minSdkVersion):'(\d+)'/m)?.[1]);
const signers = [...certs.matchAll(/certificate SHA-256 digest: ([0-9a-f]{64})/g)].map((m) => m[1]);

if (name !== PACKAGE_ID) fail(`معرّف الحزمة ${name} ليس ${PACKAGE_ID}`);
if (/^application-debuggable/m.test(badging)) fail("هذه نسخة Debug");
if (signers.length !== 1 || signers[0] !== SIGNER_SHA256) fail("التوقيع ليس بمفتاح الإصدار الأصلي");
if (!minSdk) fail("تعذّرت قراءة أدنى إصدار أندرويد");

const sizeBytes = statSync(apk).size;
if (sizeBytes > WRANGLER_MAX_BYTES) fail("الملف أكبر من حدّ wrangler (315MB)");

const hash = createHash("sha256");
for await (const chunk of createReadStream(apk)) hash.update(chunk);

const versionCode = Number(code);
const key = `android/v${versionCode}/app-release.apk`;
const release = {
  versionName,
  versionCode,
  sizeBytes,
  publishedAt: new Date().toISOString(),
  minSdk,
  sha256: hash.digest("hex"),
  apkUrl: `${BASE_URL}/${key}`,
  notes,
};

console.log(JSON.stringify(release, null, 2));

// لا ننشر رقماً أقدم أو مساوياً: الهواتف لن تعدّه تحديثاً.
const current = await fetch(`${BASE_URL}/android/latest.json`, { cache: "no-store" }).catch(() => null);
if (current?.ok) {
  const published = Number((await current.json()).versionCode);
  if (published >= versionCode) fail(`المنشور حالياً vc${published}؛ يلزم رقم أكبر من ${versionCode}`);
} else if (current && current.status !== 404) {
  fail(`تعذّر قراءة latest.json (HTTP ${current.status})`);
} else if (!current && upload && !first) {
  fail(`تعذّر الوصول إلى ${BASE_URL}؛ تأكد من ربط النطاق بالـ bucket (لأول نشر أضف --first)`);
}

if (!upload) {
  console.log("✓ الملف سليم. أضف --upload لرفعه.");
  process.exit(0);
}

const put = (objectKey, file, extra) =>
  run(
    "npx",
    ["--yes", WRANGLER, "r2", "object", "put", `${BUCKET}/${objectKey}`, `--file=${file}`, ...extra],
    { stdio: "inherit" },
  );

// الـ APK أولاً، ثم البيان: فلا يشير الموقع أبداً إلى ملف لم يكتمل رفعه.
put(key, apk, [
  "--content-type=application/vnd.android.package-archive",
  "--content-disposition=attachment; filename=app-release.apk",
  "--cache-control=public, max-age=31536000, immutable",
]);
const manifest = join(mkdtempSync(join(tmpdir(), "bratsho-release-")), "latest.json");
writeFileSync(manifest, JSON.stringify(release));
put("android/latest.json", manifest, [
  "--content-type=application/json; charset=utf-8",
  "--cache-control=public, max-age=60",
]);
console.log(`✓ نُشر vc${versionCode}. تظهر على الصفحة خلال نحو 5 دقائق.`);
