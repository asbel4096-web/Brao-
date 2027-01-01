import { NextResponse } from "next/server";
import { jsonError, verifyAdminRequest } from "@/lib/admin/api-helpers";
import {
  SECTIONS, STATES, TRASH, USES, findFiles, mediaType, overview, placeOf, showRef, stateOf, whyNotPurge,
  type FileQuery, type FileRecord, type MediaIndex,
} from "@/lib/media-admin/core";
import { countDocs, currentScan } from "@/lib/media-admin/scan";
import { bucket, loadIndex } from "@/lib/media-admin/store";

/**
 * GET /api/admin/media — نتيجة آخر فحص.
 *   ?view=files (الافتراضي) &q &section &type &state &use &repeated=1 &sort &page
 *   ?view=trash &page
 *   ?view=overview — الأرقام والفحص الجاري
 *   ?view=cost — القراءات المتوقعة لفحص جديد
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const PER_PAGE = 24;
const LINK_MS = 60 * 60_000;

/** رابط عرض: عام لما تسمح به القواعد، وموقّع لساعة لما سواه. */
async function urlOf(path: string, isPublic: boolean): Promise<string> {
  const emulator = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
  if (isPublic || emulator) {
    const host = emulator ? `http://${emulator.replace(/^https?:\/\//, "")}` : "https://firebasestorage.googleapis.com";
    return `${host}/v0/b/${bucket().name}/o/${encodeURIComponent(path)}?alt=media`;
  }
  const [url] = await bucket().file(path).getSignedUrl({ version: "v4", action: "read", expires: Date.now() + LINK_MS });
  return url;
}

async function show(f: FileRecord, index: MediaIndex, now: number, trashed: boolean) {
  const at = placeOf(f.name);
  return {
    name: f.name, size: f.size, created: f.created, media: mediaType(f), section: at.section,
    state: trashed ? null : stateOf(f, now),
    refs: (f.refs ?? []).map(showRef), refCount: f.refCount ?? 0,
    ...(trashed ? { keep: whyNotPurge(f, index) } : {}),
    url: await urlOf(trashed ? TRASH + f.name : f.name, at.isPublic && !trashed),
  };
}
export type ShownFile = Awaited<ReturnType<typeof show>>;

export async function GET(request: Request) {
  const caller = await verifyAdminRequest(request, "content.edit");
  if (caller instanceof NextResponse) return caller;
  const p = new URL(request.url).searchParams;
  const view = p.get("view") ?? "files";

  try {
    if (view === "cost") return NextResponse.json({ ok: true, docs: await countDocs() });
    const now = Date.now();
    const index = (await loadIndex())?.value ?? null;
    if (view === "overview") {
      return NextResponse.json({
        ok: true, scan: await currentScan(),
        index: index && { readTime: index.readTime, finished: index.finished, docs: index.docs, overview: overview(index, now) },
      });
    }
    if (!index) return NextResponse.json({ ok: true, total: 0, pages: 0, items: [] });

    const known = <T extends string>(key: string, from: object) => {
      const v = p.get(key);
      return v && Object.prototype.hasOwnProperty.call(from, v) ? (v as T) : undefined;
    };
    const query: FileQuery = {
      q: (p.get("q") ?? "").slice(0, 200),
      section: known("section", SECTIONS),
      type: known("type", { image: 1, video: 1 }),
      state: known("state", STATES),
      use: known("use", USES),
      repeated: p.get("repeated") === "1",
      sort: known("sort", { new: 1, old: 1, big: 1 }),
    };
    const trashed = view === "trash";
    const found = trashed ? [...index.trash].sort((a, b) => b.created - a.created) : findFiles(index.files, query, now);
    const pages = Math.ceil(found.length / PER_PAGE);
    const page = Math.min(Math.max(0, Math.trunc(Number(p.get("page")) || 0)), Math.max(0, pages - 1));
    const items = await Promise.all(
      found.slice(page * PER_PAGE, (page + 1) * PER_PAGE).map((f) => show(f, index, now, trashed))
    );
    return NextResponse.json({ ok: true, total: found.length, size: found.reduce((n, f) => n + f.size, 0), page, pages, items });
  } catch (e) {
    console.error("[media] list:", (e as Error).message);
    return jsonError("تعذّر الوصول إلى التخزين.", 500);
  }
}
