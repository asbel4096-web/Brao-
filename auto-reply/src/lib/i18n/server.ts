import "server-only";
import { cookies } from "next/headers";
import type { Lang } from "@/types";
export const getLang = async (): Promise<Lang> => ((await cookies()).get("lang")?.value === "en" ? "en" : "ar");
