/**
 * مركز الوسائط — ما لا يحتاج Firebase: أقسام الملفات، وكشف ارتباطها، وحالتها، والبحث فيها.
 * المواصفات: docs/superpowers/specs/2027-01-01-media-center-design.md في مستودع التطبيق.
 */
export const DAY = 86_400_000;
/** ملف أحدث من هذا قد يكون في نموذج لم يُنشر بعد. */
export const FRESH_MS = 30 * DAY;
/** لا حذف من فحص أقدم من هذا. */
export const SCAN_VALID_MS = 60 * 60_000;
export const TRASH = "media-trash/";
export const ADMIN_FOLDER = "media-admin/";
const REFS_KEPT = 5;

/* ------------------------------ الأقسام ------------------------------ */
export const SECTIONS = {
  listings: "الإعلانات والمنشورات",
  property: "العقارات",
  electronics: "الإلكترونيات",
  merchants: "متاجر التجار",
  parts: "متاجر قطع الغيار",
  profiles: "الحسابات والمعارض",
  services: "الخدمات وطلبات القطع",
  stories: "القصص",
  reviews: "التقييمات",
  site: "واجهة الموقع والبنرات",
  videos: "فيديو الإعلانات",
  other: "غير مصنّف",
} as const;
export type Section = keyof typeof SECTIONS;

export interface Place {
  section: Section;
  /** خاص: يُحسب حجمه فقط، ولا يُعرض اسمه ولا محتواه. */
  isPrivate: boolean;
  /** ملف رفعه مستخدم وقد يُترك دون استعمال. ما عداه لا يُحذف من هنا. */
  deletable: boolean;
  /** تقرؤه قواعد التخزين لأي زائر. */
  isPublic: boolean;
}

const place = (section: Section, deletable: boolean, isPublic: boolean): Place => ({ section, isPrivate: false, deletable, isPublic });
const hidden = (section: Section): Place => ({ section, isPrivate: true, deletable: false, isPublic: false });

export function placeOf(path: string): Place {
  const [top, , folder, file] = path.split("/");
  switch (top) {
    case "listing-images": return place("listings", true, true);
    case "real-estate-images":
    case "real-estate-videos": return place("property", true, false);
    // لها تنظيف تلقائي كل 6 ساعات (electronicsUnusedFiles).
    case "electronics-images": return place("electronics", false, false);
    case "merchant-images": return place("merchants", true, false);
    case "parts-images": return place("parts", true, false);
    case "stories": return place("stories", true, true);
    case "reviews": return place("reviews", true, true);
    case "homepage": return place("site", true, true);
    case "listing-videos": return place("videos", false, true);
    case "listing-video-uploads":
    case "listing-video-review": return hidden("videos");
    case "users":
      if (folder === "reports" || folder === "part-searches") return hidden("profiles");
      if (folder === "dealer" && file === "stories") return place("stories", true, true);
      if (file && ["service", "part-requests", "part-offers"].includes(folder)) return place("services", true, true);
      return place("profiles", true, true);
    default: return hidden("other");
  }
}

/* ------------------------------ الملفات ------------------------------ */
export interface FileRecord {
  /** المسار الأصلي، حتى للملف الموجود في السلة. */
  name: string;
  size: number;
  type: string;
  created: number;
  hash?: string;
  /** وثائق تذكره (حتى 5)، وعددها كلها. */
  refs?: string[];
  refCount?: number;
  /** اسمه وحده مذكور، دون مساره. */
  maybe?: boolean;
}

export interface Totals {
  count: number;
  size: number;
}

export interface MediaIndex {
  version: 1;
  /** لحظة قراءة قاعدة البيانات. */
  readTime: number;
  finished: number;
  docs: number;
  files: FileRecord[];
  trash: FileRecord[];
  hidden: Partial<Record<Section, Totals>>;
}

export const mediaType = (f: Pick<FileRecord, "type" | "name">): "image" | "video" | "other" =>
  f.type.startsWith("image/") || /\.(jpe?g|png|webp|gif|heic|avif)$/i.test(f.name) ? "image"
    : f.type.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/i.test(f.name) ? "video" : "other";

export const STATES = {
  used: "مستخدم",
  maybe: "قد يكون مستخدماً",
  recent: "جديد بلا ارتباط",
  unused: "غير مستخدم",
  kept: "بلا ارتباط (محمي)",
} as const;
export type FileState = keyof typeof STATES;

export function stateOf(f: FileRecord, now: number): FileState {
  if (f.refCount) return "used";
  if (f.maybe) return "maybe";
  if (!placeOf(f.name).deletable) return "kept";
  return now - f.created < FRESH_MS ? "recent" : "unused";
}

/* ------------------------------ كشف الارتباط ------------------------------ */
const decode = (s: string) =>
  s.replace(/(?:%[0-9a-f]{2})+/gi, (m) => {
    try {
      return decodeURIComponent(m);
    } catch {
      return m;
    }
  });

/** النص كما هو، ثم بعد فك ترميزه مرة ومرتين (رابط داخل رابط محسّن الصور). */
function variants(text: string): string[] {
  const out = [text];
  for (let i = 0; i < 3; i++) {
    const next = decode(out[out.length - 1]);
    if (next === out[out.length - 1]) break;
    out.push(next);
  }
  return out;
}

const norm = (s: string) => s.normalize("NFC");

/** يعرف أي ملف من `records` يذكره نص ما. */
export class Matcher {
  private byPath = new Map<string, FileRecord[]>();
  private byName = new Map<string, FileRecord[]>();
  private byFolder = new Map<string, FileRecord[]>();
  private inText: RegExp | null;

  constructor(records: FileRecord[]) {
    const tops = new Set<string>();
    const add = (map: Map<string, FileRecord[]>, key: string, f: FileRecord) => {
      const had = map.get(key);
      if (had) had.push(f);
      else map.set(key, [f]);
    };
    for (const f of records) {
      const path = norm(f.name);
      const parts = path.split("/");
      tops.add(parts[0]);
      add(this.byPath, path, f);
      add(this.byName, parts[parts.length - 1], f);
      // مجلد لملف واحد أو قصة واحدة: «نوع/مستخدم/معرّف» فأعمق.
      for (let n = 3; n < parts.length; n++) add(this.byFolder, parts.slice(0, n).join("/"), f);
    }
    const names = [...tops].map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
    this.inText = names ? new RegExp(`(?<![\\w-])(?:${names})/[^?#"'<>\\\\\\s]+`, "g") : null;
  }

  /** الملفات التي يذكرها `text` بمسارها، والتي يذكر اسمها فقط. */
  find(text: string): { exact: Set<FileRecord>; named: Set<FileRecord> } {
    const exact = new Set<FileRecord>();
    const named = new Set<FileRecord>();
    const path = (p: string) => {
      const key = p.replace(/^\/+|\/+$/g, "");
      for (const f of this.byPath.get(key) ?? this.byFolder.get(key) ?? []) exact.add(f);
    };
    for (const raw of variants(text)) {
      const s = norm(raw);
      path(s);
      path(s.replace(/^gs:\/\/[^/]+\//, "").replace(/[?#].*$/, ""));
      // …/o/<المسار مرمَّزاً>?alt=media
      for (const m of s.matchAll(/\/o\/([^?#"'<>\\\s]+)/g)) path(norm(variants(m[1]).pop()!));
      // المسار فيه مسافات وقد فُكّ ترميزه: حتى علامة الاستفهام.
      for (const m of s.matchAll(/\/o\/([^?#"'<>\\]+)/g)) path(m[1]);
      if (this.inText) for (const m of s.matchAll(this.inText)) path(norm(variants(m[0]).pop()!));
      for (const part of s.split(/[/?&#"'<>\\=,;|()[\]{}\n\r\t]+/)) {
        const word = part.trim();
        for (const f of this.byName.get(word) ?? []) named.add(f);
        if (word.includes(" ")) for (const w of word.split(/\s+/)) for (const f of this.byName.get(w) ?? []) named.add(f);
      }
    }
    for (const f of exact) named.delete(f);
    return { exact, named };
  }

  /** يسجّل ما يذكره `text` من وثيقة `doc`. */
  note(text: string, doc: string): void {
    const { exact, named } = this.find(text);
    for (const f of exact) {
      f.refs ??= [];
      if (f.refs.includes(doc)) continue;
      f.refCount = (f.refCount ?? 0) + 1;
      if (f.refs.length < REFS_KEPT) f.refs.push(doc);
    }
    for (const f of named) f.maybe = true;
  }
}

/** كل نص في حقول وثيقة بصيغة REST، ومعه مفاتيح الخرائط. */
export function eachText(value: unknown, found: (text: string) => void): void {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) return value.forEach((v) => eachText(v, found));
  for (const [k, v] of Object.entries(value)) {
    if (k === "stringValue" || k === "referenceValue") {
      if (typeof v === "string") found(v);
    } else if (k === "fields" && v && typeof v === "object") {
      for (const [name, inner] of Object.entries(v)) {
        found(name);
        eachText(inner, found);
      }
    } else if (k !== "bytesValue") eachText(v, found);
  }
}

/* ------------------------------ أين يُستخدم ------------------------------ */
export const USES = {
  listing: "إعلان",
  property: "عقار",
  electronics: "إلكترونيات",
  story: "قصة",
  reel: "ريل",
  store: "متجر أو حساب",
  part: "قطعة غيار",
  post: "منشور",
  site: "واجهة الموقع",
  other: "سجل آخر",
} as const;
export type Use = keyof typeof USES;

/** من مسار الوثيقة: «listings/abc» ← إعلان. */
export function useOf(doc: string): Use {
  const [top, , inner] = doc.split("/");
  // سجلات المستخدم الخاصة (إشعارات، مفضلة، …) لا تُنسب إليه.
  if (inner && top === "users") return "other";
  if (/^listings$/.test(top)) return "listing";
  if (/(stories|highlights)$/i.test(top)) return "story";
  if (/^reels$/.test(top)) return "reel";
  if (/^(posts|community|friday)/i.test(top)) return "post";
  if (/^(users|publicProfiles|merchants|merchantChanges|trustedStores|serviceProviders|electronicsStores|partsStores|partsStoreReviews|real_estate_business|real_estate_agents)$/.test(top)) return "store";
  if (/^real_estate_(listings|projects)$/.test(top)) return "property";
  if (/^partsItems$/.test(top)) return "part";
  if (/^electronics(Auctions)?$/.test(top)) return "electronics";
  if (/^(banners|homepageConfig|brandLogos|electronicsBrands|electronicsCategories|cmsPages|broadcasts|config|settings|taxonomy)$/.test(top)) return "site";
  return "other";
}

export interface ShownRef {
  use: Use;
  label: string;
  /** لا يُعطى لسجل خاص كالمحادثات والبلاغات. */
  id?: string;
  href?: string;
}

export function showRef(doc: string): ShownRef {
  const use = useOf(doc);
  const [top, id] = doc.split("/");
  if (use === "other" || !id) return { use, label: USES[use] };
  const href = use === "listing" ? `/listings/${id}`
    : top === "real_estate_listings" ? `/real-estate/${id}`
    : top === "electronics" ? `/electronics/${id}`
    : top === "partsItems" ? `/parts/item/${id}`
    : top === "partsStores" ? `/parts/store/${id}` : undefined;
  return { use, label: USES[use], id, ...(href ? { href } : {}) };
}

/* ------------------------------ البحث والأرقام ------------------------------ */
export interface FileQuery {
  q?: string;
  section?: Section;
  type?: "image" | "video";
  state?: FileState;
  use?: Use;
  repeated?: boolean;
  sort?: "new" | "old" | "big";
}

const repeatKey = (f: FileRecord) => (f.hash ? `${f.hash}:${f.size}` : "");

function repeatCounts(files: FileRecord[]): Map<string, number> {
  const n = new Map<string, number>();
  for (const f of files) if (f.hash) n.set(repeatKey(f), (n.get(repeatKey(f)) ?? 0) + 1);
  return n;
}

export function findFiles(files: FileRecord[], query: FileQuery, now: number): FileRecord[] {
  const words = (query.q ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  const repeats = query.repeated ? repeatCounts(files) : null;
  const out = files.filter((f) => {
    if (query.section && placeOf(f.name).section !== query.section) return false;
    if (query.type && mediaType(f) !== query.type) return false;
    if (query.state && stateOf(f, now) !== query.state) return false;
    if (query.use && !f.refs?.some((r) => useOf(r) === query.use)) return false;
    if (repeats && (repeats.get(repeatKey(f)) ?? 0) < 2) return false;
    if (!words.length) return true;
    // رقم وثيقة خاصة لا يُبحث به، فلا يُستنتج وجودها.
    const text = `${f.name} ${(f.refs ?? []).filter((r) => useOf(r) !== "other").join(" ")}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const by = query.sort ?? (repeats ? "repeat" : "new");
  return out.sort((a, b) =>
    (by === "big" ? b.size - a.size
      : by === "old" ? a.created - b.created
      : by === "repeat" ? b.size - a.size || repeatKey(a).localeCompare(repeatKey(b))
      : b.created - a.created) || (a.name < b.name ? -1 : 1));
}

export interface Overview {
  total: Totals;
  hidden: Totals;
  trash: Totals;
  states: Record<FileState, Totals>;
  /** النسخ الزائدة من ملفات متطابقة. */
  repeated: Totals;
  sections: { section: Section; files: Totals; unused: Totals; hidden: Totals }[];
}

const zero = (): Totals => ({ count: 0, size: 0 });
const plus = (t: Totals, size: number, count = 1) => {
  t.count += count;
  t.size += size;
};

export function overview(index: Pick<MediaIndex, "files" | "trash" | "hidden">, now: number): Overview {
  const sections = new Map<Section, { files: Totals; unused: Totals; hidden: Totals }>();
  const of = (s: Section) => {
    if (!sections.has(s)) sections.set(s, { files: zero(), unused: zero(), hidden: zero() });
    return sections.get(s)!;
  };
  const out: Overview = {
    total: zero(), hidden: zero(), trash: zero(), repeated: zero(), sections: [],
    states: { used: zero(), maybe: zero(), recent: zero(), unused: zero(), kept: zero() },
  };
  const seen = new Set<string>();
  for (const f of index.files) {
    const s = of(placeOf(f.name).section);
    const state = stateOf(f, now);
    plus(out.total, f.size);
    plus(out.states[state], f.size);
    plus(s.files, f.size);
    if (state === "unused") plus(s.unused, f.size);
    if (!f.hash) continue;
    if (seen.has(repeatKey(f))) plus(out.repeated, f.size);
    seen.add(repeatKey(f));
  }
  for (const f of index.trash) plus(out.trash, f.size);
  for (const [s, t] of Object.entries(index.hidden) as [Section, Totals][]) {
    plus(of(s).hidden, t.size, t.count);
    plus(out.hidden, t.size, t.count);
  }
  out.sections = [...sections].map(([section, t]) => ({ section, ...t }))
    .sort((a, b) => b.files.size + b.hidden.size - a.files.size - a.hidden.size);
  return out;
}

/* ------------------------------ الحذف ------------------------------ */
/** قراءة ناقصة لقاعدة البيانات تجعل كل ملف يبدو بلا ارتباط: نتيجتها لا تُحفظ. */
export const readEnough = (docs: number, expected: number | null): boolean =>
  docs > 0 && (expected === null || docs >= expected * 0.95);

/** سبب منع نقل الملف إلى السلة، أو null. */
export function whyNotTrash(f: FileRecord | undefined, index: Pick<MediaIndex, "readTime">, now: number): string | null {
  if (now - index.readTime > SCAN_VALID_MS) return "مرّت أكثر من ساعة على الفحص. أعد الفحص أولاً.";
  if (!f) return "الملف غير موجود في آخر فحص.";
  const state = stateOf(f, now);
  return state === "unused" ? null : `لا يُحذف: ${STATES[state]}.`;
}

/** سبب منع الحذف النهائي لملف في السلة، أو null. `trashed` وقت دخوله السلة. */
export function whyNotPurge(f: FileRecord | undefined, index: Pick<MediaIndex, "readTime">): string | null {
  if (!f || f.created >= index.readTime) return "أعد الفحص أولاً للتأكد من أن الملف ما زال بلا ارتباط.";
  if (f.refCount || f.maybe) return "ظهر ارتباط بهذا الملف. استعده بدل حذفه.";
  return null;
}
