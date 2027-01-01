/** منع التكرار: الملف نفسه لا يُضاف مرتين. الحجم أولاً، ثم بصمة المحتوى عند تطابقه فقط. */
const prints = new WeakMap<Blob, Promise<string>>();

function print(file: Blob): Promise<string> {
  let p = prints.get(file);
  if (!p) {
    p = file.arrayBuffer().then(async (b) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", b))).join());
    prints.set(file, p);
  }
  return p;
}

export async function samePhoto(a: Blob, b: Blob): Promise<boolean> {
  if (a === b) return true;
  return a.size === b.size && (await print(a)) === (await print(b));
}

/** الملفات الجديدة فقط، وعدد المكرر منها. */
export async function withoutRepeats(have: Blob[], added: File[]): Promise<{ files: File[]; repeated: number }> {
  const files: File[] = [];
  for (const f of added) {
    let repeated = false;
    for (const other of [...have, ...files]) if (!repeated) repeated = await samePhoto(other, f);
    if (!repeated) files.push(f);
  }
  return { files, repeated: added.length - files.length };
}

export const REPEATED = "تجاهلنا الصور المكررة.";
