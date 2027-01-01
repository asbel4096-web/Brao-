/** The desk of a shop: counting, the form of a part and where the shop stands. The words are those of the app. Pure code. */
import { LIMITS, STATUSES, type PartsItem, type PartsPrivate, type PartsShop } from "./core";
import { latinDigits, type CarLine } from "./fit";

/* ------------------------------ «+» and «−» ------------------------------ */
/** The number of one part: what the server has and what was pressed since. Changes are added to the count of the server, so two phones do not write over each other. */
export class Counter {
  private pressed = 0;
  private sending = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  constructor(
    private stored: number, private readonly send: (delta: number) => Promise<number>, private readonly changed: () => void,
    private readonly failed: (e: unknown) => void, private readonly wait = 700, private readonly reread?: () => Promise<number | undefined>,
  ) {}
  get shown() {
    return Math.min(LIMITS.quantity, Math.max(0, this.stored + this.sending + this.pressed));
  }
  get busy() {
    return this.pressed !== 0 || this.sending !== 0;
  }
  press(by: number) {
    if (this.shown + by < 0 || this.shown + by > LIMITS.quantity) return;
    this.pressed += by;
    this.changed();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), this.wait);
  }
  /** Sends what was pressed now. One change at a time: the answer of the one before comes first. */
  flush() {
    clearTimeout(this.timer);
    if (this.sending || !this.pressed) return;
    this.sending = this.pressed;
    this.pressed = 0;
    this.send(this.sending).then((q) => void (this.stored = q), async (e) => {
      this.failed(e);
      // The change may have arrived and only its answer was lost: what the server has now is shown, so nobody presses again.
      this.stored = (await this.reread?.().catch(() => undefined)) ?? this.stored;
    }).finally(() => {
      this.sending = 0;
      this.changed();
      this.flush();
    });
  }
}

/* ------------------------------ the list ------------------------------ */
/** Reads until there is enough to show: a rare condition would otherwise show an empty list between two full ones. The caller keeps `cursor` once everything else worked. */
export async function gather(read: (cursor: unknown) => Promise<{ items: PartsItem[]; cursor: unknown; more: boolean }>, cursor: unknown, wanted: (i: PartsItem) => boolean) {
  const found: PartsItem[] = [];
  let more = true;
  for (let n = 0; n < 8 && more && found.length < 12; n++) {
    const page = await read(cursor);
    found.push(...page.items.filter(wanted));
    ({ cursor, more } = page);
  }
  return { found, cursor, more };
}

/* ------------------------------ the form of a part ------------------------------ */
/** The years of a car as they were chosen: one side alone is «from then on» or «until then». */
export const carYears = (from: string, to: string) => ({ from: Number(from) || null, to: Number(to) || null });
export interface ItemForm {
  name: string; partNumber: string; maker: string; price: string; quantity: string; sku: string; shelf: string; description: string;
  categoryId: string | null; condition: string | null; originality: string | null;
  universal: boolean; hidden: boolean; cars: CarLine[];
  /** Links, or `local:` keys of files not sent yet. */
  images: string[];
}
export const emptyItem = (): ItemForm => ({
  name: "", partNumber: "", maker: "", price: "", quantity: "", sku: "", shelf: "", description: "",
  categoryId: null, condition: null, originality: null, universal: false, hidden: false, cars: [], images: [],
});
/** `copy`: another part like it, which has no count, no code and no photos yet: a photo is deleted together with its part. */
export const itemForm = (i: PartsItem, own: PartsPrivate, copy: boolean): ItemForm => ({
  name: i.name, partNumber: i.partNumber ?? "", maker: i.maker ?? "", price: i.price === null ? "" : String(i.price), quantity: copy ? "0" : String(own.quantity),
  sku: copy ? "" : own.sku ?? "", shelf: own.shelf ?? "", description: i.description ?? "", categoryId: i.categoryId, condition: i.condition, originality: i.originality,
  universal: i.universal, hidden: i.hidden, cars: i.cars, images: copy ? [] : i.images,
});
/** As in a file of the shop: «12,000» is twelve thousand, «85,5» is a half. */
const number = (typed: string) => {
  const t = latinDigits(typed).replace(/[\s٬]/g, "").replace(/٫/g, ".");
  const s = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t) ? t.replace(/,/g, "") : t.replace(/^(\d+),(\d{1,2})$/, "$1.$2");
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
};
export function itemProblems(f: ItemForm): Record<string, string> {
  const errors: Record<string, string> = {}, name = f.name.trim(), quantity = number(f.quantity), price = number(f.price);
  if (name.length < 2) errors.name = name ? "too_short" : "required";
  if (!f.categoryId) errors.categoryId = "required";
  if (!f.condition) errors.condition = "required";
  if (!f.quantity.trim()) errors.quantity = "required";
  else if (!Number.isInteger(quantity) || quantity > LIMITS.quantity) errors.quantity = "invalid";
  if (f.price.trim() && !(price > 0 && price <= LIMITS.price)) errors.price = "invalid";
  return errors;
}
/** What the server takes. `links`: the files that are online now. */
export const itemPayload = (f: ItemForm, links: Record<string, string>) => {
  const text = (s: string) => s.trim() || null;
  return {
    name: text(f.name), categoryId: f.categoryId, condition: f.condition, originality: f.originality, partNumber: text(f.partNumber), maker: text(f.maker),
    cars: f.universal ? [] : f.cars, universal: f.universal, price: f.price.trim() ? number(f.price) : null, images: f.images.map((k) => links[k] ?? k),
    description: text(f.description), hidden: f.hidden, quantity: number(f.quantity), sku: text(f.sku), shelf: text(f.shelf),
  };
};

/** What to tell the shop about a problem of `field`. */
export function fieldError(field: string, code: string): string {
  if (code === "required") return "مطلوب";
  if (["images", "logo", "cover", "documents"].includes(field) && code === "invalid") return "تعذّر قبول هذه الصورة. اختر غيرها.";
  if (code === "too_many") return ({ cars: "لكل قطعة 20 سيارة على الأكثر", brands: "اختر 20 ماركة على الأكثر" } as Record<string, string>)[field] ?? "عدد الصور أكبر من المسموح";
  const words: Record<string, string> = {
    too_short: "النص قصير جداً", too_long: "النص أطول من المسموح", taken: "هذا الرمز لقطعة أخرى عندك", banned: "احذف الكلمات غير المسموحة",
    contains_imei: "احذف الأرقام الطويلة من هنا", contains_serial: "احذف الأرقام الطويلة من هنا", reserved: "هذا الاسم محجوز. اختر اسم محلك أنت.",
  };
  return words[code] ?? (field === "phone" || field === "whatsapp" ? "اكتب رقماً صحيحاً، مثل 0912345678" : "قيمة غير صالحة");
}

/* ------------------------------ where the shop stands ------------------------------ */
type Doc = Record<string, unknown>;
const map = (v: unknown): Doc => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Doc) : {});
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const picture = (v: unknown) => (text(v)?.startsWith("https://") ? text(v) : null);
const why = (v: unknown) => [text(map(v).reason), text(map(v).note)].filter(Boolean).join(": ") || null;

/** What only the shop and its reviewers see (partsStoreReviews). */
export interface PartsReview {
  documents: string[];
  itemsTotal: number;
  itemsLimit: number;
  /** Why the shop was refused or stopped. */
  reason: string | null;
  /** The name and pictures a shown shop asked for; the old ones are still shown. */
  waiting: { name: string; logo: string | null; cover: string | null } | null;
  changeRefused: boolean;
  changeReason: string | null;
}
export function parseReview(d: Doc): PartsReview {
  const change = map(d.change), name = text(change.name), refused = change.status === "rejected", count = (v: unknown) => (typeof v === "number" && v > 0 ? Math.floor(v) : 0);
  return {
    documents: Array.isArray(d.documents) ? d.documents.filter((p): p is string => typeof p === "string") : [], itemsTotal: count(d.itemsTotal),
    itemsLimit: count(d.itemsLimit) || LIMITS.items, reason: why(d.review), changeRefused: refused, changeReason: refused ? why(change.review) : null,
    waiting: change.status === "pending" && name ? { name, logo: picture(change.logo), cover: picture(change.cover) } : null,
  };
}
export function deskNote(s: PartsShop, r: PartsReview | null): { status: string; why: string | null; note: string | null } {
  const note = s.status === "pending" ? "نراجع محلك قبل أن يظهر للزبائن. يمكنك إضافة القطع الآن."
    : s.status === "rejected" ? "عدّل بيانات المحل وأوراقه ليعود إلى المراجعة"
    : s.status === "suspended" ? "راسل الدعم إن أردت الاعتراض"
    : r?.waiting ? "نراجع الاسم أو الصور الجديدة. يرى الزبائن السابقة حتى نوافق."
    : r?.changeRefused ? "لم نقبل الاسم أو الصور الجديدة، وما زالت السابقة ظاهرة."
    : s.closed ? "أغلقت المحل مؤقتاً، ولا يراه الزبائن." : null;
  return { status: STATUSES[s.status], note, why: s.status === "approved" ? r?.changeReason ?? null : s.status === "pending" ? null : r?.reason ?? null };
}
