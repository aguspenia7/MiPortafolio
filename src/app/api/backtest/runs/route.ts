import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { downsampleEquityCurve } from "@/lib/backtest/optimizer";
import { EquityPoint, StrategyConfig, strategyConfigSchema } from "@/lib/backtest/types";
import { ensureSqliteWal, prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

const simulatedTradeInputSchema = z.object({
  tradeIndex: z.number().int(),
  side: z.enum(["LONG", "SHORT"]),
  entryTime: z.number(),
  exitTime: z.number(),
  entryPrice: z.number(),
  exitPrice: z.number(),
  quantity: z.number(),
  positionUsd: z.number(),
  stopLossPrice: z.number(),
  takeProfitPrice: z.number(),
  feeUsd: z.number(),
  pnlUsd: z.number(),
  pnlPct: z.number(),
  equityAfter: z.number(),
  exitReason: z.enum(["TP", "SL", "TRAILING_SL", "END_OF_DATA"]),
  triggerReasons: z.array(z.string()),
});

const equityPointInputSchema = z.object({
  time: z.number(),
  equity: z.number(),
  buyAndHold: z.number(),
  drawdownPct: z.number(),
});

const saveRunSchema = z.object({
  name: z.string().trim().max(100).optional(),
  strategyId: z.string().trim().optional().nullable(),
  result: z.object({
    symbol: z.string().min(1),
    market: z.enum(["CRYPTO", "USA", "COMMODITIES"]),
    timeframe: z.enum(["15m", "1h", "4h", "1d"]),
    fromDate: z.string(),
    toDate: z.string(),
    barsTested: z.number().int().min(0),
    configSnapshot: strategyConfigSchema,
    metrics: z.object({
      initialCapital: z.number(),
      finalCapital: z.number(),
      netReturnUsd: z.number(),
      netReturnPct: z.number(),
      buyAndHoldFinalUsd: z.number(),
      buyAndHoldReturnPct: z.number(),
      totalTrades: z.number().int(),
      winningTrades: z.number().int(),
      losingTrades: z.number().int(),
      winRatePct: z.number(),
      profitFactor: z.number(),
      maxDrawdownPct: z.number(),
      maxDrawdownUsd: z.number(),
      avgRiskReward: z.number(),
      totalFeesUsd: z.number(),
    }),
    trades: z.array(simulatedTradeInputSchema),
    equityCurve: z.array(equityPointInputSchema),
  }),
});

export async function GET() {
  try {
    await ensureSqliteWal();
    const rows = await prisma.backtestRun.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    const runs = rows.map((row) => ({
      id: row.id,
      name: row.name,
      strategyId: row.strategyId,
      symbol: row.symbol,
      market: row.market as "CRYPTO" | "USA",
      timeframe: row.timeframe as "15m" | "1h" | "4h" | "1d",
      fromDate: row.fromDate.toISOString().slice(0, 10),
      toDate: row.toDate.toISOString().slice(0, 10),
      barsTested: row.barsTested,
      initialCapital: row.initialCapital,
      finalCapital: row.finalCapital,
      positionSizePct: row.positionSizePct,
      feePct: row.feePct,
      configSnapshot: JSON.parse(row.configSnapshotJson) as StrategyConfig,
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
      equityCurve: JSON.parse(row.equityCurveJson) as EquityPoint[],
      createdAt: row.createdAt.toISOString(),
    }));

    return NextResponse.json({ runs });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error cargando historial.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = saveRunSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos de corrida inválidos." },
      { status: 400 },
    );
  }

  try {
    await ensureSqliteWal();
    const { name, strategyId, result } = parsed.data;
    const compactCurve = downsampleEquityCurve(result.equityCurve, 350);

    const created = await prisma.backtestRun.create({
      data: {
        name:
          name ||
          result.configSnapshot.name ||
          `${result.symbol} ${result.timeframe}`,
        strategyId: strategyId || null,
        symbol: result.symbol,
        market: result.market,
        timeframe: result.timeframe,
        fromDate: new Date(`${result.fromDate}T00:00:00.000Z`),
        toDate: new Date(`${result.toDate}T00:00:00.000Z`),
        barsTested: result.barsTested,
        initialCapital: result.metrics.initialCapital,
        finalCapital: result.metrics.finalCapital,
        positionSizePct: result.configSnapshot.positionSizePct,
        feePct: result.configSnapshot.feePct,
        configSnapshotJson: JSON.stringify(result.configSnapshot),
        netReturnUsd: result.metrics.netReturnUsd,
        netReturnPct: result.metrics.netReturnPct,
        buyAndHoldReturnPct: result.metrics.buyAndHoldReturnPct,
        buyAndHoldFinalUsd: result.metrics.buyAndHoldFinalUsd,
        totalTrades: result.metrics.totalTrades,
        winningTrades: result.metrics.winningTrades,
        losingTrades: result.metrics.losingTrades,
        winRatePct: result.metrics.winRatePct,
        profitFactor: result.metrics.profitFactor,
        maxDrawdownPct: result.metrics.maxDrawdownPct,
        maxDrawdownUsd: result.metrics.maxDrawdownUsd,
        avgRiskReward: result.metrics.avgRiskReward,
        totalFeesUsd: result.metrics.totalFeesUsd,
        equityCurveJson: JSON.stringify(compactCurve),
        trades: {
          create: result.trades.map((t) => ({
            tradeIndex: t.tradeIndex,
            side: t.side,
            entryTime: new Date(t.entryTime * 1000),
            exitTime: new Date(t.exitTime * 1000),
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
            triggerReasons: JSON.stringify(t.triggerReasons),
          })),
        },
      },
    });

    return NextResponse.json(
      {
        run: {
          id: created.id,
          name: created.name,
          strategyId: created.strategyId,
          symbol: created.symbol,
          market: created.market,
          timeframe: created.timeframe,
          fromDate: created.fromDate.toISOString().slice(0, 10),
          toDate: created.toDate.toISOString().slice(0, 10),
          barsTested: created.barsTested,
          initialCapital: created.initialCapital,
          finalCapital: created.finalCapital,
          positionSizePct: created.positionSizePct,
          feePct: created.feePct,
          configSnapshot: JSON.parse(created.configSnapshotJson) as StrategyConfig,
          netReturnUsd: created.netReturnUsd,
          netReturnPct: created.netReturnPct,
          buyAndHoldReturnPct: created.buyAndHoldReturnPct,
          buyAndHoldFinalUsd: created.buyAndHoldFinalUsd,
          totalTrades: created.totalTrades,
          winningTrades: created.winningTrades,
          losingTrades: created.losingTrades,
          winRatePct: created.winRatePct,
          profitFactor: created.profitFactor,
          maxDrawdownPct: created.maxDrawdownPct,
          maxDrawdownUsd: created.maxDrawdownUsd,
          avgRiskReward: created.avgRiskReward,
          totalFeesUsd: created.totalFeesUsd,
          equityCurve: compactCurve,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error guardando corrida.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
