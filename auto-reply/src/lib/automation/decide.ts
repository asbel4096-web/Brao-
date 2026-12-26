import type { Account, DecisionSource, Intent, Lang, ListingFacts, PostIntent, PostSettings, PromptSettings, TenantSettings } from "@/types";
import type { AiOutcome } from "@/lib/ai";
import { classifyByKeywords } from "./keywords";
import { pickRule, type StoredRule } from "./rules-engine";
import { checkReply, looksLikeInjection } from "./safety";
import { aboutTheCar, composeReply, render, templateValues, type Values } from "./templates";
import { detectLanguage } from "./text";

export interface Decision {
  intent: Intent; confidence: number; language: Lang | null; source: DecisionSource; ruleId: string | null;
  reply: string | null; action: "publish" | "review" | "skip"; reasons: string[]; aiCached: boolean;
}
export interface DecideInput {
  text: string; nested: boolean; authorKnown: boolean; accountId: string; postId: string | null;
  account: Pick<Account, "mode" | "categoryPolicy" | "minConfidence" | "nestedComments" | "automationEnabled" | "replyTemplate">;
  /** the post's own settings; without them the account decides, as before */
  post?: PostSettings | null;
  rules: StoredRule[]; prompt: PromptSettings; settings: TenantSettings; listing: ListingFacts | null; postText: string; aiAllowed: boolean;
}

const hostOf = (u: string) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ""); } catch { return ""; } };
export const allowedDomains = (p: PromptSettings, s: TenantSettings, l: ListingFacts | null) =>
  [...new Set([...s.allowedDomains, hostOf(p.website), hostOf(p.appUrl), l ? hostOf(l.url) : ""])].filter(Boolean);
export const verifiedText = (p: PromptSettings, v: Values) =>
  [...Object.values(v), p.description, p.instructions, p.address, p.hours, p.phone].filter(Boolean).join(" | ");

/** The post's own template first, then the account's. The general one is only a last resort. */
export function ownTemplate(post: PostSettings | null | undefined, account: Pick<Account, "replyTemplate">): { text: string; source: "template_post" | "template_account" } | null {
  if (post?.template.trim()) return { text: post.template, source: "template_post" };
  return account.replyTemplate?.trim() ? { text: account.replyTemplate, source: "template_account" } : null;
}

/** Rules, then the post's or account's template, then built-in keywords and templates, then AI. Decides, but changes nothing. */
export async function decide(i: DecideInput, ai: (facts: Values) => Promise<AiOutcome>): Promise<Decision> {
  const language = detectLanguage(i.text);
  const lang: Lang = language ?? "ar";
  const kw = classifyByKeywords(i.text);
  const base = { intent: kw.intents[0]!, confidence: kw.confidence, language, ruleId: null, reply: null, aiCached: false } as const;
  const skip = (reason: string): Decision => ({ ...base, source: "keywords", action: "skip", reasons: [reason] });

  if (kw.empty) return skip("no_text");
  if (i.nested && i.account.nestedComments === "ignore") return skip("nested_comment");

  const values = templateValues(i.prompt, i.listing, i.settings.shareListingPhone);
  const post = i.post ?? null;
  // A linked listing is newer than what the owner typed by hand.
  if (post) { values.title ??= post.vehicleName || null; values.price ??= post.price && !i.listing ? post.price.toLocaleString("en-US") : null; values.url ??= post.listingUrl || null; }
  const injection = looksLikeInjection(i.text);
  const rule = pickRule(post && !post.useKeywords ? [] : i.rules, { text: i.text, intents: kw.confidence >= 0.5 ? kw.intents : [], accountId: i.accountId, postId: i.postId });

  let intent: Intent = base.intent, confidence = base.confidence, source: DecisionSource = "keywords", reply: string | null = null, aiCached = false;
  const reasons: string[] = [];
  const clear = kw.confidence >= 0.7;
  // An explicit choice for this post outranks the account's category table.
  const chosen = (x: Intent) => post?.enabled === true && post.intents.includes(x as PostIntent);
  let owner = "";
  const apply = (t: { text: string; source: DecisionSource }) => {
    const text = render(t.text, values);
    if (text) { reply = text; source = t.source; owner = t.text; } else reasons.push("missing_facts");
  };

  if (rule) {
    if (rule.action === "ignore") return { ...base, intent: rule.intent, confidence: 1, source: "rule", ruleId: rule.id, action: "skip", reasons: ["rule_ignore"] };
    intent = rule.intent; confidence = 1; source = "rule";
    reply = render(rule.reply, values);
    if (rule.action === "review") reasons.push("rule_review");
    if (!reply && rule.reply.trim()) reasons.push("missing_facts");
  } else {
    if (kw.smallTalk) return skip("small_talk");
    if (clear && i.account.categoryPolicy[intent] === "ignore" && !chosen(intent)) return skip("category_ignored");
    // Complaints and insults go to a person; there is nothing for AI to add. Suspicious text never reaches it.
    const hopeless = clear && ["complaint", "offensive_content", "spam"].includes(intent);
    // A sold car is never priced or offered, not even by the owner's template.
    const sold = i.listing?.availability === "sold" && kw.intents.some(aboutTheCar);
    const own = sold || hopeless || injection ? null : ownTemplate(post, i.account);
    const general = i.prompt.generalReply.trim() && !sold ? { text: i.prompt.generalReply, source: "template_general" as const } : null;
    if (clear && own) apply(own);
    else if (clear) reply = composeReply(kw.intents, i.listing, i.prompt, lang, values);
    if (!reply && !hopeless && !injection && !(clear && own)) {
      if (i.aiAllowed && (!post || post.useAi)) {
        const r = await ai(values);
        if (r.ok) {
          source = r.cached ? "ai_cache" : "ai"; aiCached = r.cached;
          intent = r.answer.intent; confidence = r.answer.confidence; reply = r.answer.reply.trim() || null;
          if (r.answer.needs_human) reasons.push("ai_needs_human");
          if (i.account.categoryPolicy[intent] === "ignore" && confidence >= 0.7 && !chosen(intent)) return { ...base, intent, confidence, source, action: "skip", reasons: ["category_ignored"], aiCached };
        } else reasons.push(r.reason);
      } else reasons.push("ai_off");
      // AI gave no answer at all: a template the owner wrote does not depend on what the comment says.
      const last = own ?? general;
      if (last && source === "keywords") { reasons.length = 0; apply(last); }
      // A known question without its answer: say so, not only that AI did not help.
      if (!reply && (clear || !reasons.length)) reasons.unshift("missing_facts");
    } else if (!reply && hopeless) reasons.push("needs_person");
  }

  if (injection) { reasons.push("suspicious_text"); reply = null; }
  if (reply) reasons.push(...checkReply(reply, { listing: i.listing, verifiedText: verifiedText(i.prompt, values) + ` | ${rule?.reply ?? owner}`, allowedDomains: [...allowedDomains(i.prompt, i.settings, i.listing), ...(post?.listingUrl ? [hostOf(post.listingUrl)] : [])].filter(Boolean), ownerText: !!rule || !!owner }));
  if (!reply && !reasons.length) reasons.push("no_reply");
  if (!i.authorKnown) reasons.push("author_unknown");
  if (i.nested) reasons.push("nested_comment");
  if (!i.account.automationEnabled) reasons.push("automation_off");
  const byTemplate = !!owner;
  if (confidence < i.account.minConfidence && !(byTemplate && post?.enabled === true)) reasons.push("low_confidence");
  if (post?.enabled === false) reasons.push("post_off");
  if (post?.requireApproval) reasons.push("post_approval");
  // Rules are the owner's explicit choice, so the category table applies to everything else.
  // What the vocabulary recognised still counts after AI has named another category: AI cannot lift a review.
  const seen: Intent[] = byTemplate && !clear ? ["unknown"] : [intent, ...(clear ? kw.intents : [])];
  if (post?.enabled === true) {
    // This post was switched on by itself, so its own list of types applies and not the account's mode.
    if (source !== "rule" && !seen.every(chosen)) reasons.push("type_not_selected");
    return { intent, confidence, language, source, ruleId: rule?.id ?? null, reply, action: reasons.length ? "review" : "publish", reasons: [...new Set(reasons)], aiCached };
  }
  if (i.account.mode === "manual") reasons.push("manual_mode");
  if (i.account.mode === "hybrid" && source !== "rule" && seen.some((x) => i.account.categoryPolicy[x] !== "auto")) reasons.push("category_review");
  if (i.account.mode === "automatic" && source !== "rule" && ["unknown", "complaint", "offensive_content", "spam"].includes(intent)) reasons.push("category_review");

  return { intent, confidence, language, source, ruleId: rule?.id ?? null, reply, action: reasons.length ? "review" : "publish", reasons: [...new Set(reasons)], aiCached };
}
