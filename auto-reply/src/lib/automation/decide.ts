import type { Account, DecisionSource, Intent, Lang, ListingFacts, PostIntent, PostSettings, PromptSettings, TenantSettings } from "@/types";
import type { AiOutcome } from "@/lib/ai";
import type { HandsOff } from "@/lib/ai/prompt";
import { HANDOFF_REPLY, PRIVATE_SENT_REPLY } from "@/config/defaults";
import { classifyByKeywords } from "./keywords";
import { pickRule, type StoredRule } from "./rules-engine";
import { checkReply, claimsSent, looksLikeInjection } from "./safety";
import { aboutTheCar, composeReply, render, templateValues, type Values } from "./templates";
import { detectLanguage, latinDigits } from "./text";

export interface Decision {
  intent: Intent; confidence: number; language: Lang | null; source: DecisionSource; ruleId: string | null;
  reply: string | null; action: "publish" | "review" | "skip"; reasons: string[]; aiCached: boolean;
  /** sent to the commenter's inbox first; `reply` then says that it was sent */
  privateReply: string | null;
}
export interface DecideInput {
  text: string; nested: boolean; authorKnown: boolean; accountId: string; postId: string | null;
  account: Pick<Account, "mode" | "categoryPolicy" | "minConfidence" | "nestedComments" | "automationEnabled" | "replyTemplate">;
  /** the post's own settings; without them the account decides, as before */
  post?: PostSettings | null;
  rules: StoredRule[]; prompt: PromptSettings; settings: TenantSettings; listing: ListingFacts | null; postText: string; aiAllowed: boolean;
  /** the business published this post itself; a visitor's post proves nothing */
  postIsOurs?: boolean;
  /** Meta lets us send this account's private messages */
  canMessage?: boolean;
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

/**
 * The one price a post of ours states next to the word itself. Null when it states none, several, or another currency.
 * A year or a phone number is never taken for a price.
 */
export function writtenPrice(postText: string): string | null {
  const t = latinDigits(postText);
  if (/\$|دولار|يورو|€|usd|eur|قسط|تقسيط|مقدم/i.test(t)) return null;
  const found = [...t.matchAll(/(?:سعر|price)[^\d\n]{0,25}(?<!\d)(\d{1,3}(?:[,٬.]\d{3})+|\d{4,6})(?![\d,٬.]*\d)/gi)].map((m) => m[1]!).filter((n) => !/^(19|20)\d\d$/.test(n));
  return new Set(found.map((n) => n.replace(/\D/g, ""))).size === 1 ? found[0]! : null;
}

/** The price alone, when there is no listing for the full ready-made reply. */
const priceMessage = (v: Values, lang: Lang) => lang === "ar"
  ? `أهلاً بك، ${v.title ? `سعر ${v.title} هو` : "السعر هو"} ${v.price} د.ل.` : `Hello, the price${v.title ? ` of ${v.title}` : ""} is ${v.price} LYD.`;

/** Rules, then the post's or account's template, then built-in keywords and templates, then AI. Decides, but changes nothing. */
export async function decide(i: DecideInput, ai: (facts: Values, handsOff: HandsOff | null) => Promise<AiOutcome>): Promise<Decision> {
  const language = detectLanguage(i.text);
  const lang: Lang = language ?? "ar";
  const kw = classifyByKeywords(i.text);
  const base = { intent: kw.intents[0]!, confidence: kw.confidence, language, ruleId: null, reply: null, aiCached: false, privateReply: null } as const;
  const skip = (reason: string): Decision => ({ ...base, source: "keywords", action: "skip", reasons: [reason] });

  const replyAll = i.settings.replyAll;
  const emoji = kw.empty && replyAll && /\p{Extended_Pictographic}/u.test(i.text);
  if (kw.empty && !emoji) return skip("no_text");
  if (i.nested && i.account.nestedComments === "ignore") return skip("nested_comment");

  const values = templateValues(i.prompt, i.listing, i.settings.shareListingPhone);
  const post = i.post ?? null;
  // Automatic mode: AI looks after the comment to the end and nothing waits for a person. A post with its own choice keeps it.
  // When everything is to be answered, a post that replies by itself is looked after in the same way.
  const automatic = (post?.enabled ?? null) === null ? i.account.mode === "automatic" : replyAll && post!.enabled === true;
  const handsOff: HandsOff | null = automatic && i.account.automationEnabled && !post?.requireApproval
    ? { postIsOurs: !!i.postIsOurs, nested: i.nested, ...(replyAll && { all: true }) } : null;
  if (emoji && !(handsOff && i.aiAllowed)) return skip("no_text");
  let answered: "no" | "nothing_to_say" | "yes" = "no";
  // A linked listing is newer than what the owner typed by hand.
  if (post) { values.title ??= post.vehicleName || null; values.price ??= post.price && !i.listing ? post.price.toLocaleString("en-US") : null; values.url ??= post.listingUrl || null; }
  const injection = looksLikeInjection(i.text);
  const rule = pickRule(post && !post.useKeywords ? [] : i.rules, { text: i.text, intents: kw.confidence >= 0.5 ? kw.intents : [], accountId: i.accountId, postId: i.postId });

  let intent: Intent = base.intent, confidence = base.confidence, source: DecisionSource = "keywords", reply: string | null = null, aiCached = false;
  const reasons: string[] = [];
  const clear = kw.confidence >= 0.7 && !kw.smallTalk && !kw.empty;
  const sold = i.listing?.availability === "sold" && kw.intents.some(aboutTheCar);
  const mayAsk = i.aiAllowed && (!post || post.useAi);
  const priceGoesPrivate = i.settings.privatePrice && !!i.canMessage && i.authorKnown && !injection && i.listing?.availability !== "sold" && (!rule || rule.action === "reply");
  let inbox = "", asked = false;
  // A template that says the price was sent answers a price question only, and only once it is true.
  const written = ownTemplate(post, i.account), wording = i.settings.privatePrice && written && claimsSent(written.text) ? render(written.text, values) : null;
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
    // Praise needs no answer, unless the owner told AI how to answer it.
    const praise = kw.smallTalk && !!handsOff && (replyAll || (i.aiAllowed && !!i.prompt.instructions.trim()));
    if (kw.smallTalk && !praise) return skip("small_talk");
    if (clear && i.account.categoryPolicy[intent] === "ignore" && !chosen(intent)) return skip("category_ignored");
    // Complaints and insults go to a person; there is nothing for AI to add. Suspicious text never reaches it.
    const hopeless = clear && (handsOff ? ["offensive_content", "spam"] : ["complaint", "offensive_content", "spam"]).includes(intent);
    // A sold car is never priced or offered, not even by the owner's template.
    const own = sold || hopeless || injection || wording ? null : written;
    const general = i.prompt.generalReply.trim() && !sold ? { text: i.prompt.generalReply, source: "template_general" as const } : null;
    if (clear && own) apply(own);
    else if (clear) reply = composeReply(kw.intents, i.listing, i.prompt, lang, values);
    // The price is known and goes to the inbox: nothing is left to ask AI.
    const settled = priceGoesPrivate && !!values.price && clear && kw.intents.every((x) => x === "price_inquiry");
    if (!reply && !hopeless && !injection && !settled && !(clear && own)) {
      if (mayAsk) {
        asked = true;
        const r = await ai(values, handsOff && priceGoesPrivate ? { ...handsOff, privatePrice: true } : handsOff);
        if (r.ok) {
          source = r.cached ? "ai_cache" : "ai"; aiCached = r.cached;
          intent = r.answer.intent; confidence = r.answer.confidence; reply = r.answer.reply.trim() || null; inbox = handsOff ? (r.answer.private_message ?? "").trim() : "";
          answered = reply || r.answer.needs_human ? "yes" : "nothing_to_say";
          if (r.answer.needs_human) reasons.push("ai_needs_human");
          if (i.account.categoryPolicy[intent] === "ignore" && confidence >= 0.7 && !chosen(intent)) return { ...base, intent, confidence, source, action: "skip", reasons: ["category_ignored"], aiCached };
        } else reasons.push(r.reason);
      } else reasons.push("ai_off");
      // AI gave no answer at all: a template the owner wrote does not depend on what the comment says.
      const last = own ?? general;
      if (last && source === "keywords" && !kw.smallTalk && !emoji) { reasons.length = 0; apply(last); }
      // A known question without its answer: say so, not only that AI did not help.
      if (!reply && (clear || !reasons.length)) reasons.unshift("missing_facts");
    } else if (!reply && hopeless) reasons.push("needs_person");
  }

  if (injection) { reasons.push("suspicious_text"); reply = null; }
  const domains = [...allowedDomains(i.prompt, i.settings, i.listing), ...(post?.listingUrl ? [hostOf(post.listingUrl)] : [])].filter(Boolean);
  if (reply) reasons.push(...checkReply(reply, { listing: i.listing, verifiedText: verifiedText(i.prompt, values) + (handsOff?.postIsOurs ? ` | ${i.postText}` : "") + ` | ${rule?.reply ?? owner}`, allowedDomains: domains, ownerText: !!rule || !!owner }));

  /** The owner's general reply when it is true, otherwise an invitation to write to us. */
  const invitation = () => { const g = i.prompt.generalReply.trim() ? render(i.prompt.generalReply, values) : null; return g && !(i.settings.privatePrice && claimsSent(g)) ? g : HANDOFF_REPLY[lang]; };
  let privateReply: string | null = null;
  const asksPrice = intent === "price_inquiry" || (kw.confidence >= 0.5 && kw.intents.includes("price_inquiry"));
  if (priceGoesPrivate && asksPrice) {
    if (values.price) {
      const full = composeReply(kw.intents, i.listing, i.prompt, lang, values);
      privateReply = full?.includes(values.price) ? full : priceMessage(values, lang);
    } else {
      // The price may be only in the post's text. It counts when we wrote the post ourselves.
      if (!asked && mayAsk && i.postIsOurs) {
        const r = await ai(values, { postIsOurs: true, nested: i.nested, privatePrice: true });
        if (r.ok) inbox = (r.answer.private_message ?? "").trim();
      }
      const facts = verifiedText(i.prompt, values) + (i.postIsOurs ? ` | ${i.postText}` : "");
      if (/\d/.test(latinDigits(inbox)) && !checkReply(inbox, { listing: i.listing, verifiedText: facts, allowedDomains: domains }).length) privateReply = inbox;
      const written = i.postIsOurs && !privateReply ? writtenPrice(i.postText) : null;
      if (written) privateReply = lang === "ar" ? `أهلاً بك، السعر ${written}.` : `Hello, the price is ${written}.`;
    }
  }
  if (privateReply) {
    // The owner's own wording stays when it already says that the price was sent.
    if (!reply || reasons.length || !claimsSent(reply)) reply = wording && !checkReply(wording, { listing: i.listing, verifiedText: `${verifiedText(i.prompt, values)} | ${wording}`, allowedDomains: domains, ownerText: true }).length ? wording : PRIVATE_SENT_REPLY[lang];
    intent = "price_inquiry"; confidence = Math.max(confidence, kw.confidence); reasons.length = 0; answered = "yes";
  } else if (i.settings.privatePrice) {
    // The owner wants the price kept out of public replies, so a message that cannot go out does not put it there.
    const showsPrice = !!reply && asksPrice && !rule && /\d/.test(latinDigits(reply).replaceAll(i.prompt.phone || "\n", ""));
    if (reply && (claimsSent(reply) || showsPrice)) { reply = invitation(); reasons.splice(0, reasons.length, ...reasons.filter((r) => !r.startsWith("reply_"))); }
    // A question about the price is never left without an answer.
    if (asksPrice && answered === "nothing_to_say") answered = "yes";
  }

  if (!reply && !reasons.length) reasons.push("no_reply");
  if (handsOff && !(rule && rule.action === "review")) {
    const done = (action: Decision["action"], why: string[]): Decision => ({ intent, confidence, language, source, ruleId: rule?.id ?? null, reply: action === "publish" ? reply : null, action, reasons: why, aiCached, privateReply: action === "publish" ? privateReply : null });
    if (injection) return done("skip", ["suspicious_text"]);
    // Without an author it could be our own reply, and answering that would never end.
    if (!i.authorKnown) return done("skip", ["author_unknown"]);
    if (["spam", "offensive_content"].includes(intent)) return done("skip", ["category_ignored"]);
    if (replyAll && kw.smallTalk && (!reply || reasons.some((r) => r.startsWith("reply_")))) { reply = "🤍"; return done("publish", []); }
    if (answered === "nothing_to_say") return done("skip", ["no_answer_needed"]);
    // An invitation to write is no answer to praise.
    if (kw.smallTalk && (!reply || reasons.some((r) => r.startsWith("reply_")))) return done("skip", ["small_talk"]);
    if (reply && !reasons.length) return done("publish", []);
    // A legal threat is the one thing AI hands back; and when AI itself fails, an unclear comment is kept, not guessed at.
    if ((intent === "complaint" && !reply) || (answered === "no" && !clear && !rule)) return done("review", [...new Set(reasons)]);
    // The answer is missing or did not pass the checks: say something true instead.
    reply = invitation();
    return done("publish", ["handoff_reply"]);
  }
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
    return { intent, confidence, language, source, ruleId: rule?.id ?? null, reply, action: reasons.length ? "review" : "publish", reasons: [...new Set(reasons)], aiCached, privateReply: reply ? privateReply : null };
  }
  if (i.account.mode === "manual") reasons.push("manual_mode");
  if (i.account.mode === "hybrid" && source !== "rule" && seen.some((x) => i.account.categoryPolicy[x] !== "auto")) reasons.push("category_review");
  if (i.account.mode === "automatic" && source !== "rule" && ["unknown", "complaint", "offensive_content", "spam"].includes(intent)) reasons.push("category_review");

  return { intent, confidence, language, source, ruleId: rule?.id ?? null, reply, action: reasons.length ? "review" : "publish", reasons: [...new Set(reasons)], aiCached, privateReply: reply ? privateReply : null };
}
