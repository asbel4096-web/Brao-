import { HttpError, route } from "@/lib/security/http";
import { ownPost } from "@/lib/services/post-settings";

const MAX = 6 * 1024 * 1024;
/** Meta's own picture servers. Nothing else is ever fetched, whatever is stored. */
const allowed = (u: string) => { try { const x = new URL(u); return x.protocol === "https:" && !x.port && /\.(fbcdn\.net|cdninstagram\.com)$/.test(x.hostname) ? x : null; } catch { return null; } };

/** The post's picture through our own address, so the browser never contacts Meta and the page policy stays closed. */
export const GET = route({ access: "viewer" }, async ({ tenantId, params }) => {
  const at = await ownPost(tenantId, params.id!), url = at?.post.image ? allowed(at.post.image) : null;
  if (!url) throw new HttpError(404, "not_found");
  const r = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(10000) }).catch(() => null);
  const type = r?.headers.get("content-type")?.split(";")[0] ?? "";
  if (!r?.ok || !/^image\/(jpeg|png|webp|gif)$/.test(type) || Number(r.headers.get("content-length") ?? 0) > MAX) throw new HttpError(404, "not_found");
  const data = await r.arrayBuffer();
  if (data.byteLength > MAX) throw new HttpError(404, "not_found");
  return new Response(data, { headers: { "Content-Type": type, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
});
