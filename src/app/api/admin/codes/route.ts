import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ensureSqliteWal, prisma } from "@/lib/db";
import { generatePromoCode, normalizePromoCode } from "@/lib/auth/plans";
import { getCurrentUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const createCodeSchema = z.object({
  code: z.string().trim().max(40).optional(),
  durationDays: z.coerce.number().int().min(0).max(3650).default(30),
  maxUses: z.coerce.number().int().min(1).max(10000).default(1),
  note: z.string().trim().max(120).optional(),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user?.isAdmin) {
    return NextResponse.json({ error: "Acceso restringido." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = createCodeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos." },
      { status: 400 },
    );
  }

  try {
    await ensureSqliteWal();
    const rawCode = parsed.data.code ? normalizePromoCode(parsed.data.code) : "";
    const finalCode = rawCode.length >= 3 ? rawCode : generatePromoCode("PRO");

    const exists = await prisma.promoCode.findUnique({ where: { code: finalCode } });
    if (exists) {
      return NextResponse.json(
        { error: "Ya existe un código con ese nombre." },
        { status: 409 },
      );
    }

    const created = await prisma.promoCode.create({
      data: {
        code: finalCode,
        plan: "PRO",
        durationDays: parsed.data.durationDays,
        maxUses: parsed.data.maxUses,
        note: parsed.data.note || null,
        active: true,
        createdById: user.id,
      },
    });

    return NextResponse.json(
      {
        code: {
          id: created.id,
          code: created.code,
          plan: created.plan,
          durationDays: created.durationDays,
          maxUses: created.maxUses,
          usedCount: created.usedCount,
          note: created.note,
          active: created.active,
          expiresAt: created.expiresAt ? created.expiresAt.toISOString() : null,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 },
    );
  } catch (err) {
    console.error("[POST /api/admin/codes]", err);
    return NextResponse.json(
      { error: "No se pudo crear el código." },
      { status: 500 },
    );
  }
}
