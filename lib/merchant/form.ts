/** The owner's form and the reviewer's choices: pure decisions, no Firebase. The app's lib/features/merchants/merchant_form.dart does the same. */
import {
  DAYS, DEPARTMENTS, LIMITS, SOCIAL, TYPES, validateMerchant, visibleDepartments, type Branch, type DepartmentFacts, type Doc, type Errors, type Hours, type Merchant,
} from "./core";

export type BranchDraft = Omit<Branch, "hours"> & { hours: Hours };
/** Texts as typed. `logo` and `cover`: a link, or the key of a file that is not uploaded yet («local:…»). */
export interface Draft {
  type: string; departments: string[]; name: string; bio: string; city: string; countryCode: string; phone: string; whatsapp: string;
  logo: string | null; cover: string | null; social: Record<string, string>; hours: Hours; paymentMethods: string[]; branches: BranchDraft[];
}
export type Step = 1 | 2 | 3;
/** What a reviewer has to accept for a shown store. */
export interface Identity { name: string; type: string; logo: string | null; cover: string | null }

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const inOrder = (list: string[]) => DEPARTMENTS.map((d) => d.id).filter((d) => list.includes(d));
const empty = (): Draft => ({
  type: "", departments: [], name: "", bio: "", city: "", countryCode: "LY", phone: "", whatsapp: "", logo: null, cover: null, social: {}, hours: {},
  paymentMethods: [], branches: [],
});
export const branchOf = (id: string): BranchDraft => ({ id, name: "", city: "", address: "", phone: "", whatsapp: "", location: null, hours: {} });

/** The showroom's page writes a closed day as «closed». Days that cannot be read are left out. */
function hoursOf(raw: unknown): Hours {
  const days = typeof raw === "object" && raw !== null ? (raw as Doc) : {};
  return Object.fromEntries(DAYS.flatMap((d) => {
    const h = days[d] === "closed" ? { closed: true } : days[d];
    return h && !validateMerchant({ hours: { [d]: h } }).hours ? [[d, h]] : [];
  })) as Hours;
}
export function isShowroomAccount(p: Doc | undefined): boolean {
  const type = text(p?.accountType).toLowerCase();
  return type ? type === "dealer" || type === "company" : !!text(p?.businessName);
}

/**
 * A first form from what the account already has. Its pictures are not taken over: the owner can replace those files after a reviewer
 * saw them. Numbers are not either: here everyone who signed in sees them, so the owner types them on purpose.
 */
export function prefill(from: { profile?: Doc; agent?: Doc; electronics?: Doc }): Draft {
  const { profile: p, agent, electronics } = from, showroom = isShowroomAccount(p);
  const has = [showroom && "cars", agent && "real_estate", electronics && "electronics"].filter(Boolean) as string[];
  const first = (...v: unknown[]) => v.map(text).find(Boolean) ?? "";
  return {
    ...empty(),
    type: has.length > 1 ? "general_store" : TYPES.find((t) => t.primary === has[0])?.id ?? "",
    departments: has,
    name: first(showroom && (p?.dealerName || p?.businessName), agent?.name, electronics?.name).slice(0, LIMITS.nameMax),
    bio: first(showroom && (p?.dealerBio || p?.bio), agent?.bio, electronics?.bio).slice(0, LIMITS.bioMax),
    city: first(p?.city, agent?.city, electronics?.city),
    hours: hoursOf(showroom ? p?.workingHours : null),
  };
}

/** `waiting`: the name, type and pictures that a reviewer has not seen yet. Saving the shown ones instead would withdraw them. */
export const draftOf = (m: Merchant, waiting: Identity | null): Draft => ({
  type: m.type, departments: m.departments, name: m.name, bio: m.bio, city: m.city, countryCode: m.countryCode, phone: m.phone, whatsapp: m.whatsapp,
  logo: m.logo, cover: m.cover, social: m.social, hours: m.hours ?? {}, paymentMethods: m.paymentMethods,
  branches: m.branches.map((b) => ({ ...b, hours: b.hours ?? {} })),
  ...(waiting && { name: waiting.name, type: waiting.type, logo: waiting.logo, cover: waiting.cover }),
});

export function withType(d: Draft, type: string): Draft {
  const primary = TYPES.find((t) => t.id === type)?.primary;
  return { ...d, type, departments: inOrder(primary ? [...d.departments, primary] : d.departments) };
}
export const withDepartment = (d: Draft, id: string): Draft =>
  ({ ...d, departments: inOrder(d.departments.includes(id) ? d.departments.filter((x) => x !== id) : [...d.departments, id]) });

/** What the server gets. `uploaded`: key of a new picture → its link; without a link it is left out. */
export function payloadOf(d: Draft, uploaded: Record<string, string>): Doc {
  const or = (v: string) => v.trim() || null;
  const picture = (v: string | null) => (v?.startsWith("local:") ? uploaded[v] ?? null : v);
  const hours = (h: Hours) => (Object.keys(h).length ? h : null);
  return {
    type: d.type || null, departments: d.departments, name: d.name.trim(), bio: or(d.bio), city: d.city.trim(), countryCode: d.countryCode,
    phone: or(d.phone), whatsapp: or(d.whatsapp), logo: picture(d.logo), cover: picture(d.cover),
    social: Object.fromEntries(SOCIAL.flatMap((k) => (d.social[k]?.trim() ? [[k, d.social[k].trim()]] : []))),
    hours: hours(d.hours), paymentMethods: d.paymentMethods,
    branches: d.branches.map((b) => ({
      id: b.id, name: b.name.trim(), city: b.city.trim(), address: or(b.address), phone: or(b.phone), whatsapp: or(b.whatsapp), location: b.location, hours: hours(b.hours),
    })),
  };
}

export function stepOf(field: string): Step {
  const whole = field.split(".")[0];
  return ["type", "departments"].includes(whole) ? 1 : ["branches", "hours", "paymentMethods"].includes(whole) ? 3 : 2;
}
export const stepErrors = (d: Draft, step: Step): Errors =>
  Object.fromEntries(Object.entries(validateMerchant(payloadOf(d, {}))).filter(([f]) => stepOf(f) === step));

/** What to tell the owner about a problem of `field`. */
export function errorText(field: string, code: string): string {
  const name = field.split(".").pop() as string;
  if (name === "departments") {
    if (code === "too_short") return "اختر قسمين على الأقل للمتجر متعدد الأقسام";
    return code === "invalid" ? "أبقِ القسم الأساسي لنشاطك مختاراً" : "اختر قسماً واحداً على الأقل";
  }
  if (code === "required") return name === "type" ? "اختر نشاط المتجر" : "مطلوب";
  if (code === "too_short") return name === "name" ? `اكتب ${LIMITS.nameMin} حرفاً على الأقل` : "النص قصير جداً";
  if (code === "too_long") return "النص أطول من المسموح";
  if (code === "too_many") return `الحد ${LIMITS.branchesMax} فروع`;
  if (name === "phone" || name === "whatsapp") return "رقم غير صحيح";
  if (name === "social") return "اكتب الروابط كاملة وتبدأ بـ https://";
  if (name === "logo" || name === "cover") return "تعذّر قبول هذه الصورة. اختر غيرها.";
  if (name === "hours") return "راجع ساعات العمل";
  return "قيمة غير صحيحة";
}

/** How a section stands, for the owner. `href` completes what is missing; empty when nothing can be done now. */
export function departmentStatus(d: string, f: DepartmentFacts): { shown: boolean; text: string; href: string } {
  const n = f.counts[d] ?? 0;
  if (visibleDepartments([d], f).length) return { shown: true, text: n ? `ظاهر في صفحتك، وفيه ${n} من إعلاناتك` : "ظاهر في صفحتك", href: "" };
  const wait = (text: string, href: string) => ({ shown: false, text, href });
  switch (d) {
    case "real_estate":
      if (!f.realEstateOpen) return wait("قسم العقارات غير متاح حالياً", "");
      return f.agentVisible ? wait("أضف عقاراً ليظهر القسم للأعضاء", "/real-estate/add") : wait("أنشئ بطاقة المعلن العقاري ليظهر القسم", "/real-estate/card");
    case "electronics":
      if (!f.electronicsOpen) return wait("قسم الإلكترونيات غير متاح حالياً", "");
      return f.electronicsStoreVisible ? wait("أضف منتجاً ليظهر القسم", "/electronics/add") : wait("أنشئ متجر الإلكترونيات ليظهر القسم", "/electronics/my-store");
    case "services": return wait("أكمل ملف مزود الخدمة ليظهر القسم", "/service-providers/edit");
    case "parts": return wait("أضف إعلان قطع غيار ليظهر القسم", "/add-listing");
    default: return wait("أضف إعلان سيارة ليظهر القسم", "/add-listing");
  }
}

export type Decision = "approve" | "reject" | "suspend" | "restore";
/** The same rules as reviewResult on the server, which decides again. */
export function decisionsOf(m: Pick<Merchant, "status" | "needsRecheck">): Decision[] {
  if (m.status === "suspended") return ["restore"];
  const recheck = m.status === "approved" && m.needsRecheck, out: Decision[] = [];
  if (recheck || m.status === "pending" || m.status === "rejected") out.push("approve");
  if (recheck || m.status === "pending") out.push("reject");
  return [...out, "suspend"];
}
