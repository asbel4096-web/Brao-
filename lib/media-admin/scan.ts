import "server-only";
import { randomUUID } from "node:crypto";
import { getAuth } from "firebase-admin/auth";
import { Timestamp, getFirestore } from "firebase-admin/firestore";
import { getAdminApp } from "@/lib/admin/api-helpers";
import {
  ADMIN_FOLDER, DAY, Matcher, TRASH, eachText, placeOf, readEnough, type FileRecord, type MediaIndex,
} from "./core";
import { INDEX, SCAN, bucket, codeOf, forgetIndex, load, loadIndex, save } from "./store";

/** عمل الخطوة الواحدة، ثم يُحفظ مكان التوقف. */
const STEP_MS = 20_000;
/** فحص توقف أكثر من هذا يُترك ويبدأ غيره. */
const LEFT_MS = 15 * 60_000;
const DOCS_PER_PAGE = 300;
const ERRORS_KEPT_DAYS = 90;

interface ScanState {
  id: string;
  updated: number;
  phase: "files" | "docs" | "users";
  /** صفحة الملفات أو الحسابات التالية. */
  page?: string;
  /** آخر وثيقة قُرئت. */
  after?: string;
  readTime: number;
  docs: number;
  expected: number | null;
  files: FileRecord[];
  trash: FileRecord[];
  hidden: MediaIndex["hidden"];
}

export interface ScanProgress {
  id: string;
  phase: ScanState["phase"] | "done";
  files: number;
  docs: number;
  expected: number | null;
}

const progress = (s: ScanState): ScanProgress => ({
  id: s.id, phase: s.phase, files: s.files.length + s.trash.length, docs: s.docs, expected: s.expected,
});

/* ------------------------------ قاعدة البيانات كلها ------------------------------ */
// استعلام بلا اسم مجموعة يمرّ على كل الوثائق ومجموعاتها الفرعية. لا تتيحه مكتبة Admin، فنستعمل REST نفسه.
async function firestore(method: "runQuery" | "runAggregationQuery", body: unknown): Promise<any[]> {
  const app = getAdminApp();
  const emulator = process.env.FIRESTORE_EMULATOR_HOST;
  const root = `projects/${process.env.FIREBASE_ADMIN_PROJECT_ID}/databases/(default)/documents`;
  const token = emulator ? "owner" : (await app.options.credential!.getAccessToken()).access_token;
  const res = await fetch(`${emulator ? `http://${emulator}` : "https://firestore.googleapis.com"}/v1/${root}:${method}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`firestore ${method} ${res.status}`);
  return (await res.json()) as any[];
}

const EVERYTHING = { from: [{ allDescendants: true }] };

/** عدد وثائق قاعدة البيانات = القراءات المتوقعة للفحص. */
export async function countDocs(): Promise<number | null> {
  try {
    const rows = await firestore("runAggregationQuery", {
      structuredAggregationQuery: { structuredQuery: EVERYTHING, aggregations: [{ alias: "n", count: {} }] },
    });
    return Number(rows[0]?.result?.aggregateFields?.n?.integerValue ?? NaN) || null;
  } catch (e) {
    console.error("[media] count failed:", (e as Error).message);
    return null;
  }
}

/* ------------------------------ الفحص ------------------------------ */
export async function currentScan(): Promise<ScanProgress | null> {
  const s = await load<ScanState>(SCAN);
  return s && Date.now() - s.value.updated < LEFT_MS ? progress(s.value) : null;
}

/** يبدأ فحصاً، أو يعيد الجاري إن بدأه غيرنا. */
export async function startScan(): Promise<ScanProgress> {
  const before = await load<ScanState>(SCAN);
  if (before && Date.now() - before.value.updated < LEFT_MS) return progress(before.value);
  const state: ScanState = {
    id: randomUUID(), updated: Date.now(), phase: "files", readTime: 0, docs: 0, expected: await countDocs(),
    files: [], trash: [], hidden: {},
  };
  await save(SCAN, state, before?.generation ?? "0");
  return progress(state);
}

export async function cancelScan(id: string): Promise<void> {
  const s = await load<ScanState>(SCAN);
  if (s?.value.id === id) await bucket().file(SCAN).delete({ ignoreNotFound: true });
}

async function readFiles(state: ScanState, until: number): Promise<void> {
  do {
    const [files, next] = (await bucket().getFiles({
      autoPaginate: false, maxResults: 1000, ...(state.page ? { pageToken: state.page } : {}),
    })) as unknown as [{ name: string; metadata: Record<string, unknown> }[], { pageToken?: string } | null];
    for (const f of files) {
      if (f.name.startsWith(ADMIN_FOLDER) || f.name.endsWith("/")) continue;
      const trashed = f.name.startsWith(TRASH);
      const record: FileRecord = {
        name: trashed ? f.name.slice(TRASH.length) : f.name,
        size: Number(f.metadata.size) || 0,
        type: String(f.metadata.contentType ?? ""),
        created: Date.parse(String(f.metadata.timeCreated)) || 0,
        ...(f.metadata.md5Hash ? { hash: String(f.metadata.md5Hash) } : {}),
      };
      const at = placeOf(record.name);
      if (trashed) state.trash.push(record);
      else if (at.isPrivate) {
        const t = (state.hidden[at.section] ??= { count: 0, size: 0 });
        t.count++;
        t.size += record.size;
      } else state.files.push(record);
    }
    state.page = next?.pageToken;
    if (!state.page) {
      state.phase = "docs";
      // بعد قراءة الملفات: لقطة واحدة لقاعدة البيانات، فلا يفوت ارتباط ينتقل بين وثيقتين أثناء الفحص.
      state.readTime = Date.now() - 2000;
      return;
    }
  } while (Date.now() < until);
}

async function readDocs(state: ScanState, matcher: Matcher, until: number): Promise<void> {
  const root = `projects/${process.env.FIREBASE_ADMIN_PROJECT_ID}/databases/(default)/documents/`;
  do {
    const rows = await firestore("runQuery", {
      structuredQuery: {
        ...EVERYTHING,
        orderBy: [{ field: { fieldPath: "__name__" }, direction: "ASCENDING" }],
        limit: DOCS_PER_PAGE,
        ...(state.after ? { startAt: { values: [{ referenceValue: state.after }], before: false } } : {}),
      },
      readTime: new Date(state.readTime).toISOString(),
    });
    const docs = rows.flatMap((r) => (r.document ? [r.document as { name: string; fields?: Record<string, any> }] : []));
    for (const d of docs) {
      const name = d.name.slice(root.length);
      state.docs++;
      state.after = d.name;
      // سجل السلة نفسه يذكر ما نُقل إليها.
      if (name.startsWith("adminLogs/") && d.fields?.targetType?.stringValue === "media") continue;
      matcher.note(name.slice(name.lastIndexOf("/") + 1), name);
      eachText({ fields: d.fields }, (text) => matcher.note(text, name));
    }
    if (docs.length < DOCS_PER_PAGE) {
      state.phase = "users";
      state.page = undefined;
      return;
    }
  } while (Date.now() < until);
}

/** صورة حساب الدخول ليست في قاعدة البيانات. true عند الانتهاء. */
async function readUsers(state: ScanState, matcher: Matcher, until: number): Promise<boolean> {
  const auth = getAuth(getAdminApp());
  do {
    const list = await auth.listUsers(1000, state.page);
    for (const u of list.users) if (u.photoURL) matcher.note(u.photoURL, `users/${u.uid}`);
    state.page = list.pageToken;
    if (!state.page) return true;
  } while (Date.now() < until);
  return false;
}

async function dropOldErrors(): Promise<void> {
  const fs = getFirestore(getAdminApp());
  const old = await fs.collection("mediaErrors")
    .where("at", "<", Timestamp.fromMillis(Date.now() - ERRORS_KEPT_DAYS * DAY)).limit(400).get();
  if (old.empty) return;
  const batch = fs.batch();
  old.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
}

/** الفحص قرأ أقل من وثائق قاعدة البيانات. */
export class ShortScan extends Error {}

/** خطوة من الفحص `id`. «busy» = خطوة أخرى سبقتنا. null = لم يعد هذا الفحص موجوداً. */
export async function stepScan(id: string): Promise<ScanProgress | "busy" | null> {
  const stored = await load<ScanState>(SCAN);
  if (!stored || stored.value.id !== id) return null;
  const state = stored.value;
  const until = Date.now() + STEP_MS;
  let done = false;

  if (state.phase === "files") await readFiles(state, until);
  if (state.phase !== "files" && Date.now() < until) {
    const matcher = new Matcher([...state.files, ...state.trash]);
    if (state.phase === "docs") await readDocs(state, matcher, until);
    if (state.phase === "users" && Date.now() < until) done = await readUsers(state, matcher, until);
  }

  if (state.phase === "users" && !readEnough(state.docs, state.expected)) {
    await cancelScan(id);
    throw new ShortScan(`read ${state.docs} of ${state.expected}`);
  }

  state.updated = Date.now();
  try {
    stored.generation = await save(SCAN, state, stored.generation);
  } catch (e) {
    if (codeOf(e) === 412) return "busy";
    throw e;
  }
  if (!done) return progress(state);

  const index: MediaIndex = {
    version: 1, readTime: state.readTime, finished: Date.now(), docs: state.docs,
    files: state.files, trash: state.trash, hidden: state.hidden,
  };
  forgetIndex();
  await save(INDEX, index, (await loadIndex())?.generation ?? "0");
  await bucket().file(SCAN).delete({ ignoreNotFound: true });
  await dropOldErrors().catch((e) => console.error("[media] old errors:", (e as Error).message));
  return { ...progress(state), phase: "done" };
}
