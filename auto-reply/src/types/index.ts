export const INTENTS = [
  "price_inquiry", "availability_inquiry", "location_inquiry", "phone_number_request", "vehicle_details",
  "app_download", "complaint", "purchase_intent", "spam", "offensive_content", "unknown",
] as const;
export type Intent = (typeof INTENTS)[number];

export const PLATFORMS = ["facebook", "instagram"] as const;
export type Platform = (typeof PLATFORMS)[number];

export const MODES = ["automatic", "manual", "hybrid"] as const;
export type Mode = (typeof MODES)[number];

export const POLICIES = ["auto", "review", "ignore"] as const;
export type Policy = (typeof POLICIES)[number];
export type CategoryPolicy = Record<Intent, Policy>;

export const ROLES = ["viewer", "moderator", "tenant_admin", "tenant_owner", "super_admin"] as const;
export type Role = (typeof ROLES)[number];

export type Lang = "ar" | "en";

export const TEMPLATE_KEYS = [
  "price", "price_unavailable", "available", "reserved", "sold", "location", "phone", "details", "app_download",
] as const;
export type TemplateKey = (typeof TEMPLATE_KEYS)[number];
export type Templates = Record<TemplateKey, Record<Lang, string>>;

export const PROCESSING_STATUSES = [
  /** waiting for the engine */ "received",
  /** the engine has decided; a person must act */ "awaiting_review",
  /** approved; waiting to be sent */ "ready",
  "publishing", "published",
  /** everything passed, but publishing is switched off on this server */ "simulated",
  "skipped", "failed", "removed",
] as const;
export type ProcessingStatus = (typeof PROCESSING_STATUSES)[number];

export const APPROVAL_STATUSES = ["none", "pending", "auto_approved", "approved", "rejected"] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const ACCOUNT_STATUSES = ["pending_selection", "active", "needs_reconnect", "disconnected"] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export interface Account {
  tenantId: string;
  platform: Platform;
  externalId: string;
  name: string;
  username: string | null;
  connection: "facebook_login" | "instagram_login";
  linkedPageId: string | null;
  status: AccountStatus;
  automationEnabled: boolean;
  mode: Mode;
  categoryPolicy: CategoryPolicy;
  minConfidence: number;
  nestedComments: "review" | "ignore";
  webhookSubscribed: boolean;
  /** keyed hash of the Meta user who connected it, so that a later deletion request still finds the data */
  connectedBy: string | null;
  /** the account's own default reply, used by posts that have none; absent on accounts saved before it existed */
  replyTemplate?: string;
  /** Meta let this app send private messages for the account when it was last connected */
  canMessage?: boolean;
  /** posts where Meta refused a reply for lack of permission since the last published reply */
  refusedPosts?: string[];
  postsSyncedAt?: Date;
  /** Instagram only: when comments were last asked for, and up to when they are stored */
  commentsReadAt?: Date;
  commentsReadUntil?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type DecisionSource = "rule" | "keywords" | "ai" | "ai_cache" | "template_post" | "template_account" | "template_general" | "none";

export const POST_KINDS = ["photo", "video", "reel", "album", "link", "text"] as const;
export type PostKind = (typeof POST_KINDS)[number];

/** Comment types a post may answer by itself. Complaints, insults and spam always go to a person. */
export const POST_INTENTS = ["price_inquiry", "availability_inquiry", "location_inquiry", "phone_number_request", "vehicle_details", "app_download", "purchase_intent", "unknown"] as const satisfies readonly Intent[];
export type PostIntent = (typeof POST_INTENTS)[number];

/** One post's own reply settings. A post without them follows its account. */
export interface PostSettings {
  /** true: replies by itself; false: every reply waits; null: follows the account */
  enabled: boolean | null;
  template: string;
  useKeywords: boolean;
  useAi: boolean;
  requireApproval: boolean;
  /** automatic replies on this post, in total; null: no limit */
  maxReplies: number | null;
  intents: PostIntent[];
  /** facts typed by the owner, used when no listing is linked */
  vehicleName: string;
  price: number | null;
  listingUrl: string;
}

export interface CommentDoc {
  tenantId: string;
  accountId: string;
  platform: Platform;
  externalCommentId: string;
  postId: string | null;
  mediaId: string | null;
  parentId: string | null;
  nested: boolean;
  /** keyed hash of the commenter's id; the name and id themselves are never stored */
  authorKey: string | null;
  commentText: string;
  searchTokens: string[];
  intent: Intent;
  language: Lang | null;
  confidence: number;
  decisionSource: DecisionSource;
  matchedRuleId: string | null;
  listingId: string | null;
  suggestedReply: string | null;
  publishedReply: string | null;
  /** goes to the commenter's inbox before the public reply; absent on most comments */
  privateReply?: string | null;
  /** unsure: Meta did not answer, so it may have arrived */
  privateStatus?: "sent" | "failed" | "unsure" | null;
  replyExternalId: string | null;
  approvalStatus: ApprovalStatus;
  processingStatus: ProcessingStatus;
  /** machine codes explaining the current status; translated in the dashboard */
  reasons: string[];
  errorClass: string | null;
  /** Meta's own error number for a reply it refused */
  errorCode?: number | null;
  counted: boolean;
  /** this automatic reply took one place in its post's limit */
  postCounted?: boolean;
  decidedBy: string | null;
  receivedAt: Date;
  processedAt: Date | null;
  repliedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  /** deleted after this date (retention) */
  expireAt: Date;
}

export interface Rule {
  tenantId: string;
  name: string;
  enabled: boolean;
  priority: number;
  match: "exact" | "partial" | "intent";
  keywords: string[];
  intent: Intent;
  action: "reply" | "review" | "ignore";
  reply: string;
  accountIds: string[];
  postIds: string[];
}

export interface TenantSettings {
  emergencyStop: boolean;
  ai: { enabled: boolean; dailyLimitUsd: number; monthlyLimitUsd: number };
  retentionDays: number;
  allowedDomains: string[];
  shareListingPhone: boolean;
  /** AI also answers praise, greetings and opinions; only insults, spam and other people's conversations are left */
  replyAll: boolean;
  /** the price goes to the commenter's inbox, and the public reply only says so */
  privatePrice: boolean;
  /** set by the platform administrator only */
  listingSource: "none" | "bratsho_car";
}

export interface PromptSettings {
  businessName: string;
  description: string;
  phone: string;
  address: string;
  hours: string;
  website: string;
  appUrl: string;
  tone: string;
  instructions: string;
  templates: Templates;
  /** last resort when no other template can answer */
  generalReply: string;
  version: number;
}

export interface Plan {
  name: { ar: string; en: string };
  maxAccounts: number;
  maxCommentsPerMonth: number;
  maxMembers: number;
  aiEnabled: boolean;
  aiMonthlyLimitUsd: number;
  advancedAnalytics: boolean;
  order: number;
}

export const SUBSCRIPTION_STATUSES = ["trialing", "active", "past_due", "suspended", "cancelled"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];
export interface Subscription { planId: string; status: SubscriptionStatus; renewsAt: Date }

/** Verified facts about the listing a post is about. Only these may be stated in a reply. */
export interface ListingFacts {
  id: string;
  title: string;
  make: string | null;
  model: string | null;
  year: number | null;
  price: number | null;
  mileage: number | null;
  city: string | null;
  phone: string | null;
  url: string;
  availability: "available" | "reserved" | "sold";
}
