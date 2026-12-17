import "server-only";
import { getCurrentUser } from "@/lib/auth/session";

export async function apiUser() {
  const user = await getCurrentUser();
  if (!user) return { user: null, error: Response.json({ error: "unauthorized" }, { status: 401 }) } as const;
  return { user, error: null } as const;
}
