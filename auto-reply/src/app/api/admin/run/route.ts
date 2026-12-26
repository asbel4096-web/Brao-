import { route } from "@/lib/security/http";
import { audit } from "@/lib/services/log";
import { runDue } from "@/lib/services/sweep";

export const maxDuration = 60;

/** The same work as the scheduled sweep, started by hand. Every stop and limit still applies. */
export const POST = route({ access: "platform", perMinute: 4 }, async ({ actor }) => {
  const counts = await runDue(Date.now() + 40000);
  await audit("platform", actor.uid, "platform.run");
  return { done: Object.values(counts).reduce((a, b) => a + b, 0) };
});
