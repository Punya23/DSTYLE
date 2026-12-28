import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { AdminNav } from "@/components/admin/AdminNav";

/**
 * Covers every page below. Without it `next build` tries to prerender them, and
 * their queries run against the database during each deploy.
 */
export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Defense-in-depth: proxy.ts guards /admin at the edge, but authorization
  // must also be enforced server-side (per Next.js data-security guidance).
  const session = await auth();
  const role = session?.user?.role;
  if (!session?.user || (role !== "ADMIN" && role !== "STAFF")) {
    redirect("/");
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f4f1ea] md:flex-row">
      <AdminNav email={session.user.email} />
      <main className="flex-1 overflow-y-auto min-w-0">{children}</main>
    </div>
  );
}
