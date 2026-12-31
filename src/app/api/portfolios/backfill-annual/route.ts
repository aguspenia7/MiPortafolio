import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { fetchHistoricalCandles } from "@/lib/market";
import {
  ANNUAL_MODEL_VERSION_DATE,
  ensurePresetPortfolios,
  saveSimulatedAnnualResults,
  syncAllPortfolios,
} from "@/lib/paper/portfolio";
import {
  DEFAULT_GLOBAL_UNIVERSE,
  InvestorStrategyId,
  inferSymbolMarket,
  parseSymbolsJson,
} from "@/lib/paper/presets";
import { getPreviousTwoCalendarYears } from "@/lib/portfolio/analyze-service";
import { SimulationAssetInput, simulateCalendarYears } from "@/lib/portfolio/simulator";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST() {
  try {
    await ensurePresetPortfolios();
    const [prevYear1, prevYear2] = getPreviousTwoCalendarYears();

    const accounts = await prisma.paperAccount.findMany({
      orderBy: [{ isPreset: "desc" }, { createdAt: "asc" }],
    });
    const existingAnnual = await prisma.portfolioAnnualResult.findMany({
      where: {
        year: { in: [prevYear1, prevYear2] },
        closedAt: { gte: ANNUAL_MODEL_VERSION_DATE },
      },
      select: { accountId: true, year: true },
    });

    const yearsByAcc = new Map<string, Set<number>>();
    for (const row of existingAnnual) {
      const s = yearsByAcc.get(row.accountId) ?? new Set<number>();
      s.add(row.year);
      yearsByAcc.set(row.accountId, s);
    }

    const missingAccounts = accounts.filter((acc) => {
      const have = yearsByAcc.get(acc.id);
      return !have || !have.has(prevYear1) || !have.has(prevYear2);
    });

    if (missingAccounts.length === 0) {
      const leaderboard = await syncAllPortfolios({ syncPrices: false });
      return NextResponse.json({
        ok: true,
        computedCount: 0,
        remainingCount: 0,
        years: [prevYear1, prevYear2],
        leaderboard,
      });
    }

    // Collect unique symbols across all missing portfolios and fetch once (cached)
    const symbolSet = new Set<string>();
    for (const acc of missingAccounts) {
      const syms = parseSymbolsJson(acc.symbolsJson);
      const effective = syms.length > 0 ? syms.slice(0, 15) : DEFAULT_GLOBAL_UNIVERSE;
      for (const s of effective) symbolSet.add(s.trim().toUpperCase());
    }

    const allSymbols = Array.from(symbolSet);
    const fromDate = `${prevYear2}-01-01`;
    const toDate = new Date().toISOString().slice(0, 10);

    const candleMap = new Map<string, SimulationAssetInput>();
    const BATCH_SIZE = 10;
    for (let i = 0; i < allSymbols.length; i += BATCH_SIZE) {
      const batch = allSymbols.slice(i, i + BATCH_SIZE);
      const settled = await Promise.all(
        batch.map(async (sym) => {
          const market = inferSymbolMarket(sym);
          try {
            const hist = await fetchHistoricalCandles({
              symbol: sym,
              market,
              timeframe: "1d",
              fromDate,
              toDate,
              warmupBars: 220,
            });
            return { symbol: sym, market, candles: hist.candles };
          } catch {
            return null;
          }
        }),
      );
      for (const item of settled) {
        if (item && item.candles.length >= 60) {
          candleMap.set(item.symbol, item);
        }
      }
    }

    let computedCount = 0;
    for (const acc of missingAccounts) {
      const syms = parseSymbolsJson(acc.symbolsJson);
      const effective = syms.length > 0 ? syms.slice(0, 15) : DEFAULT_GLOBAL_UNIVERSE;
      const assets = effective
        .map((s) => candleMap.get(s.trim().toUpperCase()))
        .filter((x): x is SimulationAssetInput => Boolean(x));

      if (assets.length === 0) continue;

      let latestSec = 0;
      for (const a of assets) {
        const last = a.candles[a.candles.length - 1]?.time ?? 0;
        if (last > latestSec) latestSec = last;
      }
      const targetYears = latestSec
        ? getPreviousTwoCalendarYears(latestSec)
        : ([prevYear1, prevYear2] as [number, number]);

      const reports = simulateCalendarYears({
        assets,
        years: targetYears,
        initialCapital: acc.initialBalance || 10000,
        investorStrategy: acc.investorStrategy as InvestorStrategyId,
        riskProfile: acc.riskProfile,
        minCashReservePct: acc.minCashReservePct ?? 25,
        allocationPct: acc.allocationPct || 16,
        maxOpenPositions: acc.maxOpenPositions || 5,
        feePct: acc.feePct ?? 0.1,
      });

      await saveSimulatedAnnualResults(acc.id, reports);
      computedCount++;
    }

    const leaderboard = await syncAllPortfolios({ syncPrices: false });

    return NextResponse.json({
      ok: true,
      computedCount,
      remainingCount: 0,
      years: [prevYear1, prevYear2],
      leaderboard,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error calculando el historial anual.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
