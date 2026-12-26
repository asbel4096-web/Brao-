import "server-only";
import { dueJobs } from "@/lib/queue";
import { readInstagram } from "./instagram-reader";
import { runJob } from "./pipeline";

/** Work that is due: retries, lost work, and new Instagram comments. Stops by itself before `stop`. */
export async function runDue(stop: number): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const id of await dueJobs(50)) {
    if (Date.now() > stop) break;
    const r = await runJob(id);
    counts[r] = (counts[r] ?? 0) + 1;
  }
  if (Date.now() < stop) await readInstagram();
  return counts;
}
