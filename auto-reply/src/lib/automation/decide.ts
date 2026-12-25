import type { Account, DecisionSource, Intent, Lang, ListingFacts, PromptSettings, TenantSettings } from "@/types";
import type { AiOutcome } from "@/lib/ai";
import { classifyByKeywords } from "./keywords";
import { pickRule, type StoredRule } from "./rules-engine";
import { checkReply, looksLikeInjection } from "./safety";
import { composeReply, render, templateValues, type Values } from "./templates";
import { detectLanguage } from "./text";

export interface Decision {
  intent: Intent; confidence: number; language: Lang | null; source: DecisionSource; ruleId: string | null;
  reply: string | null; action: "publish" | "review" | "skip"; reasons: string[]; aiCached: boolean;
}
export interface DecideInput {
  text: string; nested: boolean; authorKnown: boolean; accountId: string; postId: string | null;
  account: Pick<Account, "mode" | "categoryPolicy" | "minConfidence" | "nestedComments" | "automationEnabled">;
  rules: StoredRule[]; prompt: PromptSettings; settings: TenantSettings; listing: ListingFacts | null; postText: string; aiAllowed: boolean;
}

const hostOf = (u: string) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ""); } catch { return ""; } };
export const allowedDomains = (p: PromptSettings, s: TenantSettings, l: ListingFacts | null) =>
  [...new Set([...s.allowedDomains, hostOf(p.website), hostOf(p.appUrl), l ? hostOf(l.url) : ""])].filter(Boolean);
export const verifiedText = (p: PromptSettings, v: Values) =>
  [...Object.values(v), p.description, p.instructions, p.address, p.hours, p.phone].filter(Boolean).join(" | ");

/** Rules, then built-in keywords and templates, then AI. Decides, but changes nothing. */
export async function decide(i: DecideInput, ai: (facts: Values) => Promise<AiOutcome>): Promise<Decision> {
  const language = detectLanguage(i.text);
  const lang: Lang = language ?? "ar";
  const kw = classifyByKeywords(i.text);
  const base = { intent: kw.intents[0]!, confidence: kw.confidence, language, ruleId: null, reply: null, aiCached: false } as const;
  const skip = (reason: string): Decision => ({ ...base, source: "keywords", action: "skip", reasons: [reason] });

  if (kw.empty) return skip("no_text");
  if (i.nested && i.account.nestedComments === "ignore") return skip("nested_comment");

  const values = templateValues(i.prompt, i.listing, i.settings.shareListingPhone);
  const injection = looksLikeInjection(i.text);
  const rule = pickRule(i.rules, { text: i.text, intents: kw.confidence >= 0.5 ? kw.intents : [], accountId: i.accountId, postId: i.postId });

  let intent: Intent = base.intent, confidence = base.confidence, source: DecisionSource = "keywords", reply: string | null = null, aiCached = false;
  const reasons: string[] = [];

  if (rule) {
    if (rule.action === "ignore") return { ...base, intent: rule.intent, confidence: 1, source: "rule", ruleId: rule.id, action: "skip", reasons: ["rule_ignore"] };
    intent = rule.intent; confidence = 1; source = "rule";
    reply = render(rule.reply, values);
    if (rule.action === "review") reasons.push("rule_review");
    if (!reply && rule.reply.trim()) reasons.push("missing_facts");
  } else {
    if (kw.smallTalk) return skip("small_talk");
    if (kw.confidence >= 0.7 && i.account.categoryPolicy[intent] === "ignore") return skip("category_ignored");
    if (kw.confidence >= 0.7) reply = composeReply(kw.intents, i.listing, i.prompt, lang, values);
    // Complaints and insults go to a person; there is nothing for AI to add. Suspicious text never reaches it.
    const hopeless = kw.confidence >= 0.7 && ["complaint", "offensive_content", "spam"].includes(intent);
    if (!reply && !hopeless && !injection) {
      if (i.aiAllowed) {
        const r = await ai(values);
        if (r.ok) {
          source = r.cached ? "ai_cache" : "ai"; aiCached = r.cached;
          intent = r.answer.intent; confidence = r.answer.confidence; reply = r.answer.reply.trim() || null;
          if (r.answer.needs_human) reasons.push("ai_needs_human");
          if (i.account.categoryPolicy[intent] === "ignore" && confidence >= 0.7) return { ...base, intent, confidence, source, action: "skip", reasons: ["category_ignored"], aiCached };
        } else reasons.push(r.reason);
      } else reasons.push("ai_off");
      // A known question without its answer: say so, not only that AI did not help.
      if (!reply && (kw.confidence >= 0.7 || !reasons.length)) reasons.unshift("missing_facts");
    } else if (!reply && hopeless) reasons.push("needs_person");
  }

  if (injection) { reasons.push("suspicious_text"); reply = null; }
  if (reply) reasons.push(...checkReply(reply, { listing: i.listing, verifiedText: verifiedText(i.prompt, values) + (rule ? ` | ${rule.reply}` : ""), allowedDomains: allowedDomains(i.prompt, i.settings, i.listing), ownerText: !!rule }));
  if (!reply && !reasons.length) reasons.push("no_reply");
  if (!i.authorKnown) reasons.push("author_unknown");
  if (i.nested) reasons.push("nested_comment");
  if (!i.account.automationEnabled) reasons.push("automation_off");
  if (confidence < i.account.minConfidence) reasons.push("low_confidence");
  if (i.account.mode === "manual") reasons.push("manual_mode");
  // Rules are the owner's explicit choice, so the category table applies to everything else.
  // What the vocabulary recognised still counts after AI has named another category: AI cannot lift a review.
  const seen = [intent, ...(kw.confidence >= 0.7 ? kw.intents : [])];
  if (i.account.mode === "hybrid" && source !== "rule" && seen.some((x) => i.account.categoryPolicy[x] !== "auto")) reasons.push("category_review");
  if (i.account.mode === "automatic" && source !== "rule" && ["unknown", "complaint", "offensive_content", "spam"].includes(intent)) reasons.push("category_review");

  return { intent, confidence, language, source, ruleId: rule?.id ?? null, reply, action: reasons.length ? "review" : "publish", reasons: [...new Set(reasons)], aiCached };
}
