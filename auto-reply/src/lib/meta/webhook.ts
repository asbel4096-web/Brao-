import "server-only";
import { createHmac } from "node:crypto";
import { hmacHex, safeEqual } from "@/lib/security/crypto";
import type { Platform } from "@/types";

export function validSignature(raw: Uint8Array, header: string | null, secrets: string[]): boolean {
  const m = /^sha256=([a-f0-9]{64})$/i.exec(header ?? "");
  if (!m) return false;
  return secrets.some((s) => safeEqual(hmacHex(s, raw), m[1]!.toLowerCase()));
}

export interface CommentEvent {
  platform: Platform;
  accountExternalId: string;
  kind: "add" | "edit" | "remove";
  commentId: string;
  postId: string | null;
  mediaId: string | null;
  parentId: string | null;
  /** a reply under another comment */
  nested: boolean;
  text: string;
  authorId: string | null;
  authorUsername: string | null;
  receivedAt: Date;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const id = (v: unknown) => { const s = typeof v === "number" ? String(v) : v; return typeof s === "string" && /^[A-Za-z0-9_-]{1,120}$/.test(s) ? s : null; };
const list = (v: unknown) => (Array.isArray(v) ? v : []);
function when(v: unknown): Date {
  const d = typeof v === "number" ? new Date(v < 1e12 ? v * 1000 : v) : typeof v === "string" ? new Date(v) : new Date();
  const now = Date.now();
  return Number.isNaN(+d) || +d > now + 6e4 || +d < now - 7 * 864e5 ? new Date() : d;
}

const VERBS: Record<string, CommentEvent["kind"]> = { add: "add", edit: "edit", edited: "edit", remove: "remove", delete: "remove", hide: "remove" };

/** Meta's payloads in one shape. Anything that is not a comment is dropped. */
export function normalize(payload: unknown): CommentEvent[] {
  const p = obj(payload);
  const out: CommentEvent[] = [];
  for (const rawEntry of list(p.entry)) {
    const entry = obj(rawEntry);
    const account = id(entry.id);
    if (!account) continue;
    // Instagram Login samples in Meta's docs put field/value directly in the entry.
    const changes = Array.isArray(entry.changes) ? entry.changes : entry.field ? [entry] : [];
    for (const rawChange of changes) {
      const change = obj(rawChange);
      const v = obj(change.value);
      const from = obj(v.from);
      if (p.object === "page" && change.field === "feed" && v.item === "comment") {
        const kind = VERBS[String(v.verb)];
        const commentId = id(v.comment_id);
        if (!kind || !commentId) continue;
        const postId = id(v.post_id), parentId = id(v.parent_id);
        out.push({
          platform: "facebook", accountExternalId: account, kind, commentId, postId, mediaId: null, parentId,
          nested: !!parentId && !!postId && parentId !== postId, text: String(v.message ?? "").slice(0, 8000),
          authorId: id(from.id), authorUsername: null, receivedAt: when(v.created_time),
        });
      } else if (p.object === "instagram" && change.field === "comments") {
        const commentId = id(v.id) ?? id(v.comment_id);
        if (!commentId) continue;
        const media = id(obj(v.media).id), parentId = id(v.parent_id);
        out.push({
          platform: "instagram", accountExternalId: account, kind: "add", commentId, postId: media, mediaId: media, parentId,
          nested: !!parentId, text: String(v.text ?? "").slice(0, 8000), authorId: id(from.id),
          authorUsername: typeof from.username === "string" ? from.username : null, receivedAt: when(entry.time),
        });
      }
    }
  }
  return out;
}

/** https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback */
export function openSignedRequest(signed: string, secrets: string[]): { user_id: string } | null {
  const [sig, body] = signed.split(".");
  if (!sig || !body) return null;
  if (!secrets.some((s) => safeEqual(createHmac("sha256", s).update(body).digest("base64url"), sig.replace(/=+$/, "")))) return null;
  try {
    const d = JSON.parse(Buffer.from(body, "base64url").toString()) as { algorithm?: string; user_id?: string | number };
    const user = id(d.user_id);
    return d.algorithm?.toUpperCase() === "HMAC-SHA256" && user ? { user_id: user } : null;
  } catch { return null; }
}
