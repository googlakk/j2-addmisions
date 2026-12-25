import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { preferredTrack } from "@/lib/payments/service";

/** Opens the admission the participant already pays for (or the college one). */
export default async function CabinetIndex({ params }: PageProps<"/[locale]/cabinet">) {
  const { locale } = await params;
  const user = await requireUser(locale);
  if (user.role !== "participant") redirect(`/${locale}/admin`);
  if (!user.profileCompletedAt) redirect(`/${locale}/profile`);
  redirect(`/${locale}/cabinet/${await preferredTrack(user.id)}`);
}
