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
import { RiskProfile, getAnnualCycleProgress, parseSymbolsJson } from "./presets";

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
  source: "RADAR_SIGNAL" | "MOMENTUM_ROTATION";
}

export interface PortfolioDecisionPlan {
  closes: PlannedClose[];
  opens: PlannedOpen[];
  summary: string;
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

  // Overextension dampener to avoid chasing parabolic tops/bottoms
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
      ? 2
      : config.riskProfile === "MODERADO"
        ? 5
        : 10;
  const hardCap = Math.min(config.maxLeverage, profileCap);
  if (!config.autoLeverage) return Math.max(1, hardCap);
  return Math.max(1, Math.min(hardCap, Math.round(recommended)));
}

function resolveMomentumLeverage(config: PortfolioDecisionConfig): number {
  if (config.maxLeverage <= 1) return 1;
  if (config.riskProfile === "CONSERVADOR") return 1;
  if (config.riskProfile === "MODERADO") return Math.min(config.maxLeverage, 2);
  return Math.min(config.maxLeverage, 3);
}

/**
 * Pure autonomous decision planner for a single portfolio.
 * Combines Radar validated signals + Dual-Momentum rotation + defensive exits.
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

  const allowedSet =
    config.symbols.length > 0
      ? new Set(config.symbols.map((s) => s.trim().toUpperCase()))
      : null;

  const isAllowedSymbol = (sym: string) =>
    !allowedSet || allowedSet.has(sym.trim().toUpperCase());

  const closes: PlannedClose[] = [];
  const closedIds = new Set<string>();
  const freedSymbols = new Set<string>();

  // 1) Exit/Sell Decisions: opposite high-conviction Radar signal or broken momentum trend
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
        detail: `Señal contraria validada (${oppositeSig.side} ${oppositeSig.patternName}, score ${oppositeSig.signalScore}) — toma/protección de capital.`,
      });
      closedIds.add(pos.id);
      freedSymbols.add(sym);
      continue;
    }

    if (pos.patternId === "dual_momentum_rotator") {
      const reg = regimes[sym];
      if (reg) {
        const trendBroken =
          (pos.side === "LONG" && reg.trendScore < -15) ||
          (pos.side === "SHORT" && reg.trendScore > 15);
        if (trendBroken) {
          closes.push({
            positionId: pos.id,
            symbol: sym,
            side: pos.side,
            exitPrice: reg.currentPrice || pos.currentPrice,
            reason: "TREND_EXIT",
            detail: `Pérdida de tendencia (score ${reg.trendScore}) — rotación defensiva a liquidez.`,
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

  // Filter eligible Radar signals
  const eligibleSignals = activeSignals
    .filter((sig) => {
      const sym = sig.symbol.toUpperCase();
      if (!isAllowedSymbol(sym)) return false;
      if (!config.allowShorts && sig.side === "SHORT") return false;
      if (openSymbolsSet.has(sym) || freedSymbols.has(sym)) return false;
      return true;
    })
    .sort((a, b) => {
      if (b.signalScore !== a.signalScore) return b.signalScore - a.signalScore;
      return b.wilsonWinRatePct - a.wilsonWinRatePct;
    });

  // 2) Opportunity Rotation: if full, swap a stagnant laggard for a high-conviction signal
  if (remainingSlots === 0 && eligibleSignals.length > 0) {
    const topSig = eligibleSignals[0];
    if (topSig.signalScore >= 72) {
      const twelveHoursMs = 12 * 60 * 60_000;
      const laggards = remainingOpen
        .filter(
          (p) =>
            nowMs - p.openedAtMs > twelveHoursMs &&
            p.unrealizedPnlPct < 1.0 &&
            p.signalScore + 15 <= topSig.signalScore,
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
          detail: `Rotación hacia mejor oportunidad (${topSig.symbol} score ${topSig.signalScore} vs ${victim.signalScore}).`,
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

  // 3) Layer A — Validated Radar Signals
  for (const sig of eligibleSignals) {
    if (remainingSlots <= 0) break;
    const sym = sig.symbol.toUpperCase();
    if (pickedSymbols.has(sym) || openSymbolsSet.has(sym)) continue;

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
      actionReason: `Señal Radar ${sig.side} (${sig.patternName}, WR ${sig.winRatePct.toFixed(0)}%, score ${sig.signalScore}) x${lev}.`,
    });
    pickedSymbols.add(sym);
    openSymbolsSet.add(sym);
    remainingSlots--;
  }

  // 4) Layer B — Dual-Momentum Annual Rotator (fills open slots with strongest trending assets)
  if (remainingSlots > 0) {
    const candidates: Array<{ reg: AssetRegimeSnapshot; side: "LONG" | "SHORT"; absScore: number }> = [];

    for (const reg of Object.values(regimes)) {
      const sym = reg.symbol.toUpperCase();
      if (!isAllowedSymbol(sym)) continue;
      if (openSymbolsSet.has(sym) || pickedSymbols.has(sym) || freedSymbols.has(sym)) continue;
      if (!reg.atr || reg.atr <= 0 || reg.currentPrice <= 0) continue;

      const rsi = reg.rsi14 ?? 50;
      if (reg.trendScore >= 25 && rsi < 76) {
        candidates.push({ reg, side: "LONG", absScore: reg.trendScore });
      } else if (config.allowShorts && reg.trendScore <= -30 && rsi > 24) {
        candidates.push({ reg, side: "SHORT", absScore: Math.abs(reg.trendScore) });
      }
    }

    candidates.sort((a, b) => b.absScore - a.absScore);
    const lev = resolveMomentumLeverage(config);

    for (const cand of candidates) {
      if (remainingSlots <= 0) break;
      const { reg, side, absScore } = cand;
      const slDist = Math.max(reg.currentPrice * 0.015, (reg.atr ?? 0) * 2.2);
      const tpDist = Math.max(reg.currentPrice * 0.035, (reg.atr ?? 0) * 4.5);

      const stopLoss =
        side === "LONG"
          ? Math.max(reg.currentPrice * 0.5, reg.currentPrice - slDist)
          : reg.currentPrice + slDist;
      const takeProfit =
        side === "LONG"
          ? reg.currentPrice + tpDist
          : Math.max(reg.currentPrice * 0.01, reg.currentPrice - tpDist);

      const signalScore = clamp(Math.round(50 + absScore * 0.35), 55, 85);

      opens.push({
        signalKey: `rotator:${reg.symbol}:${side}:${dateKey}`,
        symbol: reg.symbol,
        market: reg.market,
        timeframe: reg.timeframe,
        patternId: "dual_momentum_rotator",
        patternName: "Rotación Momentum Anual",
        side,
        entryPrice: reg.currentPrice,
        stopLoss,
        takeProfit,
        leverage: lev,
        signalScore,
        priceVenue: reg.liveVenue,
        sourceWinRatePct: 58,
        sourceWilsonPct: 52,
        source: "MOMENTUM_ROTATION",
        actionReason: `Momentum ${side} (score ${reg.trendScore}, ret20 ${reg.ret20Pct >= 0 ? "+" : ""}${reg.ret20Pct.toFixed(1)}%, RSI ${(reg.rsi14 ?? 50).toFixed(0)}) x${lev}.`,
      });
      pickedSymbols.add(reg.symbol);
      openSymbolsSet.add(reg.symbol);
      remainingSlots--;
    }
  }

  // Build concise Spanish summary
  let summary = "";
  const parts: string[] = [];
  if (closes.length > 0) {
    parts.push(`Cerró ${closes.map((c) => c.symbol).join(", ")}`);
  }
  if (opens.length > 0) {
    parts.push(`Abrió ${opens.map((o) => `${o.side === "LONG" ? "L" : "S"} ${o.symbol} x${o.leverage ?? 1}`).join(", ")}`);
  }

  if (parts.length > 0) {
    summary = parts.join(" · ");
  } else if (remainingOpen.length === 0) {
    summary = "HOLD: Sin tendencia favorable — preservando capital en USD.";
  } else {
    summary = `HOLD: Manteniendo ${remainingOpen.length} posición(es) activa(s) en tendencia.`;
  }

  return { closes, opens, summary };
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

      const plan = decidePortfolioActions({
        config: {
          id: acc.id,
          symbols: parseSymbolsJson(acc.symbolsJson),
          allowShorts: acc.allowShorts,
          riskProfile: acc.riskProfile,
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
            },
            acc.id,
          );
          executedOpens.push(o);
          totalOpened++;
          openedSymbols.push(`${o.symbol} x${o.leverage ?? 1}`);
        } catch {
          // Skip duplicates / max positions / insufficient margin gracefully
        }
      }

      const equityUsd = await computeCurrentEquityAndRecordSnapshot(acc.id, false);

      for (const c of executedCloses) {
        await prisma.portfolioDecisionLog.create({
          data: {
            accountId: acc.id,
            action: c.reason === "ROTATION" ? "ROTATE" : "SELL",
            symbol: c.symbol,
            side: c.side,
            reason: c.detail,
            equityUsd,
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
            equityUsd,
          },
        });
      }

      // Log HOLD cleanly without spamming identical consecutive entries within 4h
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
              equityUsd,
            },
          });
        }
      }

      const summaryText =
        executedCloses.length > 0 || executedOpens.length > 0
          ? [
              executedCloses.length > 0
                ? `Cerró ${executedCloses.map((c) => c.symbol).join(", ")}`
                : "",
              executedOpens.length > 0
                ? `Abrió ${executedOpens.map((o) => `${o.side === "LONG" ? "L" : "S"} ${o.symbol} x${o.leverage ?? 1}`).join(", ")}`
                : "",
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
