import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ensureSqliteWal, prisma } from "@/lib/db";
import { normalizePromoCode } from "@/lib/auth/plans";
import { getCurrentUser, toAuthUserDTO } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const redeemSchema = z.object({
  code: z.string().trim().min(3, "Ingresá un código válido.").max(40),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Iniciá sesión para canjear tu código Pro.", code: "AUTH_REQUIRED" },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = redeemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Código inválido." },
      { status: 400 },
    );
  }

  const normalized = normalizePromoCode(parsed.data.code);
  if (normalized.length < 3) {
    return NextResponse.json({ error: "Código inválido." }, { status: 400 });
  }

  try {
    await ensureSqliteWal();
    const promo = await prisma.promoCode.findUnique({ where: { code: normalized } });
    if (!promo || !promo.active) {
      return NextResponse.json(
        { error: "Ese código no existe o fue desactivado." },
        { status: 404 },
      );
    }

    const now = new Date();
    if (promo.expiresAt && promo.expiresAt.getTime() <= now.getTime()) {
      return NextResponse.json(
        { error: "Ese código ya venció." },
        { status: 400 },
      );
    }

    if (promo.usedCount >= promo.maxUses) {
      return NextResponse.json(
        { error: "Ese código ya alcanzó el límite de usos." },
        { status: 400 },
      );
    }

    const alreadyUsed = await prisma.promoCodeRedemption.findUnique({
      where: {
        promoCodeId_userId: {
          promoCodeId: promo.id,
          userId: user.id,
        },
      },
    });
    if (alreadyUsed) {
      return NextResponse.json(
        { error: "Ya canjeaste este código anteriormente." },
        { status: 409 },
      );
    }

    const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
    if (!dbUser) {
      return NextResponse.json({ error: "Usuario no encontrado." }, { status: 404 });
    }

    let nextExpiresAt: Date | null = null;
    if (promo.durationDays > 0) {
      const baseMs =
        dbUser.plan === "PRO" &&
        dbUser.planExpiresAt &&
        dbUser.planExpiresAt.getTime() > now.getTime()
          ? dbUser.planExpiresAt.getTime()
          : now.getTime();
      nextExpiresAt = new Date(baseMs + promo.durationDays * 24 * 60 * 60 * 1000);
    }

    const updatedUser = await prisma.$transaction(async (tx) => {
      await tx.promoCodeRedemption.create({
        data: {
          promoCodeId: promo.id,
          userId: user.id,
        },
      });
      await tx.promoCode.update({
        where: { id: promo.id },
        data: { usedCount: { increment: 1 } },
      });
      return tx.user.update({
        where: { id: user.id },
        data: {
          plan: promo.plan === "PRO" ? "PRO" : "FREE",
          planExpiresAt: nextExpiresAt,
        },
      });
    });

    return NextResponse.json({
      user: toAuthUserDTO(updatedUser),
      redeemed: {
        code: promo.code,
        durationDays: promo.durationDays,
        planExpiresAt: nextExpiresAt ? nextExpiresAt.toISOString() : null,
      },
    });
  } catch (err) {
    console.error("[POST /api/billing/redeem]", err);
    return NextResponse.json(
      { error: "No se pudo canjear el código." },
      { status: 500 },
    );
  }
}
