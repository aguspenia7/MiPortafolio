import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  createCustomPortfolio,
  openPaperPosition,
  syncAllPortfolios,
  syncPaperPortfolio,
} from "@/lib/paper/portfolio";
import {
  InvestorStrategyId,
  PortfolioCategory,
  RiskProfile,
} from "@/lib/paper/presets";
import { runPortfolioStudyAndSimulation } from "@/lib/portfolio/analyze-service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const createPortfolioSchema = z.object({
  name: z.string().trim().min(2, "Ingresá un nombre para la cartera.").max(80),
  description: z.string().trim().max(260).optional(),
  category: z
    .enum([
      "MULTI",
      "TECH",
      "AI",
      "SP500_BONDS",
      "BONDS",
      "DIVIDENDS",
      "GOLD",
      "CRYPTO",
      "COMMODITIES",
      "CUSTOM",
    ])
    .default("CUSTOM"),
  riskProfile: z.enum(["CONSERVADOR", "MODERADO", "AGRESIVO"]).default("MODERADO"),
  investorStrategy: z
    .enum([
      "BALANCED_QUANT",
      "BUFFETT_VALUE",
      "MINERVINI_TREND",
      "DALIO_ALL_WEATHER",
      "ANTONACCI_MOMENTUM",
      "INCOME_BONDS",
    ])
    .default("BALANCED_QUANT"),
  minCashReservePct: z.coerce.number().min(0).max(80).default(25),
  symbols: z
    .array(z.string().trim().min(1).max(20))
    .min(1, "Seleccioná al menos 1 activo.")
    .max(25, "Máximo 25 activos por cartera."),
  initialBalance: z.coerce.number().min(100).max(10_000_000).default(10000),
  maxLeverage: z.coerce.number().int().min(1).max(10).optional(),
  allowShorts: z.boolean().optional(),
  allocationPct: z.coerce.number().min(5).max(50).optional(),
  maxOpenPositions: z.coerce.number().int().min(1).max(15).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const syncParam = req.nextUrl.searchParams.get("sync");
    const leaderboard = await syncAllPortfolios({ syncPrices: syncParam !== "0" });
    return NextResponse.json(leaderboard);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error cargando las carteras.";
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

  const parsed = createPortfolioSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos de cartera inválidos." },
      { status: 400 },
    );
  }

  try {
    const created = await createCustomPortfolio({
      name: parsed.data.name,
      description: parsed.data.description,
      category: parsed.data.category as PortfolioCategory,
      riskProfile: parsed.data.riskProfile as RiskProfile,
      investorStrategy: parsed.data.investorStrategy as InvestorStrategyId,
      minCashReservePct: parsed.data.minCashReservePct,
      symbols: parsed.data.symbols,
      initialBalance: parsed.data.initialBalance,
      maxLeverage: parsed.data.maxLeverage ?? 1,
      allowShorts: parsed.data.allowShorts ?? false,
      allocationPct: parsed.data.allocationPct,
      maxOpenPositions: parsed.data.maxOpenPositions,
    });

    // Evaluate genuine opportunities FIRST — NEVER dump cash immediately!
    let openedNames: string[] = [];
    let waitingHint = "";
    try {
      const study = await runPortfolioStudyAndSimulation({
        symbols: parsed.data.symbols.slice(0, 12),
        investorStrategy: parsed.data.investorStrategy as InvestorStrategyId,
        riskProfile: parsed.data.riskProfile as RiskProfile,
        initialCapital: created.initialBalance,
        minCashReservePct: created.minCashReservePct,
        allocationPct: created.allocationPct,
        maxOpenPositions: created.maxOpenPositions,
        years: 2,
      });

      const buyNowList = study.opportunities
        .filter((o) => o.status === "BUY_NOW")
        .slice(0, 2); // Gradual entry: max 2 buys at creation

      for (const opp of buyNowList) {
        try {
          await openPaperPosition(
            {
              signalKey: `init:${opp.symbol}:${new Date().toISOString().slice(0, 10)}`,
              symbol: opp.symbol,
              market: opp.market,
              timeframe: "1d",
              patternId: opp.activePattern?.patternId ?? "opportunity_target_entry",
              patternName:
                opp.activePattern?.patternName ?? `Zona objetivo (${opp.primaryStrategy})`,
              side: "LONG",
              entryPrice: opp.currentPrice,
              stopLoss: opp.stopLossPrice,
              takeProfit: opp.targetSellPrice,
              leverage: 1,
              signalScore: opp.opportunityScore,
              priceVenue: opp.liveVenue,
              sourceWinRatePct: opp.activePattern?.winRatePct ?? 60,
              sourceWilsonPct: opp.activePattern?.wilsonWinRatePct ?? 53,
              enforceCashReserve: true,
            },
            created.id,
          );
          openedNames.push(opp.symbol);
        } catch {
          // Respect cash reserve / limits gracefully
        }
      }

      const nextWaiting = study.opportunities.find(
        (o) => o.status === "NEAR_ZONE" || o.status === "WAITING_PULLBACK",
      );
      if (nextWaiting) {
        waitingHint = `Esperando ${nextWaiting.symbol} cerca de $${nextWaiting.targetBuyPrice.toFixed(2)}.`;
      }
    } catch {
      // Keep 100% cash safely if external quotes fail during creation
    }

    const summaryText =
      openedNames.length > 0
        ? `Abrió ${openedNames.join(", ")} en oportunidad real. Liquidez protegida.${waitingHint ? ` ${waitingHint}` : ""}`
        : `100% en liquidez: sin precios objetivo activos hoy.${waitingHint ? ` ${waitingHint}` : ""}`;

    await prisma.paperAccount.update({
      where: { id: created.id },
      data: {
        lastDecisionAt: new Date(),
        lastDecisionSummary: summaryText,
      },
    });

    const portfolio = await syncPaperPortfolio({ accountId: created.id, syncPrices: false });
    const leaderboard = await syncAllPortfolios({ syncPrices: false });

    return NextResponse.json({ portfolio, leaderboard }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "No se pudo crear la cartera.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
