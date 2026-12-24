import contract from "../../contracts/analytics_events.json";

export interface LiveFeedItem { atMs: number; name: string; category: string; platform: string }
export interface Live {
  onlineUsers: number;
  activeSessions: number;
  guestsActive5m: number;
  active5m: number;
  feed: LiveFeedItem[];
}

const FEED_SIZE = 30;
// A connection this old was not cleaned up; nobody keeps one socket for a day.
const STALE_MS = 24 * 3_600_000;
const events = contract.events as Record<string, { category: string }>;

/** يجمّع لقطة «الآن» من الحضور والعدّادات وآخر الدفعات. بلا أي هوية في الناتج. */
export function summarizeLive(input: {
  presence: Record<string, Record<string, { platform: string; startedAt?: number }>> | null;
  nowMs?: number;
  staffIds: Set<string>;
  guests5m: number;
  active5m: number;
  batches: { platform: string; receivedAtMs: number; events: { n: string }[] }[];
}): Live {
  const oldest = (input.nowMs ?? Date.now()) - STALE_MS;
  const users = Object.entries(input.presence ?? {})
    .filter(([uid]) => !input.staffIds.has(uid))
    .map(([, all]) => Object.values(all).filter((c) => c.startedAt === undefined || c.startedAt >= oldest).length)
    .filter((n) => n > 0);
  const connections = users.reduce((a, b) => a + b, 0);
  const feed = [...input.batches]
    .sort((a, b) => b.receivedAtMs - a.receivedAtMs)
    .flatMap((batch) =>
      batch.events
        .filter((e) => e.n !== "heartbeat" && events[e.n])
        .map((e) => ({ atMs: batch.receivedAtMs, name: e.n, category: events[e.n].category, platform: batch.platform }))
    )
    .slice(0, FEED_SIZE);
  return {
    onlineUsers: users.length,
    // الزائر جلسة واحدة لكل تثبيت.
    activeSessions: connections + input.guests5m,
    guestsActive5m: input.guests5m,
    active5m: input.active5m,
    feed,
  };
}
