import { getFunctions, httpsCallable } from "firebase/functions";
import { auth } from "@/lib/firebase";
import type { Kind, Overview, Settings } from "@/lib/whatsapp/core";

/** Callables of functions/src/whatsapp (us-central1). Roles, limits and consent are checked there. */
const call = <I, O>(name: string) => async (input: I): Promise<O> =>
  (await httpsCallable<I, O>(getFunctions(auth.app, "us-central1"), name, { timeout: 310_000 })(input)).data;

export const whatsappOverview = call<{ days: number }, Overview>("adminWhatsappOverview");
export const whatsappSaveSettings = call<Settings, { ok: true; settings: Settings }>("adminWhatsappSaveSettings");
export const whatsappTest = call<{ kind: Kind; testPhone?: string }, { status: string; phone: string }>("adminWhatsappTest");
export const whatsappSubmitTemplates =
  call<Record<string, never>, { results: { name: string; result: string }[] }>("adminWhatsappSubmitTemplates");

export type CampaignInput = { campaignId: string; text: string; dryRun: boolean; confirmCount?: number; cursor?: string };
export type CampaignResult = { size: number; maxCostUsd?: number; outcomes?: Record<string, number>; nextCursor?: string | null };
export const whatsappCampaign = call<CampaignInput, CampaignResult>("adminWhatsappCampaign");

export const requestListingInfo = call<{ listingId: string; note: string }, { ok: true; notified: boolean }>("requestListingInfo");

export type Preferences = { phone: string | null; service: boolean; marketing: boolean };
export const whatsappPreferences =
  call<Record<string, never> | { service: boolean; marketing: boolean }, Preferences>("whatsappPreferences");
