import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ensureSqliteWal, prisma } from "@/lib/db";
import { isEffectivePro } from "@/lib/auth/plans";
import { getCurrentUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const patchUserSchema = z.object({
  plan: z.enum(["FREE", "PRO"]).optional(),
  durationDays: z.coerce.number().int().min(0).max(3650).optional(),
  role: z.enum(["USER", "ADMIN"]).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const actor = await getCurrentUser();
  if (!actor?.isAdmin) {
    return NextResponse.json({ error: "Acceso restringido." }, { status: 403 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = patchUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  }

  try {
    await ensureSqliteWal();
    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) {
      return NextResponse.json({ error: "Usuario no encontrado." }, { status: 404 });
    }

    if (parsed.data.role === "USER" && target.role === "ADMIN") {
      const adminCount = await prisma.user.count({ where: { role: "ADMIN" } });
      if (adminCount <= 1) {
        return NextResponse.json(
          { error: "No podés quitar el rol Admin al último administrador." },
          { status: 400 },
        );
      }
    }

    const data: {
      plan?: string;
      planExpiresAt?: Date | null;
      role?: string;
    } = {};

    if (parsed.data.role) {
      data.role = parsed.data.role;
      if (parsed.data.role === "ADMIN") {
        data.plan = "PRO";
        data.planExpiresAt = null;
      }
    }

    if (parsed.data.plan === "FREE") {
      data.plan = "FREE";
      data.planExpiresAt = null;
    } else if (parsed.data.plan === "PRO") {
      data.plan = "PRO";
      const days = parsed.data.durationDays ?? 30;
      data.planExpiresAt =
        days > 0 ? new Date(Date.now() + days * 24 * 60 * 60 * 1000) : null;
    }

    const updated = await prisma.user.update({
      where: { id },
      data,
    });

    const pro = isEffectivePro(updated);
    return NextResponse.json({
      user: {
        id: updated.id,
        email: updated.email,
        name: updated.name,
        role: updated.role,
        plan: pro ? "PRO" : "FREE",
        planExpiresAt: updated.planExpiresAt ? updated.planExpiresAt.toISOString() : null,
        isPro: pro,
      },
    });
  } catch (err) {
    console.error("[PATCH /api/admin/users/[id]]", err);
    return NextResponse.json(
      { error: "No se pudo actualizar el usuario." },
      { status: 500 },
    );
  }
}
