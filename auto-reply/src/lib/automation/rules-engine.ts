import type { Intent, Rule } from "@/types";
import { normalizeText, stemText } from "./text";

export type StoredRule = Rule & { id: string };
export interface RuleInput { text: string; intents: Intent[]; accountId: string; postId: string | null }

export function ruleMatches(r: Rule, i: RuleInput): boolean {
  if (!r.enabled) return false;
  if (r.accountIds.length && !r.accountIds.includes(i.accountId)) return false;
  if (r.postIds.length && (!i.postId || !r.postIds.includes(i.postId))) return false;
  if (r.match === "intent") return i.intents.includes(r.intent);
  const text = normalizeText(i.text), stems = ` ${stemText(text)} `;
  return r.keywords.some((k) => {
    const n = normalizeText(k);
    if (!n) return false;
    return r.match === "exact" ? text === n : stems.includes(` ${stemText(n)} `);
  });
}

const scope = (r: Rule) => (r.postIds.length ? 2 : 0) + (r.accountIds.length ? 1 : 0);
/** Highest priority wins; at equal priority the more specific rule wins (post, then account). */
export function pickRule(rules: StoredRule[], input: RuleInput): StoredRule | null {
  return rules.filter((r) => ruleMatches(r, input))
    .sort((a, b) => b.priority - a.priority || scope(b) - scope(a) || a.id.localeCompare(b.id))[0] ?? null;
}
