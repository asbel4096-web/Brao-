import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  resolve: { alias: { "@": at("./src"), "server-only": at("./tests/helpers/empty.ts") } },
  test: { environment: "node", include: ["tests/unit/**/*.test.ts"], setupFiles: ["tests/helpers/env.ts"] },
});
