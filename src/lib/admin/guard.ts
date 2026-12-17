import "server-only";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { canEdit, canView, type Area } from "./access";

export async function guard(locale: string, area: Area, mode: "view" | "edit" = "view") {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login?next=/${locale}/admin`);
  if (user.role === "participant") notFound();
  const ok = mode === "edit" ? canEdit(user.role, area) : canView(user.role, area);
  if (!ok) redirect(`/${locale}/admin/forbidden`);
  return user;
}
