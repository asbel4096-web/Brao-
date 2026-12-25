import { route } from "@/lib/security/http";
import { env } from "@/lib/env";
import { listAccounts } from "@/lib/services/accounts";

export const GET = route({ access: "viewer" }, async ({ tenantId }) => ({
  accounts: (await listAccounts(tenantId)).map(({ connectedBy: _, ...a }) => a), providers: { facebook: env.hasFacebook(), instagram: env.hasInstagram() },
}));
