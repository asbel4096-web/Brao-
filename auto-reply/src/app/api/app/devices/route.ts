import { z } from "zod";
import { HttpError, route } from "@/lib/security/http";
import { roleIn } from "@/lib/security/session";
import { forgetDevice, saveDevice } from "@/lib/services/push";

const token = z.string().regex(/^[\w:.-]{20,4096}$/);
const body = z.object({ token, tenant: z.string().regex(/^[A-Za-z0-9-]{3,40}$/), platform: z.enum(["android", "ios"]), lang: z.enum(["ar", "en"]) }).strict();
/** Notifications for one phone, about the business chosen on it. */
export const PUT = route({ access: "signed_in", body, perMinute: 20 }, async ({ actor, body: b }) => {
  if (!(await roleIn(actor, b.tenant))) throw new HttpError(404, "not_found");
  await saveDevice(actor.uid, b);
});
export const DELETE = route({ access: "signed_in", body: z.object({ token }).strict(), perMinute: 20 }, async ({ actor, body }) => { await forgetDevice(actor.uid, body.token); });
