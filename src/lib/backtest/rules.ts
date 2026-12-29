import { Candle } from "@/lib/types";
import {
  PivotSnapshot,
  computeCausalPivots,
  computeMA,
  computeRSI,
} from "./indicators";
import {
  ChartOverlayLine,
  ChartOverlays,
  LogicOperator,
  MaType,
  StrategyConfig,
  StrategyRule,
} from "./types";

const OVERLAY_COLORS = [
  "#38bdf8", // sky-400
  "#f59e0b", // amber-400
  "#a78bfa", // violet-400
  "#f472b6", // pink-400
  "#2dd4bf", // teal-400
  "#fb7185", // rose-400
];

export interface IndicatorCache {
  mas: Map<string, Array<number | null>>;
  rsis: Map<number, Array<number | null>>;
  pivots: Map<string, PivotSnapshot[]>;
}

function maKey(type: MaType, period: number): string {
  return `${type}_${period}`;
}

function pivotKey(left: number, right: number): string {
  return `P_${left}_${right}`;
}

function formatPriceShort(value: number): string {
  if (Math.abs(value) >= 1000) return value.toFixed(2);
  if (Math.abs(value) >= 1) return value.toFixed(3);
  return value.toFixed(5);
}

export function precomputeIndicators(
  candles: Candle[],
  config: StrategyConfig,
): { cache: IndicatorCache; overlays: ChartOverlays } {
  const cache: IndicatorCache = {
    mas: new Map(),
    rsis: new Map(),
    pivots: new Map(),
  };

  const movingAverages: ChartOverlayLine[] = [];
  const usedMaKeys = new Set<string>();
  let latestSupports: number[] = [];
  let latestResistances: number[] = [];

  const registerRules = (rules: StrategyRule[]) => {
    for (const rule of rules) {
      if (rule.type === "MA_CROSS") {
        const fastK = maKey(rule.fastType, rule.fastPeriod);
        const slowK = maKey(rule.slowType, rule.slowPeriod);

        for (const [k, type, period] of [
          [fastK, rule.fastType, rule.fastPeriod],
          [slowK, rule.slowType, rule.slowPeriod],
        ] as Array<[string, MaType, number]>) {
          if (!cache.mas.has(k)) {
            const series = computeMA(candles, type, period);
            cache.mas.set(k, series);

            if (!usedMaKeys.has(k) && movingAverages.length < OVERLAY_COLORS.length) {
              usedMaKeys.add(k);
              const points: Array<{ time: number; value: number }> = [];
              for (let i = 0; i < candles.length; i++) {
                const v = series[i];
                if (v !== null && Number.isFinite(v)) {
                  points.push({ time: candles[i].time, value: v });
                }
              }
              movingAverages.push({
                id: k,
                label: `${type} ${period}`,
                color: OVERLAY_COLORS[movingAverages.length],
                points,
              });
            }
          }
        }
      } else if (rule.type === "RSI_LEVEL") {
        if (!cache.rsis.has(rule.period)) {
          cache.rsis.set(rule.period, computeRSI(candles, rule.period));
        }
      } else if (rule.type === "SR_BOUNCE") {
        const pk = pivotKey(rule.pivotLeft, rule.pivotRight);
        let snapList = cache.pivots.get(pk);
        if (!snapList) {
          snapList = computeCausalPivots(candles, rule.pivotLeft, rule.pivotRight);
          cache.pivots.set(pk, snapList);
        }
        if (snapList.length > 0) {
          const last = snapList[snapList.length - 1];
          latestSupports = last.supports.slice(-3);
          latestResistances = last.resistances.slice(-3);
        }
      }
    }
  };

  if (config.longEnabled) registerRules(config.longRules);
  if (config.shortEnabled) registerRules(config.shortRules);

  return {
    cache,
    overlays: {
      movingAverages,
      supportLevels: latestSupports,
      resistanceLevels: latestResistances,
    },
  };
}

export function evaluateRuleAtBar(
  i: number,
  candles: Candle[],
  rule: StrategyRule,
  cache: IndicatorCache,
): { matched: boolean; reason?: string } {
  const bar = candles[i];

  if (rule.type === "MA_CROSS") {
    const fast = cache.mas.get(maKey(rule.fastType, rule.fastPeriod));
    const slow = cache.mas.get(maKey(rule.slowType, rule.slowPeriod));
    if (!fast || !slow) return { matched: false };

    const currFast = fast[i];
    const currSlow = slow[i];
    if (currFast === null || currSlow === null) return { matched: false };

    const labelFast = `${rule.fastType}(${rule.fastPeriod})`;
    const labelSlow = `${rule.slowType}(${rule.slowPeriod})`;

    if (rule.condition === "ABOVE") {
      return currFast > currSlow
        ? { matched: true, reason: `${labelFast} > ${labelSlow}` }
        : { matched: false };
    }
    if (rule.condition === "BELOW") {
      return currFast < currSlow
        ? { matched: true, reason: `${labelFast} < ${labelSlow}` }
        : { matched: false };
    }

    if (i < 1) return { matched: false };
    const prevFast = fast[i - 1];
    const prevSlow = slow[i - 1];
    if (prevFast === null || prevSlow === null) return { matched: false };

    if (rule.condition === "CROSS_ABOVE") {
      return prevFast <= prevSlow && currFast > currSlow
        ? { matched: true, reason: `${labelFast} cruzó arriba ${labelSlow}` }
        : { matched: false };
    }

    return prevFast >= prevSlow && currFast < currSlow
      ? { matched: true, reason: `${labelFast} cruzó abajo ${labelSlow}` }
      : { matched: false };
  }

  if (rule.type === "RSI_LEVEL") {
    const rsi = cache.rsis.get(rule.period);
    if (!rsi) return { matched: false };

    const curr = rsi[i];
    if (curr === null) return { matched: false };
    const label = `RSI(${rule.period})=${curr.toFixed(1)}`;

    if (rule.operator === "LT") {
      return curr < rule.threshold
        ? { matched: true, reason: `${label} < ${rule.threshold}` }
        : { matched: false };
    }
    if (rule.operator === "LTE") {
      return curr <= rule.threshold
        ? { matched: true, reason: `${label} <= ${rule.threshold}` }
        : { matched: false };
    }
    if (rule.operator === "GT") {
      return curr > rule.threshold
        ? { matched: true, reason: `${label} > ${rule.threshold}` }
        : { matched: false };
    }
    if (rule.operator === "GTE") {
      return curr >= rule.threshold
        ? { matched: true, reason: `${label} >= ${rule.threshold}` }
        : { matched: false };
    }

    if (i < 1) return { matched: false };
    const prev = rsi[i - 1];
    if (prev === null) return { matched: false };

    if (rule.operator === "CROSS_ABOVE") {
      return prev <= rule.threshold && curr > rule.threshold
        ? { matched: true, reason: `${label} cruzó arriba ${rule.threshold}` }
        : { matched: false };
    }
    return prev >= rule.threshold && curr < rule.threshold
      ? { matched: true, reason: `${label} cruzó abajo ${rule.threshold}` }
      : { matched: false };
  }

  // SR_BOUNCE
  const snapshots = cache.pivots.get(pivotKey(rule.pivotLeft, rule.pivotRight));
  const snap = snapshots?.[i];
  if (!snap) return { matched: false };

  const tol = rule.tolerancePct / 100;
  const barRange = bar.high - bar.low;

  if (rule.bounceType === "SUPPORT_BOUNCE") {
    const bullishRejection =
      bar.close > bar.open || (barRange > 0 && bar.close >= bar.low + barRange * 0.5);
    if (!bullishRejection) return { matched: false };

    for (const s of snap.supports) {
      const touched = bar.low <= s * (1 + tol) && bar.low >= s * (1 - tol * 2);
      if (touched && bar.close > s) {
        return {
          matched: true,
          reason: `Rebote en soporte ${formatPriceShort(s)}`,
        };
      }
    }
    return { matched: false };
  }

  const bearishRejection =
    bar.close < bar.open || (barRange > 0 && bar.close <= bar.high - barRange * 0.5);
  if (!bearishRejection) return { matched: false };

  for (const r of snap.resistances) {
    const touched = bar.high >= r * (1 - tol) && bar.high <= r * (1 + tol * 2);
    if (touched && bar.close < r) {
      return {
        matched: true,
        reason: `Rechazo en resistencia ${formatPriceShort(r)}`,
      };
    }
  }
  return { matched: false };
}

export function evaluateRuleGroup(
  i: number,
  candles: Candle[],
  rules: StrategyRule[],
  logic: LogicOperator,
  cache: IndicatorCache,
): { triggered: boolean; reasons: string[] } {
  if (rules.length === 0) return { triggered: false, reasons: [] };

  const matchedReasons: string[] = [];

  for (const rule of rules) {
    const res = evaluateRuleAtBar(i, candles, rule, cache);
    if (res.matched) {
      if (res.reason) matchedReasons.push(res.reason);
      if (logic === "OR") {
        return { triggered: true, reasons: matchedReasons };
      }
    } else if (logic === "AND") {
      return { triggered: false, reasons: [] };
    }
  }

  if (logic === "AND") {
    return { triggered: true, reasons: matchedReasons };
  }
  return { triggered: false, reasons: [] };
}
