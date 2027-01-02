import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { ensureSqliteWal, prisma } from "@/lib/db";
import {
  PortfolioNotificationItem,
  buildPortfolioNotifications,
} from "@/lib/paper/notifications";
import { ensurePresetPortfolios } from "@/lib/paper/portfolio";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user?.isPro) {
    return NextResponse.json(
      {
        error: "Las notificaciones en vivo son parte del plan Pro.",
        code: "PRO_REQUIRED",
      },
      { status: 403 },
    );
  }

  await ensureSqliteWal();
  await ensurePresetPortfolios();

  const accountId = req.nextUrl.searchParams.get("accountId")?.trim() || null;
  const rawLimit = Number(req.nextUrl.searchParams.get("limit") ?? "100");
  const limit = Number.isFinite(rawLimit)
    ? Math.min(200, Math.max(10, Math.round(rawLimit)))
    : 100;

  try {
    const ownerFilter = user.isAdmin
      ? undefined
      : { OR: [{ isPreset: true }, { userId: user.id }] };
    const accounts = await prisma.paperAccount.findMany({
      where: accountId
        ? ownerFilter
          ? { AND: [{ id: accountId }, ownerFilter] }
          : { id: accountId }
        : ownerFilter,
      include: {
        positions: {
          orderBy: { updatedAt: "desc" },
          take: 60,
        },
        decisions: {
          orderBy: { createdAt: "desc" },
          take: 30,
        },
      },
      orderBy: [{ isPreset: "asc" }, { createdAt: "desc" }],
    });

    const all: PortfolioNotificationItem[] = [];
    const byAccountTradeCount: Record<string, number> = {};

    for (const acc of accounts) {
      const openPositions = acc.positions
        .filter((p) => p.status === "OPEN")
        .map((p) => ({
          id: p.id,
          symbol: p.symbol,
          quantity: p.quantity,
          entryPrice: p.entryPrice,
          allocatedUsd: p.allocatedUsd,
          patternName: p.patternName,
          openedAt: p.openedAt.toISOString(),
        }));
      const closedPositions = acc.positions
        .filter((p) => p.status === "CLOSED")
        .map((p) => ({
          id: p.id,
          symbol: p.symbol,
          quantity: p.quantity,
          entryPrice: p.entryPrice,
          exitPrice: p.exitPrice ?? p.currentPrice,
          allocatedUsd: p.allocatedUsd,
          realizedPnlUsd: p.realizedPnlUsd ?? 0,
          realizedPnlPct: p.realizedPnlPct ?? 0,
          closeReason: p.closeReason ?? "MANUAL",
          patternName: p.patternName,
          openedAt: p.openedAt.toISOString(),
          closedAt: (p.closedAt ?? p.updatedAt).toISOString(),
        }));
      const decisions = acc.decisions.map((d) => ({
        id: d.id,
        action: d.action,
        symbol: d.symbol,
        side: d.side,
        reason: d.reason,
        equityUsd: d.equityUsd,
        createdAt: d.createdAt.toISOString(),
      }));

      const built = buildPortfolioNotifications({
        accountId: acc.id,
        accountName: acc.name,
        isPreset: acc.isPreset,
        openPositions,
        closedPositions,
        decisions,
      });

      byAccountTradeCount[acc.id] = built.filter(
        (n) => n.kind === "BUY" || n.kind === "SELL" || n.kind === "ROTATE",
      ).length;

      all.push(...built);
    }

    all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const sliced = all.slice(0, limit);
    const tradeItems = all.filter(
      (n) => n.kind === "BUY" || n.kind === "SELL" || n.kind === "ROTATE",
    );
    const cutoff24h = Date.now() - 24 * 60 * 60 * 1000;
    const last24hTradeCount = tradeItems.filter(
      (n) => new Date(n.createdAt).getTime() >= cutoff24h,
    ).length;

    return NextResponse.json({
      notifications: sliced,
      tradeCount: tradeItems.length,
      last24hTradeCount,
      byAccountTradeCount,
      latestTradeAt: tradeItems[0]?.createdAt ?? null,
    });
  } catch (err) {
    console.error("[GET /api/notifications]", err);
    return NextResponse.json(
      { error: "No se pudieron cargar las notificaciones." },
      { status: 500 },
    );
  }
}
