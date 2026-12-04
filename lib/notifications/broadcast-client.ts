import { getFunctions, httpsCallable } from "firebase/functions";
import { auth } from "@/lib/firebase";

export { callableErrorText } from "@/lib/callable-error";

export interface QueueBroadcastInput {
  title: string;
  body: string;
  image?: string;
  linkText?: string;
  audience: {
    kind: "all" | "verified" | "dealers" | "showrooms" | "user";
    uid?: string;
  };
  includeGuests?: boolean;
  broadcastKind: "featured" | "service" | "campaign" | "general";
  source: "website";
}

export interface QueueBroadcastResult {
  id: string;
  sendAt: number;
  label: string;
  link: string;
}

/** يضع الإشعار في الطابور المشترك (scheduledNotifications) عبر الدالة adminQueueBroadcast. */
export async function queueBroadcast(
  input: QueueBroadcastInput
): Promise<QueueBroadcastResult> {
  const res = await httpsCallable<QueueBroadcastInput, QueueBroadcastResult>(
    getFunctions(auth.app, "us-central1"),
    "adminQueueBroadcast"
  )(input);
  return res.data;
}
