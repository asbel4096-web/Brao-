// Runs inside with-emulator: seeds made-up data, then starts the app with throw-away settings.
// `--prod` serves a build made with `npm run build:local`.
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
const auth = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`, prod = process.argv.includes("--prod"), build = process.argv.includes("--build");
const env = {
  ...process.env, APP_BASE_URL: "http://localhost:3100", FIREBASE_PROJECT_ID: "demo-auto-reply", NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-auto-reply", NEXT_PUBLIC_FIREBASE_API_KEY: "demo", NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "", NEXT_PUBLIC_AUTH_EMULATOR_URL: build ? "http://127.0.0.1:9199" : auth,
  PUBLISHING_ENABLED: "false", META_APP_SECRET: "local-only-app-secret", SUPER_ADMIN_UIDS: "local-admin", WORKER_SECRET: "local-only-worker-secret", TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64"), META_WEBHOOK_VERIFY_TOKEN: randomBytes(12).toString("hex"),
};
const next = "node_modules/next/dist/bin/next";
if (build) process.exit(spawnSync(process.execPath, [next, "build"], { stdio: "inherit", env }).status ?? 1);
const seeded = spawnSync(process.execPath, ["scripts/seed-local.mjs"], { stdio: "inherit", env });
if (seeded.status) process.exit(seeded.status);
const app = spawn(process.execPath, [next, prod ? "start" : "dev", "-p", "3100", "-H", "localhost"], { stdio: "inherit", env });
app.on("exit", (c) => process.exit(c ?? 0));
