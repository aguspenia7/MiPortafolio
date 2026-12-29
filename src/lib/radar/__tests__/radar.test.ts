import { describe, expect, it } from "vitest";
import {
  computeADX,
  computeATR,
  computeBollingerBands,
  computeDonchianChannels,
  computeKeltnerChannels,
  computeMACD,
  computeZScore,
} from "@/lib/backtest/indicators";
import {
  auditPatternBacktest,
  computeSignalScoreAndLeverage,
  computeWilsonLowerBound,
  evaluatePatternOnAsset,
} from "@/lib/radar/evaluator";
import { RADAR_PATTERNS, findRadarPattern, precomputeRadarContext } from "@/lib/radar/patterns";
import { Candle } from "@/lib/types";

function makeCandles(
  rows: Array<{ open: number; high: number; low: number; close: number; volume?: number }>,
  startSec = 1_700_000_000,
  stepSec = 14400,
): Candle[] {
  return rows.map((r, i) => ({
    time: startSec + i * stepSec,
    open: r.open,
    high: r.high,
    low: r.low,
    close: r.close,
    volume: r.volume ?? 100,
  }));
}

describe("Extended causal indicators for Radar", () => {
  it("computes causal Donchian channels excluding current bar", () => {
    const candles = makeCandles([
      { open: 100, high: 105, low: 95, close: 100 },
      { open: 100, high: 110, low: 96, close: 105 },
      { open: 105, high: 108, low: 99, close: 102 },
      { open: 102, high: 150, low: 101, close: 145 },
    ]);

    const dc = computeDonchianChannels(candles, 3);
    expect(dc[2]).toBeNull();
    expect(dc[3]).toEqual({ highestHigh: 110, lowestLow: 95 });
  });

  it("computes ATR, Bollinger Bands, Keltner, MACD, ADX, and Z-Score", () => {
    const candles = makeCandles(
      Array.from({ length: 60 }, (_, i) => {
        const p = 100 + i * 0.6 + (i % 3 === 0 ? 1.5 : -0.8);
        return { open: p - 0.5, high: p + 2, low: p - 2, close: p };
      }),
    );

    expect(computeATR(candles, 14)[14]).toBeGreaterThan(0);
    expect(computeBollingerBands(candles, 20, 2)[20]).not.toBeNull();
    expect(computeKeltnerChannels(candles, 20, 14, 1.5)[20]).not.toBeNull();
    expect(computeMACD(candles, 12, 26, 9)[50]).not.toBeNull();
    expect(computeADX(candles, 14)[50]?.adx).toBeGreaterThan(0);
    expect(typeof computeZScore(candles, 20)[30]).toBe("number");
  });

  it("contains 22 unique professional trading patterns", () => {
    expect(RADAR_PATTERNS).toHaveLength(22);
    const ids = new Set(RADAR_PATTERNS.map((p) => p.id));
    expect(ids.size).toBe(22);
  });
});

describe("Signal Quality Score & Dynamic Leverage", () => {
  it("penalizes tiny trade samples with Wilson Lower Bound", () => {
    expect(computeWilsonLowerBound(18, 20)).toBeGreaterThan(
      computeWilsonLowerBound(2, 2),
    );
    expect(computeWilsonLowerBound(0, 10)).toBe(0);
  });

  it("assigns x10 to A+ tight-SL setups and caps leverage when SL is wide", () => {
    const eliteTight = computeSignalScoreAndLeverage({
      winRatePct: 76,
      wilsonWinRatePct: 62,
      profitFactor: 3.1,
      totalTrades: 28,
      maxDrawdownPct: 7,
      stopLossPct: 2.5,
      consistentBothYears: true,
    });
    expect(eliteTight.qualityGrade).toBe("A+");
    expect(eliteTight.recommendedLeverage).toBe(10);

    // Same elite signal, but very wide 10% SL -> liquidation guardrail caps leverage below 10x!
    const eliteWide = computeSignalScoreAndLeverage({
      winRatePct: 76,
      wilsonWinRatePct: 62,
      profitFactor: 3.1,
      totalTrades: 28,
      maxDrawdownPct: 7,
      stopLossPct: 10,
      consistentBothYears: true,
    });
    expect(eliteWide.recommendedLeverage).toBeLessThan(10);

    const weak = computeSignalScoreAndLeverage({
      winRatePct: 48,
      wilsonWinRatePct: 31,
      profitFactor: 1.05,
      totalTrades: 6,
      maxDrawdownPct: 28,
      stopLossPct: 3,
      consistentBothYears: false,
    });
    expect(weak.recommendedLeverage).toBe(2);
  });

  it("detects a live Donchian breakout signal and audits identically", () => {
    const candles = makeCandles([
      ...Array.from({ length: 25 }, () => ({
        open: 100,
        high: 102,
        low: 98,
        close: 100,
        volume: 100,
      })),
      { open: 101, high: 112, low: 100.5, close: 111, volume: 220 },
    ]);

    const pattern = findRadarPattern("donchian_breakout_long")!;
    const ctx = precomputeRadarContext(candles);
    const meta = {
      symbol: "BTCUSDT",
      market: "CRYPTO" as const,
      timeframe: "4h" as const,
      fromDate: "2024-01-01",
      toDate: "2025-01-01",
    };

    const evalRes = evaluatePatternOnAsset(candles, candles[20].time, ctx, pattern, meta, {
      maxSignalAgeBars: 2,
    });
    expect(evalRes.activeSignal).not.toBeNull();
    expect(evalRes.activeSignal!.barsAgo).toBe(0);
    expect([2, 3, 5, 10]).toContain(evalRes.activeSignal!.recommendedLeverage);

    const audited = auditPatternBacktest(candles, candles[20].time, meta, pattern.id);
    expect(audited.metrics.totalTrades).toBe(evalRes.metrics.totalTrades);
    expect(audited.overlays.movingAverages).toHaveLength(3);
  });
});
