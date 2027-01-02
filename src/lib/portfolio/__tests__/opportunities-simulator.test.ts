import { describe, expect, it } from "vitest";
import { getCedearSpec } from "@/lib/argentina/cedears";
import { PRESET_PORTFOLIOS, classifyAssetType, getAnnualReplayYears } from "@/lib/paper/presets";
import { calculateDividendProjection } from "@/lib/portfolio/dividends";
import { getAssetProfile } from "@/lib/portfolio/fundamentals";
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

  it("handles a realistic 8-stock Big Tech spring -22% correction + rally without churning or panic selling", () => {
    const startSec = Math.floor(Date.UTC(2024, 0, 1) / 1000);
    const makeTechPath = (
      startPx: number,
      springDropPct: number,
      rallyPct: number,
      weakLaggard = false,
      phase = 0,
    ): Candle[] => {
      const out: Candle[] = [];
      for (let i = 0; i < 730; i++) {
        // Day 0..365: 2024 warmup; Day 366..729: 2025 test year
        let close: number;
        if (i < 366) {
          const drift = weakLaggard ? 0.01 : 0.28;
          close = startPx * (1 + (i / 366) * drift) + Math.sin((i + phase) / 12) * startPx * 0.025;
        } else if (i < 425) {
          // Mild early-year chop around 2024 highs
          const pre = out[365].close;
          close = pre * (1 + ((i - 365) / 60) * 0.03) + Math.sin((i + phase) / 5) * pre * 0.012;
        } else if (i < 475) {
          // Spring -22% correction (like March–April 2025!)
          const peak = out[424].close;
          const frac = (i - 424) / 50;
          close = peak * (1 - springDropPct * frac);
        } else {
          // Strong recovery & rally (+55% for leaders, stagnant/down for weak laggards)
          const trough = out[474].close;
          const frac = (i - 474) / 255;
          close = weakLaggard
            ? trough * (1 - 0.10 * frac)
            : trough * (1 + rallyPct * frac) + Math.sin((i + phase) / 14) * trough * 0.015;
        }
        const open = i > 0 ? out[i - 1].close : close - 0.5;
        out.push({
          time: startSec + i * 86_400,
          open,
          high: Math.max(open, close) * 1.008,
          low: Math.min(open, close) * 0.992,
          close: Math.max(5, close),
          volume: 30_000_000,
        });
      }
      return out;
    };

    const bigTechAssets = [
      { symbol: "MSFT", market: "USA" as const, candles: makeTechPath(360, 0.20, 0.52, false, 1) },
      { symbol: "AAPL", market: "USA" as const, candles: makeTechPath(180, 0.21, 0.45, false, 3) },
      { symbol: "GOOGL", market: "USA" as const, candles: makeTechPath(140, 0.23, 0.60, false, 5) },
      { symbol: "AMZN", market: "USA" as const, candles: makeTechPath(160, 0.22, 0.56, false, 7) },
      { symbol: "META", market: "USA" as const, candles: makeTechPath(380, 0.24, 0.62, false, 9) },
      { symbol: "NOW", market: "USA" as const, candles: makeTechPath(700, 0.22, 0.54, false, 11) },
      { symbol: "ORCL", market: "USA" as const, candles: makeTechPath(115, 0.25, -0.05, true, 13) },
      { symbol: "IBM", market: "USA" as const, candles: makeTechPath(160, 0.24, -0.05, true, 15) },
    ];

    const [rep2025] = simulateCalendarYears({
      assets: bigTechAssets,
      years: [2025],
      initialCapital: 10000,
      investorStrategy: "MINERVINI_TREND",
      riskProfile: "MODERADO",
      minCashReservePct: 18,
      allocationPct: 15,
      maxOpenPositions: 8,
      feePct: 0.1,
    });

    const s = rep2025.simulation.strategy;
    const bh = rep2025.simulation.buyAndHold;

    console.log(
      `[8-Stock BigTech 2025] Strategy=${s.netReturnPct}% vs B&H=${bh.netReturnPct}% (alpha=${rep2025.simulation.alphaPct} pp) | Trades=${s.totalTrades} | MaxDD=-${s.maxDrawdownPct}% vs -${bh.maxDrawdownPct}% | AvgCash=${s.avgCashPct}%`,
    );

    // Must be clearly positive and beat Buy & Hold in the correction + rally scenario
    expect(s.netReturnPct).toBeGreaterThan(10);
    expect(s.netReturnPct).toBeGreaterThan(bh.netReturnPct);
    expect(rep2025.simulation.alphaPct).toBeGreaterThan(0);
    // Low turnover — no 35-trade churning!
    expect(s.totalTrades).toBeLessThanOrEqual(14);
    // Better downside protection than equal-weight Buy & Hold
    expect(s.maxDrawdownPct).toBeLessThanOrEqual(bh.maxDrawdownPct + 1);
    // Must NEVER dump winners via panic STRUCTURAL_EXIT during the -22% dip
    expect(rep2025.simulation.trades.some((t) => t.exitReason === "STRUCTURAL_EXIT")).toBe(false);
    // Tactical cash preserved pre-dip (day 1 > 50%), then deployed into the correction
    expect(rep2025.simulation.equityCurve[0].cashPct).toBeGreaterThan(50);
    const minCashAfterDip = Math.min(...rep2025.simulation.equityCurve.map((p) => p.cashPct));
    expect(minCashAfterDip).toBeLessThan(12);
  });

  it("returns [2026, 2025, 2024] in both 2026 & 2027, and shifts forward in 2028", () => {
    expect(getAnnualReplayYears(undefined, new Date(Date.UTC(2026, 11, 30)))).toEqual([
      2026, 2025, 2024,
    ]);
    expect(getAnnualReplayYears(undefined, new Date(Date.UTC(2027, 0, 5)))).toEqual([
      2026, 2025, 2024,
    ]);
    expect(getAnnualReplayYears(undefined, new Date(Date.UTC(2028, 0, 10)))).toEqual([
      2027, 2026, 2025,
    ]);
  });

  it("exposes finalOpenPositions & finalCashUsd matching equityCurve[last] with no 100% cash spike", () => {
    const startSec = Math.floor(Date.UTC(2024, 0, 1) / 1000);
    const msft = makeDailyCandles(1090, 350, 12, 0.25, startSec * 1000);
    const aapl = makeDailyCandles(1090, 180, 7, 0.14, startSec * 1000);
    const googl = makeDailyCandles(1090, 140, 6, 0.18, startSec * 1000);

    const reports = simulateCalendarYears({
      assets: [
        { symbol: "MSFT", market: "USA", candles: msft },
        { symbol: "AAPL", market: "USA", candles: aapl },
        { symbol: "GOOGL", market: "USA", candles: googl },
      ],
      years: [2026, 2025, 2024],
      initialCapital: 10000,
      investorStrategy: "BALANCED_QUANT",
      riskProfile: "MODERADO",
      minCashReservePct: 20,
      allocationPct: 18,
      maxOpenPositions: 5,
      feePct: 0.1,
    });

    expect(reports.map((r) => r.year)).toEqual([2026, 2025, 2024]);
    const y2026 = reports[0].simulation;
    const lastPt = y2026.equityCurve[y2026.equityCurve.length - 1];

    expect(y2026.finalOpenPositions.length).toBeGreaterThan(0);
    expect(lastPt.openPositions).toBe(y2026.finalOpenPositions.length);
    // Final curve point must NOT artificially spike to 100% cash
    expect(lastPt.cashPct).toBeLessThan(90);
    expect(lastPt.cashUsd).toBeCloseTo(y2026.finalCashUsd, 2);

    const reconstructedEquity =
      y2026.finalCashUsd +
      y2026.finalOpenPositions.reduce(
        (acc, p) => acc + Math.max(0, p.allocatedUsd + p.unrealizedPnlUsd),
        0,
      );
    expect(reconstructedEquity).toBeCloseTo(lastPt.strategyEquity, 1);
  });

  it("attributes dividend/coupon return accurately from Total Return (adjclose) vs rawClose", () => {
    const startSec = Math.floor(Date.UTC(2024, 0, 1) / 1000);
    // Flat rawClose ($100) with ~4.5% annualized dividend/coupon accumulation in adjclose (`close`)
    const bndCandles: Candle[] = [];
    for (let i = 0; i < 730; i++) {
      const yrsElapsed = i / 365;
      const adjFactor = Math.pow(1.045, yrsElapsed);
      const raw = 100 + Math.sin(i / 25) * 0.4;
      const adj = raw * adjFactor;
      bndCandles.push({
        time: startSec + i * 86_400,
        open: adj,
        high: adj * 1.003,
        low: adj * 0.997,
        close: adj,
        rawClose: raw,
        volume: 5_000_000,
      });
    }

    const [rep2025] = simulateCalendarYears({
      assets: [{ symbol: "BND", market: "USA", candles: bndCandles }],
      years: [2025],
      initialCapital: 10000,
      investorStrategy: "INCOME_BONDS",
      riskProfile: "CONSERVADOR",
      minCashReservePct: 15,
      allocationPct: 25,
      maxOpenPositions: 4,
      feePct: 0.1,
    });

    const s = rep2025.simulation.strategy;
    expect(s.dividendReturnPct).toBeGreaterThan(2.5);
    expect(s.netReturnPct).toBeCloseTo(s.priceReturnPct + s.dividendReturnPct, 1);
    expect(s.netReturnPct).toBeGreaterThan(s.priceReturnPct);
  });

  it("protects conservative mixed 60/40 portfolios from falling knives and gives equity proper weight", () => {
    const startSec = Math.floor(Date.UTC(2024, 0, 1) / 1000);
    const makePath = (start: number, driftPerDay: number, phase = 0): Candle[] => {
      const out: Candle[] = [];
      let base = start;
      for (let i = 0; i < 730; i++) {
        // Crash BTC only during 2025; add realistic daily oscillations so RSI stays natural (~50-62)
        const step = driftPerDay < 0 && i < 366 ? 0.0004 : driftPerDay;
        base = Math.max(10, base * (1 + step));
        const wave = Math.sin((i + phase) / 7) * 0.018 + Math.cos((i + phase) / 3) * 0.009;
        const px = Math.max(10, base * (1 + wave));
        const prev = i > 0 ? out[i - 1].close : px;
        out.push({
          time: startSec + i * 86_400,
          open: prev,
          high: Math.max(prev, px) * 1.006,
          low: Math.min(prev, px) * 0.994,
          close: px,
          volume: 10_000_000,
        });
      }
      return out;
    };

    const [rep2025] = simulateCalendarYears({
      assets: [
        { symbol: "SPY", market: "USA", candles: makePath(500, 0.00045, 1) },
        { symbol: "QQQ", market: "USA", candles: makePath(420, 0.00055, 3) },
        { symbol: "TLT", market: "USA", candles: makePath(95, 0.00005, 5) },
        { symbol: "IEF", market: "USA", candles: makePath(95, 0.00005, 7) },
        { symbol: "BND", market: "USA", candles: makePath(72, 0.00005, 9) },
        { symbol: "BTCUSDT", market: "CRYPTO", candles: makePath(85000, -0.0022, 11) },
      ],
      years: [2025],
      initialCapital: 10000,
      investorStrategy: "DALIO_ALL_WEATHER",
      riskProfile: "CONSERVADOR",
      minCashReservePct: 25,
      allocationPct: 16,
      maxOpenPositions: 6,
      feePct: 0.1,
    });

    const trades = rep2025.simulation.trades;
    const eqInvested = trades
      .filter((t) => t.symbol === "SPY" || t.symbol === "QQQ")
      .reduce((a, t) => a + t.investedUsd, 0);
    const btcInvested = trades
      .filter((t) => t.symbol === "BTCUSDT")
      .reduce((a, t) => a + t.investedUsd, 0);

    // Equity must receive proper institutional weight (>40% of capital), not get drowned by bonds
    expect(eqInvested).toBeGreaterThan(4000);
    // Conservative portfolio must cap crashing crypto cleanly (<= 12.5%)
    expect(btcInvested).toBeLessThanOrEqual(1250);
    // Conservative cash floor must stay protected (>= 10%)
    const minCashPct = Math.min(...rep2025.simulation.equityCurve.map((p) => p.cashPct));
    expect(minCashPct).toBeGreaterThanOrEqual(10);
  });

  it("scales order minimums proportionally so small starter accounts (e.g. $200) actually invest", () => {
    const startSec = Math.floor(Date.UTC(2024, 0, 1) / 1000);
    const makePath = (start: number, driftPerDay: number, phase = 0): Candle[] => {
      const out: Candle[] = [];
      let base = start;
      for (let i = 0; i < 730; i++) {
        base = Math.max(10, base * (1 + driftPerDay));
        const wave = Math.sin((i + phase) / 7) * 0.018 + Math.cos((i + phase) / 3) * 0.009;
        const px = Math.max(10, base * (1 + wave));
        const prev = i > 0 ? out[i - 1].close : px;
        out.push({
          time: startSec + i * 86_400,
          open: prev,
          high: Math.max(prev, px) * 1.006,
          low: Math.min(prev, px) * 0.994,
          close: px,
          volume: 10_000_000,
        });
      }
      return out;
    };

    const assets = [
      { symbol: "NVDA", market: "USA" as const, candles: makePath(120, 0.0011, 1) },
      { symbol: "AMD", market: "USA" as const, candles: makePath(150, 0.0005, 3) },
      { symbol: "AVGO", market: "USA" as const, candles: makePath(160, 0.0008, 5) },
      { symbol: "TSM", market: "USA" as const, candles: makePath(140, 0.0007, 7) },
      { symbol: "ASML", market: "USA" as const, candles: makePath(800, 0.0004, 9) },
      { symbol: "MU", market: "USA" as const, candles: makePath(100, 0.0006, 11) },
    ];

    const [smallRep] = simulateCalendarYears({
      assets,
      years: [2025],
      initialCapital: 200,
      investorStrategy: "MINERVINI_TREND",
      riskProfile: "AGRESIVO",
      minCashReservePct: 15,
      allocationPct: 18,
      maxOpenPositions: 6,
      feePct: 0.1,
    });

    const [largeRep] = simulateCalendarYears({
      assets,
      years: [2025],
      initialCapital: 10000,
      investorStrategy: "MINERVINI_TREND",
      riskProfile: "AGRESIVO",
      minCashReservePct: 15,
      allocationPct: 18,
      maxOpenPositions: 6,
      feePct: 0.1,
    });

    expect(smallRep.simulation.strategy.totalTrades).toBeGreaterThan(0);
    expect(smallRep.simulation.strategy.avgCashPct).toBeLessThan(90);
    expect(Math.abs(smallRep.simulation.strategy.netReturnPct - largeRep.simulation.strategy.netReturnPct)).toBeLessThan(1.0);
  });

  it("simulates monthly DCA contributions ($100/mo), verifies intraday sale cash spikes, and exposes Pharma/MRNA preset", () => {
    const startSec = Math.floor(Date.UTC(2024, 0, 1) / 1000);
    const makePath = (start: number, driftPerDay: number, phase = 0): Candle[] => {
      const out: Candle[] = [];
      let base = start;
      for (let i = 0; i < 730; i++) {
        // Flip leadership sharply after day 450 to trigger a quarterly rotation (sale + instant buy)
        const step =
          phase === 1 && i > 450
            ? -0.0045
            : phase === 3 && i > 450
              ? 0.0025
              : driftPerDay;
        base = Math.max(10, base * (1 + step));
        const wave = Math.sin((i + phase) / 7) * 0.015;
        const px = Math.max(10, base * (1 + wave));
        const prev = i > 0 ? out[i - 1].close : px;
        out.push({
          time: startSec + i * 86_400,
          open: prev,
          high: Math.max(prev, px) * 1.005,
          low: Math.min(prev, px) * 0.995,
          close: px,
          volume: 10_000_000,
        });
      }
      return out;
    };

    const assets = [
      { symbol: "MRNA", market: "USA" as const, candles: makePath(100, 0.0008, 1) },
      { symbol: "LLY", market: "USA" as const, candles: makePath(700, 0.0007, 2) },
      { symbol: "NVO", market: "USA" as const, candles: makePath(120, 0.0005, 3) },
      { symbol: "ABBV", market: "USA" as const, candles: makePath(160, 0.0004, 4) },
    ];

    const [dca2025] = simulateCalendarYears({
      assets,
      years: [2025],
      initialCapital: 100,
      monthlyContributionUsd: 100,
      investorStrategy: "BUFFETT_VALUE",
      riskProfile: "MODERADO",
      minCashReservePct: 20,
      allocationPct: 20,
      maxOpenPositions: 4,
      feePct: 0.1,
    });

    const sim = dca2025.simulation;
    expect(sim.monthlyContributionUsd).toBe(100);
    expect(sim.monthlyPlanHistory.length).toBe(12);
    expect(sim.totalContributedUsd).toBe(1200);
    expect(sim.equityCurve.every((p) => (p.contributedUsd ?? 0) >= 100)).toBe(true);
    expect(sim.strategy.totalTrades).toBeGreaterThan(0);

    // Monthly deposits must actually trigger multiple buys across the year (not stall after month 2)
    const buyEvents = sim.chartEvents.filter((e) => e.side === "BUY");
    expect(buyEvents.length).toBeGreaterThanOrEqual(4);
    expect(sim.monthlyPlanHistory.filter((m) => m.action === "BUY").length).toBeGreaterThanOrEqual(4);

    // Every day records an intraday peak >= closing cash %
    expect(sim.equityCurve.every((p) => (p.intradayPeakCashPct ?? 0) >= p.cashPct)).toBe(true);

    // If a real rotation happened, that day exposes a positive intraday cash column
    const rotationDays = sim.equityCurve.filter((p) => (p.soldProceedsUsd ?? 0) > 0);
    for (const day of rotationDays) {
      expect(day.intradayPeakCashPct ?? 0).toBeGreaterThan(day.cashPct);
      expect(day.cashEventSummary).toBeTruthy();
    }

    // Verify new Pharma preset & MRNA profile + CEDEAR spec
    const pharmaPreset = PRESET_PORTFOLIOS.find((p) => p.id === "preset-pharma");
    expect(pharmaPreset).toBeDefined();
    expect(pharmaPreset?.symbols).toContain("MRNA");
    expect(getAssetProfile("MRNA").companyName).toBe("Moderna");
    expect(getCedearSpec("MRNA")?.ratio).toBe(19);
  });

  it("populates causal real OHLCV Pro execution theses and uses live Yahoo fundamentals only when provided", () => {
    const startSec = Math.floor(Date.UTC(2024, 0, 1) / 1000);
    const candles: Candle[] = [];
    let base = 100;
    for (let i = 0; i < 650; i++) {
      base = base * (1 + 0.0007);
      const wave = Math.sin(i / 8) * 0.025 + Math.cos(i / 4) * 0.01;
      const px = Math.max(10, base * (1 + wave));
      const prev = i > 0 ? candles[i - 1].close : px;
      candles.push({
        time: startSec + i * 86_400,
        open: prev,
        high: Math.max(prev, px) * 1.008,
        low: Math.min(prev, px) * 0.992,
        close: px,
        volume: 15_000_000,
      });
    }

    // Without liveFundamentals -> NEVER fabricates P/E; still populates real technical indicators
    const analysisNoFund = analyzeAssetOpportunity({
      symbol: "NVDA",
      market: "USA",
      candles,
      visibleFromTime: startSec + 180 * 86_400,
      primaryStrategy: "MINERVINI_TREND",
    });

    expect(analysisNoFund).not.toBeNull();
    expect(analysisNoFund!.proThesis.maCrossState.length).toBeGreaterThan(3);
    expect(analysisNoFund!.proThesis.tags.length).toBeGreaterThanOrEqual(2);
    expect(analysisNoFund!.proThesis.summary.length).toBeGreaterThan(20);
    expect(analysisNoFund!.proThesis.rsi14).not.toBeNull();
    expect(analysisNoFund!.proThesis.forwardPe).toBeNull();
    expect(analysisNoFund!.proThesis.fundamentalsSource).toBeNull();

    // With real Yahoo Finance fundamentals -> attaches them truthfully
    const analysisWithFund = analyzeAssetOpportunity({
      symbol: "NVDA",
      market: "USA",
      candles,
      visibleFromTime: startSec + 180 * 86_400,
      primaryStrategy: "MINERVINI_TREND",
      liveFundamentals: {
        forwardPe: 29.4,
        trailingPe: 41.2,
        evEbitda: 25.1,
        operatingMarginPct: 61.5,
        earningsGrowthPct: 33.0,
        roePct: 92.0,
        beta: 1.65,
        dividendYieldPct: 0.03,
        source: "Yahoo Finance",
      },
    });
    expect(analysisWithFund!.proThesis.forwardPe).toBe(29.4);
    expect(analysisWithFund!.proThesis.evEbitda).toBe(25.1);
    expect(analysisWithFund!.proThesis.fundamentalsSource).toBe("Yahoo Finance");

    const [rep2025] = simulateCalendarYears({
      assets: [{ symbol: "NVDA", market: "USA", candles }],
      years: [2025],
      initialCapital: 10000,
      investorStrategy: "MINERVINI_TREND",
      riskProfile: "MODERADO",
      minCashReservePct: 18,
      allocationPct: 25,
      maxOpenPositions: 4,
      feePct: 0.1,
    });

    expect(rep2025.simulation.trades.length).toBeGreaterThan(0);
    const firstTrade = rep2025.simulation.trades[0];
    expect(firstTrade.entryProThesis).toBeDefined();
    expect(firstTrade.entryProThesis!.forwardPe).toBeNull();
    expect(firstTrade.entryProThesis!.tags.length).toBeGreaterThanOrEqual(2);
    expect(firstTrade.entryProThesis!.rsi14).not.toBeNull();
  });
});

describe("Dividend living calculator (Vivir de Dividendos)", () => {
  it("orders yields from Conservative -> Extreme and computes $100k annual/monthly/tax/DRIP math", () => {
    const cons = calculateDividendProjection({ capitalUsd: 100000, profileId: "CONSERVADOR", taxWithholdingPct: 0 });
    const bal = calculateDividendProjection({ capitalUsd: 100000, profileId: "EQUILIBRADO", taxWithholdingPct: 0 });
    const high = calculateDividendProjection({ capitalUsd: 100000, profileId: "RENTA_ALTA", taxWithholdingPct: 0 });
    const ext = calculateDividendProjection({ capitalUsd: 100000, profileId: "EXTREMISTA", taxWithholdingPct: 0 });

    expect(cons.weightedGrossYieldPct).toBeLessThan(bal.weightedGrossYieldPct);
    expect(bal.weightedGrossYieldPct).toBeLessThan(high.weightedGrossYieldPct);
    expect(high.weightedGrossYieldPct).toBeLessThan(ext.weightedGrossYieldPct);
    expect(ext.profile.riskWarning).toBeTruthy();

    expect(bal.annualGrossUsd).toBeCloseTo(bal.capitalUsd * (bal.weightedGrossYieldPct / 100), 1);
    expect(bal.monthlyNetUsd).toBeCloseTo(bal.annualNetUsd / 12, 1);

    const balTaxed = calculateDividendProjection({
      capitalUsd: 100000,
      profileId: "EQUILIBRADO",
      taxWithholdingPct: 30,
    });
    expect(balTaxed.annualNetUsd).toBeCloseTo(bal.annualGrossUsd * 0.7, 1);

    expect(cons.projection).toHaveLength(10);
    expect(cons.projection[9].annualDivWithDrip).toBeGreaterThan(cons.projection[0].annualDivWithDrip);
    expect(cons.projection[9].annualDivWithDrip).toBeGreaterThan(cons.projection[9].annualDivNoDrip);
  });
});
