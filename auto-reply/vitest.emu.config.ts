import { mergeConfig, defineConfig } from "vitest/config";
import base from "./vitest.config";
const c = mergeConfig(base, defineConfig({ test: { setupFiles: ["tests/helpers/env.ts", "tests/helpers/next-mock.ts"], testTimeout: 30000, hookTimeout: 30000, fileParallelism: false } }));
c.test!.include = ["tests/{integration,security,e2e}/**/*.test.ts"];
export default c;
