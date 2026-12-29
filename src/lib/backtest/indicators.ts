import { Candle } from "@/lib/types";
import { MaType } from "./types";

/**
 * Simple Moving Average (SMA) aligned by candle index. O(N) sliding window.
 */
export function computeSMA(candles: Candle[], period: number): Array<number | null> {
  const n = candles.length;
  const out: Array<number | null> = new Array(n).fill(null);
  if (period <= 0 || n < period) return out;

  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += candles[i].close;
    if (i >= period) {
      sum -= candles[i - period].close;
    }
    if (i >= period - 1) {
      out[i] = sum / period;
    }
  }
  return out;
}

/**
 * Exponential Moving Average (EMA) initialized with SMA of the first `period` closes.
 * Matches TradingView ta.ema(close, period). Aligned by candle index.
 */
export function computeEMA(candles: Candle[], period: number): Array<number | null> {
  const n = candles.length;
  const out: Array<number | null> = new Array(n).fill(null);
  if (period <= 0 || n < period) return out;

  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += candles[i].close;
  }
  let ema = sum / period;
  out[period - 1] = ema;

  const k = 2 / (period + 1);
  for (let i = period; i < n; i++) {
    ema = candles[i].close * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

/**
 * Linearly Weighted Moving Average (WMA) computed in O(N) sliding-window time.
 * Matches TradingView ta.wma(close, period). Aligned by candle index.
 */
export function computeWMA(candles: Candle[], period: number): Array<number | null> {
  const n = candles.length;
  const out: Array<number | null> = new Array(n).fill(null);
  if (period <= 0 || n < period) return out;

  const denominator = (period * (period + 1)) / 2;
  let windowSum = 0;
  let weightedSum = 0;

  for (let j = 0; j < period; j++) {
    const close = candles[j].close;
    windowSum += close;
    weightedSum += close * (j + 1);
  }
  out[period - 1] = weightedSum / denominator;

  for (let i = period; i < n; i++) {
    const entering = candles[i].close;
    const leaving = candles[i - period].close;
    weightedSum = weightedSum - windowSum + period * entering;
    windowSum = windowSum - leaving + entering;
    out[i] = weightedSum / denominator;
  }
  return out;
}

export function computeMA(
  candles: Candle[],
  type: MaType,
  period: number,
): Array<number | null> {
  if (type === "SMA") return computeSMA(candles, period);
  if (type === "WMA") return computeWMA(candles, period);
  return computeEMA(candles, period);
}

/**
 * Relative Strength Index (RSI) using Wilder's smoothing (RMA).
 * Matches TradingView ta.rsi(close, period). Aligned by candle index.
 */
export function computeRSI(candles: Candle[], period = 14): Array<number | null> {
  const n = candles.length;
  const out: Array<number | null> = new Array(n).fill(null);
  if (period <= 0 || n <= period) return out;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const delta = candles[i].close - candles[i - 1].close;
    if (delta > 0) gainSum += delta;
    else lossSum += -delta;
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;

  const calc = (g: number, l: number): number => {
    if (l === 0 && g === 0) return 50;
    if (l === 0) return 100;
    if (g === 0) return 0;
    const rs = g / l;
    return 100 - 100 / (1 + rs);
  };

  out[period] = calc(avgGain, avgLoss);

  for (let i = period + 1; i < n; i++) {
    const delta = candles[i].close - candles[i - 1].close;
    const gain = delta > 0 ? delta : 0;
    const loss = delta < 0 ? -delta : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = calc(avgGain, avgLoss);
  }

  return out;
}

export interface PivotSnapshot {
  supports: number[];
  resistances: number[];
}

function pushDedupLevel(
  levels: number[],
  candidate: number,
  maxActiveLevels: number,
  mergePct = 0.0015,
): number[] {
  const updated = levels.slice();
  const existingIdx = updated.findIndex(
    (lvl) => Math.abs(lvl - candidate) / candidate <= mergePct,
  );
  if (existingIdx !== -1) {
    updated.splice(existingIdx, 1);
  }
  updated.push(candidate);
  if (updated.length > maxActiveLevels) {
    updated.shift();
  }
  return updated;
}

/**
 * Strictly causal local-pivot Support & Resistance levels.
 * A pivot at index `p` with window `[p - leftBars, p + rightBars]` only becomes
 * visible at bar `i = p + rightBars` (zero look-ahead bias guaranteed).
 */
export function computeCausalPivots(
  candles: Candle[],
  leftBars: number,
  rightBars: number,
  maxActiveLevels = 8,
): PivotSnapshot[] {
  const n = candles.length;
  const snapshots: PivotSnapshot[] = new Array(n);

  let activeSupports: number[] = [];
  let activeResistances: number[] = [];

  for (let i = 0; i < n; i++) {
    const p = i - rightBars;
    if (p >= leftBars && p + rightBars <= i) {
      const pLow = candles[p].low;
      const pHigh = candles[p].high;

      let isPivotLow = true;
      let strictlyLowerThanOne = false;
      let isPivotHigh = true;
      let strictlyHigherThanOne = false;

      for (let j = p - leftBars; j <= p + rightBars; j++) {
        if (j === p) continue;
        const neighborLow = candles[j].low;
        const neighborHigh = candles[j].high;

        if (pLow > neighborLow) {
          isPivotLow = false;
        } else if (pLow < neighborLow) {
          strictlyLowerThanOne = true;
        }

        if (pHigh < neighborHigh) {
          isPivotHigh = false;
        } else if (pHigh > neighborHigh) {
          strictlyHigherThanOne = true;
        }

        if (!isPivotLow && !isPivotHigh) break;
      }

      if (isPivotLow && strictlyLowerThanOne && pLow > 0) {
        activeSupports = pushDedupLevel(activeSupports, pLow, maxActiveLevels);
      }
      if (isPivotHigh && strictlyHigherThanOne && pHigh > 0) {
        activeResistances = pushDedupLevel(activeResistances, pHigh, maxActiveLevels);
      }
    }

    snapshots[i] = {
      supports: activeSupports,
      resistances: activeResistances,
    };
  }

  return snapshots;
}

/**
 * Wilder's Average True Range (ATR). Strictly causal and aligned by candle index.
 */
export function computeATR(candles: Candle[], period = 14): Array<number | null> {
  const n = candles.length;
  const out: Array<number | null> = new Array(n).fill(null);
  if (period <= 0 || n < period + 1) return out;

  const tr: number[] = new Array(n).fill(0);
  tr[0] = candles[0].high - candles[0].low;
  for (let i = 1; i < n; i++) {
    const prevClose = candles[i - 1].close;
    const h = candles[i].high;
    const l = candles[i].low;
    tr[i] = Math.max(h - l, Math.abs(h - prevClose), Math.abs(l - prevClose));
  }

  let sum = 0;
  for (let i = 1; i <= period; i++) {
    sum += tr[i];
  }
  let atr = sum / period;
  out[period] = atr;

  for (let i = period + 1; i < n; i++) {
    atr = (atr * (period - 1) + tr[i]) / period;
    out[i] = atr;
  }
  return out;
}

export interface BollingerBand {
  middle: number;
  upper: number;
  lower: number;
}

/**
 * Bollinger Bands using population standard deviation over `period` closes.
 */
export function computeBollingerBands(
  candles: Candle[],
  period = 20,
  stdDevMult = 2,
): Array<BollingerBand | null> {
  const n = candles.length;
  const out: Array<BollingerBand | null> = new Array(n).fill(null);
  if (period <= 1 || n < period) return out;

  let sum = 0;
  let sqSum = 0;
  for (let i = 0; i < n; i++) {
    const c = candles[i].close;
    sum += c;
    sqSum += c * c;
    if (i >= period) {
      const old = candles[i - period].close;
      sum -= old;
      sqSum -= old * old;
    }
    if (i >= period - 1) {
      const mean = sum / period;
      const variance = Math.max(0, sqSum / period - mean * mean);
      const sd = Math.sqrt(variance);
      out[i] = {
        middle: mean,
        upper: mean + stdDevMult * sd,
        lower: mean - stdDevMult * sd,
      };
    }
  }
  return out;
}

/**
 * Simple Moving Average of volume. Aligned by candle index.
 */
export function computeVolumeSMA(candles: Candle[], period = 20): Array<number | null> {
  const n = candles.length;
  const out: Array<number | null> = new Array(n).fill(null);
  if (period <= 0 || n < period) return out;

  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += candles[i].volume;
    if (i >= period) {
      sum -= candles[i - period].volume;
    }
    if (i >= period - 1) {
      out[i] = sum / period;
    }
  }
  return out;
}

export interface DonchianChannel {
  highestHigh: number;
  lowestLow: number;
}

/**
 * STRICTLY CAUSAL Donchian channel looking ONLY at prior bars `[i - period, i - 1]`
 * (excludes current bar `i` so breakout checks have zero look-ahead bias).
 */
export function computeDonchianChannels(
  candles: Candle[],
  period = 20,
): Array<DonchianChannel | null> {
  const n = candles.length;
  const out: Array<DonchianChannel | null> = new Array(n).fill(null);
  if (period <= 0 || n <= period) return out;

  for (let i = period; i < n; i++) {
    let highestHigh = -Infinity;
    let lowestLow = Infinity;
    for (let j = i - period; j < i; j++) {
      if (candles[j].high > highestHigh) highestHigh = candles[j].high;
      if (candles[j].low < lowestLow) lowestLow = candles[j].low;
    }
    out[i] = { highestHigh, lowestLow };
  }
  return out;
}

export interface MacdValue {
  macd: number;
  signal: number;
  histogram: number;
}

/**
 * Standard MACD (fast=12, slow=26, signal=9). Strictly causal & aligned by index.
 */
export function computeMACD(
  candles: Candle[],
  fast = 12,
  slow = 26,
  signalPeriod = 9,
): Array<MacdValue | null> {
  const n = candles.length;
  const out: Array<MacdValue | null> = new Array(n).fill(null);
  if (n < slow + signalPeriod) return out;

  const emaFast = computeEMA(candles, fast);
  const emaSlow = computeEMA(candles, slow);

  const macdLine: Array<number | null> = new Array(n).fill(null);
  const validIndices: number[] = [];
  for (let i = 0; i < n; i++) {
    const f = emaFast[i];
    const s = emaSlow[i];
    if (f !== null && s !== null) {
      macdLine[i] = f - s;
      validIndices.push(i);
    }
  }

  if (validIndices.length < signalPeriod) return out;

  let seedSum = 0;
  for (let k = 0; k < signalPeriod; k++) {
    seedSum += macdLine[validIndices[k]]!;
  }
  let sig = seedSum / signalPeriod;
  const kSig = 2 / (signalPeriod + 1);

  const firstIdx = validIndices[signalPeriod - 1];
  out[firstIdx] = {
    macd: macdLine[firstIdx]!,
    signal: sig,
    histogram: macdLine[firstIdx]! - sig,
  };

  for (let m = signalPeriod; m < validIndices.length; m++) {
    const idx = validIndices[m];
    const val = macdLine[idx]!;
    sig = val * kSig + sig * (1 - kSig);
    out[idx] = {
      macd: val,
      signal: sig,
      histogram: val - sig,
    };
  }

  return out;
}

export interface AdxValue {
  adx: number;
  plusDi: number;
  minusDi: number;
}

/**
 * Wilder's ADX / +DI / -DI (period=14). Strictly causal & aligned by candle index.
 */
export function computeADX(candles: Candle[], period = 14): Array<AdxValue | null> {
  const n = candles.length;
  const out: Array<AdxValue | null> = new Array(n).fill(null);
  if (n < period * 2 + 1) return out;

  const tr: number[] = new Array(n).fill(0);
  const plusDm: number[] = new Array(n).fill(0);
  const minusDm: number[] = new Array(n).fill(0);

  for (let i = 1; i < n; i++) {
    const h = candles[i].high;
    const l = candles[i].low;
    const ph = candles[i - 1].high;
    const pl = candles[i - 1].low;
    const pc = candles[i - 1].close;

    tr[i] = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
    const upMove = h - ph;
    const downMove = pl - l;

    if (upMove > downMove && upMove > 0) plusDm[i] = upMove;
    if (downMove > upMove && downMove > 0) minusDm[i] = downMove;
  }

  let smoothTr = 0;
  let smoothPlus = 0;
  let smoothMinus = 0;
  for (let i = 1; i <= period; i++) {
    smoothTr += tr[i];
    smoothPlus += plusDm[i];
    smoothMinus += minusDm[i];
  }

  const dxList: number[] = [];
  const dxIndices: number[] = [];

  for (let i = period; i < n; i++) {
    if (i > period) {
      smoothTr = smoothTr - smoothTr / period + tr[i];
      smoothPlus = smoothPlus - smoothPlus / period + plusDm[i];
      smoothMinus = smoothMinus - smoothMinus / period + minusDm[i];
    }

    const plusDi = smoothTr > 0 ? (smoothPlus / smoothTr) * 100 : 0;
    const minusDi = smoothTr > 0 ? (smoothMinus / smoothTr) * 100 : 0;
    const sumDi = plusDi + minusDi;
    const dx = sumDi > 0 ? (Math.abs(plusDi - minusDi) / sumDi) * 100 : 0;

    dxList.push(dx);
    dxIndices.push(i);

    if (dxList.length === period) {
      let adxSum = 0;
      for (const d of dxList) adxSum += d;
      out[i] = { adx: adxSum / period, plusDi, minusDi };
    } else if (dxList.length > period) {
      const prevAdx = out[i - 1]?.adx ?? dx;
      out[i] = {
        adx: (prevAdx * (period - 1) + dx) / period,
        plusDi,
        minusDi,
      };
    }
  }

  return out;
}

export interface KeltnerChannel {
  middle: number;
  upper: number;
  lower: number;
}

/**
 * Keltner Channels (EMA middle ± mult * ATR). Used for TTM Volatility Squeeze detection.
 */
export function computeKeltnerChannels(
  candles: Candle[],
  emaPeriod = 20,
  atrPeriod = 14,
  mult = 1.5,
): Array<KeltnerChannel | null> {
  const n = candles.length;
  const out: Array<KeltnerChannel | null> = new Array(n).fill(null);
  const ema = computeEMA(candles, emaPeriod);
  const atr = computeATR(candles, atrPeriod);

  for (let i = 0; i < n; i++) {
    const m = ema[i];
    const a = atr[i];
    if (m !== null && a !== null) {
      out[i] = {
        middle: m,
        upper: m + mult * a,
        lower: m - mult * a,
      };
    }
  }
  return out;
}

/**
 * Rolling Close Z-Score over `period` bars: (close - SMA) / stdDev.
 */
export function computeZScore(candles: Candle[], period = 20): Array<number | null> {
  const bb = computeBollingerBands(candles, period, 1);
  return candles.map((c, i) => {
    const b = bb[i];
    if (!b) return null;
    const sd = b.upper - b.middle;
    if (sd <= 0) return 0;
    return (c.close - b.middle) / sd;
  });
}
