import {
  AdxValue,
  BollingerBand,
  DonchianChannel,
  KeltnerChannel,
  MacdValue,
  PivotSnapshot,
  computeADX,
  computeATR,
  computeBollingerBands,
  computeCausalPivots,
  computeDonchianChannels,
  computeEMA,
  computeKeltnerChannels,
  computeMACD,
  computeRSI,
  computeVolumeSMA,
  computeZScore,
} from "@/lib/backtest/indicators";
import { Candle } from "@/lib/types";

export type PatternCategory =
  | "TENDENCIA"
  | "REVERSION"
  | "ESTRUCTURA"
  | "BREAKOUT"
  | "INSTITUCIONAL";
export type PatternSide = "LONG" | "SHORT";

export interface RadarIndicatorContext {
  ema20: Array<number | null>;
  ema50: Array<number | null>;
  ema200: Array<number | null>;
  rsi14: Array<number | null>;
  atr14: Array<number | null>;
  bb20: Array<BollingerBand | null>;
  keltner20: Array<KeltnerChannel | null>;
  volSma20: Array<number | null>;
  donchian20: Array<DonchianChannel | null>;
  pivots5: PivotSnapshot[];
  macd: Array<MacdValue | null>;
  adx14: Array<AdxValue | null>;
  zScore20: Array<number | null>;
}

export interface RadarPatternDefinition {
  id: string;
  name: string;
  category: PatternCategory;
  side: PatternSide;
  description: string;
  atrSlMult: number;
  atrTpMult: number;
  evaluate: (i: number, candles: Candle[], ctx: RadarIndicatorContext) => string | null;
}

export function precomputeRadarContext(candles: Candle[]): RadarIndicatorContext {
  return {
    ema20: computeEMA(candles, 20),
    ema50: computeEMA(candles, 50),
    ema200: computeEMA(candles, 200),
    rsi14: computeRSI(candles, 14),
    atr14: computeATR(candles, 14),
    bb20: computeBollingerBands(candles, 20, 2),
    keltner20: computeKeltnerChannels(candles, 20, 14, 1.5),
    volSma20: computeVolumeSMA(candles, 20),
    donchian20: computeDonchianChannels(candles, 20),
    pivots5: computeCausalPivots(candles, 5, 5, 8),
    macd: computeMACD(candles, 12, 26, 9),
    adx14: computeADX(candles, 14),
    zScore20: computeZScore(candles, 20),
  };
}

function fmtLevel(v: number): string {
  if (Math.abs(v) >= 1000) return v.toFixed(2);
  if (Math.abs(v) >= 1) return v.toFixed(3);
  return v.toFixed(5);
}

export const RADAR_PATTERNS: RadarPatternDefinition[] = [
  // --- 1..12 Base Quantitative Patterns ---
  {
    id: "ema_cross_20_50_long",
    name: "Cruce Alcista EMA 20/50",
    category: "TENDENCIA",
    side: "LONG",
    description:
      "EMA 20 cruza arriba de EMA 50 con el precio sobre EMA 200 (tendencia alcista confirmada).",
    atrSlMult: 1.8,
    atrTpMult: 3.0,
    evaluate(i, candles, ctx) {
      if (i < 1) return null;
      const e20 = ctx.ema20[i];
      const e20p = ctx.ema20[i - 1];
      const e50 = ctx.ema50[i];
      const e50p = ctx.ema50[i - 1];
      const e200 = ctx.ema200[i];
      if (e20 === null || e20p === null || e50 === null || e50p === null || e200 === null) {
        return null;
      }
      if (e20p <= e50p && e20 > e50 && candles[i].close > e200) {
        return "EMA20 cruzó arriba EMA50 sobre EMA200";
      }
      return null;
    },
  },
  {
    id: "ema_cross_20_50_short",
    name: "Cruce Bajista EMA 20/50",
    category: "TENDENCIA",
    side: "SHORT",
    description:
      "EMA 20 cruza abajo de EMA 50 con el precio bajo EMA 200 (tendencia bajista confirmada).",
    atrSlMult: 1.8,
    atrTpMult: 3.0,
    evaluate(i, candles, ctx) {
      if (i < 1) return null;
      const e20 = ctx.ema20[i];
      const e20p = ctx.ema20[i - 1];
      const e50 = ctx.ema50[i];
      const e50p = ctx.ema50[i - 1];
      const e200 = ctx.ema200[i];
      if (e20 === null || e20p === null || e50 === null || e50p === null || e200 === null) {
        return null;
      }
      if (e20p >= e50p && e20 < e50 && candles[i].close < e200) {
        return "EMA20 cruzó abajo EMA50 bajo EMA200";
      }
      return null;
    },
  },
  {
    id: "trend_rsi_pullback_long",
    name: "Pullback RSI en Tendencia Alcista",
    category: "TENDENCIA",
    side: "LONG",
    description:
      "En tendencia alcista (EMA 20 > EMA 200), compra un retroceso con RSI < 38 y vela verde.",
    atrSlMult: 1.6,
    atrTpMult: 2.6,
    evaluate(i, candles, ctx) {
      const e20 = ctx.ema20[i];
      const e200 = ctx.ema200[i];
      const rsi = ctx.rsi14[i];
      if (e20 === null || e200 === null || rsi === null) return null;
      const bar = candles[i];
      if (e20 > e200 && rsi < 38 && bar.close > bar.open) {
        return `EMA20>EMA200 + RSI=${rsi.toFixed(1)} (<38) + cierre alcista`;
      }
      return null;
    },
  },
  {
    id: "trend_rsi_pullback_short",
    name: "Rebote RSI en Tendencia Bajista",
    category: "TENDENCIA",
    side: "SHORT",
    description:
      "En tendencia bajista (EMA 20 < EMA 200), vende un rebote con RSI > 62 y vela roja.",
    atrSlMult: 1.6,
    atrTpMult: 2.6,
    evaluate(i, candles, ctx) {
      const e20 = ctx.ema20[i];
      const e200 = ctx.ema200[i];
      const rsi = ctx.rsi14[i];
      if (e20 === null || e200 === null || rsi === null) return null;
      const bar = candles[i];
      if (e20 < e200 && rsi > 62 && bar.close < bar.open) {
        return `EMA20<EMA200 + RSI=${rsi.toFixed(1)} (>62) + cierre bajista`;
      }
      return null;
    },
  },
  {
    id: "rsi_oversold_exit_long",
    name: "Salida de Sobrevendido RSI",
    category: "REVERSION",
    side: "LONG",
    description: "El RSI(14) sale de sobreventa cruzando arriba de 30.",
    atrSlMult: 1.5,
    atrTpMult: 2.4,
    evaluate(i, _candles, ctx) {
      if (i < 1) return null;
      const rsi = ctx.rsi14[i];
      const prev = ctx.rsi14[i - 1];
      if (rsi === null || prev === null) return null;
      if (prev <= 30 && rsi > 30) {
        return `RSI(14) salió de sobreventa (${prev.toFixed(1)} → ${rsi.toFixed(1)})`;
      }
      return null;
    },
  },
  {
    id: "rsi_overbought_exit_short",
    name: "Salida de Sobrecompra RSI",
    category: "REVERSION",
    side: "SHORT",
    description: "El RSI(14) sale de sobrecompra cruzando abajo de 70.",
    atrSlMult: 1.5,
    atrTpMult: 2.4,
    evaluate(i, _candles, ctx) {
      if (i < 1) return null;
      const rsi = ctx.rsi14[i];
      const prev = ctx.rsi14[i - 1];
      if (rsi === null || prev === null) return null;
      if (prev >= 70 && rsi < 70) {
        return `RSI(14) salió de sobrecompra (${prev.toFixed(1)} → ${rsi.toFixed(1)})`;
      }
      return null;
    },
  },
  {
    id: "bb_lower_reversion_long",
    name: "Reversión Banda Bollinger Inf.",
    category: "REVERSION",
    side: "LONG",
    description: "Perfora Bollinger inferior (20,2) y recupera adentro con vela alcista.",
    atrSlMult: 1.5,
    atrTpMult: 2.3,
    evaluate(i, candles, ctx) {
      const bb = ctx.bb20[i];
      if (!bb) return null;
      const bar = candles[i];
      if (bar.low <= bb.lower && bar.close > bb.lower && bar.close > bar.open) {
        return `Barrido bajo BB inf. (${fmtLevel(bb.lower)}) con recuperación alcista`;
      }
      return null;
    },
  },
  {
    id: "bb_upper_reversion_short",
    name: "Reversión Banda Bollinger Sup.",
    category: "REVERSION",
    side: "SHORT",
    description: "Perfora Bollinger superior (20,2) y cierra adentro con vela bajista.",
    atrSlMult: 1.5,
    atrTpMult: 2.3,
    evaluate(i, candles, ctx) {
      const bb = ctx.bb20[i];
      if (!bb) return null;
      const bar = candles[i];
      if (bar.high >= bb.upper && bar.close < bb.upper && bar.close < bar.open) {
        return `Barrido sobre BB sup. (${fmtLevel(bb.upper)}) con rechazo bajista`;
      }
      return null;
    },
  },
  {
    id: "sr_support_bounce_long",
    name: "Rebote en Soporte Pivote",
    category: "ESTRUCTURA",
    side: "LONG",
    description: "Rebote causal en soporte pivote (5,5) con rechazo alcista y RSI < 50.",
    atrSlMult: 1.5,
    atrTpMult: 2.6,
    evaluate(i, candles, ctx) {
      const snap = ctx.pivots5[i];
      const rsi = ctx.rsi14[i];
      if (!snap || rsi === null || rsi >= 50) return null;
      const bar = candles[i];
      const range = bar.high - bar.low;
      const bullReject = bar.close > bar.open || (range > 0 && bar.close >= bar.low + range * 0.5);
      if (!bullReject) return null;

      for (const s of snap.supports) {
        if (bar.low <= s * 1.008 && bar.low >= s * 0.984 && bar.close > s) {
          return `Rebote en soporte ${fmtLevel(s)} (RSI ${rsi.toFixed(1)})`;
        }
      }
      return null;
    },
  },
  {
    id: "sr_resistance_reject_short",
    name: "Rechazo en Resistencia Pivote",
    category: "ESTRUCTURA",
    side: "SHORT",
    description: "Rechazo causal en resistencia pivote (5,5) con vela bajista y RSI > 50.",
    atrSlMult: 1.5,
    atrTpMult: 2.6,
    evaluate(i, candles, ctx) {
      const snap = ctx.pivots5[i];
      const rsi = ctx.rsi14[i];
      if (!snap || rsi === null || rsi <= 50) return null;
      const bar = candles[i];
      const range = bar.high - bar.low;
      const bearReject = bar.close < bar.open || (range > 0 && bar.close <= bar.high - range * 0.5);
      if (!bearReject) return null;

      for (const r of snap.resistances) {
        if (bar.high >= r * 0.992 && bar.high <= r * 1.016 && bar.close < r) {
          return `Rechazo en resistencia ${fmtLevel(r)} (RSI ${rsi.toFixed(1)})`;
        }
      }
      return null;
    },
  },
  {
    id: "donchian_breakout_long",
    name: "Ruptura 20 Velas + Volumen",
    category: "BREAKOUT",
    side: "LONG",
    description: "Rompe máximo de 20 velas previas con volumen > 1.25x promedio.",
    atrSlMult: 1.8,
    atrTpMult: 3.2,
    evaluate(i, candles, ctx) {
      const dc = ctx.donchian20[i];
      const volAvg = ctx.volSma20[i];
      if (!dc || volAvg === null) return null;
      const bar = candles[i];
      const strongVol = volAvg > 0 ? bar.volume > volAvg * 1.25 : true;
      if (bar.close > dc.highestHigh && strongVol) {
        const volRatio = volAvg > 0 ? (bar.volume / volAvg).toFixed(2) : "—";
        return `Ruptura > max20 (${fmtLevel(dc.highestHigh)}) · Vol ${volRatio}x`;
      }
      return null;
    },
  },
  {
    id: "bullish_engulfing_trend_long",
    name: "Envolvente Alcista en Tendencia",
    category: "ESTRUCTURA",
    side: "LONG",
    description: "Vela alcista envolvente sobre EMA 50 con volumen superior al promedio.",
    atrSlMult: 1.5,
    atrTpMult: 2.5,
    evaluate(i, candles, ctx) {
      if (i < 1) return null;
      const e50 = ctx.ema50[i];
      const volAvg = ctx.volSma20[i];
      if (e50 === null || volAvg === null) return null;
      const prev = candles[i - 1];
      const curr = candles[i];
      const prevBear = prev.close < prev.open;
      const currBull = curr.close > curr.open;
      const engulfs = curr.open <= prev.close && curr.close >= prev.open;
      const volOk = volAvg > 0 ? curr.volume > volAvg * 1.05 : true;
      if (prevBear && currBull && engulfs && curr.close > e50 && volOk) {
        return `Envolvente alcista sobre EMA50 (${fmtLevel(e50)})`;
      }
      return null;
    },
  },

  // --- 13..22 Professional Institutional Patterns ---
  {
    id: "ttm_squeeze_breakout_long",
    name: "TTM Squeeze Explosión Alcista",
    category: "INSTITUCIONAL",
    side: "LONG",
    description:
      "Compresión Bollinger dentro de Keltner previa seguida de expansión alcista con volumen.",
    atrSlMult: 1.6,
    atrTpMult: 3.0,
    evaluate(i, candles, ctx) {
      if (i < 1) return null;
      const bbPrev = ctx.bb20[i - 1];
      const kcPrev = ctx.keltner20[i - 1];
      const bbCurr = ctx.bb20[i];
      const kcCurr = ctx.keltner20[i];
      const e20 = ctx.ema20[i];
      const volAvg = ctx.volSma20[i];
      if (!bbPrev || !kcPrev || !bbCurr || !kcCurr || e20 === null || volAvg === null) {
        return null;
      }
      const wasSqueezed = bbPrev.upper <= kcPrev.upper && bbPrev.lower >= kcPrev.lower;
      const released = bbCurr.upper > kcCurr.upper || bbCurr.lower < kcCurr.lower;
      const volOk = volAvg > 0 ? candles[i].volume > volAvg * 1.15 : true;
      if (wasSqueezed && released && candles[i].close > e20 && candles[i].close > candles[i].open && volOk) {
        return "Liberación alcista TTM Squeeze (BB sale de Keltner + Vol)";
      }
      return null;
    },
  },
  {
    id: "ttm_squeeze_breakout_short",
    name: "TTM Squeeze Explosión Bajista",
    category: "INSTITUCIONAL",
    side: "SHORT",
    description:
      "Compresión Bollinger dentro de Keltner previa seguida de ruptura bajista con volumen.",
    atrSlMult: 1.6,
    atrTpMult: 3.0,
    evaluate(i, candles, ctx) {
      if (i < 1) return null;
      const bbPrev = ctx.bb20[i - 1];
      const kcPrev = ctx.keltner20[i - 1];
      const bbCurr = ctx.bb20[i];
      const kcCurr = ctx.keltner20[i];
      const e20 = ctx.ema20[i];
      const volAvg = ctx.volSma20[i];
      if (!bbPrev || !kcPrev || !bbCurr || !kcCurr || e20 === null || volAvg === null) {
        return null;
      }
      const wasSqueezed = bbPrev.upper <= kcPrev.upper && bbPrev.lower >= kcPrev.lower;
      const released = bbCurr.upper > kcCurr.upper || bbCurr.lower < kcCurr.lower;
      const volOk = volAvg > 0 ? candles[i].volume > volAvg * 1.15 : true;
      if (wasSqueezed && released && candles[i].close < e20 && candles[i].close < candles[i].open && volOk) {
        return "Liberación bajista TTM Squeeze (BB sale de Keltner + Vol)";
      }
      return null;
    },
  },
  {
    id: "smc_liquidity_sweep_long",
    name: "SMC Barrido de Liquidez Alcista",
    category: "INSTITUCIONAL",
    side: "LONG",
    description:
      "Perfora el mínimo de 20 velas (caza de stops) y cierra arriba dejando mecha de absorción.",
    atrSlMult: 1.4,
    atrTpMult: 2.8,
    evaluate(i, candles, ctx) {
      const dc = ctx.donchian20[i];
      if (!dc) return null;
      const bar = candles[i];
      const range = bar.high - bar.low;
      if (range <= 0) return null;
      const lowerWick = Math.min(bar.open, bar.close) - bar.low;
      if (bar.low < dc.lowestLow && bar.close > dc.lowestLow && lowerWick / range >= 0.4) {
        return `Stop-hunt bajo ${fmtLevel(dc.lowestLow)} + mecha rechazo ${Math.round((lowerWick / range) * 100)}%`;
      }
      return null;
    },
  },
  {
    id: "smc_liquidity_sweep_short",
    name: "SMC Barrido de Liquidez Bajista",
    category: "INSTITUCIONAL",
    side: "SHORT",
    description:
      "Perfora el máximo de 20 velas (caza de stops) y cierra debajo dejando mecha vendedora.",
    atrSlMult: 1.4,
    atrTpMult: 2.8,
    evaluate(i, candles, ctx) {
      const dc = ctx.donchian20[i];
      if (!dc) return null;
      const bar = candles[i];
      const range = bar.high - bar.low;
      if (range <= 0) return null;
      const upperWick = bar.high - Math.max(bar.open, bar.close);
      if (bar.high > dc.highestHigh && bar.close < dc.highestHigh && upperWick / range >= 0.4) {
        return `Stop-hunt sobre ${fmtLevel(dc.highestHigh)} + mecha rechazo ${Math.round((upperWick / range) * 100)}%`;
      }
      return null;
    },
  },
  {
    id: "macd_adx_momentum_long",
    name: "MACD + ADX Impulso Alcista",
    category: "INSTITUCIONAL",
    side: "LONG",
    description:
      "Cruce alcista de MACD confirmado por fuerza de tendencia ADX > 20, +DI > -DI y precio > EMA 200.",
    atrSlMult: 1.7,
    atrTpMult: 2.9,
    evaluate(i, candles, ctx) {
      if (i < 1) return null;
      const m = ctx.macd[i];
      const mp = ctx.macd[i - 1];
      const adx = ctx.adx14[i];
      const e200 = ctx.ema200[i];
      if (!m || !mp || !adx || e200 === null) return null;
      if (
        mp.macd <= mp.signal &&
        m.macd > m.signal &&
        adx.adx > 20 &&
        adx.plusDi > adx.minusDi &&
        candles[i].close > e200
      ) {
        return `MACD cruce↑ + ADX=${adx.adx.toFixed(1)} (+DI domina) sobre EMA200`;
      }
      return null;
    },
  },
  {
    id: "macd_adx_momentum_short",
    name: "MACD + ADX Impulso Bajista",
    category: "INSTITUCIONAL",
    side: "SHORT",
    description:
      "Cruce bajista de MACD confirmado por fuerza de tendencia ADX > 20, -DI > +DI y precio < EMA 200.",
    atrSlMult: 1.7,
    atrTpMult: 2.9,
    evaluate(i, candles, ctx) {
      if (i < 1) return null;
      const m = ctx.macd[i];
      const mp = ctx.macd[i - 1];
      const adx = ctx.adx14[i];
      const e200 = ctx.ema200[i];
      if (!m || !mp || !adx || e200 === null) return null;
      if (
        mp.macd >= mp.signal &&
        m.macd < m.signal &&
        adx.adx > 20 &&
        adx.minusDi > adx.plusDi &&
        candles[i].close < e200
      ) {
        return `MACD cruce↓ + ADX=${adx.adx.toFixed(1)} (-DI domina) bajo EMA200`;
      }
      return null;
    },
  },
  {
    id: "zscore_mean_reversion_long",
    name: "Reversión Cuántica Z-Score < -2σ",
    category: "INSTITUCIONAL",
    side: "LONG",
    description:
      "Desviación estadística extrema (Z-Score ≤ -2.0 desviaciones estándar) con giro alcista.",
    atrSlMult: 1.5,
    atrTpMult: 2.3,
    evaluate(i, candles, ctx) {
      if (i < 1) return null;
      const z = ctx.zScore20[i];
      const zp = ctx.zScore20[i - 1];
      if (z === null || zp === null) return null;
      if ((z <= -2.0 || zp <= -2.0) && z > zp && candles[i].close > candles[i].open) {
        return `Z-Score=${z.toFixed(2)}σ girando al alza desde zona extrema`;
      }
      return null;
    },
  },
  {
    id: "zscore_mean_reversion_short",
    name: "Reversión Cuántica Z-Score > +2σ",
    category: "INSTITUCIONAL",
    side: "SHORT",
    description:
      "Sobreextensión estadística extrema (Z-Score ≥ +2.0 desviaciones estándar) con giro bajista.",
    atrSlMult: 1.5,
    atrTpMult: 2.3,
    evaluate(i, candles, ctx) {
      if (i < 1) return null;
      const z = ctx.zScore20[i];
      const zp = ctx.zScore20[i - 1];
      if (z === null || zp === null) return null;
      if ((z >= 2.0 || zp >= 2.0) && z < zp && candles[i].close < candles[i].open) {
        return `Z-Score=+${z.toFixed(2)}σ girando a la baja desde zona extrema`;
      }
      return null;
    },
  },
  {
    id: "adx_ema20_kiss_long",
    name: "Beso EMA 20 con ADX > 25",
    category: "TENDENCIA",
    side: "LONG",
    description:
      "Setup clásico de swing traders: en tendencia fuerte (ADX > 25, EMA 20 > EMA 50), rebote exacto en EMA 20.",
    atrSlMult: 1.5,
    atrTpMult: 2.7,
    evaluate(i, candles, ctx) {
      const adx = ctx.adx14[i];
      const e20 = ctx.ema20[i];
      const e50 = ctx.ema50[i];
      if (!adx || e20 === null || e50 === null) return null;
      const bar = candles[i];
      if (
        adx.adx > 25 &&
        adx.plusDi > adx.minusDi &&
        e20 > e50 &&
        bar.low <= e20 * 1.004 &&
        bar.close > e20 &&
        bar.close > bar.open
      ) {
        return `Rebote en EMA20 (${fmtLevel(e20)}) con ADX=${adx.adx.toFixed(1)}`;
      }
      return null;
    },
  },
  {
    id: "inside_bar_breakout_long",
    name: "Inside Bar Ruptura Alcista",
    category: "BREAKOUT",
    side: "LONG",
    description:
      "Compresión de una vela dentro de la anterior seguida de ruptura alcista sobre EMA 50 con volumen.",
    atrSlMult: 1.6,
    atrTpMult: 2.8,
    evaluate(i, candles, ctx) {
      if (i < 2) return null;
      const e50 = ctx.ema50[i];
      const volAvg = ctx.volSma20[i];
      if (e50 === null || volAvg === null) return null;
      const mother = candles[i - 2];
      const inside = candles[i - 1];
      const breakout = candles[i];
      const isInsideBar = inside.high <= mother.high && inside.low >= mother.low;
      const volOk = volAvg > 0 ? breakout.volume > volAvg * 1.1 : true;
      if (
        isInsideBar &&
        breakout.close > mother.high &&
        breakout.close > e50 &&
        volOk
      ) {
        return `Ruptura Inside Bar sobre ${fmtLevel(mother.high)} (tendencia > EMA50)`;
      }
      return null;
    },
  },
];

export function findRadarPattern(patternId: string): RadarPatternDefinition | undefined {
  return RADAR_PATTERNS.find((p) => p.id === patternId);
}
