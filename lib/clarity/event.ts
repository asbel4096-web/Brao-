import type { ClarityEvent } from "./policy";

let sink: ((name: ClarityEvent) => void) | null = null;
export const setClaritySink = (next: typeof sink) => void (sink = next);

/** لا يرمي أبداً، ولا يفعل شيئاً بلا موافقة. */
export function clarityEvent(name: ClarityEvent) {
  try {
    sink?.(name);
  } catch {
    /* التحليلات لا تعطّل ما يفعله المستخدم */
  }
}
