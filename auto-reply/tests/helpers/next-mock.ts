import { vi } from "vitest";
export const jar = new Map<string, string>();
export const background: (() => unknown)[] = [];
export const runBackground = async () => { while (background.length) await Promise.all(background.splice(0).map((f) => f())); };

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (jar.has(n) ? { name: n, value: jar.get(n)! } : undefined),
    set: (n: string, v: string) => void jar.set(n, v), delete: (n: string) => void jar.delete(n),
  }),
}));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (f: () => unknown) => void background.push(f),
}));
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) throw new Error("Run through npm run test:emu");
