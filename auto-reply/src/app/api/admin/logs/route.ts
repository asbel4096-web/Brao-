import { route } from "@/lib/security/http";
import { platformLog } from "@/lib/services/admin";

export const GET = route({ access: "platform" }, async () => ({ logs: await platformLog() }));
