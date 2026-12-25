"use client";
import { createContext, useContext } from "react";
import type { Role } from "@/types";
import { ROLES } from "@/types";
import type { Overview } from "./shell";

export interface Me {
  user: { email: string | null; emailVerified: boolean; superAdmin: boolean };
  tenants: { id: string; name: string; role: Role }[];
  platform: { stopped: boolean; publishing: boolean; facebook: boolean; instagram: boolean; ai: boolean };
}
export interface Session { me: Me; tenant: Me["tenants"][number]; base: string; can: (min: Role) => boolean; pending: number; overview: Overview | null; refresh: () => void }
export const SessionCtx = createContext<Session | null>(null);
export const useSession = () => useContext(SessionCtx)!;
export const roleAtLeast = (r: Role, min: Role) => ROLES.indexOf(r) >= ROLES.indexOf(min);
