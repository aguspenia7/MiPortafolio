"use client";

import React from "react";
import { BacktestMetrics } from "@/lib/backtest/types";

interface MetricsKpiGridProps {
  metrics: BacktestMetrics;
}

function fmtUsd(value: number): string {
  const sign = value < 0 ? "-" : value > 0 ? "+" : "";
  return `${sign}$${Math.abs(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtUsdPlain(value: number): string {
  return `$${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function MetricsKpiGrid({ metrics }: MetricsKpiGridProps) {
  const netPos = metrics.netReturnPct >= 0;
  const bhPos = metrics.buyAndHoldReturnPct >= 0;
  const alphaPos = metrics.alphaVsBuyAndHoldPct >= 0;

  return (
    <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
      <div className="rounded-xl border border-[#1a2436] bg-[#0d1320] px-3.5 py-2.5">
        <div className="text-[10px] font-medium uppercase tracking-wider text-[#617189]">
          Retorno Neto
        </div>
        <div
          className={`mt-1 font-mono text-sm font-bold tabular-nums ${
            netPos ? "text-emerald-400" : "text-rose-400"
          }`}
        >
          {netPos ? "+" : ""}
          {metrics.netReturnPct.toFixed(2)}%
        </div>
        <div className="mt-0.5 font-mono text-[10px] text-[#93a4bd] tabular-nums">
          {fmtUsd(metrics.netReturnUsd)} · Final {fmtUsdPlain(metrics.finalCapital)}
        </div>
      </div>

      <div className="rounded-xl border border-[#1a2436] bg-[#0d1320] px-3.5 py-2.5">
        <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-[#617189]">
          <span>Buy &amp; Hold</span>
          <span
            className={`rounded px-1 py-0.5 font-mono text-[9px] font-semibold ${
              alphaPos
                ? "bg-emerald-500/15 text-emerald-300"
                : "bg-rose-500/15 text-rose-300"
            }`}
          >
            α {alphaPos ? "+" : ""}
            {metrics.alphaVsBuyAndHoldPct.toFixed(1)}%
          </span>
        </div>
        <div
          className={`mt-1 font-mono text-sm font-bold tabular-nums ${
            bhPos ? "text-cyan-300" : "text-rose-300"
          }`}
        >
          {bhPos ? "+" : ""}
          {metrics.buyAndHoldReturnPct.toFixed(2)}%
        </div>
        <div className="mt-0.5 font-mono text-[10px] text-[#617189] tabular-nums">
          Final {fmtUsdPlain(metrics.buyAndHoldFinalUsd)}
        </div>
      </div>

      <div className="rounded-xl border border-[#1a2436] bg-[#0d1320] px-3.5 py-2.5">
        <div className="text-[10px] font-medium uppercase tracking-wider text-[#617189]">
          Win Rate
        </div>
        <div className="mt-1 font-mono text-sm font-bold tabular-nums text-[#e6edf7]">
          {metrics.winRatePct.toFixed(1)}%
        </div>
        <div className="mt-1 flex h-1.5 w-full overflow-hidden rounded-full bg-[#1a2436]">
          <div
            className="bg-emerald-400"
            style={{ width: `${Math.min(100, Math.max(0, metrics.winRatePct))}%` }}
          />
          <div
            className="bg-rose-400"
            style={{
              width: `${Math.max(0, 100 - Math.min(100, Math.max(0, metrics.winRatePct)))}%`,
            }}
          />
        </div>
        <div className="mt-0.5 font-mono text-[10px] text-[#617189] tabular-nums">
          {metrics.winningTrades}G · {metrics.losingTrades}P
          {metrics.breakevenTrades > 0 ? ` · ${metrics.breakevenTrades}E` : ""}
        </div>
      </div>

      <div className="rounded-xl border border-[#1a2436] bg-[#0d1320] px-3.5 py-2.5">
        <div className="text-[10px] font-medium uppercase tracking-wider text-[#617189]">
          Profit Factor
        </div>
        <div
          className={`mt-1 font-mono text-sm font-bold tabular-nums ${
            metrics.profitFactor >= 1.3
              ? "text-emerald-400"
              : metrics.profitFactor >= 1
                ? "text-amber-300"
                : "text-rose-400"
          }`}
        >
          {metrics.profitFactor >= 999 ? "∞" : metrics.profitFactor.toFixed(2)}
        </div>
        <div className="mt-0.5 font-mono text-[10px] text-[#617189] tabular-nums">
          Expectancy: {fmtUsd(metrics.expectancyUsd)}
        </div>
      </div>

      <div className="rounded-xl border border-[#1a2436] bg-[#0d1320] px-3.5 py-2.5">
        <div className="text-[10px] font-medium uppercase tracking-wider text-[#617189]">
          Max Drawdown
        </div>
        <div className="mt-1 font-mono text-sm font-bold tabular-nums text-rose-400">
          -{metrics.maxDrawdownPct.toFixed(2)}%
        </div>
        <div className="mt-0.5 font-mono text-[10px] text-[#617189] tabular-nums">
          -${metrics.maxDrawdownUsd.toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}{" "}
          · Racha P: {metrics.maxConsecutiveLosses}
        </div>
      </div>

      <div className="rounded-xl border border-[#1a2436] bg-[#0d1320] px-3.5 py-2.5">
        <div className="text-[10px] font-medium uppercase tracking-wider text-[#617189]">
          R:R Prom · Trades
        </div>
        <div className="mt-1 font-mono text-sm font-bold tabular-nums text-[#e6edf7]">
          {metrics.avgRiskReward.toFixed(2)}x
          <span className="ml-1.5 text-xs font-normal text-[#93a4bd]">
            ({metrics.totalTrades})
          </span>
        </div>
        <div className="mt-0.5 font-mono text-[10px] text-[#617189] tabular-nums">
          L:{metrics.longTrades} S:{metrics.shortTrades} · Fees {fmtUsdPlain(metrics.totalFeesUsd)}
        </div>
      </div>
    </div>
  );
}
