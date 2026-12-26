import { GraphError } from "@/lib/meta/graph";
import { registerWebhooks, SelfCheckError, webhookStates } from "@/lib/meta/app-webhooks";
import { HttpError, route } from "@/lib/security/http";
import { audit } from "@/lib/services/log";

export const maxDuration = 60;
const meta = async <T>(f: () => Promise<T>) => {
  try { return await f(); } catch (e) {
    if (e instanceof GraphError) throw new HttpError(502, "meta_refused");
    if (e instanceof SelfCheckError) throw new HttpError(502, "webhook_unreachable");
    throw e;
  }
};

export const GET = route({ access: "platform" }, async () => ({ webhooks: await meta(webhookStates) }));
export const POST = route({ access: "platform", perMinute: 5 }, async ({ actor }) => {
  const webhooks = await meta(registerWebhooks);
  await audit("platform", actor.uid, "platform.webhooks_registered");
  return { webhooks };
});
