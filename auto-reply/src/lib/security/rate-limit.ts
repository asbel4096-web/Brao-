import "server-only";
import { col, db } from "@/lib/firebase/admin";
import { sha256 } from "./crypto";

/** Fixed one-minute window shared by all server instances. */
export async function allow(key: string, max: number): Promise<boolean> {
  const window = Math.floor(Date.now() / 60000);
  const ref = col("rateLimits").doc(sha256(`${key}:${window}`).slice(0, 40));
  return db().runTransaction(async (tx) => {
    const n = ((await tx.get(ref)).data()?.n as number | undefined) ?? 0;
    if (n >= max) return false;
    tx.set(ref, { n: n + 1, expireAt: new Date((window + 5) * 60000) });
    return true;
  });
}
