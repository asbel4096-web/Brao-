import { randomBytes } from "node:crypto";
// Values made up for each run. No real credential is ever read by a test.
Object.assign(process.env, {
  APP_BASE_URL: "http://localhost:3100", META_APP_ID: "111", META_APP_SECRET: "test-fb-secret", META_INSTAGRAM_APP_ID: "222", META_INSTAGRAM_APP_SECRET: "test-ig-secret",
  META_WEBHOOK_VERIFY_TOKEN: "test-verify", META_GRAPH_API_VERSION: "v27.0", META_OAUTH_REDIRECT_URI: "", WORKER_SECRET: "test-worker", ENCRYPTION_KEY_REFERENCE: "env:TOKEN_ENCRYPTION_KEY",
  TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64"), AI_PROVIDER: "anthropic", AI_API_KEY: "test-ai-key", AI_MODEL: "claude-haiku-5-5", SUPER_ADMIN_UIDS: "root", PUBLISHING_ENABLED: "true",
  FIREBASE_PROJECT_ID: "demo-auto-reply",
});
