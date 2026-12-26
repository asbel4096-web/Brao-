import { route } from "@/lib/security/http";
import { platformOverview } from "@/lib/services/admin";

export const GET = route({ access: "platform" }, platformOverview);
