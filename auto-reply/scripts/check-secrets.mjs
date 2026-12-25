// Fails when a secret, or the name of a server-only variable, is in browser code or in a tracked file.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const SECRET = [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\\n]+[A-Za-z0-9+/]{20}/, /sk-ant-[A-Za-z0-9_-]{16,}/, /\bsk-[A-Za-z0-9]{32,}/, /\bEAA[A-Za-z0-9]{40,}/, /\bIGAA[A-Za-z0-9]{40,}/, /"private_key"\s*:\s*"-----BEGIN/];
const SERVER_ONLY = ["META_APP_SECRET", "META_INSTAGRAM_APP_SECRET", "META_WEBHOOK_VERIFY_TOKEN", "FIREBASE_PRIVATE_KEY", "FIREBASE_ADMIN_PRIVATE_KEY", "AI_API_KEY", "TOKEN_ENCRYPTION_KEY", "WORKER_SECRET", "SUPER_ADMIN_UIDS", "firebase-admin/"];
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const problems = [];

const built = ".next/static";
if (!existsSync(built)) { console.error("Run npm run build first."); process.exit(1); }
const browser = walk(built).filter((f) => /\.(js|css|map|json)$/.test(f));
for (const f of browser) {
  const s = readFileSync(f, "utf8");
  for (const n of SERVER_ONLY) if (s.includes(n)) problems.push(`${f}: mentions ${n}`);
  if (SECRET.some((r) => r.test(s))) problems.push(`${f}: looks like it contains a secret`);
}
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "."], { encoding: "utf8" }).split("\n").filter(Boolean);
for (const f of files) {
  if (/(^|\/)\.env(?!\.example$)/.test(f)) problems.push(`${f}: an environment file must not be committed`);
  if (existsSync(f) && SECRET.some((r) => r.test(readFileSync(f, "utf8")))) problems.push(`${f}: looks like it contains a secret`);
}
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
console.log(`No secrets found in ${browser.length} browser files and ${files.length} source files.`);
