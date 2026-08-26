import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { AdminNav } from "@/components/admin/AdminNav";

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
    <div className="flex min-h-screen bg-[#f4f1ea]">
      <AdminNav email={session.user.email} />
      <main className="flex-1 overflow-y-auto min-w-0">{children}</main>
    </div>
  );
}
