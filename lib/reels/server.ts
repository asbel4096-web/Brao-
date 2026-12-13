// Server-only helpers for the reel watch page metadata.
// Imported only by the server layout; client code never imports this file.
import { getAdminApp, getAdminFirestore } from "@/lib/admin/api-helpers";
import { isReelId, type WatchItem } from "@/lib/reels/watch";

/** True only when featureFlags/reels has `enabled === true`. Any error means off. */
export async function reelsFlagOn(): Promise<boolean> {
  try {
    const db = getAdminFirestore(getAdminApp());
    const snap = await db.collection("featureFlags").doc("reels").get();
    return snap.exists && snap.data()?.enabled === true;
  } catch {
    return false;
  }
}

/** Fetches a reel through the public reelsGet callable (cached 300 s, 4 s timeout). */
export async function fetchReelForMeta(reelId: string): Promise<WatchItem | null> {
  try {
    if (!isReelId(reelId)) return null;
    const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    if (!projectId) return null;
    const res = await fetch(
      `https://us-central1-${projectId}.cloudfunctions.net/reelsGet`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: { reelId } }),
        next: { revalidate: 300 },
        signal: AbortSignal.timeout(4000),
      },
    );
    if (!res.ok) return null;
    const json = await res.json();
    const item = json?.result;
    if (!item || typeof item !== "object") return null;
    return item as WatchItem;
  } catch {
    return null;
  }
}
