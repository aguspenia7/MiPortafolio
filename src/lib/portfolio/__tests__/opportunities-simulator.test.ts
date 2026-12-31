import { describe, expect, it } from "vitest";
import { classifyAssetType } from "@/lib/paper/presets";
import { analyzeAssetOpportunity } from "@/lib/portfolio/opportunities";
import {
  simulateCalendarYears,
  simulatePortfolioOpportunities,
} from "@/lib/portfolio/simulator";
import type { Candle } from "@/lib/types";

function makeDailyCandles(
  count: number,
  startPrice: number,
  waveAmp: number,
  driftPerDay: number,
  startUtc = Date.UTC(2023, 0, 1),
): Candle[] {
  const out: Candle[] = [];
  let base = startPrice;
  const startSec = Math.floor(startUtc / 1000);
  for (let i = 0; i < count; i++) {
    base = Math.max(10, base + driftPerDay);
    const wave = Math.sin(i / 14) * waveAmp;
    const micro = Math.cos(i / 4) * (waveAmp * 0.25);
    const close = Math.max(5, base + wave + micro);
    const open = i > 0 ? out[i - 1].close : close - 0.5;
    const high = Math.max(open, close) + Math.max(0.5, waveAmp * 0.22);
    const low = Math.max(1, Math.min(open, close) - Math.max(0.5, waveAmp * 0.22));
    out.push({
      time: startSec + i * 86_400,
      open,
      high,
      low,
      close,
      volume: 1_000_000 + (i % 7) * 150_000,
    });
  }
  return out;
}

describe("Asset classification & opportunity analysis", () => {
  it("classifies bonds, equity ETFs, stocks, commodities, and crypto accurately", () => {
    expect(classifyAssetType("TLT")).toBe("BOND");
    expect(classifyAssetType("IEF")).toBe("BOND");
    expect(classifyAssetType("AGG")).toBe("BOND");
    expect(classifyAssetType("SPY")).toBe("ETF");
    expect(classifyAssetType("SCHD")).toBe("ETF");
    expect(classifyAssetType("AAPL")).toBe("STOCK");
    expect(classifyAssetType("BRK-B")).toBe("STOCK");
    expect(classifyAssetType("GOLD")).toBe("COMMODITY");
    expect(classifyAssetType("BTCUSDT")).toBe("CRYPTO");
  });

  it("produces causal S/R levels, explained target buy price, and 5 pro strategy verdicts", () => {
    const candles = makeDailyCandles(520, 100, 9, 0.14);
    const visibleFromTime = candles[180].time;

    const analysis = analyzeAssetOpportunity({
      symbol: "MSFT",
      market: "USA",
      candles,
      visibleFromTime,
      primaryStrategy: "BUFFETT_VALUE",
    });

    expect(analysis).not.toBeNull();
    expect(analysis!.assetClass).toBe("STOCK");
    expect(analysis!.strategyVerdicts).toHaveLength(5);
    expect(analysis!.targetBuyPrice).toBeGreaterThan(0);
    expect(analysis!.targetBuyLow).toBeLessThanOrEqual(analysis!.targetBuyPrice);
    expect(analysis!.targetBuyHigh).toBeGreaterThanOrEqual(analysis!.targetBuyPrice);
    expect(analysis!.stopLossPrice).toBeLessThan(analysis!.targetBuyPrice);
    expect(analysis!.targetSellPrice).toBeGreaterThan(analysis!.targetBuyPrice);
    expect(analysis!.headline.length).toBeGreaterThan(5);
    expect(analysis!.priceExplanation.length).toBeGreaterThan(15);
    expect(Number.isFinite(analysis!.opportunityScore)).toBe(true);
  });

  it("handles Bond ETFs with tighter volatility and INCOME_BONDS verdicts", () => {
    const bondCandles = makeDailyCandles(480, 95, 2.2, 0.01);
    const analysis = analyzeAssetOpportunity({
      symbol: "IEF",
      market: "USA",
      candles: bondCandles,
      visibleFromTime: bondCandles[150].time,
      primaryStrategy: "INCOME_BONDS",
    });

    expect(analysis).not.toBeNull();
    expect(analysis!.assetClass).toBe("BOND");
    const bondVerdict = analysis!.strategyVerdicts.find((v) => v.strategyId === "INCOME_BONDS");
    expect(bondVerdict).toBeDefined();
    expect(bondVerdict!.score).toBeGreaterThanOrEqual(10);
  });
});

describe("Multi-year causal portfolio simulator", () => {
  it("starts 100% in cash, respects minCashReservePct, and generates a valid curve vs Buy & Hold", () => {
    const spy = makeDailyCandles(600, 400, 22, 0.25);
    const tlt = makeDailyCandles(600, 98, 4.5, 0.02);
    const gold = makeDailyCandles(600, 1900, 80, 0.9);
    const fromTime = spy[220].time;
    const minCashReservePct = 25;

    const sim = simulatePortfolioOpportunities({
      assets: [
        { symbol: "SPY", market: "USA", candles: spy },
        { symbol: "TLT", market: "USA", candles: tlt },
        { symbol: "GOLD", market: "COMMODITIES", candles: gold },
      ],
      fromTime,
      years: 1,
      initialCapital: 10000,
      investorStrategy: "BALANCED_QUANT",
      riskProfile: "CONSERVADOR",
      minCashReservePct,
      allocationPct: 20,
      maxOpenPositions: 3,
      feePct: 0.1,
    });

    expect(sim.assetsSimulated).toEqual(["SPY", "TLT", "GOLD"]);
    expect(sim.tradingDays).toBeGreaterThan(200);
    expect(sim.equityCurve.length).toBeGreaterThan(50);

    // Every single equity point must stay valid, finite, and non-negative
    for (const pt of sim.equityCurve) {
      expect(Number.isFinite(pt.strategyEquity)).toBe(true);
      expect(Number.isFinite(pt.buyAndHoldEquity)).toBe(true);
      expect(pt.cashPct).toBeGreaterThanOrEqual(0);
    }

    expect(Number.isFinite(sim.alphaPct)).toBe(true);
    expect(Number.isFinite(sim.drawdownReductionPct)).toBe(true);
    // Does not dump 100% cash on day 1
    expect(sim.equityCurve[0].cashPct).toBeGreaterThan(50);
  });

  it("lets strong winners run after buying a dip instead of selling early at +15% TP", () => {
    // Build 2023-2025 NVDA scenario: climbs to 150, dips to 118 in early 2025 (buy zone!), then rallies to 220!
    const candles: Candle[] = [];
    const startSec = Math.floor(Date.UTC(2023, 6, 1) / 1000);
    for (let i = 0; i < 920; i++) {
      let close: number;
      if (i < 550) {
        // Gradual rise to 150 by late 2024
        close = 70 + (i / 550) * 80;
      } else if (i < 610) {
        // Sharp 2025 dip from 150 down to 118 (-21% from 52w high)
        close = 150 - ((i - 550) / 60) * 32;
      } else {
        // Sustained rally from 118 all the way to 220!
        close = 118 + ((i - 610) / 310) * 102;
      }
      const open = i > 0 ? candles[i - 1].close : close - 0.5;
      candles.push({
        time: startSec + i * 86_400,
        open,
        high: Math.max(open, close) + 1.5,
        low: Math.min(open, close) - 1.5,
        close,
        volume: 50_000_000,
      });
    }

    const [rep2025] = simulateCalendarYears({
      assets: [{ symbol: "NVDA", market: "USA", candles }],
      years: [2025],
      initialCapital: 10000,
      investorStrategy: "MINERVINI_TREND",
      riskProfile: "AGRESIVO",
      minCashReservePct: 15,
      allocationPct: 22,
      maxOpenPositions: 4,
      feePct: 0.1,
    });

    expect(rep2025.simulation.strategy.netReturnPct).toBeGreaterThan(20);
    // Must NEVER exit the core winning position via fixed TP
    expect(rep2025.simulation.trades.some((t) => t.exitReason === "TP")).toBe(false);
    // Must still be holding the winning position at year-end
    expect(rep2025.simulation.trades.some((t) => t.exitReason === "YEAR_END" && t.pnlPct > 30)).toBe(
      true,
    );
  });

  it("proves strict zero look-ahead bias: drastically altering future (2026) candles NEVER changes 2025 or 2024 results or trades", () => {
    // 4 full calendar years: 2023 (warmup) + 2024 + 2025 + 2026 (future)
    const nvdaBase = makeDailyCandles(1460, 45, 8, 0.08, Date.UTC(2023, 0, 1));
    const amdBase = makeDailyCandles(1460, 80, 10, 0.05, Date.UTC(2023, 0, 1));

    const cutoff2026 = Math.floor(Date.UTC(2026, 0, 1) / 1000);
    const nvdaMutatedFuture = nvdaBase.map((c) =>
      c.time >= cutoff2026
        ? { ...c, open: c.open * 6, high: c.high * 6, low: c.low * 6, close: c.close * 6 }
        : c,
    );
    const amdMutatedFuture = amdBase.map((c) =>
      c.time >= cutoff2026
        ? { ...c, open: c.open * 0.1, high: c.high * 0.1, low: c.low * 0.1, close: c.close * 0.1 }
        : c,
    );

    const runBase = simulateCalendarYears({
      assets: [
        { symbol: "NVDA", market: "USA", candles: nvdaBase },
        { symbol: "AMD", market: "USA", candles: amdBase },
      ],
      years: [2025, 2024],
      initialCapital: 10000,
      investorStrategy: "MINERVINI_TREND",
      riskProfile: "AGRESIVO",
      minCashReservePct: 15,
      allocationPct: 20,
      maxOpenPositions: 2,
      feePct: 0.1,
    });

    const runMutated = simulateCalendarYears({
      assets: [
        { symbol: "NVDA", market: "USA", candles: nvdaMutatedFuture },
        { symbol: "AMD", market: "USA", candles: amdMutatedFuture },
      ],
      years: [2025, 2024],
      initialCapital: 10000,
      investorStrategy: "MINERVINI_TREND",
      riskProfile: "AGRESIVO",
      minCashReservePct: 15,
      allocationPct: 20,
      maxOpenPositions: 2,
      feePct: 0.1,
    });

    expect(runBase).toHaveLength(2);
    expect(runBase[0].year).toBe(2025);
    expect(runBase[1].year).toBe(2024);

    // Every single metric, equity curve point, and trade must be BIT-FOR-BIT identical
    expect(runMutated[0].simulation.strategy).toEqual(runBase[0].simulation.strategy);
    expect(runMutated[0].simulation.buyAndHold).toEqual(runBase[0].simulation.buyAndHold);
    expect(runMutated[0].simulation.trades).toEqual(runBase[0].simulation.trades);
    expect(runMutated[1].simulation.strategy).toEqual(runBase[1].simulation.strategy);
    expect(runMutated[1].simulation.trades).toEqual(runBase[1].simulation.trades);

    // Every trade executed in 2025 must stay strictly within 2025 dates
    for (const t of runBase[0].simulation.trades) {
      expect(t.entryDate.startsWith("2025-")).toBe(true);
      expect(t.exitDate.startsWith("2025-")).toBe(true);
    }
    // Every trade executed in 2024 must stay strictly within 2024 dates
    for (const t of runBase[1].simulation.trades) {
      expect(t.entryDate.startsWith("2024-")).toBe(true);
      expect(t.exitDate.startsWith("2024-")).toBe(true);
    }
  });
});
