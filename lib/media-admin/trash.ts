import "server-only";
import { TRASH, whyNotPurge, whyNotTrash, type FileRecord, type MediaIndex } from "./core";
import { INDEX, bucket, codeOf, forgetIndex, loadIndex, save } from "./store";

export type TrashAction = "trash" | "restore" | "purge";
export interface ActionResult {
  done: string[];
  refused: { name: string; why: string }[];
}

const AT_ONCE = 5;

async function metaOf(name: string) {
  try {
    const [m] = await bucket().file(name).getMetadata();
    return { generation: String(m.generation), size: Number(m.size), hash: m.md5Hash as string | undefined, created: Date.parse(String(m.timeCreated)) };
  } catch (e) {
    if (codeOf(e) === 404) return null;
    throw e;
  }
}

/** ينسخ ثم يتأكد من النسخة ثم يحذف الأصل بنسخته نفسها. يبقى رمز التنزيل مع الملف، فتعمل روابطه بعد استعادته. */
async function move(from: string, to: string, generation: string, seen: { size: number; hash?: string }): Promise<void> {
  await bucket().file(from).copy(bucket().file(to));
  const copy = await metaOf(to);
  if (!copy || copy.size !== seen.size || copy.hash !== seen.hash) throw new Error("النسخة غير مطابقة");
  await bucket().file(from).delete({ ifGenerationMatch: generation });
}

/** null عند النجاح، أو سبب الرفض. */
async function one(action: TrashAction, name: string, index: MediaIndex, now: number): Promise<string | null> {
  if (action === "trash") {
    const f = index.files.find((x) => x.name === name);
    const why = whyNotTrash(f, index, now);
    if (why) return why;
    const live = await metaOf(name);
    if (!live) return "حُذف الملف قبل ذلك.";
    if (live.size !== f!.size || live.created !== f!.created || live.hash !== f!.hash) return "تغيّر الملف بعد الفحص. أعد الفحص.";
    await move(name, TRASH + name, live.generation, live);
    return null;
  }
  const trashed = await metaOf(TRASH + name);
  if (!trashed) return "الملف غير موجود في السلة.";
  if (action === "restore") {
    if (await metaOf(name)) return "يوجد ملف آخر في المكان نفسه.";
    await move(TRASH + name, name, trashed.generation, trashed);
    return null;
  }
  // الوقت من الملف نفسه لا من الفهرس: ملف دخل السلة ثانية بعد الفحص ينتظر فحصاً جديداً.
  const record = index.trash.find((x) => x.name === name);
  const why = whyNotPurge(record && { ...record, created: trashed.created }, index);
  if (why) return why;
  await bucket().file(TRASH + name).delete({ ifGenerationMatch: trashed.generation });
  return null;
}

function applyTo(index: MediaIndex, action: TrashAction, names: Set<string>, now: number): MediaIndex {
  const moved = (list: FileRecord[]) =>
    list.filter((f) => names.has(f.name)).map(({ name, size, type, hash }) => ({ name, size, type, created: now, ...(hash ? { hash } : {}) }));
  const files = action === "trash" ? index.files.filter((f) => !names.has(f.name))
    : action === "restore" ? [...index.files, ...moved(index.trash)] : index.files;
  const trash = action === "trash" ? [...index.trash.filter((f) => !names.has(f.name)), ...moved(index.files)]
    : index.trash.filter((f) => !names.has(f.name));
  return { ...index, files, trash };
}

export async function runTrash(action: TrashAction, names: string[]): Promise<ActionResult | null> {
  const stored = await loadIndex();
  if (!stored) return null;
  const now = Date.now();
  const out: ActionResult = { done: [], refused: [] };
  const queue = [...new Set(names)];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let name = queue.shift(); name !== undefined; name = queue.shift()) {
      try {
        const why = await one(action, name, stored.value, now);
        if (why) out.refused.push({ name, why });
        else out.done.push(name);
      } catch (e) {
        console.error("[media]", action, (e as Error).message);
        out.refused.push({ name, why: "تعذّر التنفيذ. حاول مرة أخرى." });
      }
    }
  }));
  // الفهرس للعرض؛ إن سبقنا تغيير آخر نطبّق على الجديد.
  for (let i = 0; out.done.length && i < 3; i++) {
    const latest = await loadIndex();
    if (!latest) break;
    try {
      await save(INDEX, applyTo(latest.value, action, new Set(out.done), now), latest.generation);
      break;
    } catch (e) {
      if (codeOf(e) !== 412) {
        console.error("[media] index:", (e as Error).message);
        break;
      }
    } finally {
      forgetIndex();
    }
  }
  return out;
}
