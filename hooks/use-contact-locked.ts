"use client";

import { useAuth } from "@/contexts/AuthContext";

/** True when phone and WhatsApp must wait for a sign-in: guests never get a seller's number, on any page. */
export function useContactLocked(): boolean {
  return !useAuth().user;
}

export const loginHref = (path: string) => `/login?redirect=${encodeURIComponent(path)}`;
