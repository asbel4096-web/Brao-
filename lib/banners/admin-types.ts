/**
 * ما تُرجعه الدالة adminBannerList (العقد B5): حملات البانر بأوقات بالميلي ثانية، والبانرات القديمة
 * التي لا حملة لها. أنواع خالصة بلا استيراد.
 */

export type BannerState = "draft" | "published" | "paused" | "archived";
export type DisplayState = "draft" | "scheduled" | "running" | "ended" | "paused" | "archived";

export interface CampaignView {
  id: string;
  state: BannerState;
  displayState: DisplayState;
  title?: string;
  subtitle?: string;
  /** صورة الهاتف (مطلوبة للنشر). */
  mobileImageUrl?: string;
  /** الصورة العريضة (الموقع على الحاسوب). */
  imageUrl?: string;
  destination?: { type: string; id?: string; url?: string };
  startAt?: number;
  endAt?: number;
  order: number;
  placements: string[];
  countries: string[];
  advertiser?: { name: string; accountId?: string };
  needsReview?: "broken_link";
  /** للنسخة العامة وجود الآن. */
  live: boolean;
  syncProblem: boolean;
  updatedAt: number;
}

/** بانر قديم في homepageConfig/main/banners بلا حملة: للعرض فقط. */
export interface OrphanView {
  id: string;
  imageUrl: string;
  mobileImageUrl?: string;
  title?: string;
  link?: string;
  active?: boolean;
  order?: number;
  startAt?: number;
  endAt?: number;
}
