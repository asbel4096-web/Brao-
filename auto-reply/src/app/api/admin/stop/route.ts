import { z } from "zod";
import { col } from "@/lib/firebase/admin";
import { route } from "@/lib/security/http";
import { audit } from "@/lib/services/log";

export const POST = route({ access: "platform", body: z.object({ stopped: z.boolean() }) }, async ({ body, actor }) => {
  await col("settings").doc("platform").set({ emergencyStop: body.stopped, updatedAt: new Date() }, { merge: true });
  await audit("platform", actor.uid, body.stopped ? "platform.stopped" : "platform.resumed");
});
