import { z } from "zod";
import { Candle } from "@/lib/types";
import { runBacktest } from "./engine";
import {
  BacktestMetrics,
  EquityPoint,
  StrategyConfig,
  StrategyRule,
  strategyConfigSchema,
} from "./types";

export const optimizeModeSchema = z.enum(["RISK_GRID", "MA_GRID"]);
export type OptimizeMode = z.infer<typeof optimizeModeSchema>;

export const optimizeRequestSchema = z.object({
  config: strategyConfigSchema,
  mode: optimizeModeSchema.default("RISK_GRID"),
  stopLossValues: z
    .array(z.coerce.number().min(0.1).max(95))
    .min(1)
    .max(12)
    .optional(),
  takeProfitValues: z
    .array(z.coerce.number().min(0.1).max(500))
    .min(1)
    .max(12)
    .optional(),
  fastPeriods: z
    .array(z.coerce.number().int().min(2).max(300))
    .min(1)
    .max(12)
    .optional(),
  slowPeriods: z
    .array(z.coerce.number().int().min(3).max(500))
    .min(1)
    .max(12)
    .optional(),
});

export type OptimizeRequest = z.infer<typeof optimizeRequestSchema>;

export interface OptimizerCandidate {
  id: string;
  label: string;
  params: Record<string, number>;
  metrics: BacktestMetrics;
  appliedConfig: StrategyConfig;
}

export interface OptimizerResponse {
  mode: OptimizeMode;
  symbol: string;
  timeframe: string;
  testedCombinations: number;
  elapsedMs: number;
  source?: string;
  warning?: string;
  results: OptimizerCandidate[];
}

export const DEFAULT_SL_GRID = [1.5, 2.0, 3.0, 4.0, 5.0];
export const DEFAULT_TP_GRID = [3.0, 5.0, 7.5, 10.0, 12.0];
export const DEFAULT_FAST_GRID = [9, 14, 20, 30, 50];
export const DEFAULT_SLOW_GRID = [50, 100, 150, 200];

const MAX_COMBINATIONS = 64;

/**
 * Bucket-based min/max downsampler for EquityCurve series.
 * Preserves first point, last point, and local extrema inside each bucket so
 * peaks and drawdowns remain faithful while keeping SQLite JSON & Recharts fast.
 */
export function downsampleEquityCurve(
  points: EquityPoint[],
  maxPoints = 350,
): EquityPoint[] {
  if (points.length <= maxPoints || maxPoints < 4) {
    return points;
  }

  const out: EquityPoint[] = [points[0]];
  const innerCount = points.length - 2;
  const bucketCount = Math.floor((maxPoints - 2) / 2);
  const bucketSize = innerCount / bucketCount;

  for (let b = 0; b < bucketCount; b++) {
    const start = 1 + Math.floor(b * bucketSize);
    const end = Math.min(points.length - 1, 1 + Math.floor((b + 1) * bucketSize));
    if (start >= end) continue;

    let minPt = points[start];
    let maxPt = points[start];
    for (let i = start + 1; i < end; i++) {
      const p = points[i];
      if (p.equity < minPt.equity) minPt = p;
      if (p.equity > maxPt.equity) maxPt = p;
    }

    if (minPt.time === maxPt.time) {
      out.push(minPt);
    } else if (minPt.time < maxPt.time) {
      out.push(minPt, maxPt);
    } else {
      out.push(maxPt, minPt);
    }
  }

  out.push(points[points.length - 1]);
  return out;
}

function dedupSortedNumbers(nums: number[]): number[] {
  return Array.from(new Set(nums.filter((n) => Number.isFinite(n)))).sort(
    (a, b) => a - b,
  );
}

function hasEnabledMaRule(config: StrategyConfig): boolean {
  const longHas =
    config.longEnabled && config.longRules.some((r) => r.type === "MA_CROSS");
  const shortHas =
    config.shortEnabled && config.shortRules.some((r) => r.type === "MA_CROSS");
  return longHas || shortHas;
}

function replaceMaPeriods(
  rules: StrategyRule[],
  fastPeriod: number,
  slowPeriod: number,
): StrategyRule[] {
  return rules.map((r) =>
    r.type === "MA_CROSS" ? { ...r, fastPeriod, slowPeriod } : r,
  );
}

export function getOptimizerWarmupBars(request: OptimizeRequest): number {
  let maxPeriod = 200;

  const inspectRules = (rules: StrategyRule[]) => {
    for (const rule of rules) {
      if (rule.type === "MA_CROSS") {
        maxPeriod = Math.max(maxPeriod, rule.fastPeriod, rule.slowPeriod);
      } else if (rule.type === "RSI_LEVEL") {
        maxPeriod = Math.max(maxPeriod, rule.period * 2);
      } else if (rule.type === "SR_BOUNCE") {
        maxPeriod = Math.max(maxPeriod, (rule.pivotLeft + rule.pivotRight) * 5);
      }
    }
  };

  if (request.config.longEnabled) inspectRules(request.config.longRules);
  if (request.config.shortEnabled) inspectRules(request.config.shortRules);

  if (request.mode === "MA_GRID") {
    const slows = request.slowPeriods ?? DEFAULT_SLOW_GRID;
    for (const s of slows) {
      maxPeriod = Math.max(maxPeriod, s);
    }
  }

  return Math.max(220, Math.min(500, maxPeriod + 30));
}

export function runGridOptimization(
  candles: Candle[],
  visibleFromTime: number,
  request: OptimizeRequest,
  meta?: { source?: string; warning?: string },
): OptimizerResponse {
  const startedAt = Date.now();
  const results: OptimizerCandidate[] = [];

  if (request.mode === "RISK_GRID") {
    const slList = dedupSortedNumbers(request.stopLossValues ?? DEFAULT_SL_GRID);
    const tpList = dedupSortedNumbers(request.takeProfitValues ?? DEFAULT_TP_GRID);

    outer: for (const sl of slList) {
      for (const tp of tpList) {
        if (results.length >= MAX_COMBINATIONS) break outer;
        const candidateConfig: StrategyConfig = {
          ...request.config,
          stopLossPct: sl,
          takeProfitPct: tp,
        };
        const run = runBacktest(candles, visibleFromTime, candidateConfig, meta);
        results.push({
          id: `sl-${sl}-tp-${tp}`,
          label: `SL ${sl}% / TP ${tp}%`,
          params: { stopLossPct: sl, takeProfitPct: tp },
          metrics: run.metrics,
          appliedConfig: candidateConfig,
        });
      }
    }
  } else {
    if (!hasEnabledMaRule(request.config)) {
      throw new Error(
        "Para optimizar períodos de medias móviles necesitás al menos una regla de 'Cruce / Media Móvil' habilitada.",
      );
    }

    const fastList = dedupSortedNumbers(request.fastPeriods ?? DEFAULT_FAST_GRID);
    const slowList = dedupSortedNumbers(request.slowPeriods ?? DEFAULT_SLOW_GRID);

    outer: for (const fast of fastList) {
      for (const slow of slowList) {
        if (fast >= slow) continue;
        if (results.length >= MAX_COMBINATIONS) break outer;

        const candidateConfig: StrategyConfig = {
          ...request.config,
          longRules: replaceMaPeriods(request.config.longRules, fast, slow),
          shortRules: replaceMaPeriods(request.config.shortRules, fast, slow),
        };
        const run = runBacktest(candles, visibleFromTime, candidateConfig, meta);
        results.push({
          id: `ma-${fast}-${slow}`,
          label: `MA ${fast} / ${slow}`,
          params: { fastPeriod: fast, slowPeriod: slow },
          metrics: run.metrics,
          appliedConfig: candidateConfig,
        });
      }
    }
  }

  results.sort((a, b) => {
    if (b.metrics.netReturnPct !== a.metrics.netReturnPct) {
      return b.metrics.netReturnPct - a.metrics.netReturnPct;
    }
    return b.metrics.profitFactor - a.metrics.profitFactor;
  });

  return {
    mode: request.mode,
    symbol: request.config.symbol,
    timeframe: request.config.timeframe,
    testedCombinations: results.length,
    elapsedMs: Date.now() - startedAt,
    source: meta?.source,
    warning: meta?.warning,
    results,
  };
}
