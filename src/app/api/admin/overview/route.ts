import { NextResponse } from "next/server";
import { ensureSqliteWal, prisma } from "@/lib/db";
import { isEffectivePro } from "@/lib/auth/plans";
import { getCurrentUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user?.isAdmin) {
    return NextResponse.json({ error: "Acceso restringido." }, { status: 403 });
  }

  try {
    await ensureSqliteWal();
    const [users, codes, customPortfoliosCount] = await Promise.all([
      prisma.user.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          _count: { select: { portfolios: true } },
        },
      }),
      prisma.promoCode.findMany({
        orderBy: { createdAt: "desc" },
      }),
      prisma.paperAccount.count({ where: { isPreset: false } }),
    ]);

    const mappedUsers = users.map((u) => {
      const effectivePro = isEffectivePro(u, Date.now(), { ignoreLaunchMode: true });
      return {
        id: u.id,
        email: u.email,
        name: u.name,
        avatarUrl: u.avatarUrl,
        role: u.role === "ADMIN" ? "ADMIN" : "USER",
        plan: effectivePro ? "PRO" : "FREE",
        planExpiresAt: u.planExpiresAt ? u.planExpiresAt.toISOString() : null,
        isPro: effectivePro,
        hasGoogle: Boolean(u.googleId),
        hasPassword: Boolean(u.passwordHash),
        portfoliosCount: u._count.portfolios,
        createdAt: u.createdAt.toISOString(),
      };
    });

    const proUsersCount = mappedUsers.filter((u) => u.isPro).length;
    const activeCodesCount = codes.filter(
      (c) =>
        c.active &&
        c.usedCount < c.maxUses &&
        (!c.expiresAt || c.expiresAt.getTime() > Date.now()),
    ).length;

    return NextResponse.json({
      stats: {
        totalUsers: mappedUsers.length,
        proUsers: proUsersCount,
        activeCodes: activeCodesCount,
        customPortfolios: customPortfoliosCount,
      },
      users: mappedUsers,
      codes: codes.map((c) => ({
        id: c.id,
        code: c.code,
        plan: c.plan,
        durationDays: c.durationDays,
        maxUses: c.maxUses,
        usedCount: c.usedCount,
        note: c.note,
        active: c.active,
        expiresAt: c.expiresAt ? c.expiresAt.toISOString() : null,
        createdAt: c.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error("[GET /api/admin/overview]", err);
    return NextResponse.json(
      { error: "No se pudo cargar el panel de administración." },
      { status: 500 },
    );
  }
}
