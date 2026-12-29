import { NextRequest, NextResponse } from "next/server";
import { ensureSqliteWal, prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ error: "ID requerido." }, { status: 400 });
  }

  try {
    await ensureSqliteWal();
    const row = await prisma.backtestRun.findUnique({
      where: { id },
      include: {
        trades: {
          orderBy: { tradeIndex: "asc" },
        },
      },
    });

    if (!row) {
      return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });
    }

    return NextResponse.json({
      run: {
        id: row.id,
        name: row.name,
        strategyId: row.strategyId,
        symbol: row.symbol,
        market: row.market,
        timeframe: row.timeframe,
        fromDate: row.fromDate.toISOString().slice(0, 10),
        toDate: row.toDate.toISOString().slice(0, 10),
        barsTested: row.barsTested,
        initialCapital: row.initialCapital,
        finalCapital: row.finalCapital,
        positionSizePct: row.positionSizePct,
        feePct: row.feePct,
        configSnapshot: JSON.parse(row.configSnapshotJson),
        netReturnUsd: row.netReturnUsd,
        netReturnPct: row.netReturnPct,
        buyAndHoldReturnPct: row.buyAndHoldReturnPct,
        buyAndHoldFinalUsd: row.buyAndHoldFinalUsd,
        totalTrades: row.totalTrades,
        winningTrades: row.winningTrades,
        losingTrades: row.losingTrades,
        winRatePct: row.winRatePct,
        profitFactor: row.profitFactor,
        maxDrawdownPct: row.maxDrawdownPct,
        maxDrawdownUsd: row.maxDrawdownUsd,
        avgRiskReward: row.avgRiskReward,
        totalFeesUsd: row.totalFeesUsd,
        equityCurve: JSON.parse(row.equityCurveJson),
        createdAt: row.createdAt.toISOString(),
        trades: row.trades.map((t) => ({
          tradeIndex: t.tradeIndex,
          side: t.side,
          entryTime: Math.floor(t.entryTime.getTime() / 1000),
          exitTime: Math.floor(t.exitTime.getTime() / 1000),
          entryPrice: t.entryPrice,
          exitPrice: t.exitPrice,
          quantity: t.quantity,
          positionUsd: t.positionUsd,
          stopLossPrice: t.stopLossPrice,
          takeProfitPrice: t.takeProfitPrice,
          feeUsd: t.feeUsd,
          pnlUsd: t.pnlUsd,
          pnlPct: t.pnlPct,
          equityAfter: t.equityAfter,
          exitReason: t.exitReason,
          triggerReasons: JSON.parse(t.triggerReasons),
        })),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error leyendo corrida.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ error: "ID requerido." }, { status: 400 });
  }

  try {
    await ensureSqliteWal();
    const existing = await prisma.backtestRun.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });
    }
    await prisma.backtestRun.delete({ where: { id } });
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error eliminando corrida.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
