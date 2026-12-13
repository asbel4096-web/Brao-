// Pure helpers for the view-only reel watch page. No framework imports.

export interface WatchItem {
  reelId: string;
  owner: { uid: string; name: string; photoURL: string | null; verified: boolean };
  caption: string;
  hashtags: string[];
  counts: { likes: number; comments: number; saves: number; shares: number; views: number };
  playback: {
    base: string;
    expiresAt: number;
    files: { mp4: Record<string, string>; poster: string; thumb: string };
  } | null;
  status?: string;
  testersOnly?: boolean;
  listing: { id: string } | null;
  allowComments?: boolean;
  media?: { width?: number; height?: number };
}

export function isReelId(v: unknown): v is string {
  return typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v) && !/^__.*__$/.test(v);
}

export function isWatchable(item: WatchItem | null | undefined): boolean {
  return !!item && item.status === "ready" && item.testersOnly !== true && !!item.playback;
}

export function watchMeta(
  item: WatchItem,
  siteUrl: string,
): { title: string; description: string; image: string | null; url: string } {
  const name = (item.owner?.name ?? "").trim();
  const caption = (item.caption ?? "").trim();
  return {
    title: name ? `${name} على براتشو كار` : "ريلز على براتشو كار",
    // 160 code points, never half an emoji: Array.from walks the caption by code point.
    description: caption ? Array.from(caption).slice(0, 160).join("") : "شاهد هذا الريلز على براتشو كار",
    image: item.playback ? item.playback.base + item.playback.files.poster : null,
    url: `${siteUrl.replace(/\/+$/, "")}/reels/watch/${item.reelId}`,
  };
}

export function visibleComments<T extends { hidden?: boolean }>(list: T[]): T[] {
  return list.filter((c) => c.hidden !== true);
}

export function androidIntentUrl(reelId: string, pageUrl: string): string {
  return (
    `intent://www.bratshocar.com/reels/watch/${reelId}` +
    `#Intent;scheme=https;package=com.bratshocar.app;` +
    `S.browser_fallback_url=${encodeURIComponent(pageUrl + "?app=missing")};end`
  );
}

export function bestMp4(files: Record<string, string>): string | null {
  for (const rung of ["720p", "480p", "360p"]) {
    if (files[rung]) return files[rung];
  }
  return null;
}

export function needsRefresh(expiresAtMs: number, nowMs: number, marginMs = 300000): boolean {
  return nowMs >= expiresAtMs - marginMs;
}
