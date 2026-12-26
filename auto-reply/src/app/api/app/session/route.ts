import { route } from "@/lib/security/http";
import { acceptInvites } from "@/lib/services/members";

/** The app calls this once after signing in, so that a waiting invitation opens. */
export const POST = route({ access: "signed_in", perMinute: 20 }, async ({ actor }) => { await acceptInvites(actor); });
