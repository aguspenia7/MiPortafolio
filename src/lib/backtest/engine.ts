import { Candle } from "@/lib/types";
import { computeBacktestMetrics } from "./metrics";
import { evaluateRuleGroup, precomputeIndicators } from "./rules";
import {
  BacktestRunResult,
  EquityPoint,
  SimulatedTrade,
  StrategyConfig,
  TradeExitReason,
  TradeSide,
} from "./types";

interface OpenPosition {
  side: TradeSide;
  entryTime: number;
  entryPrice: number;
  quantity: number;
  notionalUsd: number;
  allocatedCash: number;
  entryFeeUsd: number;
  initialStopLoss: number;
  stopLossPrice: number;
  takeProfitPrice: number;
  peakPrice: number;
  troughPrice: number;
  triggerReasons: string[];
}

export interface RunBacktestMeta {
  source?: string;
  warning?: string;
}

/**
 * Walk-forward bar-by-bar simulator with STRICT zero look-ahead bias:
 * - Indicators & S/R pivots only use data <= current bar index `i`.
 * - Entries are evaluated at bar close `i` using data <= `i`.
 * - Exits check SL conservatively before TP when both lie inside a bar's [low, high].
 * - Trailing stop tightens only at the end of a surviving bar for subsequent bars.
 * - Fees are applied on both entry and exit (and identically to Buy & Hold benchmark).
 */
export function runBacktest(
  candles: Candle[],
  visibleFromTime: number,
  config: StrategyConfig,
  meta?: RunBacktestMeta,
): BacktestRunResult {
  if (candles.length < 2) {
    throw new Error("Se necesitan al menos 2 velas históricas para ejecutar la simulación.");
  }

  let startIdx = candles.findIndex((c) => c.time >= visibleFromTime);
  if (startIdx === -1) {
    startIdx = 0;
  }
  const warmupCount = startIdx;

  const { cache, overlays } = precomputeIndicators(candles, config);

  const feeRate = config.feePct / 100;
  const posSizeFraction = config.positionSizePct / 100;
  const slFraction = config.stopLossPct / 100;
  const tpFraction = config.takeProfitPct / 100;
  const trailFraction = (config.trailingPct ?? config.stopLossPct) / 100;

  let cash = config.initialCapital;
  let peakEquity = config.initialCapital;
  let openPos: OpenPosition | null = null;

  const trades: SimulatedTrade[] = [];
  const equityCurve: EquityPoint[] = [];

  // Apples-to-apples Buy & Hold starting at first in-range bar open, with entry & exit fees
  const bhEntryPrice = candles[startIdx].open;
  const bhNotional = config.initialCapital / (1 + feeRate);
  const bhQty = bhEntryPrice > 0 ? bhNotional / bhEntryPrice : 0;

  const markToMarket = (pos: OpenPosition | null, closePrice: number): number => {
    if (!pos) return cash;
    const exitNotional = pos.quantity * closePrice;
    const estExitFee = exitNotional * feeRate;
    const grossPnl =
      pos.side === "LONG"
        ? (closePrice - pos.entryPrice) * pos.quantity
        : (pos.entryPrice - closePrice) * pos.quantity;
    return cash + pos.allocatedCash - pos.entryFeeUsd + grossPnl - estExitFee;
  };

  const closePosition = (
    pos: OpenPosition,
    exitTime: number,
    exitPrice: number,
    exitReason: TradeExitReason,
  ): void => {
    const exitNotional = pos.quantity * exitPrice;
    const exitFeeUsd = exitNotional * feeRate;
    const grossPnl =
      pos.side === "LONG"
        ? (exitPrice - pos.entryPrice) * pos.quantity
        : (pos.entryPrice - exitPrice) * pos.quantity;

    const totalFeeUsd = pos.entryFeeUsd + exitFeeUsd;
    const netPnlUsd = grossPnl - totalFeeUsd;
    const returnedCash = pos.allocatedCash + netPnlUsd;
    cash += returnedCash;

    const pnlPct = pos.allocatedCash > 0 ? (netPnlUsd / pos.allocatedCash) * 100 : 0;

    trades.push({
      tradeIndex: trades.length + 1,
      side: pos.side,
      entryTime: pos.entryTime,
      exitTime,
      entryPrice: pos.entryPrice,
      exitPrice,
      quantity: pos.quantity,
      positionUsd: pos.notionalUsd,
      stopLossPrice: pos.stopLossPrice,
      takeProfitPrice: pos.takeProfitPrice,
      feeUsd: totalFeeUsd,
      pnlUsd: netPnlUsd,
      pnlPct,
      equityAfter: cash,
      exitReason,
      triggerReasons: pos.triggerReasons,
    });
  };

  const lastIdx = candles.length - 1;

  for (let i = startIdx; i <= lastIdx; i++) {
    const bar = candles[i];
    let closedThisBar = false;

    // 1. Check exits on an open position (conservative SL before TP)
    if (openPos) {
      const isTrailingActive =
        config.trailingStop &&
        (openPos.side === "LONG"
          ? openPos.stopLossPrice > openPos.initialStopLoss
          : openPos.stopLossPrice < openPos.initialStopLoss);

      if (openPos.side === "LONG") {
        const hitSl = bar.low <= openPos.stopLossPrice;
        const hitTp = bar.high >= openPos.takeProfitPrice;

        if (hitSl) {
          const fillPrice = Math.min(bar.open, openPos.stopLossPrice);
          closePosition(
            openPos,
            bar.time,
            fillPrice,
            isTrailingActive ? "TRAILING_SL" : "SL",
          );
          openPos = null;
          closedThisBar = true;
        } else if (hitTp) {
          const fillPrice = Math.max(bar.open, openPos.takeProfitPrice);
          closePosition(openPos, bar.time, fillPrice, "TP");
          openPos = null;
          closedThisBar = true;
        } else if (config.trailingStop) {
          if (bar.high > openPos.peakPrice) {
            openPos.peakPrice = bar.high;
            const candidateSl = openPos.peakPrice * (1 - trailFraction);
            if (candidateSl > openPos.stopLossPrice) {
              openPos.stopLossPrice = candidateSl;
            }
          }
        }
      } else {
        // SHORT
        const hitSl = bar.high >= openPos.stopLossPrice;
        const hitTp = bar.low <= openPos.takeProfitPrice;

        if (hitSl) {
          const fillPrice = Math.max(bar.open, openPos.stopLossPrice);
          closePosition(
            openPos,
            bar.time,
            fillPrice,
            isTrailingActive ? "TRAILING_SL" : "SL",
          );
          openPos = null;
          closedThisBar = true;
        } else if (hitTp) {
          const fillPrice = Math.min(bar.open, openPos.takeProfitPrice);
          closePosition(openPos, bar.time, fillPrice, "TP");
          openPos = null;
          closedThisBar = true;
        } else if (config.trailingStop) {
          if (bar.low < openPos.troughPrice) {
            openPos.troughPrice = bar.low;
            const candidateSl = openPos.troughPrice * (1 + trailFraction);
            if (candidateSl < openPos.stopLossPrice) {
              openPos.stopLossPrice = candidateSl;
            }
          }
        }
      }
    }

    // 2. If flat (and didn't exit this bar) evaluate new entries at bar close
    if (!openPos && !closedThisBar && i < lastIdx && cash > 0) {
      const longEval = config.longEnabled
        ? evaluateRuleGroup(i, candles, config.longRules, config.longLogic, cache)
        : { triggered: false, reasons: [] };

      const shortEval = config.shortEnabled
        ? evaluateRuleGroup(i, candles, config.shortRules, config.shortLogic, cache)
        : { triggered: false, reasons: [] };

      // Skip ambiguous bars where both Long and Short trigger simultaneously
      const chosenSide: TradeSide | null =
        longEval.triggered && !shortEval.triggered
          ? "LONG"
          : shortEval.triggered && !longEval.triggered
            ? "SHORT"
            : null;

      if (chosenSide && bar.close > 0) {
        const allocatedCash = cash * posSizeFraction;
        const notionalUsd = allocatedCash / (1 + feeRate);
        const entryFeeUsd = allocatedCash - notionalUsd;
        const quantity = notionalUsd / bar.close;
        const entryPrice = bar.close;

        const stopLossPrice =
          chosenSide === "LONG"
            ? entryPrice * (1 - slFraction)
            : entryPrice * (1 + slFraction);
        const takeProfitPrice =
          chosenSide === "LONG"
            ? entryPrice * (1 + tpFraction)
            : entryPrice * (1 - tpFraction);

        cash -= allocatedCash;
        openPos = {
          side: chosenSide,
          entryTime: bar.time,
          entryPrice,
          quantity,
          notionalUsd,
          allocatedCash,
          entryFeeUsd,
          initialStopLoss: stopLossPrice,
          stopLossPrice,
          takeProfitPrice,
          peakPrice: bar.close,
          troughPrice: bar.close,
          triggerReasons:
            chosenSide === "LONG" ? longEval.reasons : shortEval.reasons,
        };
      }
    }

    // 3. Close any remaining position at the very last bar close
    if (i === lastIdx && openPos) {
      closePosition(openPos, bar.time, bar.close, "END_OF_DATA");
      openPos = null;
    }

    // 4. Mark-to-market equity point
    const equity = Math.max(0, markToMarket(openPos, bar.close));
    if (equity > peakEquity) peakEquity = equity;
    const drawdownPct = peakEquity > 0 ? ((equity - peakEquity) / peakEquity) * 100 : 0;

    const bhGrossValue = bhQty * bar.close;
    const bhNetValue = bhGrossValue * (1 - feeRate);

    equityCurve.push({
      time: bar.time,
      equity,
      buyAndHold: bhNetValue,
      drawdownPct,
    });
  }

  const finalCapital = cash;
  const lastClose = candles[lastIdx].close;
  const buyAndHoldFinalUsd = bhQty * lastClose * (1 - feeRate);

  const metrics = computeBacktestMetrics({
    initialCapital: config.initialCapital,
    finalCapital,
    buyAndHoldFinalUsd,
    trades,
    equityCurve,
  });

  return {
    symbol: config.symbol,
    market: config.market,
    timeframe: config.timeframe,
    fromDate: config.fromDate,
    toDate: config.toDate,
    barsTested: candles.length - startIdx,
    warmupCount,
    source: meta?.source,
    warning: meta?.warning,
    configSnapshot: config,
    metrics,
    trades,
    equityCurve,
    overlays,
    executedAt: new Date().toISOString(),
  };
}
