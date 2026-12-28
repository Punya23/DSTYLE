import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { collectionSchema } from "@/lib/collection-schema";
import { prisma } from "@/lib/prisma";
import { refreshStorefront } from "@/lib/storefront-revalidate";
import { slugify } from "@/lib/utils";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.role || !["ADMIN", "STAFF"].includes(session.user.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const parsed = collectionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request" },
      { status: 400 }
    );
  }
  const slug = slugify(parsed.data.name);
  if (!slug || slug === "all") {
    return NextResponse.json({ error: "Please choose a different name." }, { status: 400 });
  }

  try {
    const collection = await prisma.collection.create({ data: { ...parsed.data, slug } });
    await refreshStorefront();
    revalidatePath("/", "layout"); // the menu, on every page
    return NextResponse.json({ collection }, { status: 201 });
  } catch (err) {
    if ((err as { code?: string })?.code === "P2002") {
      return NextResponse.json({ error: "A collection with that name exists." }, { status: 409 });
    }
    console.error("Create collection error:", err);
    return NextResponse.json({ error: "Could not create the collection." }, { status: 500 });
  }
}
