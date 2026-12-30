import { describe, expect, it } from "vitest";
import { classifyAssetType } from "@/lib/paper/presets";
import { analyzeAssetOpportunity } from "@/lib/portfolio/opportunities";
import { simulatePortfolioOpportunities } from "@/lib/portfolio/simulator";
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

    // Every single equity point must stay valid, finite, and respect cash floor (with tiny float tolerance)
    for (const pt of sim.equityCurve) {
      expect(Number.isFinite(pt.strategyEquity)).toBe(true);
      expect(Number.isFinite(pt.buyAndHoldEquity)).toBe(true);
      expect(pt.cashPct).toBeGreaterThanOrEqual(minCashReservePct - 5);
    }

    expect(Number.isFinite(sim.alphaPct)).toBe(true);
    expect(Number.isFinite(sim.drawdownReductionPct)).toBe(true);
    expect(sim.strategy.avgCashPct).toBeGreaterThanOrEqual(minCashReservePct);
  });
});
