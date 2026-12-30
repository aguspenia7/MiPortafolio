import { computeATR, computeEMA, computeRSI } from "@/lib/backtest/indicators";
import { prisma } from "@/lib/db";
import { RadarSignal } from "@/lib/radar/evaluator";
import { Candle, MarketType } from "@/lib/types";
import {
  OpenPaperPositionInput,
  checkAndRolloverPortfolioYear,
  closePaperPosition,
  computeCurrentEquityAndRecordSnapshot,
  ensurePresetPortfolios,
  openPaperPosition,
  syncAllPortfolios,
} from "./portfolio";
import {
  InvestorStrategyId,
  RiskProfile,
  getAnnualCycleProgress,
  parseSymbolsJson,
} from "./presets";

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
      meta.liveVenue ?? (meta.market === "CRYPTO" ? "BINANCE_24_7" : "HYPERLIQUID_24_7"),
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

  // Filter eligible validated Radar signals (score >= 60)
  const eligibleSignals = activeSignals
    .filter((sig) => {
      const sym = sig.symbol.toUpperCase();
      if (!isAllowedSymbol(sym)) return false;
      if (!config.allowShorts && sig.side === "SHORT") return false;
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
  // Gradual deployment: never spend everything at once (max 2 buys per cycle)
  let cycleBuysBudget = Math.min(2, remainingSlots);

  const tryReserveCash = (): boolean => {
    if (deployableCash < 50) return false;
    const alloc = Math.min(deployableCash, targetTicketUsd);
    if (alloc < 50) return false;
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

    const lev = resolveRadarLeverage(sig.recommendedLeverage, config);
    opens.push({
      signalKey: sig.signalKey,
      symbol: sym,
      market: sig.market,
      timeframe: sig.timeframe,
      patternId: sig.patternId,
      patternName: sig.patternName,
      side: sig.side,
      entryPrice: sig.currentPrice,
      stopLoss: sig.stopLoss,
      takeProfit: sig.takeProfit,
      leverage: lev,
      signalScore: sig.signalScore,
      priceVenue: sig.liveVenue,
      sourceWinRatePct: sig.winRatePct,
      sourceWilsonPct: sig.wilsonWinRatePct,
      source: "RADAR_SIGNAL",
      actionReason: `Oportunidad Radar ${sig.side} (${sig.patternName}, WR ${sig.winRatePct.toFixed(0)}%, score ${sig.signalScore}).`,
    });
    pickedSymbols.add(sym);
    openSymbolsSet.add(sym);
    remainingSlots--;
    cycleBuysBudget--;
  }

  // 4) Layer B — Disciplined Pullback Opportunity Zone (NEVER chases overbought rallies)
  if (cycleBuysBudget > 0 && remainingSlots > 0 && deployableCash >= 50) {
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
        patternName: "Retroceso en Zona Objetivo (EMA 50)",
        side: "LONG",
        entryPrice: reg.currentPrice,
        stopLoss: Math.max(reg.currentPrice * 0.82, reg.currentPrice - slDist),
        takeProfit: reg.currentPrice + tpDist,
        leverage: 1,
        signalScore: score,
        priceVenue: reg.liveVenue,
        sourceWinRatePct: 60,
        sourceWilsonPct: 53,
        source: "OPPORTUNITY_ZONE",
        actionReason: `Retroceso ordenado cerca de EMA 50 (RSI ${(reg.rsi14 ?? 50).toFixed(0)}) respetando reserva mínima de liquidez.`,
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
  } else if (deployableCash < 50 && remainingOpen.length > 0) {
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
