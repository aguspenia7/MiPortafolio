import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ensureSqliteWal, prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const patchCodeSchema = z.object({
  active: z.boolean(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user?.isAdmin) {
    return NextResponse.json({ error: "Acceso restringido." }, { status: 403 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = patchCodeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  }

  try {
    await ensureSqliteWal();
    const updated = await prisma.promoCode.update({
      where: { id },
      data: { active: parsed.data.active },
    });
    return NextResponse.json({
      code: {
        id: updated.id,
        code: updated.code,
        active: updated.active,
      },
    });
  } catch (err) {
    console.error("[PATCH /api/admin/codes/[id]]", err);
    return NextResponse.json({ error: "Código no encontrado." }, { status: 404 });
  }
}
