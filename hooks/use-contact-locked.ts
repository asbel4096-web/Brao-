"use client";

import { usePathname } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";

/**
 * True when phone and WhatsApp must wait for a sign-in. The pages that opened to guests for reading keep
 * contact behind the login they always had; the home page, open to guests before, is unchanged.
 */
export function useContactLocked(): boolean {
  const { user } = useAuth();
  return usePathname() !== "/" && !user;
}

export const loginHref = (path: string) => `/login?redirect=${encodeURIComponent(path)}`;
