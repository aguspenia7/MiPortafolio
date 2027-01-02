import { computeATR, computeEMA, computeRSI } from "@/lib/backtest/indicators";
import { prisma } from "@/lib/db";
import { fetchHistoricalCandles } from "@/lib/market";
import { isRegularMarketOpen } from "@/lib/market/hours";
import { getAssetProfile, QualityTier } from "@/lib/portfolio/fundamentals";
import {
  BarOpportunityEvaluation,
  evaluateStrategyAtBar,
  precomputeOpportunityContext,
} from "@/lib/portfolio/opportunities";
import { RadarSignal } from "@/lib/radar/evaluator";
import { Candle, MarketType } from "@/lib/types";
import {
  OpenPaperPositionInput,
  checkAndRolloverPortfolioYear,
  closePaperPosition,
  computeCurrentEquityAndRecordSnapshot,
  ensurePresetPortfolios,
  openPaperPosition,
  partialClosePaperPosition,
  syncAllPortfolios,
} from "./portfolio";
import {
  DEFAULT_GLOBAL_UNIVERSE,
  InvestorStrategyId,
  RiskProfile,
  getAnnualCycleProgress,
  inferSymbolMarket,
  parseSymbolsJson,
} from "./presets";
import { fetchLivePricesWithVenue } from "./prices";

export { getAnnualCycleProgress };

export interface AssetRegimeSnapshot {
  symbol: string;
  market: MarketType;
  timeframe: string;
  currentPrice: number;
  liveVenue: string;
  ema20: number | null;
  ema50: number | null;
  ema200: number | null;
  rsi14: number | null;
  atr: number | null;
  atrPct: number;
  ret20Pct: number;
  ret60Pct: number;
  trendScore: number; // -100..+100
  regime: "BULLISH" | "BEARISH" | "NEUTRAL";
}

export interface DecisionOpenPositionView {
  id: string;
  symbol: string;
  side: "LONG" | "SHORT";
  patternId: string;
  signalScore: number;
  currentPrice: number;
  unrealizedPnlPct: number;
  openedAtMs: number;
}

export interface PortfolioDecisionConfig {
  id: string;
  symbols: string[]; // empty [] = all Radar assets
  allowShorts: boolean;
  riskProfile: RiskProfile | string;
  investorStrategy?: InvestorStrategyId | string;
  minCashReservePct?: number;
  cashBalance?: number;
  equityUsd?: number;
  allocationPct?: number;
  maxOpenPositions: number;
  maxLeverage: number;
  autoLeverage: boolean;
}

export interface PlannedClose {
  positionId: string;
  symbol: string;
  side: "LONG" | "SHORT";
  exitPrice: number;
  reason: "REBALANCE_EXIT" | "TREND_EXIT" | "ROTATION";
  detail: string;
}

export interface PlannedOpen extends OpenPaperPositionInput {
  actionReason: string;
  source: "RADAR_SIGNAL" | "OPPORTUNITY_ZONE";
}

export interface PortfolioDecisionPlan {
  closes: PlannedClose[];
  opens: PlannedOpen[];
  summary: string;
  preservedCashUsd: number;
  preservedCashPct: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lastNonNull(arr: Array<number | null>, idx: number): number | null {
  for (let i = Math.min(idx, arr.length - 1); i >= 0; i--) {
    if (arr[i] !== null) return arr[i];
  }
  return null;
}

/**
 * Strictly causal asset regime evaluator built from OHLCV candles up to the latest closed bar.
 */
export function computeAssetRegime(
  candles: Candle[],
  meta: {
    symbol: string;
    market: MarketType;
    timeframe: string;
    livePriceOverride?: number;
    liveVenue?: string;
  },
): AssetRegimeSnapshot | null {
  if (candles.length < 30) return null;

  const idx = candles.length - 1;
  const closePrice = candles[idx].close;
  const currentPrice =
    meta.livePriceOverride && meta.livePriceOverride > 0
      ? meta.livePriceOverride
      : closePrice;

  const ema20Arr = computeEMA(candles, 20);
  const ema50Arr = computeEMA(candles, 50);
  const ema200Arr = computeEMA(candles, 200);
  const rsiArr = computeRSI(candles, 14);
  const atrArr = computeATR(candles, 14);

  const ema20 = ema20Arr[idx];
  const ema50 = lastNonNull(ema50Arr, idx);
  const ema200 = lastNonNull(ema200Arr, idx);
  const rsi14 = rsiArr[idx];
  const atr = atrArr[idx];
  const atrPct = atr && currentPrice > 0 ? (atr / currentPrice) * 100 : 2.0;

  const prev20 = candles[Math.max(0, idx - 20)].close;
  const prev60 = candles[Math.max(0, idx - 60)].close;
  const ret20Pct = prev20 > 0 ? ((closePrice - prev20) / prev20) * 100 : 0;
  const ret60Pct = prev60 > 0 ? ((closePrice - prev60) / prev60) * 100 : 0;

  let score = 0;
  if (ema20 !== null) score += currentPrice > ema20 ? 15 : -15;
  if (ema50 !== null) score += currentPrice > ema50 ? 20 : -20;
  if (ema20 !== null && ema50 !== null) score += ema20 > ema50 ? 15 : -15;
  if (ema200 !== null) score += currentPrice > ema200 ? 15 : -15;

  score += clamp(ret20Pct * 2, -20, 20);
  score += clamp(ret60Pct * 0.75, -15, 15);

  if (rsi14 !== null) {
    if (score > 0 && rsi14 > 78) score -= 25;
    if (score < 0 && rsi14 < 22) score += 25;
  }

  const trendScore = Math.round(clamp(score, -100, 100));
  const regime: "BULLISH" | "BEARISH" | "NEUTRAL" =
    trendScore >= 22 ? "BULLISH" : trendScore <= -22 ? "BEARISH" : "NEUTRAL";

  return {
    symbol: meta.symbol.trim().toUpperCase(),
    market: meta.market,
    timeframe: meta.timeframe,
    currentPrice,
    liveVenue:
      meta.liveVenue ?? (meta.market === "CRYPTO" ? "BINANCE_24_7" : "YAHOO_MARKET"),
    ema20,
    ema50,
    ema200,
    rsi14,
    atr,
    atrPct: Math.round(atrPct * 100) / 100,
    ret20Pct: Math.round(ret20Pct * 100) / 100,
    ret60Pct: Math.round(ret60Pct * 100) / 100,
    trendScore,
    regime,
  };
}

function resolveRadarLeverage(
  recommended: number,
  config: PortfolioDecisionConfig,
): number {
  if (config.maxLeverage <= 1) return 1;
  const profileCap =
    config.riskProfile === "CONSERVADOR"
      ? 1
      : config.riskProfile === "MODERADO"
        ? 3
        : 5;
  const hardCap = Math.min(config.maxLeverage, profileCap);
  if (!config.autoLeverage) return Math.max(1, hardCap);
  return Math.max(1, Math.min(hardCap, Math.round(recommended)));
}

/**
 * Pure liquidity-preserving decision planner for a single portfolio.
 * NEVER buys blindly just to fill slots. Respects `minCashReservePct`, caps new entries per cycle,
 * and buys ONLY on validated Radar signals or genuine pullback opportunity zones.
 */
export function decidePortfolioActions(input: {
  config: PortfolioDecisionConfig;
  openPositions: DecisionOpenPositionView[];
  activeSignals: RadarSignal[];
  regimes: Record<string, AssetRegimeSnapshot>;
  nowMs?: number;
}): PortfolioDecisionPlan {
  const { config, openPositions, activeSignals, regimes } = input;
  const nowMs = input.nowMs ?? Date.now();
  const dateKey = new Date(nowMs).toISOString().slice(0, 10);

  const equityUsd = config.equityUsd ?? 10000;
  let cashBalance = config.cashBalance ?? equityUsd;
  const minCashReservePct = clamp(config.minCashReservePct ?? 25, 0, 85);
  const allocationPct = clamp(config.allocationPct ?? 16, 5, 50);
  const reserveFloorUsd = equityUsd * (minCashReservePct / 100);
  let deployableCash = Math.max(0, cashBalance - reserveFloorUsd);

  const allowedSet =
    config.symbols.length > 0
      ? new Set(config.symbols.map((s) => s.trim().toUpperCase()))
      : null;

  const isAllowedSymbol = (sym: string) =>
    !allowedSet || allowedSet.has(sym.trim().toUpperCase());

  const closes: PlannedClose[] = [];
  const closedIds = new Set<string>();
  const freedSymbols = new Set<string>();

  // 1) Exit/Sell Decisions: opposite high-conviction Radar signal or broken trend
  for (const pos of openPositions) {
    const sym = pos.symbol.toUpperCase();
    const oppositeSig = activeSignals.find(
      (s) =>
        s.symbol.toUpperCase() === sym &&
        s.side !== pos.side &&
        (s.signalScore >= 65 || s.wilsonWinRatePct >= 55),
    );
    if (oppositeSig) {
      closes.push({
        positionId: pos.id,
        symbol: sym,
        side: pos.side,
        exitPrice: oppositeSig.currentPrice || pos.currentPrice,
        reason: "REBALANCE_EXIT",
        detail: `Señal contraria validada (${oppositeSig.side} ${oppositeSig.patternName}, score ${oppositeSig.signalScore}) — protección de capital y paso a liquidez.`,
      });
      closedIds.add(pos.id);
      freedSymbols.add(sym);
      continue;
    }

    if (
      pos.patternId === "dual_momentum_rotator" ||
      pos.patternId === "opportunity_pullback_entry"
    ) {
      const reg = regimes[sym];
      if (reg) {
        const trendBroken =
          (pos.side === "LONG" && reg.trendScore < -20) ||
          (pos.side === "SHORT" && reg.trendScore > 20);
        if (trendBroken) {
          closes.push({
            positionId: pos.id,
            symbol: sym,
            side: pos.side,
            exitPrice: reg.currentPrice || pos.currentPrice,
            reason: "TREND_EXIT",
            detail: `Pérdida de tendencia estructural (score ${reg.trendScore}) — venta defensiva para preservar liquidez.`,
          });
          closedIds.add(pos.id);
          freedSymbols.add(sym);
        }
      }
    }
  }

  const remainingOpen = openPositions.filter((p) => !closedIds.has(p.id));
  const openSymbolsSet = new Set(remainingOpen.map((p) => p.symbol.toUpperCase()));
  let remainingSlots = Math.max(0, config.maxOpenPositions - remainingOpen.length);

  // Filter eligible validated BUY signals (pure Buy & Hold — NO shorts!)
  const eligibleSignals = activeSignals
    .filter((sig) => {
      const sym = sig.symbol.toUpperCase();
      if (!isAllowedSymbol(sym)) return false;
      if (sig.side !== "LONG") return false;
      if (openSymbolsSet.has(sym) || freedSymbols.has(sym)) return false;
      if (sig.signalScore < 60) return false;
      return true;
    })
    .sort((a, b) => {
      if (b.signalScore !== a.signalScore) return b.signalScore - a.signalScore;
      return b.wilsonWinRatePct - a.wilsonWinRatePct;
    });

  // 2) Opportunity Rotation: only swap stagnant laggard for an elite setup (score >= 76)
  if (remainingSlots === 0 && eligibleSignals.length > 0) {
    const topSig = eligibleSignals[0];
    if (topSig.signalScore >= 76) {
      const twentyFourHoursMs = 24 * 60 * 60_000;
      const laggards = remainingOpen
        .filter(
          (p) =>
            nowMs - p.openedAtMs > twentyFourHoursMs &&
            p.unrealizedPnlPct < 0.8 &&
            p.signalScore + 18 <= topSig.signalScore,
        )
        .sort((a, b) => a.unrealizedPnlPct - b.unrealizedPnlPct);

      if (laggards.length > 0) {
        const victim = laggards[0];
        const vSym = victim.symbol.toUpperCase();
        closes.push({
          positionId: victim.id,
          symbol: vSym,
          side: victim.side,
          exitPrice: regimes[vSym]?.currentPrice || victim.currentPrice,
          reason: "ROTATION",
          detail: `Rotación hacia oportunidad de mayor calidad (${topSig.symbol} score ${topSig.signalScore} vs ${victim.signalScore}).`,
        });
        closedIds.add(victim.id);
        openSymbolsSet.delete(vSym);
        freedSymbols.add(vSym);
        remainingSlots = 1;
      }
    }
  }

  const opens: PlannedOpen[] = [];
  const pickedSymbols = new Set<string>();
  const targetTicketUsd = equityUsd * (allocationPct / 100);
  const minLegacyOrderUsd = Math.max(1, Math.min(50, equityUsd * 0.005));
  // Gradual deployment: never spend everything at once (max 2 buys per cycle)
  let cycleBuysBudget = Math.min(2, remainingSlots);

  const tryReserveCash = (): boolean => {
    if (deployableCash < minLegacyOrderUsd) return false;
    const alloc = Math.min(deployableCash, targetTicketUsd);
    if (alloc < minLegacyOrderUsd) return false;
    deployableCash -= alloc;
    cashBalance -= alloc;
    return true;
  };

  // 3) Layer A — Validated Radar Signals (strictly within deployable cash reserve)
  for (const sig of eligibleSignals) {
    if (cycleBuysBudget <= 0 || remainingSlots <= 0) break;
    const sym = sig.symbol.toUpperCase();
    if (pickedSymbols.has(sym) || openSymbolsSet.has(sym)) continue;
    if (!tryReserveCash()) break;

    const lev = 1;
    opens.push({
      signalKey: sig.signalKey,
      symbol: sym,
      market: sig.market,
      timeframe: sig.timeframe,
      patternId: sig.patternId,
      patternName: sig.patternName,
      side: "LONG",
      entryPrice: sig.currentPrice,
      stopLoss: 0,
      takeProfit: 0,
      leverage: lev,
      signalScore: sig.signalScore,
      priceVenue: sig.liveVenue,
      sourceWinRatePct: sig.winRatePct,
      sourceWilsonPct: sig.wilsonWinRatePct,
      source: "RADAR_SIGNAL",
      actionReason: `Oportunidad de compra (${sig.patternName}, acierto ${sig.winRatePct.toFixed(0)}%) — Buy & Hold sin techo fijo.`,
    });
    pickedSymbols.add(sym);
    openSymbolsSet.add(sym);
    remainingSlots--;
    cycleBuysBudget--;
  }

  // 4) Layer B — Disciplined Pullback Opportunity Zone (NEVER chases overbought rallies)
  if (cycleBuysBudget > 0 && remainingSlots > 0 && deployableCash >= minLegacyOrderUsd) {
    const candidates: Array<{ reg: AssetRegimeSnapshot; score: number }> = [];

    for (const reg of Object.values(regimes)) {
      const sym = reg.symbol.toUpperCase();
      if (!isAllowedSymbol(sym)) continue;
      if (openSymbolsSet.has(sym) || pickedSymbols.has(sym) || freedSymbols.has(sym)) continue;
      if (!reg.atr || reg.atr <= 0 || reg.currentPrice <= 0) continue;

      const rsi = reg.rsi14 ?? 50;
      const nearEma50 =
        reg.ema50 !== null &&
        reg.currentPrice <= reg.ema50 * 1.02 &&
        reg.currentPrice >= reg.ema50 * 0.94;
      const aboveEma200 = reg.ema200 === null || reg.currentPrice >= reg.ema200 * 0.97;

      // Only consider genuine pullback opportunities (healthy long-term structure + calm RSI)
      if (aboveEma200 && nearEma50 && rsi >= 32 && rsi <= 52 && reg.ret20Pct <= 4) {
        const score = Math.round(clamp(68 + (52 - rsi) * 0.8, 60, 82));
        candidates.push({ reg, score });
      }
    }

    candidates.sort((a, b) => b.score - a.score);

    for (const cand of candidates) {
      if (cycleBuysBudget <= 0 || remainingSlots <= 0) break;
      if (!tryReserveCash()) break;

      const { reg, score } = cand;
      const slDist = Math.max(reg.currentPrice * 0.025, (reg.atr ?? 0) * 2.0);
      const tpDist = Math.max(reg.currentPrice * 0.06, (reg.atr ?? 0) * 4.2);

      opens.push({
        signalKey: `pullback:${reg.symbol}:LONG:${dateKey}`,
        symbol: reg.symbol,
        market: reg.market,
        timeframe: reg.timeframe,
        patternId: "opportunity_pullback_entry",
        patternName: "Compra en Retroceso (Buy & Hold)",
        side: "LONG",
        entryPrice: reg.currentPrice,
        stopLoss: 0,
        takeProfit: 0,
        leverage: 1,
        signalScore: score,
        priceVenue: reg.liveVenue,
        sourceWinRatePct: 60,
        sourceWilsonPct: 53,
        source: "OPPORTUNITY_ZONE",
        actionReason: `Retroceso atractivo cerca de EMA 50 (RSI ${(reg.rsi14 ?? 50).toFixed(0)}) — acumular y mantener.`,
      });
      pickedSymbols.add(reg.symbol);
      openSymbolsSet.add(reg.symbol);
      remainingSlots--;
      cycleBuysBudget--;
    }
  }

  const preservedCashUsd = Math.round(cashBalance * 100) / 100;
  const preservedCashPct =
    equityUsd > 0 ? Math.round((cashBalance / equityUsd) * 1000) / 10 : 100;

  // Clear Spanish summary emphasizing cash discipline and waiting for price targets
  const parts: string[] = [];
  if (closes.length > 0) {
    parts.push(`Vendió ${closes.map((c) => c.symbol).join(", ")}`);
  }
  if (opens.length > 0) {
    parts.push(
      `Compró ${opens.map((o) => `${o.symbol}${o.leverage && o.leverage > 1 ? ` x${o.leverage}` : ""}`).join(", ")}`,
    );
  }

  let summary = "";
  if (parts.length > 0) {
    summary = `${parts.join(" · ")} · Liquidez restante: ${preservedCashPct.toFixed(0)}%.`;
  } else if (deployableCash < minLegacyOrderUsd && remainingOpen.length > 0) {
    summary = `HOLD: Reserva de liquidez protegida (${preservedCashPct.toFixed(0)}% USD, piso ${minCashReservePct}%). Manteniendo ${remainingOpen.length} posición(es).`;
  } else if (remainingOpen.length === 0) {
    summary = `HOLD: Sin oportunidades en precio objetivo — preservando ${preservedCashPct.toFixed(0)}% en liquidez USD.`;
  } else {
    summary = `HOLD: Esperando mejores precios de entrada (${preservedCashPct.toFixed(0)}% USD disponible).`;
  }

  return { closes, opens, summary, preservedCashUsd, preservedCashPct };
}

export async function runAutonomousPortfoliosEngine(
  signals: RadarSignal[],
  regimes: Record<string, AssetRegimeSnapshot>,
  targetAccountId?: string,
): Promise<{
  totalOpened: number;
  totalClosed: number;
  openedSymbols: string[];
}> {
  await ensurePresetPortfolios();
  await syncAllPortfolios({ syncPrices: true });

  const accounts = await prisma.paperAccount.findMany({
    where: targetAccountId
      ? { id: targetAccountId }
      : { autoFollowEnabled: true },
  });

  const livePriceMap: Record<string, { price: number; venue: string }> = {};
  for (const [sym, reg] of Object.entries(regimes)) {
    livePriceMap[sym.toUpperCase()] = { price: reg.currentPrice, venue: reg.liveVenue };
  }

  let totalOpened = 0;
  let totalClosed = 0;
  const openedSymbols: string[] = [];
  const fourHoursAgo = new Date(Date.now() - 4 * 60 * 60_000);

  for (const acc of accounts) {
    try {
      await checkAndRolloverPortfolioYear(acc.id, livePriceMap);

      const openRows = await prisma.paperPosition.findMany({
        where: { accountId: acc.id, status: "OPEN" },
      });

      let invested = 0;
      for (const p of openRows) {
        invested += Math.max(0, p.allocatedUsd + p.unrealizedPnlUsd);
      }
      const equityUsd = acc.cashBalance + invested;

      const plan = decidePortfolioActions({
        config: {
          id: acc.id,
          symbols: parseSymbolsJson(acc.symbolsJson),
          allowShorts: acc.allowShorts,
          riskProfile: acc.riskProfile,
          investorStrategy: acc.investorStrategy,
          minCashReservePct: acc.minCashReservePct,
          cashBalance: acc.cashBalance,
          equityUsd,
          allocationPct: acc.allocationPct,
          maxOpenPositions: acc.maxOpenPositions,
          maxLeverage: acc.maxLeverage,
          autoLeverage: acc.autoLeverage,
        },
        openPositions: openRows.map((p) => ({
          id: p.id,
          symbol: p.symbol,
          side: p.side as "LONG" | "SHORT",
          patternId: p.patternId,
          signalScore: p.signalScore,
          currentPrice: p.currentPrice,
          unrealizedPnlPct: p.unrealizedPnlPct,
          openedAtMs: p.openedAt.getTime(),
        })),
        activeSignals: signals,
        regimes,
      });

      const executedCloses: PlannedClose[] = [];
      for (const c of plan.closes) {
        const posMarket = (openRows.find((p) => p.id === c.positionId)?.market ?? inferSymbolMarket(c.symbol)) as MarketType;
        if (!isRegularMarketOpen(posMarket).isOpen) continue;
        try {
          await closePaperPosition(c.positionId, c.exitPrice, c.reason);
          executedCloses.push(c);
          totalClosed++;
        } catch {
          // ignore race condition
        }
      }

      const executedOpens: PlannedOpen[] = [];
      for (const o of plan.opens) {
        if (!isRegularMarketOpen(o.market).isOpen) continue;
        try {
          await openPaperPosition(
            {
              signalKey: o.signalKey,
              symbol: o.symbol,
              market: o.market,
              timeframe: o.timeframe,
              patternId: o.patternId,
              patternName: o.patternName,
              side: o.side,
              entryPrice: o.entryPrice,
              stopLoss: o.stopLoss,
              takeProfit: o.takeProfit,
              leverage: o.leverage,
              signalScore: o.signalScore,
              priceVenue: o.priceVenue,
              sourceWinRatePct: o.sourceWinRatePct,
              sourceWilsonPct: o.sourceWilsonPct,
              enforceCashReserve: true,
            },
            acc.id,
          );
          executedOpens.push(o);
          totalOpened++;
          openedSymbols.push(
            o.leverage && o.leverage > 1 ? `${o.symbol} x${o.leverage}` : o.symbol,
          );
        } catch {
          // Skip duplicates / max positions / cash reserve limit gracefully
        }
      }

      const updatedEquityUsd = await computeCurrentEquityAndRecordSnapshot(acc.id, false);

      for (const c of executedCloses) {
        await prisma.portfolioDecisionLog.create({
          data: {
            accountId: acc.id,
            action: c.reason === "ROTATION" ? "ROTATE" : "SELL",
            symbol: c.symbol,
            side: c.side,
            reason: c.detail,
            equityUsd: updatedEquityUsd,
          },
        });
      }

      for (const o of executedOpens) {
        await prisma.portfolioDecisionLog.create({
          data: {
            accountId: acc.id,
            action: "BUY",
            symbol: o.symbol,
            side: o.side,
            reason: o.actionReason,
            equityUsd: updatedEquityUsd,
          },
        });
      }

      if (executedCloses.length === 0 && executedOpens.length === 0) {
        const lastLog = await prisma.portfolioDecisionLog.findFirst({
          where: { accountId: acc.id },
          orderBy: { createdAt: "desc" },
        });
        const isDuplicateHold =
          lastLog &&
          lastLog.action === "HOLD" &&
          lastLog.reason === plan.summary &&
          lastLog.createdAt > fourHoursAgo;
        if (!isDuplicateHold) {
          await prisma.portfolioDecisionLog.create({
            data: {
              accountId: acc.id,
              action: "HOLD",
              reason: plan.summary,
              equityUsd: updatedEquityUsd,
            },
          });
        }
      }

      const summaryText =
        executedCloses.length > 0 || executedOpens.length > 0
          ? [
              executedCloses.length > 0
                ? `Vendió ${executedCloses.map((c) => c.symbol).join(", ")}`
                : "",
              executedOpens.length > 0
                ? `Compró ${executedOpens.map((o) => o.symbol).join(", ")}`
                : "",
              `Liquidez ~${plan.preservedCashPct.toFixed(0)}%`,
            ]
              .filter(Boolean)
              .join(" · ")
          : plan.summary;

      await prisma.paperAccount.update({
        where: { id: acc.id },
        data: {
          lastDecisionAt: new Date(),
          lastDecisionSummary: summaryText,
        },
      });
    } catch (err) {
      console.error(`[Autonomous Engine] Error en cartera ${acc.id}:`, err);
    }
  }

  return { totalOpened, totalClosed, openedSymbols };
}

// =============================================================================
// Institutional Low-Turnover Buy & Hold Live Engine (2026 ongoing & 2027+ live)
// =============================================================================

export interface InstitutionalAssetEvalInput {
  symbol: string;
  market: MarketType;
  assetClass?: "BOND" | "ETF" | "STOCK" | "COMMODITY" | "CRYPTO";
  qualityTier: QualityTier;
  idealDipMinPct: number;
  currentPrice: number;
  liveVenue: string;
  rsi14: number;
  evaluation: BarOpportunityEvaluation;
}

export interface InstitutionalOpenPositionView {
  id: string;
  symbol: string;
  avgEntryPrice: number;
  currentPrice: number;
  allocatedUsd: number;
  unrealizedPnlUsd: number;
  openedAtMs: number;
  lastBuyAtMs: number;
  lastTrimAtMs?: number;
}

export interface InstitutionalPlannedClose {
  positionId: string;
  symbol: string;
  exitPrice: number;
  sellPct: number; // 20 for rare overweight trim, 100 for quarterly rotation
  reason: "PARTIAL_TRIM" | "ROTATION";
  detail: string;
}

export interface InstitutionalPlannedOpen {
  symbol: string;
  market: MarketType;
  entryPrice: number;
  liveVenue: string;
  allocatedUsd: number;
  minCashFloorPct: number;
  compounderScore: number;
  reason: string;
  kind: "REAL_DIP" | "CORE_BUILD" | "QUARTERLY_ROTATION";
}

export interface InstitutionalLivePlan {
  closes: InstitutionalPlannedClose[];
  opens: InstitutionalPlannedOpen[];
  summary: string;
}

/**
 * Pure low-turnover institutional Buy & Hold decision planner for live execution.
 * Mirrors `simulatePortfolioOpportunities` without fixed TP, -20% panic exits, or 20-day churn.
 */
export function decideInstitutionalLiveActions(input: {
  symbolsCount: number;
  cashUsd: number;
  equityUsd: number;
  peakEquityUsd: number;
  minCashReservePct: number;
  riskProfile?: string;
  investorStrategy?: string;
  openPositions: InstitutionalOpenPositionView[];
  evals: InstitutionalAssetEvalInput[];
  lastCoreBuyAtMs?: number;
  lastRotationAtMs?: number;
  cycleStartedAtMs?: number;
  nowMs?: number;
}): InstitutionalLivePlan {
  const {
    symbolsCount,
    cashUsd,
    equityUsd,
    peakEquityUsd,
    minCashReservePct,
    riskProfile = "MODERADO",
    investorStrategy = "BALANCED_QUANT",
    openPositions,
    evals,
    lastCoreBuyAtMs = 0,
    lastRotationAtMs = 0,
    cycleStartedAtMs = 0,
  } = input;
  const nowMs = input.nowMs ?? Date.now();
  const DAY_MS = 86_400_000;

  const closes: InstitutionalPlannedClose[] = [];
  const opens: InstitutionalPlannedOpen[] = [];

  if (evals.length === 0 || equityUsd <= 0) {
    return {
      closes,
      opens,
      summary: "HOLD: Sin datos de mercado suficientes en este ciclo.",
    };
  }

  const totalAssets = Math.max(symbolsCount, evals.length);
  const coreHoldingsCount =
    totalAssets <= 6
      ? totalAssets
      : Math.min(totalAssets, Math.max(6, Math.ceil(totalAssets * 0.65)));

  const tacticalReservePct = Math.max(12, Math.min(30, minCashReservePct || 18));
  const coreTargetPct = 100 - tacticalReservePct;
  const isConservative = riskProfile === "CONSERVADOR";
  const emergencyFloorPct = isConservative
    ? Math.max(8, Math.round(tacticalReservePct * 0.45))
    : riskProfile === "MODERADO"
      ? 5
      : 3;
  const hasEquityBucket = evals.some(
    (e) => (e.assetClass ?? "STOCK") === "STOCK" || (e.assetClass ?? "STOCK") === "ETF",
  );
  const maxSingleCoreWeightPct =
    totalAssets === 1
      ? coreTargetPct
      : totalAssets <= 3
        ? Math.min(50, coreTargetPct / totalAssets + 14)
        : Math.min(36, coreTargetPct / coreHoldingsCount + 14);
  const hardSingleMaxPct = totalAssets === 1 ? 97 : totalAssets <= 3 ? 65 : 42;

  const reserveFloorUsd = equityUsd * (tacticalReservePct / 100);
  const emergencyFloorUsd = equityUsd * (emergencyFloorPct / 100);
  const minOrderUsd = Math.max(1, Math.min(80, equityUsd * 0.008));
  const portfolioDdPct =
    peakEquityUsd > 0 ? ((peakEquityUsd - equityUsd) / peakEquityUsd) * 100 : 0;

  const openBySym = new Map(openPositions.map((p) => [p.symbol.toUpperCase(), p]));
  const evalBySym = new Map(evals.map((e) => [e.symbol.toUpperCase(), e]));
  const markVal = (p: InstitutionalOpenPositionView) =>
    Math.max(0, p.allocatedUsd + p.unrealizedPnlUsd);

  const soldSymbols = new Set<string>();
  let simulatedCash = cashUsd;

  // 1) RARE OVERWEIGHT TRIM (20%) — only in diversified portfolios (>=4 assets), weight >=42% & RSI >=80
  if (totalAssets >= 4) {
    for (const pos of openPositions) {
      const evInput = evalBySym.get(pos.symbol.toUpperCase());
      if (!evInput) continue;
      const holdingDays = (nowMs - pos.openedAtMs) / DAY_MS;
      const sinceTrimDays = pos.lastTrimAtMs ? (nowMs - pos.lastTrimAtMs) / DAY_MS : 999;
      const posWeightPct = (markVal(pos) / equityUsd) * 100;

      if (
        holdingDays >= 60 &&
        sinceTrimDays >= 63 &&
        posWeightPct >= 42 &&
        evInput.rsi14 >= 80
      ) {
        const trimValue = markVal(pos) * 0.2;
        closes.push({
          positionId: pos.id,
          symbol: pos.symbol,
          exitPrice: evInput.currentPrice,
          sellPct: 20,
          reason: "PARTIAL_TRIM",
          detail: `Recorte de sobrepeso 20% (${posWeightPct.toFixed(0)}% de la cartera, RSI ${evInput.rsi14.toFixed(0)}).`,
        });
        simulatedCash += trimValue;
      }
    }
  }

  // 2) QUARTERLY REVIEW — max 1 rotation per quarter (first 7 days of Jan/Apr/Jul/Oct, >=63d cooldown)
  const nowDate = new Date(nowMs);
  const monthUtc = nowDate.getUTCMonth(); // 0=Jan, 3=Apr, 6=Jul, 9=Oct
  const dayOfMonthUtc = nowDate.getUTCDate();
  const isQuarterWindow =
    [0, 3, 6, 9].includes(monthUtc) && dayOfMonthUtc <= 7;
  const daysSinceRotation = lastRotationAtMs ? (nowMs - lastRotationAtMs) / DAY_MS : 999;
  const daysSinceCycleStart = cycleStartedAtMs ? (nowMs - cycleStartedAtMs) / DAY_MS : 999;

  if (
    isQuarterWindow &&
    daysSinceRotation >= 63 &&
    daysSinceCycleStart >= 63 &&
    openPositions.length >= 2 &&
    evals.length >= 4
  ) {
    const sortedScores = evals
      .map((e) => e.evaluation.compounderScore)
      .sort((a, b) => a - b);
    const q25Index = Math.max(0, Math.floor(sortedScores.length * 0.25));
    const bottomQuartileCutoff = sortedScores[q25Index];

    const victims = openPositions
      .filter((pos) => {
        const e = evalBySym.get(pos.symbol.toUpperCase());
        if (!e) return false;
        const ageDays = (nowMs - pos.openedAtMs) / DAY_MS;
        return (
          ageDays >= 90 &&
          !e.evaluation.aboveEma200 &&
          e.evaluation.ret126dPct < 0 &&
          e.evaluation.compounderScore <= bottomQuartileCutoff
        );
      })
      .sort(
        (a, b) =>
          (evalBySym.get(a.symbol.toUpperCase())?.evaluation.compounderScore ?? 0) -
          (evalBySym.get(b.symbol.toUpperCase())?.evaluation.compounderScore ?? 0),
      );

    if (victims.length > 0) {
      const victim = victims[0];
      const victimScore =
        evalBySym.get(victim.symbol.toUpperCase())?.evaluation.compounderScore ?? 0;

      const replacements = evals
        .filter((e) => {
          if (e.symbol.toUpperCase() === victim.symbol.toUpperCase()) return false;
          if (openBySym.has(e.symbol.toUpperCase())) return false;
          if (e.qualityTier === "B") return false;
          return (
            e.evaluation.aboveEma200 &&
            e.evaluation.ret126dPct > 0 &&
            e.rsi14 <= 65 &&
            e.evaluation.compounderScore >= victimScore + 20
          );
        })
        .sort((a, b) => b.evaluation.compounderScore - a.evaluation.compounderScore);

      if (replacements.length > 0) {
        const winner = replacements[0];
        const vPx =
          evalBySym.get(victim.symbol.toUpperCase())?.currentPrice ?? victim.currentPrice;
        closes.push({
          positionId: victim.id,
          symbol: victim.symbol,
          exitPrice: vPx,
          sellPct: 100,
          reason: "ROTATION",
          detail: `Rotación trimestral: ${winner.symbol} (${winner.evaluation.compounderScore} pts) supera a ${victim.symbol} (${victimScore} pts) por +${winner.evaluation.compounderScore - victimScore} pts.`,
        });
        soldSymbols.add(victim.symbol.toUpperCase());
        const freedUsd = markVal(victim);
        simulatedCash += freedUsd;
        const swapUsd = Math.round(
          Math.min(
            Math.max(0, simulatedCash - emergencyFloorUsd),
            equityUsd * (maxSingleCoreWeightPct / 100),
          ) * 100,
        ) / 100;

        if (swapUsd >= minOrderUsd) {
          opens.push({
            symbol: winner.symbol,
            market: winner.market,
            entryPrice: winner.currentPrice,
            liveVenue: winner.liveVenue,
            allocatedUsd: swapUsd,
            minCashFloorPct: 3,
            compounderScore: winner.evaluation.compounderScore,
            reason: `Rotación trimestral (+${winner.evaluation.compounderScore - victimScore} pts vs ${victim.symbol})`,
            kind: "QUARTERLY_ROTATION",
          });
          simulatedCash -= swapUsd;
        }
      }
    }
  }

  // 3A) REAL DIP DEPLOYMENT: unlock tactical reserve down to emergency floor ONLY on genuine healthy dips
  if (opens.length === 0) {
    const dipCandidates = evals
      .filter((e) => {
        if (soldSymbols.has(e.symbol.toUpperCase())) return false;
        if (e.qualityTier === "B") return false;
        const ac = e.assetClass ?? "STOCK";
        const isAltInConservative =
          isConservative && hasEquityBucket && (ac === "CRYPTO" || ac === "COMMODITY");
        const maxAssetCapPct = isAltInConservative ? 12 : hardSingleMaxPct;

        const triggeredDip =
          e.evaluation.isRealMarketDip ||
          (portfolioDdPct >= 10 &&
            e.evaluation.aboveEma200 &&
            (e.rsi14 <= 48 ||
              e.evaluation.drawdownFrom52wHighPct >= e.idealDipMinPct * 0.75));
        if (!triggeredDip) return false;

        const existing = openBySym.get(e.symbol.toUpperCase());
        if (existing) {
          const daysSinceLastBuy = (nowMs - existing.lastBuyAtMs) / DAY_MS;
          const weightPct = (markVal(existing) / equityUsd) * 100;
          return (
            daysSinceLastBuy >= 15 &&
            weightPct < maxAssetCapPct &&
            e.currentPrice <= existing.avgEntryPrice * 0.98
          );
        }
        return openPositions.length < Math.min(totalAssets, coreHoldingsCount + 2);
      })
      .sort((a, b) => {
        if (b.evaluation.pillars.entryPriceScore !== a.evaluation.pillars.entryPriceScore) {
          return b.evaluation.pillars.entryPriceScore - a.evaluation.pillars.entryPriceScore;
        }
        return b.evaluation.compounderScore - a.evaluation.compounderScore;
      });

    if (dipCandidates.length > 0 && simulatedCash > emergencyFloorUsd + minOrderUsd) {
      const top = dipCandidates[0];
      const topAc = top.assetClass ?? "STOCK";
      const isAltInConservative =
        isConservative && hasEquityBucket && (topAc === "CRYPTO" || topAc === "COMMODITY");
      const maxAssetCapPct = isAltInConservative ? 12 : hardSingleMaxPct;
      const existing = openBySym.get(top.symbol.toUpperCase());
      const curWeightUsd = existing ? markVal(existing) : 0;
      const roomUsd = Math.max(0, equityUsd * (maxAssetCapPct / 100) - curWeightUsd);
      const tranchePct =
        totalAssets === 1
          ? 30
          : Math.min(isAltInConservative ? 10 : 18, Math.max(8, tacticalReservePct * 0.6));
      const allocUsd =
        Math.round(
          Math.min(
            simulatedCash - emergencyFloorUsd,
            roomUsd,
            equityUsd * (tranchePct / 100),
          ) * 100,
        ) / 100;

      if (allocUsd >= minOrderUsd) {
        opens.push({
          symbol: top.symbol,
          market: top.market,
          entryPrice: top.currentPrice,
          liveVenue: top.liveVenue,
          allocatedUsd: allocUsd,
          minCashFloorPct: emergencyFloorPct,
          compounderScore: top.evaluation.compounderScore,
          reason: existing
            ? `Acumulación en caída real (-${top.evaluation.drawdownFrom52wHighPct.toFixed(0)}% máx. 52s)`
            : `Compra en caída real (-${top.evaluation.drawdownFrom52wHighPct.toFixed(0)}% máx. 52s)`,
          kind: "REAL_DIP",
        });
      }
    }
  }

  // 3B) CALM CORE BUILD: fill top `coreHoldingsCount` leaders up to Core budget (~70%-88%), >=2d spacing
  const daysSinceCoreBuy = lastCoreBuyAtMs ? (nowMs - lastCoreBuyAtMs) / DAY_MS : 999;
  if (
    opens.length === 0 &&
    simulatedCash > reserveFloorUsd + minOrderUsd &&
    daysSinceCoreBuy >= 2
  ) {
    const rankedPool = evals
      .slice()
      .sort((a, b) => b.evaluation.compounderScore - a.evaluation.compounderScore);

    let coreLeaders = rankedPool
      .filter((e) => e.evaluation.isCoreEligible && !soldSymbols.has(e.symbol.toUpperCase()))
      .slice(0, coreHoldingsCount);

    if (coreLeaders.length === 0 && openPositions.length === 0) {
      coreLeaders = rankedPool
        .filter((e) => e.rsi14 <= 68 && !soldSymbols.has(e.symbol.toUpperCase()))
        .slice(0, coreHoldingsCount);
    }

    if (coreLeaders.length > 0) {
      const bucketOf = (e: InstitutionalAssetEvalInput): "EQUITY" | "BOND" | "ALT" => {
        const ac = e.assetClass ?? "STOCK";
        if (ac === "BOND") return "BOND";
        if (ac === "COMMODITY" || ac === "CRYPTO") return "ALT";
        return "EQUITY";
      };
      const buckets = new Set(coreLeaders.map(bucketOf));
      let targetSharesPct: number[];

      if (buckets.size === 1) {
        const weights = coreLeaders.map((e) => {
          const qFactor = e.qualityTier === "A+" ? 1.2 : e.qualityTier === "A" ? 1.0 : 0.75;
          const volFactor = 1 / Math.sqrt(Math.max(8, e.evaluation.annualizedVolPct));
          return qFactor * volFactor;
        });
        const weightSum = weights.reduce((a, b) => a + b, 0) || 1;
        targetSharesPct = weights.map((w) => (w / weightSum) * coreTargetPct);
      } else {
        let baseBucketPct: Record<"EQUITY" | "BOND" | "ALT", number>;
        if (investorStrategy === "ANTONACCI_MOMENTUM") {
          const eqLeaders = coreLeaders.filter((l) => bucketOf(l) === "EQUITY");
          const eqHealthy =
            eqLeaders.length > 0 &&
            eqLeaders.filter((l) => l.evaluation.aboveEma200 && l.evaluation.ret126dPct > 0)
              .length >= Math.ceil(eqLeaders.length / 2);
          baseBucketPct = eqHealthy
            ? { EQUITY: 0.75, BOND: 0.2, ALT: 0.05 }
            : { EQUITY: 0.25, BOND: 0.7, ALT: 0.05 };
        } else if (investorStrategy === "DALIO_ALL_WEATHER" || isConservative) {
          baseBucketPct = { EQUITY: 0.6, BOND: 0.3, ALT: 0.1 };
        } else {
          baseBucketPct = { EQUITY: 0.75, BOND: 0.15, ALT: 0.1 };
        }
        let presentSum = 0;
        for (const b of buckets) presentSum += baseBucketPct[b];
        if (presentSum <= 0) presentSum = 1;
        const rawByBucket = { EQUITY: 0, BOND: 0, ALT: 0 };
        const itemRaw = coreLeaders.map((e) => {
          const qFactor = e.qualityTier === "A+" ? 1.2 : e.qualityTier === "A" ? 1.0 : 0.75;
          const val = (Math.max(20, e.evaluation.compounderScore) * qFactor) / Math.sqrt(Math.max(8, e.evaluation.annualizedVolPct));
          rawByBucket[bucketOf(e)] += val;
          return val;
        });
        targetSharesPct = coreLeaders.map((e, idx) => {
          const b = bucketOf(e);
          return (itemRaw[idx] / (rawByBucket[b] || 1)) * ((baseBucketPct[b] / presentSum) * coreTargetPct);
        });
      }

      let bestTarget: { evInput: InstitutionalAssetEvalInput; deficitUsd: number } | null = null;
      for (let k = 0; k < coreLeaders.length; k++) {
        const evInput = coreLeaders[k];
        const ac = evInput.assetClass ?? "STOCK";
        const isAltInConservative =
          isConservative && hasEquityBucket && (ac === "CRYPTO" || ac === "COMMODITY");
        const cappedSharePct = Math.min(
          isAltInConservative ? 12 : maxSingleCoreWeightPct,
          targetSharesPct[k],
        );
        const targetUsd = equityUsd * (cappedSharePct / 100);
        const existing = openBySym.get(evInput.symbol.toUpperCase());
        const heldUsd = existing ? markVal(existing) : 0;
        const deficitUsd = targetUsd - heldUsd;

        const daysSinceLastBuy = existing ? (nowMs - existing.lastBuyAtMs) / DAY_MS : 999;
        if (existing && daysSinceLastBuy < 10) continue;
        if (deficitUsd < equityUsd * 0.03) continue;

        if (!bestTarget || deficitUsd > bestTarget.deficitUsd) {
          bestTarget = { evInput, deficitUsd };
        }
      }

      if (bestTarget) {
        const maxStepPct = totalAssets === 1 ? 28 : Math.max(12, maxSingleCoreWeightPct);
        const allocUsd =
          Math.round(
            Math.min(
              simulatedCash - reserveFloorUsd,
              bestTarget.deficitUsd,
              equityUsd * (maxStepPct / 100),
            ) * 100,
          ) / 100;

        if (allocUsd >= minOrderUsd) {
          const existing = openBySym.get(bestTarget.evInput.symbol.toUpperCase());
          opens.push({
            symbol: bestTarget.evInput.symbol,
            market: bestTarget.evInput.market,
            entryPrice: bestTarget.evInput.currentPrice,
            liveVenue: bestTarget.evInput.liveVenue,
            allocatedUsd: allocUsd,
            minCashFloorPct: tacticalReservePct,
            compounderScore: bestTarget.evInput.evaluation.compounderScore,
            reason: existing
              ? `Completando Core (${bestTarget.evInput.qualityTier} · Score ${bestTarget.evInput.evaluation.compounderScore})`
              : `Core ${bestTarget.evInput.qualityTier} · Study ${bestTarget.evInput.evaluation.compounderScore}/100`,
            kind: "CORE_BUILD",
          });
        }
      }
    }
  }

  const parts: string[] = [];
  if (closes.length > 0) {
    parts.push(
      closes
        .map((c) => (c.sellPct < 100 ? `Recortó 20% ${c.symbol}` : `Rotó ${c.symbol}`))
        .join(", "),
    );
  }
  if (opens.length > 0) {
    parts.push(`Compró ${opens.map((o) => o.symbol).join(", ")}`);
  }

  const cashPct = equityUsd > 0 ? Math.round((cashUsd / equityUsd) * 100) : 100;
  const summary =
    parts.length > 0
      ? `${parts.join(" · ")} (Buy & Hold institucional).`
      : `HOLD: Núcleo compuesto (${openPositions.length} activas) · Liquidez ${cashPct}% protegida para caídas reales.`;

  return { closes, opens, summary };
}

/**
 * Runs the low-turnover institutional Buy & Hold engine across all enabled portfolios
 * (or a single portfolio). Shared by `/api/portfolios/rebalance` and `/api/cron/tick?scan=1`.
 */
export async function runInstitutionalLiveEngine(targetAccountId?: string): Promise<{
  totalOpened: number;
  totalClosed: number;
  openedSymbols: string[];
  scannedSymbols: number;
  elapsedMs: number;
  usaMarketOpen: boolean;
  usaSessionLabel: string;
  deferredCount: number;
}> {
  const startedAt = Date.now();
  const usaStatus = isRegularMarketOpen("USA");
  let deferredCount = 0;
  await ensurePresetPortfolios();
  await syncAllPortfolios({ syncPrices: true });

  const accounts = await prisma.paperAccount.findMany({
    where: targetAccountId ? { id: targetAccountId } : { autoFollowEnabled: true },
    orderBy: [{ isPreset: "desc" }, { createdAt: "asc" }],
  });

  if (accounts.length === 0) {
    return {
      totalOpened: 0,
      totalClosed: 0,
      openedSymbols: [],
      scannedSymbols: 0,
      elapsedMs: Date.now() - startedAt,
      usaMarketOpen: usaStatus.isOpen,
      usaSessionLabel: usaStatus.label,
      deferredCount: 0,
    };
  }

  const symbolSet = new Set<string>();
  for (const acc of accounts) {
    const syms = parseSymbolsJson(acc.symbolsJson);
    const effective = syms.length > 0 ? syms.slice(0, 15) : DEFAULT_GLOBAL_UNIVERSE;
    for (const s of effective) symbolSet.add(s.trim().toUpperCase());
  }

  const allSymbols = Array.from(symbolSet);
  const fromDate = new Date(Date.now() - 420 * 86_400_000).toISOString().slice(0, 10);
  const toDate = new Date().toISOString().slice(0, 10);

  const liveQuotes = await fetchLivePricesWithVenue(
    allSymbols.map((symbol) => ({ symbol, market: inferSymbolMarket(symbol) })),
  ).catch(() => ({} as Record<string, { price: number; venue: string }>));

  const dataMap = new Map<
    string,
    {
      symbol: string;
      market: MarketType;
      candles: Candle[];
      ctx: ReturnType<typeof precomputeOpportunityContext>;
    }
  >();

  const BATCH_SIZE = 8;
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
          if (hist.candles.length < 60) return null;
          return {
            symbol: sym,
            market,
            candles: hist.candles,
            ctx: precomputeOpportunityContext(hist.candles),
          };
        } catch {
          return null;
        }
      }),
    );
    for (const item of settled) {
      if (item) dataMap.set(item.symbol, item);
    }
  }

  let totalOpened = 0;
  let totalClosed = 0;
  const openedSymbols: string[] = [];

  // Sequential per-account loop (Postgres connection_limit=1 safe)
  for (const acc of accounts) {
    try {
      await checkAndRolloverPortfolioYear(acc.id, liveQuotes);

      const openRows = await prisma.paperPosition.findMany({
        where: { accountId: acc.id, status: "OPEN" },
      });
      const lastSnapPeak = await prisma.paperEquitySnapshot.aggregate({
        where: { accountId: acc.id },
        _max: { equityUsd: true },
      });
      const lastBuyLog = await prisma.portfolioDecisionLog.findFirst({
        where: { accountId: acc.id, action: "BUY" },
        orderBy: { createdAt: "desc" },
      });
      const lastRotateLog = await prisma.portfolioDecisionLog.findFirst({
        where: { accountId: acc.id, action: "ROTATE" },
        orderBy: { createdAt: "desc" },
      });

      let invested = 0;
      for (const p of openRows) {
        invested += Math.max(0, p.allocatedUsd + p.unrealizedPnlUsd);
      }
      const equityUsd = acc.cashBalance + invested;
      const peakEquityUsd = Math.max(
        acc.initialBalance,
        equityUsd,
        lastSnapPeak._max.equityUsd ?? equityUsd,
      );

      const syms = parseSymbolsJson(acc.symbolsJson);
      const effective = syms.length > 0 ? syms.slice(0, 15) : DEFAULT_GLOBAL_UNIVERSE;

      const evals: InstitutionalAssetEvalInput[] = [];
      for (const symRaw of effective) {
        const sym = symRaw.trim().toUpperCase();
        const d = dataMap.get(sym);
        if (!d || d.candles.length < 60) continue;
        const idx = d.candles.length - 1;
        const quote = liveQuotes[sym];
        const livePrice = quote?.price && quote.price > 0 ? quote.price : d.candles[idx].close;
        const profile = getAssetProfile(sym, d.market);
        const evaluation = evaluateStrategyAtBar(
          idx,
          d.candles,
          d.ctx,
          profile.assetClass,
          (acc.investorStrategy as InvestorStrategyId) || "BALANCED_QUANT",
          livePrice,
          sym,
        );
        evals.push({
          symbol: sym,
          market: d.market,
          assetClass: profile.assetClass,
          qualityTier: profile.qualityTier,
          idealDipMinPct: profile.idealDipMinPct,
          currentPrice: livePrice,
          liveVenue:
            quote?.venue ?? (d.market === "CRYPTO" ? "BINANCE_24_7" : "YAHOO_MARKET"),
          rsi14: d.ctx.rsi14[idx] ?? 50,
          evaluation,
        });
      }

      const plan = decideInstitutionalLiveActions({
        symbolsCount: effective.length,
        cashUsd: acc.cashBalance,
        equityUsd,
        peakEquityUsd,
        minCashReservePct: acc.minCashReservePct ?? 20,
        riskProfile: acc.riskProfile,
        investorStrategy: acc.investorStrategy,
        openPositions: openRows.map((p) => ({
          id: p.id,
          symbol: p.symbol,
          avgEntryPrice: p.entryPrice,
          currentPrice: p.currentPrice,
          allocatedUsd: p.allocatedUsd,
          unrealizedPnlUsd: p.unrealizedPnlUsd,
          openedAtMs: p.openedAt.getTime(),
          lastBuyAtMs: p.updatedAt.getTime(),
        })),
        evals,
        lastCoreBuyAtMs: lastBuyLog?.createdAt.getTime() ?? 0,
        lastRotationAtMs: lastRotateLog?.createdAt.getTime() ?? 0,
        cycleStartedAtMs: acc.cycleStartedAt.getTime(),
      });

      const dateKey = new Date().toISOString().slice(0, 10);
      let deferredHere = 0;
      const executedCloses: InstitutionalPlannedClose[] = [];
      for (const c of plan.closes) {
        const posMarket = (openRows.find((p) => p.id === c.positionId)?.market ?? inferSymbolMarket(c.symbol)) as MarketType;
        if (!isRegularMarketOpen(posMarket).isOpen) {
          deferredHere++;
          deferredCount++;
          continue;
        }
        try {
          if (c.sellPct < 100) {
            await partialClosePaperPosition(c.positionId, c.exitPrice, c.sellPct, c.reason);
          } else {
            await closePaperPosition(c.positionId, c.exitPrice, c.reason);
          }
          executedCloses.push(c);
          totalClosed++;
        } catch {
          // ignore concurrent close
        }
      }

      const executedOpens: InstitutionalPlannedOpen[] = [];
      for (const o of plan.opens) {
        if (!isRegularMarketOpen(o.market).isOpen) {
          deferredHere++;
          deferredCount++;
          continue;
        }
        try {
          await openPaperPosition(
            {
              signalKey: `inst:${o.kind}:${o.symbol}:${dateKey}`,
              symbol: o.symbol,
              market: o.market,
              timeframe: "1d",
              patternId: "institutional_buy_hold",
              patternName: o.reason,
              side: "LONG",
              entryPrice: o.entryPrice,
              stopLoss: 0,
              takeProfit: 0,
              leverage: 1,
              signalScore: o.compounderScore,
              priceVenue: o.liveVenue,
              enforceCashReserve: true,
              customAllocatedUsd: o.allocatedUsd,
              minCashFloorPctOverride: o.minCashFloorPct,
            },
            acc.id,
          );
          executedOpens.push(o);
          totalOpened++;
          openedSymbols.push(o.symbol);
        } catch {
          // skip duplicate / cash reserve limit gracefully
        }
      }

      const updatedEq = await computeCurrentEquityAndRecordSnapshot(acc.id, false);
      for (const c of executedCloses) {
        await prisma.portfolioDecisionLog.create({
          data: {
            accountId: acc.id,
            action: c.reason === "ROTATION" ? "ROTATE" : "SELL",
            symbol: c.symbol,
            side: "LONG",
            reason: c.detail,
            equityUsd: updatedEq,
          },
        });
      }
      for (const o of executedOpens) {
        await prisma.portfolioDecisionLog.create({
          data: {
            accountId: acc.id,
            action: "BUY",
            symbol: o.symbol,
            side: "LONG",
            reason: `US$ ${Math.round(o.allocatedUsd)} a US$ ${o.entryPrice.toFixed(2)} — ${o.reason}`,
            equityUsd: updatedEq,
          },
        });
      }

      const decisionSummary =
        deferredHere > 0 && executedOpens.length === 0 && executedCloses.length === 0
          ? `Mercado EE.UU. cerrado (${usaStatus.label}) · ${deferredHere} operación(es) en espera para la apertura regular (09:30–16:00 ET).`
          : plan.summary;

      await prisma.paperAccount.update({
        where: { id: acc.id },
        data: {
          lastDecisionAt: new Date(),
          lastDecisionSummary: decisionSummary,
        },
      });
    } catch (err) {
      console.error(`[Institutional Engine] Error en cartera ${acc.id}:`, err);
    }
  }

  return {
    totalOpened,
    totalClosed,
    openedSymbols,
    scannedSymbols: allSymbols.length,
    elapsedMs: Date.now() - startedAt,
    usaMarketOpen: usaStatus.isOpen,
    usaSessionLabel: usaStatus.label,
    deferredCount,
  };
}
