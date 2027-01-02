import {
  PivotSnapshot,
  computeCausalPivots,
} from "@/lib/backtest/indicators";
import {
  AssetClass,
  INVESTOR_STRATEGIES,
  InvestorStrategyId,
  classifyAssetType,
} from "@/lib/paper/presets";
import {
  evaluatePatternOnAsset,
} from "@/lib/radar/evaluator";
import {
  RADAR_PATTERNS,
  RadarIndicatorContext,
  precomputeRadarContext,
} from "@/lib/radar/patterns";
import type { YahooLiveFundamentals } from "@/lib/market/yahoo";
import { Candle, MarketType } from "@/lib/types";
import {
  PayoutFrequency,
  QualityTier,
  getAssetProfile,
} from "./fundamentals";

export interface ProExecutionThesis {
  tags: string[];
  summary: string;
  maCrossState: string;
  macdState: string;
  rsi14: number | null;
  adx14: number | null;
  zScore20: number | null;
  relVolume: number | null;
  distEma50Pct: number | null;
  distEma200Pct: number | null;
  supportPrice: number | null;
  distSupportPct: number | null;
  resistancePrice: number | null;
  distResistancePct: number | null;
  drawdown52wPct: number;
  // Strictly real Yahoo Finance live fundamentals (null when unavailable — never fabricated)
  forwardPe: number | null;
  trailingPe: number | null;
  evEbitda: number | null;
  operatingMarginPct: number | null;
  earningsGrowthPct: number | null;
  roePct: number | null;
  beta: number | null;
  dividendYieldPct: number | null;
  fundamentalsSource: "Yahoo Finance" | null;
}

export type OpportunityStatus =
  | "BUY_NOW"
  | "NEAR_ZONE"
  | "WAITING_PULLBACK"
  | "AVOID_DOWNTREND"
  | "TAKE_PROFIT";

export interface ProStrategyVerdict {
  strategyId: InvestorStrategyId;
  label: string;
  guru: string;
  score: number; // 0..100
  passed: boolean;
  summary: string;
  targetPrice: number;
}

export interface HistoricalPatternHighlight {
  patternId: string;
  patternName: string;
  category: string;
  winRatePct: number;
  wilsonWinRatePct: number;
  profitFactor: number;
  totalTrades: number;
  netReturnPct: number;
  consistentBothYears: boolean;
  signalScore: number;
  isActiveNow: boolean;
}

export interface OpportunityPillars {
  qualityScore: number; // 0..100 — business moat + causal vol efficiency
  momentumScore: number; // 0..100 — 6M (126d) + 12M (252d) + EMA 200 trend & slope
  entryPriceScore: number; // 0..100 — real discount from 52w high + support + calm RSI
  consistencyScore: number; // 0..100 — % of last 120 bars constructive/resilient
}

export interface AssetOpportunityAnalysis {
  symbol: string;
  companyName: string;
  sector: string;
  qualityTier: QualityTier;
  investorRole: string;
  growthDrivers: string[];
  keyRisk: string;
  capabilitySummary: string;
  idealDipMinPct: number;
  idealDipMaxPct: number;
  dividendYieldPct: number;
  payoutFrequency: PayoutFrequency;
  pillars: OpportunityPillars;
  compounderScore: number;
  market: MarketType;
  assetClass: AssetClass;
  currentPrice: number;
  liveVenue: string;

  // Core indicators (causal)
  ema20: number | null;
  ema50: number | null;
  ema200: number | null;
  rsi14: number | null;
  adx14: number | null;
  atr14: number | null;
  atrPct: number;
  zScore20: number | null;
  bbLower: number | null;
  bbUpper: number | null;
  high52w: number;
  low52w: number;
  drawdownFrom52wHighPct: number;
  ret60dPct: number;
  ret252dPct: number;
  annualizedVolPct: number;

  // Multi-year causal S/R levels
  supports: number[];
  resistances: number[];

  // Actionable plan
  status: OpportunityStatus;
  opportunityScore: number;
  targetBuyPrice: number;
  targetBuyLow: number;
  targetBuyHigh: number;
  /** Negative means price is above target and we wait for a pullback; >=0 means at/below target */
  distanceToTargetPct: number;
  stopLossPrice: number;
  targetSellPrice: number;
  riskRewardRatio: number;
  headline: string;
  priceExplanation: string;
  sellPlan: string;
  holdGuidance: string;
  isHighConvictionDip: boolean;

  // Professional investor strategies
  primaryStrategy: InvestorStrategyId;
  strategyVerdicts: ProStrategyVerdict[];

  // Historical pattern study (2-3 years)
  activePattern: HistoricalPatternHighlight | null;
  topHistoricalPatterns: HistoricalPatternHighlight[];
  patternInsight: string;

  /** Institutional technical + valuation thesis for Modo Pro */
  proThesis: ProExecutionThesis;

  barsAnalyzed: number;
  lastCandleDate: string;
}

export interface ExtendedOpportunityContext extends RadarIndicatorContext {
  pivots10: PivotSnapshot[];
}

export function precomputeOpportunityContext(candles: Candle[]): ExtendedOpportunityContext {
  const base = precomputeRadarContext(candles);
  return {
    ...base,
    pivots10: computeCausalPivots(candles, 10, 10, 8),
  };
}

export interface BarOpportunityEvaluation {
  status: OpportunityStatus;
  score: number;
  shouldBuy: boolean;
  shouldSell: boolean;
  sellReason: string | null;
  /** True when a quality asset hits a meaningful dip into support / ideal drawdown zone */
  isHighConvictionDip: boolean;
  /** True when the asset is healthy & NOT overbought, suitable for gradual starter Buy & Hold allocation */
  isStarterBuyable: boolean;
  /** True only in extreme euphoria (RSI>=78 & Z>=2.2) — triggers partial trim (25%), never full exit of winner */
  isExtremeEuphoria: boolean;
  /** True only on severe long-term collapse (well below EMA200 & heavy 60d loss) */
  isStructuralBreakdown: boolean;
  targetBuyPrice: number;
  targetBuyLow: number;
  targetBuyHigh: number;
  distanceToTargetPct: number;
  stopLossPrice: number;
  targetSellPrice: number;
  riskRewardRatio: number;
  supports: number[];
  resistances: number[];
  high52w: number;
  low52w: number;
  drawdownFrom52wHighPct: number;
  ret60dPct: number;
  ret126dPct: number;
  ret252dPct: number;
  annualizedVolPct: number;
  /** Strictly causal 4-pillar institutional study */
  pillars: OpportunityPillars;
  compounderScore: number;
  /** True only on genuine market/stock corrections suitable for deploying tactical cash reserve */
  isRealMarketDip: boolean;
  /** True when compounder quality & entry calm allow gradual Core allocation */
  isCoreEligible: boolean;
  /** True when price is strictly above EMA 200 (safe long-term trend) */
  aboveEma200: boolean;
  atrPct: number;
  strategyVerdicts: ProStrategyVerdict[];
  primaryLabel: string;
  anchorLabel: string;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function roundPrice(v: number): number {
  if (!Number.isFinite(v)) return 0;
  if (Math.abs(v) >= 1000) return Math.round(v * 100) / 100;
  if (Math.abs(v) >= 1) return Math.round(v * 100) / 100;
  return Math.round(v * 100000) / 100000;
}

function fmtPx(v: number): string {
  if (!Number.isFinite(v)) return "—";
  if (Math.abs(v) >= 1000) return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (Math.abs(v) >= 1) return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return `$${v.toFixed(4)}`;
}

function computeRolling52w(candles: Candle[], idx: number): { high52w: number; low52w: number } {
  const start = Math.max(0, idx - 252);
  let high52w = -Infinity;
  let low52w = Infinity;
  for (let j = start; j <= idx; j++) {
    if (candles[j].high > high52w) high52w = candles[j].high;
    if (candles[j].low < low52w) low52w = candles[j].low;
  }
  if (!Number.isFinite(high52w)) high52w = candles[idx].high;
  if (!Number.isFinite(low52w)) low52w = candles[idx].low;
  return { high52w, low52w };
}

function computeAnnualizedVolPct(candles: Candle[], idx: number, window = 60): number {
  const start = Math.max(1, idx - window + 1);
  if (idx - start < 5) return 20;
  const rets: number[] = [];
  for (let j = start; j <= idx; j++) {
    const prev = candles[j - 1].close;
    if (prev > 0) rets.push(Math.log(candles[j].close / prev));
  }
  if (rets.length < 5) return 20;
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const variance =
    rets.reduce((a, b) => a + (b - mean) * (b - mean), 0) / (rets.length - 1);
  return Math.round(Math.sqrt(variance * 252) * 1000) / 10;
}

function pickUniqueLevels(
  raw: number[],
  currentPrice: number,
  direction: "BELOW" | "ABOVE",
  maxCount = 3,
): number[] {
  const filtered = raw.filter((v) =>
    Number.isFinite(v) &&
    v > 0 &&
    (direction === "BELOW" ? v <= currentPrice * 0.998 : v >= currentPrice * 1.002),
  );
  filtered.sort((a, b) => (direction === "BELOW" ? b - a : a - b));

  const deduped: number[] = [];
  for (const lvl of filtered) {
    if (deduped.some((existing) => Math.abs(existing - lvl) / lvl < 0.012)) continue;
    deduped.push(roundPrice(lvl));
    if (deduped.length >= maxCount) break;
  }
  return deduped;
}

interface AnchorCandidate {
  price: number;
  label: string;
}

function pickBestTargetBelow(
  candidates: AnchorCandidate[],
  currentPrice: number,
  fallbackPrice: number,
  fallbackLabel: string,
  maxDiscountPct: number,
): AnchorCandidate {
  const valid = candidates.filter(
    (c) =>
      Number.isFinite(c.price) &&
      c.price > 0 &&
      c.price <= currentPrice * 1.008 &&
      c.price >= currentPrice * (1 - maxDiscountPct / 100),
  );
  if (valid.length === 0) {
    return { price: roundPrice(fallbackPrice), label: fallbackLabel };
  }
  // Prefer the highest credible structural level near/below current price (realistic limit entry)
  valid.sort((a, b) => b.price - a.price);
  return { price: roundPrice(valid[0].price), label: valid[0].label };
}

function evaluateBuffett(params: {
  price: number;
  ema50: number | null;
  ema200: number | null;
  rsi: number;
  dd52wPct: number;
  ret252dPct: number;
  supports: number[];
  atr: number;
  assetClass: AssetClass;
}): ProStrategyVerdict {
  const { price, ema50, ema200, rsi, dd52wPct, ret252dPct, supports, atr, assetClass } = params;
  let score = 45;

  const isQualityDiscount = dd52wPct >= 7 && dd52wPct <= 28;
  const nearEma200 = ema200 !== null && price >= ema200 * 0.92 && price <= ema200 * 1.06;
  const strongLongTerm = ema200 !== null && price >= ema200 * 0.96;

  if (assetClass === "STOCK" || assetClass === "ETF") score += 10;
  if (assetClass === "BOND") score += 5;
  if (assetClass === "CRYPTO") score -= 12;

  if (isQualityDiscount) score += 20;
  else if (dd52wPct < 3) score -= 12;
  else if (dd52wPct > 35) score -= 10;

  if (nearEma200) score += 16;
  else if (strongLongTerm && ema50 && price <= ema50 * 1.02) score += 10;

  if (rsi <= 48) score += 12;
  else if (rsi >= 68) score -= 22;

  if (ret252dPct > 0 && ret252dPct < 60) score += 8;

  const anchor = pickBestTargetBelow(
    [
      ...(supports[0] ? [{ price: supports[0], label: "Soporte multianual" }] : []),
      ...(ema200 ? [{ price: ema200, label: "EMA 200" }] : []),
      ...(ema50 ? [{ price: ema50, label: "EMA 50" }] : []),
    ],
    price,
    price - atr * 1.8,
    "Descuento ATR",
    22,
  );

  score = Math.round(clamp(score, 10, 96));
  const passed = score >= 62;

  let summary = "";
  if (dd52wPct < 4 || rsi >= 68) {
    summary = `Sin margen de seguridad (a ${dd52wPct.toFixed(1)}% del máx. 52s, RSI ${rsi.toFixed(0)}). Esperar descuento en ${anchor.label}.`;
  } else if (passed) {
    summary = `Descuento razonable (${dd52wPct.toFixed(1)}% bajo máx. 52s) con precio cerca de ${anchor.label}.`;
  } else if (dd52wPct > 32) {
    summary = `Caída profunda (${dd52wPct.toFixed(1)}%). Esperar estabilización antes de acumular.`;
  } else {
    summary = `Aún no ofrece descuento claro; paciencia hasta ${fmtPx(anchor.price)}.`;
  }

  return {
    strategyId: "BUFFETT_VALUE",
    label: INVESTOR_STRATEGIES.BUFFETT_VALUE.shortLabel,
    guru: INVESTOR_STRATEGIES.BUFFETT_VALUE.guru,
    score,
    passed,
    summary,
    targetPrice: anchor.price,
  };
}

function evaluateMinervini(params: {
  price: number;
  ema20: number | null;
  ema50: number | null;
  ema200: number | null;
  rsi: number;
  adx: number;
  dd52wPct: number;
  supports: number[];
  atr: number;
}): ProStrategyVerdict {
  const { price, ema20, ema50, ema200, rsi, adx, dd52wPct, supports, atr } = params;
  let score = 38;

  const stage2 =
    ema50 !== null && ema200 !== null && price > ema200 && ema50 > ema200 * 0.99;
  const distFromEma20Atr = ema20 && atr > 0 ? (price - ema20) / atr : 0;
  const orderlyPullback = ema20 !== null && ema50 !== null && price >= ema50 * 0.985 && price <= ema20 * 1.03;

  if (stage2) score += 26;
  else if (ema200 !== null && price < ema200) score -= 22;

  if (dd52wPct <= 18) score += 10;
  if (orderlyPullback) score += 18;
  if (distFromEma20Atr > 1.8) score -= 22;
  if (rsi >= 42 && rsi <= 62) score += 12;
  else if (rsi >= 72) score -= 20;
  else if (rsi < 35) score -= 10;
  if (adx >= 18 && adx <= 45) score += 6;

  const anchor = pickBestTargetBelow(
    [
      ...(ema20 ? [{ price: ema20, label: "EMA 20" }] : []),
      ...(ema50 ? [{ price: ema50, label: "EMA 50" }] : []),
      ...(supports[0] ? [{ price: supports[0], label: "Soporte pivote" }] : []),
    ],
    price,
    price - atr * 1.2,
    "Pullback ATR",
    16,
  );

  score = Math.round(clamp(score, 10, 96));
  const passed = score >= 62;

  let summary = "";
  if (!stage2) {
    summary = "No cumple Etapa 2 (precio y EMA 50 deben estar sobre EMA 200).";
  } else if (distFromEma20Atr > 1.8 || rsi >= 72) {
    summary = `Tendencia alcista fuerte, pero extendido (${distFromEma20Atr.toFixed(1)}×ATR sobre EMA 20). Esperar pullback.`;
  } else if (passed) {
    summary = `Etapa 2 confirmada con retroceso ordenado cerca de ${anchor.label} (RSI ${rsi.toFixed(0)}).`;
  } else {
    summary = `Tendencia sana; esperar consolidación en ${fmtPx(anchor.price)}.`;
  }

  return {
    strategyId: "MINERVINI_TREND",
    label: INVESTOR_STRATEGIES.MINERVINI_TREND.shortLabel,
    guru: INVESTOR_STRATEGIES.MINERVINI_TREND.guru,
    score,
    passed,
    summary,
    targetPrice: anchor.price,
  };
}

function evaluateDalio(params: {
  price: number;
  ema50: number | null;
  ema200: number | null;
  rsi: number;
  zScore: number;
  annualizedVolPct: number;
  assetClass: AssetClass;
  supports: number[];
  bbLower: number | null;
  atr: number;
}): ProStrategyVerdict {
  const { price, ema50, ema200, rsi, zScore, annualizedVolPct, assetClass, supports, bbLower, atr } = params;
  let score = 50;

  if (assetClass === "BOND" || assetClass === "COMMODITY" || assetClass === "ETF") score += 12;
  if (annualizedVolPct <= 20) score += 14;
  else if (annualizedVolPct <= 35) score += 4;
  else score -= 12;

  if (zScore <= -0.8 && zScore >= -2.5) score += 16;
  else if (zScore >= 1.6) score -= 22;

  if (rsi >= 32 && rsi <= 54) score += 12;
  else if (rsi >= 68) score -= 18;

  if (ema200 !== null && price >= ema200 * 0.96) score += 8;

  const anchor = pickBestTargetBelow(
    [
      ...(supports[0] ? [{ price: supports[0], label: "Soporte estructural" }] : []),
      ...(bbLower ? [{ price: bbLower, label: "Banda Bollinger inf." }] : []),
      ...(ema50 ? [{ price: ema50, label: "EMA 50" }] : []),
    ],
    price,
    price - atr * 1.4,
    "Media de riesgo",
    15,
  );

  score = Math.round(clamp(score, 10, 96));
  const passed = score >= 62;

  let summary = "";
  if (zScore >= 1.6 || rsi >= 68) {
    summary = `Sobreextendido para paridad de riesgo (Z-Score +${zScore.toFixed(1)}σ). Conservar liquidez.`;
  } else if (passed) {
    summary = `Volatilidad controlada (${annualizedVolPct.toFixed(0)}%) y entrada equilibrada (RSI ${rsi.toFixed(0)}).`;
  } else {
    summary = `Preferible equilibrar esperando retroceso hacia ${fmtPx(anchor.price)}.`;
  }

  return {
    strategyId: "DALIO_ALL_WEATHER",
    label: INVESTOR_STRATEGIES.DALIO_ALL_WEATHER.shortLabel,
    guru: INVESTOR_STRATEGIES.DALIO_ALL_WEATHER.guru,
    score,
    passed,
    summary,
    targetPrice: anchor.price,
  };
}

function evaluateAntonacci(params: {
  price: number;
  ema50: number | null;
  ema200: number | null;
  rsi: number;
  ret60dPct: number;
  ret252dPct: number;
  supports: number[];
  atr: number;
}): ProStrategyVerdict {
  const { price, ema50, ema200, rsi, ret60dPct, ret252dPct, supports, atr } = params;
  let score = 42;

  const dualMomPos = ret252dPct > 0 && ret60dPct > 0;
  if (dualMomPos) score += 26;
  else if (ret252dPct > 0 || ret60dPct > 0) score += 6;
  else score -= 24;

  if (ema200 !== null && price > ema200) score += 12;
  else if (ema200 !== null && price < ema200) score -= 12;

  if (rsi >= 40 && rsi <= 62) score += 12;
  else if (rsi >= 72) score -= 22;

  const anchor = pickBestTargetBelow(
    [
      ...(ema50 ? [{ price: ema50, label: "EMA 50" }] : []),
      ...(supports[0] ? [{ price: supports[0], label: "Soporte táctico" }] : []),
    ],
    price,
    price - atr * 1.4,
    "Soporte momentum",
    16,
  );

  score = Math.round(clamp(score, 10, 96));
  const passed = score >= 62;

  let summary = "";
  if (ret252dPct < 0 && ret60dPct < 0) {
    summary = `Momentum dual negativo (60d ${ret60dPct.toFixed(1)}%, 1A ${ret252dPct.toFixed(1)}%). Rotar a bonos/efectivo.`;
  } else if (rsi >= 72) {
    summary = `Momentum fuerte pero en sobrecompra (RSI ${rsi.toFixed(0)}). Esperar pausa.`;
  } else if (passed) {
    summary = `Momentum positivo (60d +${ret60dPct.toFixed(1)}%, 1A +${ret252dPct.toFixed(1)}%) en zona sana.`;
  } else {
    summary = `Momentum mixto; entrada más segura en ${fmtPx(anchor.price)}.`;
  }

  return {
    strategyId: "ANTONACCI_MOMENTUM",
    label: INVESTOR_STRATEGIES.ANTONACCI_MOMENTUM.shortLabel,
    guru: INVESTOR_STRATEGIES.ANTONACCI_MOMENTUM.guru,
    score,
    passed,
    summary,
    targetPrice: anchor.price,
  };
}

function evaluateBonds(params: {
  price: number;
  ema50: number | null;
  ema200: number | null;
  rsi: number;
  zScore: number;
  bbLower: number | null;
  supports: number[];
  atr: number;
  assetClass: AssetClass;
}): ProStrategyVerdict {
  const { price, ema50, ema200, rsi, zScore, bbLower, supports, atr, assetClass } = params;
  let score = assetClass === "BOND" ? 56 : 38;

  if (rsi <= 44) score += 20;
  else if (rsi <= 54) score += 8;
  else if (rsi >= 66) score -= 24;

  if (zScore <= -0.9) score += 16;
  else if (zScore >= 1.4) score -= 20;

  if (supports[0] && price <= supports[0] * 1.018) score += 12;
  if (bbLower && price <= bbLower * 1.012) score += 10;
  if (ema200 && price < ema200 * 0.94 && rsi > 40) score -= 8;

  const anchor = pickBestTargetBelow(
    [
      ...(supports[0] ? [{ price: supports[0], label: "Soporte de renta fija" }] : []),
      ...(bbLower ? [{ price: bbLower, label: "Bollinger inf." }] : []),
      ...(ema50 ? [{ price: ema50, label: "EMA 50" }] : []),
    ],
    price,
    price - atr * 1.3,
    "Piso de rango",
    10,
  );

  score = Math.round(clamp(score, 10, 96));
  const passed = score >= 62;

  let summary = "";
  if (assetClass !== "BOND") {
    summary = "Criterio diseñado para bonos/renta fija; usar Buffett o Minervini en este activo.";
  } else if (rsi >= 66 || zScore >= 1.4) {
    summary = `Bono en techo de rango corto (RSI ${rsi.toFixed(0)}). Mantener caja o esperar piso en ${fmtPx(anchor.price)}.`;
  } else if (passed) {
    summary = `Buena zona de acumulación en soporte/descuento estadístico (Z=${zScore.toFixed(2)}σ).`;
  } else {
    summary = `En rango neutro; buscamos compra defensiva cerca de ${fmtPx(anchor.price)}.`;
  }

  return {
    strategyId: "INCOME_BONDS",
    label: INVESTOR_STRATEGIES.INCOME_BONDS.shortLabel,
    guru: INVESTOR_STRATEGIES.INCOME_BONDS.guru,
    score,
    passed,
    summary,
    targetPrice: anchor.price,
  };
}

/**
 * Strictly causal single-bar opportunity evaluator.
 * Shared verbatim between live Opportunity Analysis and multi-year Portfolio Simulation.
 */
export function evaluateStrategyAtBar(
  i: number,
  candles: Candle[],
  ctx: ExtendedOpportunityContext,
  assetClass: AssetClass,
  primaryStrategy: InvestorStrategyId,
  livePriceOverride?: number,
  symbol?: string,
): BarOpportunityEvaluation {
  const bar = candles[i];
  const price =
    livePriceOverride && livePriceOverride > 0 ? livePriceOverride : bar.close;

  const ema20 = ctx.ema20[i];
  const ema50 = ctx.ema50[i];
  const ema200 = ctx.ema200[i];
  const rsi = ctx.rsi14[i] ?? 50;
  const adx = ctx.adx14[i]?.adx ?? 18;
  const atrRaw = ctx.atr14[i];
  const atr = atrRaw && atrRaw > 0 ? atrRaw : price * (assetClass === "BOND" ? 0.008 : 0.02);
  const atrPct = price > 0 ? Math.round((atr / price) * 10000) / 100 : 2;
  const bb = ctx.bb20[i];
  const zScore = ctx.zScore20[i] ?? 0;

  const { high52w, low52w } = computeRolling52w(candles, i);
  const drawdownFrom52wHighPct =
    high52w > 0 ? Math.round(Math.max(0, ((high52w - price) / high52w) * 100) * 10) / 10 : 0;

  const prev60 = candles[Math.max(0, i - 60)].close;
  const prev126 = candles[Math.max(0, i - 126)].close;
  const prev252 = candles[Math.max(0, i - 252)].close;
  const ret60dPct = prev60 > 0 ? Math.round(((price - prev60) / prev60) * 1000) / 10 : 0;
  const ret126dPct = prev126 > 0 ? Math.round(((price - prev126) / prev126) * 1000) / 10 : 0;
  const ret252dPct = prev252 > 0 ? Math.round(((price - prev252) / prev252) * 1000) / 10 : 0;
  const annualizedVolPct = computeAnnualizedVolPct(candles, i, 60);
  const aboveEma200 = ema200 === null || price >= ema200;
  const ema200Prev20 = i >= 20 ? ctx.ema200[i - 20] : null;
  const ema200Rising =
    ema200 !== null && ema200Prev20 !== null ? ema200 >= ema200Prev20 * 0.998 : aboveEma200;

  const p10 = ctx.pivots10[i];
  const p5 = ctx.pivots5[i];
  const rawSupports = [...(p10?.supports ?? []), ...(p5?.supports ?? [])];
  const rawResistances = [...(p10?.resistances ?? []), ...(p5?.resistances ?? [])];

  const supports = pickUniqueLevels(rawSupports, price, "BELOW", 3);
  const resistances = pickUniqueLevels(rawResistances, price, "ABOVE", 3);

  const buffett = evaluateBuffett({
    price,
    ema50,
    ema200,
    rsi,
    dd52wPct: drawdownFrom52wHighPct,
    ret252dPct,
    supports,
    atr,
    assetClass,
  });
  const minervini = evaluateMinervini({
    price,
    ema20,
    ema50,
    ema200,
    rsi,
    adx,
    dd52wPct: drawdownFrom52wHighPct,
    supports,
    atr,
  });
  const dalio = evaluateDalio({
    price,
    ema50,
    ema200,
    rsi,
    zScore,
    annualizedVolPct,
    assetClass,
    supports,
    bbLower: bb?.lower ?? null,
    atr,
  });
  const antonacci = evaluateAntonacci({
    price,
    ema50,
    ema200,
    rsi,
    ret60dPct,
    ret252dPct,
    supports,
    atr,
  });
  const bonds = evaluateBonds({
    price,
    ema50,
    ema200,
    rsi,
    zScore,
    bbLower: bb?.lower ?? null,
    supports,
    atr,
    assetClass,
  });

  const strategyVerdicts: ProStrategyVerdict[] = [
    buffett,
    minervini,
    dalio,
    antonacci,
    bonds,
  ];

  // Pick primary strategy verdict (or weighted Balanced Quant blend)
  let primaryScore = 50;
  let primaryAnchor: AnchorCandidate = {
    price: roundPrice(price - atr * 1.4),
    label: "Retroceso ATR",
  };
  let primaryLabel = INVESTOR_STRATEGIES[primaryStrategy].label;

  const maxDiscountPct = assetClass === "BOND" ? 9 : assetClass === "CRYPTO" ? 24 : 18;

  if (primaryStrategy === "BUFFETT_VALUE") {
    primaryScore = buffett.score;
    primaryAnchor = pickBestTargetBelow(
      [
        ...(supports[0] ? [{ price: supports[0], label: "Soporte multianual" }] : []),
        ...(ema200 ? [{ price: ema200, label: "EMA 200" }] : []),
        ...(ema50 ? [{ price: ema50, label: "EMA 50" }] : []),
      ],
      price,
      price - atr * 1.8,
      "Descuento estructural",
      maxDiscountPct,
    );
  } else if (primaryStrategy === "MINERVINI_TREND") {
    primaryScore = minervini.score;
    primaryAnchor = pickBestTargetBelow(
      [
        ...(ema20 ? [{ price: ema20, label: "EMA 20" }] : []),
        ...(ema50 ? [{ price: ema50, label: "EMA 50" }] : []),
        ...(supports[0] ? [{ price: supports[0], label: "Soporte pivote" }] : []),
      ],
      price,
      price - atr * 1.2,
      "Pullback Etapa 2",
      maxDiscountPct,
    );
  } else if (primaryStrategy === "DALIO_ALL_WEATHER") {
    primaryScore = dalio.score;
    primaryAnchor = pickBestTargetBelow(
      [
        ...(supports[0] ? [{ price: supports[0], label: "Soporte estructural" }] : []),
        ...(bb?.lower ? [{ price: bb.lower, label: "Banda Bollinger inf." }] : []),
        ...(ema50 ? [{ price: ema50, label: "EMA 50" }] : []),
      ],
      price,
      price - atr * 1.4,
      "Soporte de paridad",
      maxDiscountPct,
    );
  } else if (primaryStrategy === "ANTONACCI_MOMENTUM") {
    primaryScore = antonacci.score;
    primaryAnchor = pickBestTargetBelow(
      [
        ...(ema50 ? [{ price: ema50, label: "EMA 50" }] : []),
        ...(supports[0] ? [{ price: supports[0], label: "Soporte táctico" }] : []),
        ...(ema20 ? [{ price: ema20, label: "EMA 20" }] : []),
      ],
      price,
      price - atr * 1.3,
      "Pausa de momentum",
      maxDiscountPct,
    );
  } else if (primaryStrategy === "INCOME_BONDS") {
    primaryScore = bonds.score;
    primaryAnchor = pickBestTargetBelow(
      [
        ...(supports[0] ? [{ price: supports[0], label: "Soporte de renta fija" }] : []),
        ...(bb?.lower ? [{ price: bb.lower, label: "Banda Bollinger inf." }] : []),
        ...(ema50 ? [{ price: ema50, label: "EMA 50" }] : []),
      ],
      price,
      price - atr * 1.2,
      "Piso de rango",
      10,
    );
  } else {
    // BALANCED_QUANT: blend Buffett + Minervini + Dalio + Antonacci (+ Bonds when assetClass === "BOND")
    primaryScore = Math.round(
      assetClass === "BOND"
        ? bonds.score * 0.45 + dalio.score * 0.3 + buffett.score * 0.25
        : buffett.score * 0.25 +
            minervini.score * 0.3 +
            dalio.score * 0.25 +
            antonacci.score * 0.2,
    );
    primaryAnchor = pickBestTargetBelow(
      [
        ...(supports[0] ? [{ price: supports[0], label: "Soporte pivote" }] : []),
        ...(ema50 ? [{ price: ema50, label: "EMA 50" }] : []),
        ...(bb?.lower ? [{ price: bb.lower, label: "Bollinger inf." }] : []),
        ...(ema200 ? [{ price: ema200, label: "EMA 200" }] : []),
      ],
      price,
      price - atr * 1.4,
      "Zona ATR",
      maxDiscountPct,
    );
    primaryLabel = INVESTOR_STRATEGIES.BALANCED_QUANT.label;
  }

  // Entry zone band around anchor (±0.5 * ATR, clamped by asset class)
  const bandPct = clamp(
    (atr * 0.5) / price,
    assetClass === "BOND" ? 0.005 : 0.01,
    assetClass === "BOND" ? 0.016 : 0.032,
  );
  const targetBuyPrice = primaryAnchor.price;
  const targetBuyLow = roundPrice(targetBuyPrice * (1 - bandPct));
  const targetBuyHigh = roundPrice(targetBuyPrice * (1 + bandPct));
  const distanceToTargetPct =
    price > 0 ? Math.round(((targetBuyPrice - price) / price) * 1000) / 10 : 0;

  // Stop Loss & Target Sell (Risk-Reward >= 1.8)
  const slMult = assetClass === "BOND" ? 1.8 : 2.1;
  const slFloor = targetBuyPrice * (assetClass === "BOND" ? 0.94 : 0.86);
  const supportBelowTarget = supports.find((s) => s < targetBuyLow * 0.99);
  const stopLossPrice = roundPrice(
    Math.max(
      slFloor,
      supportBelowTarget
        ? Math.min(supportBelowTarget * 0.985, targetBuyPrice - atr * 1.1)
        : targetBuyPrice - atr * slMult,
    ),
  );
  const riskPerShare = Math.max(price * 0.015, targetBuyPrice - stopLossPrice);
  const nextResistance = resistances[0] ?? 0;
  const minTp = targetBuyPrice + riskPerShare * 2.0;
  const targetSellPrice = roundPrice(
    nextResistance > targetBuyPrice * 1.045
      ? Math.max(nextResistance * 0.995, targetBuyPrice + riskPerShare * 1.6)
      : Math.max(minTp, high52w > targetBuyPrice * 1.05 ? high52w : minTp),
  );
  const riskRewardRatio =
    riskPerShare > 0
      ? Math.round(((targetSellPrice - targetBuyPrice) / riskPerShare) * 100) / 100
      : 2.0;

  // Determine Opportunity Status
  const nearResistance =
    resistances[0] !== undefined && price >= resistances[0] * 0.985 && price <= resistances[0] * 1.015;
  const isOverbought = rsi >= 72 || zScore >= 2.0;
  const inBuyZone = price <= targetBuyHigh && price >= targetBuyLow * 0.96;
  const belowTarget = price < targetBuyLow;
  const gapAboveZonePct = targetBuyHigh > 0 ? ((price - targetBuyHigh) / price) * 100 : 99;
  const severeDowntrend =
    ema200 !== null &&
    price < ema200 * 0.95 &&
    ema50 !== null &&
    ema50 < ema200 &&
    rsi < 44;

  // Company-aware Buy & Hold institutional 4-pillar study (strictly causal <= i)
  const profile = symbol ? getAssetProfile(symbol) : null;
  const qTier: QualityTier =
    profile?.qualityTier ?? (assetClass === "ETF" || assetClass === "BOND" ? "A" : "B");
  const qBonus = profile?.qualityBonus ?? (assetClass === "ETF" || assetClass === "BOND" ? 7 : 4);
  const dipMin = profile?.idealDipMinPct ?? (assetClass === "BOND" ? 3 : assetClass === "CRYPTO" ? 15 : 9);
  const dipMax = profile?.idealDipMaxPct ?? (assetClass === "BOND" ? 10 : assetClass === "CRYPTO" ? 35 : 24);

  // Pillar 1: Quality (moat tier + causal volatility efficiency)
  const tierBase = qTier === "A+" ? 88 : qTier === "A" ? 74 : 58;
  const volIdeal = assetClass === "BOND" ? 10 : assetClass === "CRYPTO" ? 55 : 32;
  const volDiff = annualizedVolPct - volIdeal;
  const volAdj = volDiff <= 0 ? Math.min(8, Math.abs(volDiff) * 0.35) : -Math.min(18, volDiff * 0.45);
  const qualityScore = Math.round(clamp(tierBase + volAdj, 25, 98));

  // Pillar 2: 6M + 12M Structural Momentum + EMA 200 trend & slope
  let momentumScore = 50;
  if (ret126dPct >= 20) momentumScore += 18;
  else if (ret126dPct >= 8) momentumScore += 12;
  else if (ret126dPct > 0) momentumScore += 6;
  else if (ret126dPct < -12) momentumScore -= 18;
  else if (ret126dPct < 0) momentumScore -= 8;

  if (ret252dPct >= 30) momentumScore += 18;
  else if (ret252dPct >= 12) momentumScore += 12;
  else if (ret252dPct > 0) momentumScore += 6;
  else if (ret252dPct < -10) momentumScore -= 16;
  else if (ret252dPct < 0) momentumScore -= 7;

  if (aboveEma200) momentumScore += 10;
  else momentumScore -= 14;
  if (ema200Rising) momentumScore += 6;
  else momentumScore -= 6;
  momentumScore = Math.round(clamp(momentumScore, 10, 98));

  // Pillar 3: Entry Price (real dip vs ideal band, support/EMA proximity, calm RSI)
  const nearSupportOrEma200 =
    (supports[0] !== undefined && price <= supports[0] * 1.035) ||
    (ema200 !== null && price >= ema200 * 0.84 && price <= ema200 * 1.045) ||
    (ema50 !== null && price <= ema50 * 1.015);

  const inIdealDipBand =
    drawdownFrom52wHighPct >= dipMin && drawdownFrom52wHighPct <= dipMax + 14;

  let entryPriceScore = 54;
  if (inIdealDipBand) entryPriceScore += 24;
  else if (drawdownFrom52wHighPct >= dipMin * 0.65 && drawdownFrom52wHighPct < dipMin) entryPriceScore += 10;
  else if (drawdownFrom52wHighPct < 3) entryPriceScore -= 10;
  else if (drawdownFrom52wHighPct > dipMax + 18) entryPriceScore -= 10;

  if (nearSupportOrEma200) entryPriceScore += 12;
  if (rsi >= 28 && rsi <= 44) entryPriceScore += 14;
  else if (rsi > 44 && rsi <= 55) entryPriceScore += 8;
  else if (rsi >= 72) entryPriceScore -= 22;
  else if (rsi >= 66) entryPriceScore -= 10;
  if (zScore <= -1.2) entryPriceScore += 8;
  else if (zScore >= 2.0) entryPriceScore -= 14;
  entryPriceScore = Math.round(clamp(entryPriceScore, 10, 98));

  // Pillar 4: Consistency (% of last 120 bars constructive/resilient)
  const consLookback = Math.min(120, i);
  let resilientBars = 0;
  for (let j = i - consLookback + 1; j <= i; j++) {
    const e200j = ctx.ema200[j];
    const e50j = ctx.ema50[j];
    const cj = candles[j].close;
    const isConstructive =
      (e200j !== null && cj >= e200j * 0.96) ||
      (e50j !== null && cj >= e50j * 0.985);
    if (isConstructive) resilientBars++;
  }
  const consistencyScore = Math.round(
    clamp(consLookback > 0 ? (resilientBars / consLookback) * 100 : 50, 10, 98),
  );

  const pillars: OpportunityPillars = {
    qualityScore,
    momentumScore,
    entryPriceScore,
    consistencyScore,
  };

  // Institutional blend prioritizing Quality + 6-12M Momentum + Entry Price + Consistency
  const compounderScore = Math.round(
    clamp(
      qualityScore * 0.34 +
        momentumScore * 0.28 +
        entryPriceScore * 0.20 +
        consistencyScore * 0.18,
      10,
      98,
    ),
  );

  // Real market dip: ONLY fire on genuine corrections in structurally healthy assets (anti-falling-knife!)
  const stabilizing = bar.close >= bar.open || zScore <= -1.35 || rsi <= 38;
  const notFallingKnife =
    assetClass === "CRYPTO" || assetClass === "COMMODITY"
      ? (aboveEma200 ||
          (ema200 !== null && price >= ema200 * 0.92 && ret126dPct > -8)) &&
        bar.close >= bar.open
      : assetClass === "BOND"
        ? aboveEma200 || (ema200 !== null && price >= ema200 * 0.96 && ret126dPct > -4)
        : aboveEma200 || (ema200 !== null && price >= ema200 * 0.88 && ret126dPct > -14);

  const isRealMarketDip =
    notFallingKnife &&
    drawdownFrom52wHighPct >= dipMin &&
    drawdownFrom52wHighPct <= dipMax + 10 &&
    (rsi <= 44 || (nearSupportOrEma200 && rsi <= 50 && stabilizing));

  const isHighConvictionDip =
    isRealMarketDip ||
    (notFallingKnife && inIdealDipBand && nearSupportOrEma200 && (rsi <= 47 || zScore <= -1.0));

  // Eligible for gradual Core allocation: quality compounder and not overbought
  const isCoreEligible = compounderScore >= 58 && rsi <= 68;

  const isStarterBuyable =
    isCoreEligible && (ema200 === null || price >= ema200 * 0.90 || assetClass === "BOND");

  const isExtremeEuphoria = rsi >= 80 && zScore >= 2.2;
  const isStructuralBreakdown =
    assetClass !== "BOND" &&
    ema200 !== null &&
    ema50 !== null &&
    price < ema200 * 0.80 &&
    ema50 < ema200 &&
    ret126dPct < -18;

  // Align opportunity score with the 4-pillar institutional study
  if (isHighConvictionDip) {
    primaryScore = Math.round(clamp(Math.max(compounderScore, primaryScore, 74) + qBonus * 0.5, 72, 97));
  } else if (isExtremeEuphoria) {
    primaryScore = Math.round(clamp(compounderScore - 18, 10, 96));
  } else {
    primaryScore = Math.round(clamp(compounderScore * 0.65 + primaryScore * 0.35, 10, 96));
  }

  let status: OpportunityStatus = "WAITING_PULLBACK";
  let shouldBuy = false;
  let shouldSell = false;
  let sellReason: string | null = null;

  if (isExtremeEuphoria) {
    status = "TAKE_PROFIT";
    shouldSell = false; // Never force full exit of a winner — simulator uses rare partial trim (20%)
    sellReason = `Euforia extrema (RSI ${rsi.toFixed(0)}, Z=${zScore.toFixed(1)}σ) — mantener posición core y solo evaluar toma parcial (20%) si supera 42% de la cartera.`;
  } else if (isHighConvictionDip) {
    status = "BUY_NOW";
    shouldBuy = true;
  } else if ((inBuyZone || (belowTarget && bar.close >= bar.open)) && primaryScore >= 58) {
    status = "BUY_NOW";
    shouldBuy = true;
  } else if (primaryScore >= 68 && gapAboveZonePct <= 2.5 && rsi <= 58) {
    status = "BUY_NOW";
    shouldBuy = true;
  } else if (isOverbought && nearResistance) {
    status = "TAKE_PROFIT";
  } else if (gapAboveZonePct >= 0 && gapAboveZonePct <= 4.0) {
    status = "NEAR_ZONE";
  } else if (isStructuralBreakdown) {
    status = "AVOID_DOWNTREND";
    shouldSell = false; // Evaluated only in quarterly low-turnover review
    sellReason = `Debilidad prolongada bajo EMA 200 (6M ${ret126dPct.toFixed(1)}%). Evaluar rotación en revisión trimestral.`;
  } else if (severeDowntrend && qBonus < 8) {
    status = "AVOID_DOWNTREND";
  } else {
    status = "WAITING_PULLBACK";
  }

  return {
    status,
    score: primaryScore,
    shouldBuy,
    shouldSell,
    sellReason,
    isHighConvictionDip,
    isStarterBuyable,
    isExtremeEuphoria,
    isStructuralBreakdown,
    targetBuyPrice,
    targetBuyLow,
    targetBuyHigh,
    distanceToTargetPct,
    stopLossPrice,
    targetSellPrice,
    riskRewardRatio,
    supports,
    resistances,
    high52w: roundPrice(high52w),
    low52w: roundPrice(low52w),
    drawdownFrom52wHighPct,
    ret60dPct,
    ret126dPct,
    ret252dPct,
    annualizedVolPct,
    pillars,
    compounderScore,
    isRealMarketDip,
    isCoreEligible,
    aboveEma200,
    atrPct,
    strategyVerdicts,
    primaryLabel,
    anchorLabel: primaryAnchor.label,
  };
}

/**
 * Strictly causal institutional technical + real fundamental thesis generator for Modo Pro.
 * Evaluates MA crosses (Golden/Death Cross, EMA 20/50), MACD crosses, S/R distances,
 * RSI/ADX/Z-Score/relative volume from real candles. Valuation ratios are attached ONLY when
 * provided by real live Yahoo Finance data (`liveFundamentals`) — never fabricated.
 */
export function buildCausalProThesis(params: {
  symbol: string;
  assetClass: AssetClass;
  idx: number;
  candles: Candle[];
  ctx: ExtendedOpportunityContext;
  price: number;
  supports: number[];
  resistances: number[];
  drawdown52wPct: number;
  side: "BUY" | "SELL" | "WATCH";
  actionContext?: string;
  targetBuyPrice?: number;
  riskRewardRatio?: number;
  compounderScore?: number;
  status?: OpportunityStatus;
  liveFundamentals?: YahooLiveFundamentals | null;
}): ProExecutionThesis {
  const {
    idx,
    candles,
    ctx,
    price,
    supports,
    resistances,
    drawdown52wPct,
    side,
    actionContext,
    targetBuyPrice,
    riskRewardRatio,
    compounderScore,
    status,
    liveFundamentals = null,
  } = params;

  const ema20 = ctx.ema20[idx] ?? null;
  const ema50 = ctx.ema50[idx] ?? null;
  const ema200 = ctx.ema200[idx] ?? null;
  const rsi14 = ctx.rsi14[idx] !== null && ctx.rsi14[idx] !== undefined ? Math.round(ctx.rsi14[idx]! * 10) / 10 : null;
  const adx14 = ctx.adx14[idx] ? Math.round(ctx.adx14[idx]!.adx * 10) / 10 : null;
  const zScore20 = ctx.zScore20[idx] !== null && ctx.zScore20[idx] !== undefined ? Math.round(ctx.zScore20[idx]! * 100) / 100 : null;
  const volSma = ctx.volSma20[idx] ?? null;
  const barVol = candles[idx]?.volume ?? 0;
  const relVolume = volSma && volSma > 0 && barVol > 0 ? Math.round((barVol / volSma) * 100) / 100 : null;

  const distEma50Pct = ema50 && ema50 > 0 ? Math.round(((price - ema50) / ema50) * 1000) / 10 : null;
  const distEma200Pct = ema200 && ema200 > 0 ? Math.round(((price - ema200) / ema200) * 1000) / 10 : null;

  // Detect recent MA crosses strictly causally within lookback window
  let goldenCrossRecent = false;
  let deathCrossRecent = false;
  const look10 = Math.max(1, idx - 10);
  for (let j = look10; j <= idx; j++) {
    const p50 = ctx.ema50[j - 1];
    const p200 = ctx.ema200[j - 1];
    const c50 = ctx.ema50[j];
    const c200 = ctx.ema200[j];
    if (p50 !== null && p200 !== null && c50 !== null && c200 !== null) {
      if (p50 <= p200 && c50 > c200) goldenCrossRecent = true;
      if (p50 >= p200 && c50 < c200) deathCrossRecent = true;
    }
  }

  let ema2050BullCross = false;
  let ema2050BearCross = false;
  const look5 = Math.max(1, idx - 5);
  for (let j = look5; j <= idx; j++) {
    const p20 = ctx.ema20[j - 1];
    const p50 = ctx.ema50[j - 1];
    const c20 = ctx.ema20[j];
    const c50 = ctx.ema50[j];
    if (p20 !== null && p50 !== null && c20 !== null && c50 !== null) {
      if (p20 <= p50 && c20 > c50) ema2050BullCross = true;
      if (p20 >= p50 && c20 < c50) ema2050BearCross = true;
    }
  }

  let maCrossState = "Consolidación";
  let maShortTag = "EMAs neutras";
  if (goldenCrossRecent) {
    maCrossState = "Golden Cross EMA 50/200 reciente";
    maShortTag = "Golden Cross 50/200";
  } else if (deathCrossRecent) {
    maCrossState = "Death Cross EMA 50/200 reciente";
    maShortTag = "Death Cross 50/200";
  } else if (ema2050BullCross) {
    maCrossState = "Cruce alcista EMA 20 > EMA 50";
    maShortTag = "Cruce EMA 20/50 ↑";
  } else if (ema2050BearCross) {
    maCrossState = "Cruce bajista EMA 20 < EMA 50";
    maShortTag = "Cruce EMA 20/50 ↓";
  } else if (ema20 !== null && ema50 !== null && ema200 !== null && price > ema200 && ema50 > ema200) {
    if (ema20 > ema50 && price >= ema50) {
      maCrossState = "Alineación alcista Etapa 2 (Px>20>50>200)";
      maShortTag = "Etapa 2 (Px>50>200)";
    } else if (Math.abs(price - ema200) / ema200 <= 0.04) {
      maCrossState = "Testeo de soporte EMA 200";
      maShortTag = "Test EMA 200";
    } else {
      maCrossState = "Pullback sobre EMA 200 alcista";
      maShortTag = "Pullback >EMA 200";
    }
  } else if (ema200 !== null && Math.abs(price - ema200) / ema200 <= 0.035) {
    maCrossState = "Testeo de soporte EMA 200";
    maShortTag = "Test EMA 200";
  } else if (ema200 !== null && price < ema200) {
    maCrossState = "Debajo de EMA 200 (presión bajista)";
    maShortTag = "< EMA 200";
  } else if (ema50 !== null && price >= ema50) {
    maCrossState = "Sobre EMA 50";
    maShortTag = "> EMA 50";
  }

  // MACD state / recent cross (3 bars)
  const macdNow = ctx.macd[idx] ?? null;
  let macdBullCross = false;
  let macdBearCross = false;
  const look3 = Math.max(1, idx - 3);
  for (let j = look3; j <= idx; j++) {
    const pm = ctx.macd[j - 1];
    const cm = ctx.macd[j];
    if (pm && cm) {
      if (pm.histogram <= 0 && cm.histogram > 0) macdBullCross = true;
      if (pm.histogram >= 0 && cm.histogram < 0) macdBearCross = true;
    }
  }
  let macdState = "Neutral";
  if (macdBullCross) macdState = "Cruce alcista MACD";
  else if (macdBearCross) macdState = "Cruce bajista MACD";
  else if (macdNow) macdState = macdNow.histogram >= 0 ? "Hist. MACD +" : "Hist. MACD −";

  // Nearest S1 / R1 distances
  const supportPrice = supports[0] ?? null;
  const resistancePrice = resistances[0] ?? null;
  const distSupportPct =
    supportPrice && price > 0
      ? Math.round(((supportPrice - price) / price) * 1000) / 10
      : null;
  const distResistancePct =
    resistancePrice && price > 0
      ? Math.round(((resistancePrice - price) / price) * 1000) / 10
      : null;

  const f = liveFundamentals ?? null;

  // Build 4-5 compact monospace tags using 100% real data only
  const tags: string[] = [maShortTag];
  if (side === "SELL" && resistancePrice !== null) {
    tags.push(`R1 ${fmtPx(resistancePrice)}`);
  } else if (supportPrice !== null) {
    tags.push(`S1 ${fmtPx(supportPrice)}`);
  } else if (ema200 !== null) {
    tags.push(`EMA200 ${distEma200Pct !== null && distEma200Pct >= 0 ? "+" : ""}${distEma200Pct?.toFixed(1)}%`);
  }

  if (rsi14 !== null) tags.push(`RSI ${rsi14.toFixed(0)}`);

  if (f?.forwardPe != null) {
    tags.push(`Fwd P/E ${f.forwardPe.toFixed(1)}x`);
  } else if (f?.trailingPe != null) {
    tags.push(`P/E ${f.trailingPe.toFixed(1)}x`);
  } else if (drawdown52wPct >= 1) {
    tags.push(`DD52 −${drawdown52wPct.toFixed(1)}%`);
  }

  if (macdBullCross || macdBearCross) {
    tags.push(macdBullCross ? "MACD Cross ↑" : "MACD Cross ↓");
  } else if (relVolume !== null && relVolume >= 1.25) {
    tags.push(`Vol ${relVolume.toFixed(1)}×`);
  }

  // Build concise, information-dense institutional summary
  const parts: string[] = [];
  if (side === "BUY") {
    parts.push(actionContext ? `${actionContext}.` : "Entrada técnica validada.");
    parts.push(maCrossState + (distEma200Pct !== null ? ` (${distEma200Pct >= 0 ? "+" : ""}${distEma200Pct.toFixed(1)}% vs EMA200).` : "."));
    const levelBits: string[] = [];
    if (supportPrice !== null) levelBits.push(`S1 ${fmtPx(supportPrice)} (${distSupportPct?.toFixed(1)}%)`);
    if (resistancePrice !== null) levelBits.push(`R1 ${fmtPx(resistancePrice)} (+${distResistancePct?.toFixed(1)}%)`);
    if (riskRewardRatio !== undefined && riskRewardRatio > 0) levelBits.push(`R:R ${riskRewardRatio.toFixed(1)}`);
    if (levelBits.length > 0) parts.push(levelBits.join(" · ") + ".");

    const oscBits: string[] = [];
    if (rsi14 !== null) oscBits.push(`RSI(14) ${rsi14.toFixed(0)}`);
    if (zScore20 !== null) oscBits.push(`Z ${zScore20 >= 0 ? "+" : ""}${zScore20.toFixed(1)}σ`);
    oscBits.push(macdState);
    if (relVolume !== null && relVolume >= 1.15) oscBits.push(`Vol ${relVolume.toFixed(1)}× 20d`);
    parts.push(oscBits.join(" · ") + ".");

    if (f && (f.forwardPe != null || f.trailingPe != null)) {
      const fBits: string[] = [];
      if (f.forwardPe != null) fBits.push(`Fwd P/E ${f.forwardPe.toFixed(1)}x`);
      else if (f.trailingPe != null) fBits.push(`P/E ${f.trailingPe.toFixed(1)}x`);
      if (f.operatingMarginPct != null) fBits.push(`M.Op ${f.operatingMarginPct.toFixed(0)}%`);
      if (f.earningsGrowthPct != null) fBits.push(`EPS ${f.earningsGrowthPct >= 0 ? "+" : ""}${f.earningsGrowthPct.toFixed(0)}%`);
      parts.push(`${fBits.join(", ")} (Yahoo Finance).`);
    }
  } else if (side === "SELL") {
    parts.push(actionContext ? `${actionContext}.` : "Señal de cautela / recorte o rotación.");
    parts.push(maCrossState + (distEma200Pct !== null ? ` (${distEma200Pct >= 0 ? "+" : ""}${distEma200Pct.toFixed(1)}% vs EMA200).` : "."));
    const oscBits: string[] = [];
    if (rsi14 !== null) oscBits.push(`RSI(14) ${rsi14.toFixed(0)}`);
    if (zScore20 !== null) oscBits.push(`Z ${zScore20 >= 0 ? "+" : ""}${zScore20.toFixed(1)}σ`);
    oscBits.push(macdState);
    if (resistancePrice !== null) oscBits.push(`R1 ${fmtPx(resistancePrice)}`);
    parts.push(oscBits.join(" · ") + ".");
    if (f?.forwardPe != null && status === "TAKE_PROFIT") {
      parts.push(`Fwd P/E ${f.forwardPe.toFixed(1)}x (Yahoo Finance).`);
    } else if (compounderScore !== undefined) {
      parts.push(`Compounder ${compounderScore}/100 · DD 52s −${drawdown52wPct.toFixed(1)}%.`);
    }
  } else {
    parts.push(
      targetBuyPrice
        ? `Esperando pullback hacia ${fmtPx(targetBuyPrice)}.`
        : "En observación neutral.",
    );
    parts.push(maCrossState + (distEma200Pct !== null ? ` (${distEma200Pct >= 0 ? "+" : ""}${distEma200Pct.toFixed(1)}% vs EMA200).` : "."));
    const bits: string[] = [];
    if (rsi14 !== null) bits.push(`RSI ${rsi14.toFixed(0)}`);
    if (adx14 !== null) bits.push(`ADX ${adx14.toFixed(0)}`);
    bits.push(macdState);
    if (f?.forwardPe != null) bits.push(`Fwd P/E ${f.forwardPe.toFixed(1)}x`);
    else if (f?.trailingPe != null) bits.push(`P/E ${f.trailingPe.toFixed(1)}x`);
    parts.push(bits.join(" · ") + ".");
  }

  return {
    tags: tags.slice(0, 5),
    summary: parts.join(" "),
    maCrossState,
    macdState,
    rsi14,
    adx14,
    zScore20,
    relVolume,
    distEma50Pct,
    distEma200Pct,
    supportPrice,
    distSupportPct,
    resistancePrice,
    distResistancePct,
    drawdown52wPct: Math.round(drawdown52wPct * 10) / 10,
    forwardPe: f?.forwardPe ?? null,
    trailingPe: f?.trailingPe ?? null,
    evEbitda: f?.evEbitda ?? null,
    operatingMarginPct: f?.operatingMarginPct ?? null,
    earningsGrowthPct: f?.earningsGrowthPct ?? null,
    roePct: f?.roePct ?? null,
    beta: f?.beta ?? null,
    dividendYieldPct: f?.dividendYieldPct ?? null,
    fundamentalsSource: f ? f.source : null,
  };
}

/**
 * Full multi-year analysis for a single asset (Stock, Bond ETF, Equity ETF, Commodity or Crypto).
 * Includes pro investor strategy verdicts, causal S/R, target buy price explanation, and 2-3y pattern scan.
 */
export function analyzeAssetOpportunity(params: {
  symbol: string;
  market: MarketType;
  candles: Candle[];
  visibleFromTime: number;
  primaryStrategy: InvestorStrategyId;
  livePriceOverride?: number;
  liveVenue?: string;
  liveFundamentals?: YahooLiveFundamentals | null;
}): AssetOpportunityAnalysis | null {
  const { symbol, market, candles, visibleFromTime, primaryStrategy, livePriceOverride, liveVenue, liveFundamentals } = params;
  if (candles.length < 60) return null;

  const profile = getAssetProfile(symbol, market);
  const assetClass = profile.assetClass;
  const ctx = precomputeOpportunityContext(candles);
  const lastIdx = candles.length - 1;
  const currentPrice =
    livePriceOverride && livePriceOverride > 0 ? livePriceOverride : candles[lastIdx].close;

  const ev = evaluateStrategyAtBar(
    lastIdx,
    candles,
    ctx,
    assetClass,
    primaryStrategy,
    livePriceOverride,
    symbol,
  );

  // Study LONG historical patterns over the last 2-3 years
  const longPatterns = RADAR_PATTERNS.filter((p) => p.side === "LONG");
  const patternHighlights: HistoricalPatternHighlight[] = [];
  let activePattern: HistoricalPatternHighlight | null = null;

  for (const pattern of longPatterns) {
    const res = evaluatePatternOnAsset(
      candles,
      visibleFromTime,
      ctx,
      pattern,
      {
        symbol,
        market,
        timeframe: "1d",
        fromDate: new Date(visibleFromTime * 1000).toISOString().slice(0, 10),
        toDate: new Date(candles[lastIdx].time * 1000).toISOString().slice(0, 10),
        livePriceOverride,
        liveVenue,
      },
      { maxSignalAgeBars: 3 },
    );

    if (res.metrics.totalTrades >= 3) {
      const hl: HistoricalPatternHighlight = {
        patternId: pattern.id,
        patternName: pattern.name,
        category: pattern.category,
        winRatePct: res.metrics.winRatePct,
        wilsonWinRatePct: res.wilsonWinRatePct,
        profitFactor: res.metrics.profitFactor,
        totalTrades: res.metrics.totalTrades,
        netReturnPct: res.metrics.netReturnPct,
        consistentBothYears: res.consistentBothYears,
        signalScore: res.signalScore,
        isActiveNow: res.activeSignal !== null,
      };
      patternHighlights.push(hl);
      if (
        hl.isActiveNow &&
        hl.winRatePct >= 52 &&
        (!activePattern || hl.signalScore > activePattern.signalScore)
      ) {
        activePattern = hl;
      }
    }
  }

  patternHighlights.sort((a, b) => {
    if (b.signalScore !== a.signalScore) return b.signalScore - a.signalScore;
    return b.wilsonWinRatePct - a.wilsonWinRatePct;
  });

  const topHistoricalPatterns = patternHighlights.slice(0, 3);
  const bestPattern = topHistoricalPatterns[0] ?? null;

  // Upgrade status to BUY_NOW if a validated historical pattern fires AND we're not overbought/avoiding
  let finalStatus = ev.status;
  let finalScore = ev.score;
  if (
    activePattern &&
    activePattern.winRatePct >= 58 &&
    activePattern.profitFactor >= 1.25 &&
    ev.status !== "TAKE_PROFIT"
  ) {
    finalScore = Math.min(96, Math.max(ev.score, activePattern.signalScore));
    if (ev.status === "NEAR_ZONE" || (ev.status === "WAITING_PULLBACK" && (ctx.rsi14[lastIdx] ?? 50) <= 60)) {
      finalStatus = "BUY_NOW";
    }
  }

  const absDist = Math.abs(ev.distanceToTargetPct).toFixed(1);
  let headline = "";
  let priceExplanation = "";

  if (ev.isHighConvictionDip) {
    headline = `Gran oportunidad de acumulación (-${ev.drawdownFrom52wHighPct.toFixed(1)}% desde máx. 52s)`;
    priceExplanation = `${profile.companyName} (Calidad ${profile.qualityTier}) cayó dentro de su rango histórico comprable (-${profile.idealDipMinPct}% a -${profile.idealDipMaxPct}%) cerca de ${ev.anchorLabel} (${fmtPx(ev.targetBuyPrice)}). Ideal para comprar y mantener sin vender apresurado.`;
  } else if (finalStatus === "BUY_NOW") {
    headline = `Buena zona de compra cerca de ${fmtPx(ev.targetBuyPrice)}`;
    priceExplanation = activePattern
      ? `Patrón histórico "${activePattern.patternName}" activo (${activePattern.winRatePct.toFixed(0)}% acierto en últimos años) junto a ${ev.anchorLabel} (${fmtPx(ev.targetBuyPrice)}) en ${profile.companyName}.`
      : `El precio actual (${fmtPx(currentPrice)}) está en la zona buscada (${fmtPx(ev.targetBuyLow)}–${fmtPx(ev.targetBuyHigh)}) respaldada por ${ev.anchorLabel}. Buena entrada Buy & Hold.`;
  } else if (finalStatus === "NEAR_ZONE") {
    headline = `Cerca de zona: esperar ${absDist}% hasta ${fmtPx(ev.targetBuyPrice)}`;
    priceExplanation = `${profile.companyName} está muy cerca de su zona ideal (${fmtPx(ev.targetBuyLow)}–${fmtPx(ev.targetBuyHigh)}). Mantenemos liquidez preparada para aprovechar el descuento.`;
  } else if (finalStatus === "TAKE_PROFIT") {
    headline = `Mantener si ya la tenés · No perseguir en techo`;
    priceExplanation = `RSI en ${(ctx.rsi14[lastIdx] ?? 50).toFixed(0)} cerca de máximos. Si ya sos dueño, dejá correr la ganancia; si buscás sumar, esperá un retroceso de ${absDist}% hacia ${fmtPx(ev.targetBuyPrice)}.`;
  } else if (finalStatus === "AVOID_DOWNTREND") {
    headline = `Esperar estabilización cerca de ${fmtPx(ev.targetBuyPrice)}`;
    priceExplanation = `${profile.companyName} atraviesa presión vendedora bajo sus medias largas. Protegemos la liquidez hasta confirmar soporte y giro alcista.`;
  } else {
    headline = `Esperando mejor precio (-${absDist}%) hacia ${fmtPx(ev.targetBuyPrice)}`;
    priceExplanation = `Hoy cotiza ${absDist}% arriba del nivel buscado (${ev.anchorLabel}: ${fmtPx(ev.targetBuyPrice)}). Guardamos caja para comprar más barato cuando el mercado ofrezca una corrección de ${profile.idealDipMinPct}%–${profile.idealDipMaxPct}%.`;
  }

  const holdGuidance = `Buy & Hold institucional de baja rotación: mantenemos líderes de calidad (${profile.qualityTier}) mientras su tendencia estructural siga sana. Revisión trimestral (máx. 1 rotación si una empresa se debilita bajo EMA 200 y otra superior la supera por +20 pts).`;

  const sellPlan =
    ev.resistances[0] !== undefined
      ? `Próxima referencia alcista en ${fmtPx(ev.resistances[0])} (máx. 52s: ${fmtPx(ev.high52w)}). Si ya está en cartera, mantener mientras siga sana.`
      : `Sin techo cercano (máx. 52s: ${fmtPx(ev.high52w)}). Dejar correr a largo plazo y re-evaluar solo si aparece mejor oportunidad.`;

  const patternInsight = activePattern
    ? `Patrón histórico activo: ${activePattern.patternName} (${activePattern.winRatePct.toFixed(0)}% acierto en ${activePattern.totalTrades} señales).`
    : bestPattern
      ? `Mejor patrón de entrada (2–3A): ${bestPattern.patternName} (${bestPattern.winRatePct.toFixed(0)}% acierto).`
      : "Evaluación principal basada en calidad de empresa y descuentos desde máximos.";

  const proThesis = buildCausalProThesis({
    symbol,
    assetClass,
    idx: lastIdx,
    candles,
    ctx,
    price: currentPrice,
    supports: ev.supports,
    resistances: ev.resistances,
    drawdown52wPct: ev.drawdownFrom52wHighPct,
    side:
      finalStatus === "BUY_NOW"
        ? "BUY"
        : finalStatus === "TAKE_PROFIT" || finalStatus === "AVOID_DOWNTREND"
          ? "SELL"
          : "WATCH",
    actionContext: ev.isHighConvictionDip
      ? `Descuento real de −${ev.drawdownFrom52wHighPct.toFixed(1)}% sobre máx. 52s`
      : activePattern
        ? `Patrón "${activePattern.patternName}" (${activePattern.winRatePct.toFixed(0)}% WR)`
        : undefined,
    targetBuyPrice: ev.targetBuyPrice,
    riskRewardRatio: ev.riskRewardRatio,
    compounderScore: ev.compounderScore,
    status: finalStatus,
    liveFundamentals,
  });

  return {
    symbol: symbol.trim().toUpperCase(),
    companyName: profile.companyName,
    sector: profile.sector,
    qualityTier: profile.qualityTier,
    investorRole: profile.investorRole,
    growthDrivers: profile.growthDrivers,
    keyRisk: profile.keyRisk,
    capabilitySummary: profile.capabilitySummary,
    idealDipMinPct: profile.idealDipMinPct,
    idealDipMaxPct: profile.idealDipMaxPct,
    dividendYieldPct: profile.dividendYieldPct,
    payoutFrequency: profile.payoutFrequency,
    pillars: ev.pillars,
    compounderScore: ev.compounderScore,
    market,
    assetClass,
    currentPrice: roundPrice(currentPrice),
    liveVenue:
      liveVenue ?? (market === "CRYPTO" ? "BINANCE_24_7" : "YAHOO_MARKET"),
    ema20: ctx.ema20[lastIdx] !== null ? roundPrice(ctx.ema20[lastIdx]!) : null,
    ema50: ctx.ema50[lastIdx] !== null ? roundPrice(ctx.ema50[lastIdx]!) : null,
    ema200: ctx.ema200[lastIdx] !== null ? roundPrice(ctx.ema200[lastIdx]!) : null,
    rsi14: ctx.rsi14[lastIdx] !== null ? Math.round(ctx.rsi14[lastIdx]! * 10) / 10 : null,
    adx14: ctx.adx14[lastIdx] ? Math.round(ctx.adx14[lastIdx]!.adx * 10) / 10 : null,
    atr14: ctx.atr14[lastIdx] !== null ? roundPrice(ctx.atr14[lastIdx]!) : null,
    atrPct: ev.atrPct,
    zScore20:
      ctx.zScore20[lastIdx] !== null ? Math.round(ctx.zScore20[lastIdx]! * 100) / 100 : null,
    bbLower: ctx.bb20[lastIdx] ? roundPrice(ctx.bb20[lastIdx]!.lower) : null,
    bbUpper: ctx.bb20[lastIdx] ? roundPrice(ctx.bb20[lastIdx]!.upper) : null,
    high52w: ev.high52w,
    low52w: ev.low52w,
    drawdownFrom52wHighPct: ev.drawdownFrom52wHighPct,
    ret60dPct: ev.ret60dPct,
    ret252dPct: ev.ret252dPct,
    annualizedVolPct: ev.annualizedVolPct,
    supports: ev.supports,
    resistances: ev.resistances,
    status: finalStatus,
    opportunityScore: finalScore,
    targetBuyPrice: ev.targetBuyPrice,
    targetBuyLow: ev.targetBuyLow,
    targetBuyHigh: ev.targetBuyHigh,
    distanceToTargetPct: ev.distanceToTargetPct,
    stopLossPrice: ev.stopLossPrice,
    targetSellPrice: ev.targetSellPrice,
    riskRewardRatio: ev.riskRewardRatio,
    headline,
    priceExplanation,
    sellPlan,
    holdGuidance,
    isHighConvictionDip: ev.isHighConvictionDip,
    primaryStrategy,
    strategyVerdicts: ev.strategyVerdicts,
    activePattern,
    topHistoricalPatterns,
    patternInsight,
    proThesis,
    barsAnalyzed: Math.max(0, candles.length - candles.findIndex((c) => c.time >= visibleFromTime)),
    lastCandleDate: new Date(candles[lastIdx].time * 1000).toISOString().slice(0, 10),
  };
}
