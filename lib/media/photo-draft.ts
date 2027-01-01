/**
 * مسودة الصور على الجهاز (IndexedDB): تبقى الصور وترتيبها وتعديلاتها إن أُغلقت الصفحة
 * قبل النشر. أي فشل (تصفح خاص، مساحة ممتلئة) يعني بلا مسودة، ولا يوقف النموذج.
 */
import type { PhotoEdit } from "@/lib/listing-image/core";

export interface DraftPhoto {
  file: File;
  edit?: PhotoEdit;
}

const DB = "bratsho-media";
const STORE = "drafts";
const KEEP_MS = 7 * 86_400_000;

function run(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, mode);
      const req = work(tx.objectStore(STORE));
      tx.oncomplete = () => (db.close(), resolve(req.result));
      tx.onerror = tx.onabort = () => (db.close(), reject(tx.error));
    };
  });
}

export async function savePhotoDraft(key: string, photos: DraftPhoto[]): Promise<void> {
  try {
    await run("readwrite", (s) => (photos.length ? s.put({ at: Date.now(), photos }, key) : s.delete(key)));
  } catch (e) {
    console.warn("photo draft not saved", e);
  }
}

export async function readPhotoDraft(key: string): Promise<DraftPhoto[]> {
  try {
    const found = (await run("readonly", (s) => s.get(key))) as { at: number; photos: DraftPhoto[] } | undefined;
    if (!found) return [];
    if (Date.now() - found.at > KEEP_MS) {
      await savePhotoDraft(key, []);
      return [];
    }
    return found.photos.filter((p) => p.file instanceof File);
  } catch {
    return [];
  }
}
