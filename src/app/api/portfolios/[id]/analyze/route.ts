import { NextRequest, NextResponse } from "next/server";
import {
  ensurePaperAccount,
  saveSimulatedAnnualResults,
  syncPaperPortfolio,
} from "@/lib/paper/portfolio";
import { InvestorStrategyId, parseSymbolsJson } from "@/lib/paper/presets";
import { runPortfolioStudyAndSimulation } from "@/lib/portfolio/analyze-service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ error: "ID de cartera requerido." }, { status: 400 });
  }

  const rawYears = Number(req.nextUrl.searchParams.get("years") ?? "2");
  const years: 1 | 2 | 3 = rawYears === 1 ? 1 : rawYears === 3 ? 3 : 2;
  const rawMonthly = Number(req.nextUrl.searchParams.get("monthlyUsd") ?? "0");
  const monthlyContributionUsd =
    Number.isFinite(rawMonthly) && rawMonthly > 0
      ? Math.min(100_000, Math.round(rawMonthly))
      : 0;

  try {
    const account = await ensurePaperAccount(id);
    const portfolioState = await syncPaperPortfolio({
      accountId: account.id,
      syncPrices: false,
    });

    const symbols = parseSymbolsJson(account.symbolsJson);
    const study = await runPortfolioStudyAndSimulation({
      symbols,
      investorStrategy: account.investorStrategy as InvestorStrategyId,
      riskProfile: account.riskProfile,
      initialCapital: account.initialBalance || 10000,
      monthlyContributionUsd,
      minCashReservePct: account.minCashReservePct ?? 25,
      allocationPct: account.allocationPct || 16,
      maxOpenPositions: account.maxOpenPositions || 5,
      feePct: account.feePct ?? 0.1,
      years,
    });

    // Only persist canonical lump-sum ($10k) results so Hub cards are never overwritten by DCA queries
    if (monthlyContributionUsd === 0 && study.annualBacktests.length > 0) {
      await saveSimulatedAnnualResults(account.id, study.annualBacktests).catch(() => {});
    }

    return NextResponse.json({
      accountId: account.id,
      accountName: account.name,
      investorStrategy: account.investorStrategy,
      minCashReservePct: account.minCashReservePct,
      years,
      monthlyContributionUsd,
      openSymbols: portfolioState.openPositions.map((p) => p.symbol.toUpperCase()),
      ...study,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error analizando oportunidades de la cartera.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
