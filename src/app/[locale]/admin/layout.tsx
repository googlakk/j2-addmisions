import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { canView, NAV, ROLE_LABEL } from "@/lib/admin/access";
import { logout } from "@/lib/actions/auth";

export const metadata = { title: "J2 · Админка", robots: { index: false } };

export default async function AdminLayout({ children, params }: LayoutProps<"/[locale]/admin">) {
  const { locale } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login?next=/${locale}/admin`);
  if (user.role === "participant") notFound();
  const items = NAV.filter((n) => canView(user.role, n.area));
  return (
    <div className="flex min-h-dvh flex-wrap bg-[#f6f7fb]">
      <aside className="w-full border-b border-line bg-ink text-white md:w-60 md:border-b-0">
        <div className="flex items-center justify-between px-5 py-5">
          <Link href={`/${locale}/admin`} className="text-2xl font-extrabold tracking-[-0.04em]">J2<span className="text-orange">·</span>admin</Link>
        </div>
        <nav className="flex flex-wrap gap-1 px-3 pb-3 md:flex-col">
          {items.map((n) => (
            <Link key={n.href} href={`/${locale}/admin${n.href}`} className="rounded-xl px-3 py-2.5 text-[15px] font-medium text-white/80 hover:bg-white/10 hover:text-white">
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="hidden px-5 py-4 text-sm text-white/60 md:block">
          <div className="font-semibold text-white">{user.fullName ?? user.phone}</div>
          <div>{ROLE_LABEL[user.role]}</div>
          <form action={logout} className="mt-3">
            <input type="hidden" name="locale" value={locale} />
            <button className="text-white/70 underline hover:text-white">Выйти</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-[999_1_560px] p-4 sm:p-8">{children}</main>
    </div>
  );
}
