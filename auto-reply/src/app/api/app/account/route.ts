import { z } from "zod";
import { route } from "@/lib/security/http";
import { deletePerson } from "@/lib/services/people";

/** App Store and Google Play require that a person can delete their account inside the app. */
export const DELETE = route({ access: "signed_in", body: z.object({ confirm: z.literal("DELETE") }).strict(), perMinute: 5 }, async ({ actor }) => ({ ok: true, ...(await deletePerson(actor)) }));
