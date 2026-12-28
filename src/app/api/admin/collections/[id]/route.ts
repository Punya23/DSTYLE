import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { collectionSchema } from "@/lib/collection-schema";
import { prisma } from "@/lib/prisma";
import { refreshStorefront } from "@/lib/storefront-revalidate";

type Ctx = { params: Promise<{ id: string }> };

async function guard() {
  const role = (await auth())?.user?.role;
  return role === "ADMIN" || role === "STAFF"
    ? null
    : NextResponse.json({ error: "Unauthorized" }, { status: 403 });
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const denied = await guard();
  if (denied) return denied;

  const parsed = collectionSchema.partial().safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request" },
      { status: 400 }
    );
  }

  const { id } = await params;
  try {
    const collection = await prisma.collection.update({ where: { id }, data: parsed.data });
    await refreshStorefront();
    revalidatePath("/", "layout");
    return NextResponse.json({ collection });
  } catch (err) {
    if ((err as { code?: string })?.code === "P2025") {
      return NextResponse.json({ error: "Collection not found" }, { status: 404 });
    }
    console.error("Update collection error:", err);
    return NextResponse.json({ error: "Could not save the collection." }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const denied = await guard();
  if (denied) return denied;

  const { id } = await params;
  try {
    // Only an empty one. In a single statement, so a piece added meanwhile is safe.
    const { count } = await prisma.collection.deleteMany({ where: { id, products: { none: {} } } });
    if (count === 0) {
      const exists = await prisma.collection.count({ where: { id } });
      return exists
        ? NextResponse.json(
            { error: "Move its pieces to another collection first, or hide it instead." },
            { status: 409 }
          )
        : NextResponse.json({ error: "Collection not found" }, { status: 404 });
    }
    await refreshStorefront();
    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete collection error:", err);
    return NextResponse.json({ error: "Could not delete the collection." }, { status: 500 });
  }
}
