import { webRouteOf } from "../notifications/web-route";
import { libyaDayKey } from "./banner-model";
import type { CampaignView } from "./admin-types";

/**
 * نموذج تبويب «البنرات» في لوحة الموقع ↔ مدخلات adminBannerSave (العقد B5). دوال خالصة.
 * الحقول التي لا يعرضها الموقع (الدول، الأماكن، النقطة المهمة، المعلن) لا تُرسل أبداً.
 */
export interface BannerForm {
  title: string;
  subtitle: string;
  mobileImageUrl: string;
  imageUrl: string;
  linkText: string;
  /** يوم كامل بتوقيت ليبيا YYYY-MM-DD، أو "" بلا تاريخ. */
  startDay: string;
  endDay: string;
  /** حملة جديدة: تُنشر عند الحفظ. المحفوظة: حالتها (منشورة أم لا). */
  enabled: boolean;
}

/** حقول النموذج النصية بأسماء مفاتيح adminBannerSave نفسها. */
const KEYS = ["title", "subtitle", "mobileImageUrl", "imageUrl", "linkText", "startDay", "endDay"] as const;

/** نص الرابط كما يكتبه المسؤول: خارجي → url؛ غيره → مسار الموقع، وإلا "". */
export function linkTextOf(dest?: { type: string; id?: string; url?: string }): string {
  if (!dest) return "";
  if (dest.type === "external") return dest.url ?? "";
  return webRouteOf(dest) ?? "";
}

const dayOf = (ms: number | undefined): string => (typeof ms === "number" ? libyaDayKey(ms) : "");

/** null = حملة جديدة: كل النصوص فارغة والتفعيل مشغَّل. */
export function formOf(c: CampaignView | null): BannerForm {
  if (!c) {
    return {
      title: "",
      subtitle: "",
      mobileImageUrl: "",
      imageUrl: "",
      linkText: "",
      startDay: "",
      endDay: "",
      enabled: true,
    };
  }
  return {
    title: c.title ?? "",
    subtitle: c.subtitle ?? "",
    mobileImageUrl: c.mobileImageUrl ?? "",
    imageUrl: c.imageUrl ?? "",
    linkText: linkTextOf(c.destination),
    startDay: dayOf(c.startAt),
    endDay: dayOf(c.endAt),
    enabled: c.state === "published",
  };
}

/**
 * الجديدة: كل قيمة غير فارغة + publish. المحفوظة: id وexpectedUpdatedAt وما تغيّر فقط،
 * والممسوح null — إلا الرابط فيُمسح بـ "" لأن الخادم يرفض linkText: null. لا publish لمحفوظة.
 */
export function buildSavePayload(
  original: CampaignView | null,
  form: BannerForm,
  id: string
): Record<string, unknown> {
  const out: Record<string, unknown> = { id };
  if (!original) {
    for (const k of KEYS) {
      const v = form[k].trim();
      if (v !== "") out[k] = v;
    }
    out.publish = form.enabled;
    return out;
  }
  out.expectedUpdatedAt = original.updatedAt;
  const was = formOf(original);
  for (const k of KEYS) {
    const v = form[k].trim();
    if (v === was[k].trim()) continue;
    out[k] = v !== "" ? v : k === "linkText" ? "" : null;
  }
  return out;
}

/** ينقل id خطوة (‎-1 للأعلى، 1 للأسفل)؛ عند الطرف أو غير الموجود يبقى الترتيب كما هو. */
export function moveInOrder(ids: string[], id: string, dir: -1 | 1): string[] {
  const out = [...ids];
  const i = out.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= out.length) return out;
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/**
 * النموذج على أساس حملة أحدث: ما عدّله المسؤول منذ `was` يبقى كما كتبه، والباقي من الحملة
 * الأحدث (فلا يُعاد حفظ قيمة قديمة فوق تغيير جاء من مكان آخر).
 * null = تعارض: حقل عدّله المسؤول وتغيّر في مكان آخر إلى قيمة أخرى. يبقى الأساس القديم، فيرفض
 * الخادم الحفظ التالي (S3) بدل أن يكتب فوق ذلك التغيير.
 */
export function rebaseForm(form: BannerForm, was: BannerForm, fresh: CampaignView): BannerForm | null {
  const out = formOf(fresh);
  for (const k of KEYS) {
    if (form[k] === was[k]) continue;
    if (out[k] !== was[k] && out[k] !== form[k]) return null;
    out[k] = form[k];
  }
  return out;
}
