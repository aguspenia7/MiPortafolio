"use client";

import React, { useEffect } from "react";
import { Loader2, X } from "lucide-react";
import { CandlestickChart } from "@/components/CandlestickChart";
import { BacktestRunResult } from "@/lib/backtest/types";
import { Candle } from "@/lib/types";

interface ChartAuditModalProps {
  open: boolean;
  title: string;
  loading: boolean;
  error: string | null;
  payload: {
    result: BacktestRunResult;
    candles: Candle[];
    visibleFromTime: number;
    warmupCount: number;
  } | null;
  onClose: () => void;
}

export function ChartAuditModal({
  open,
  title,
  loading,
  error,
  payload,
  onClose,
}: ChartAuditModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const metrics = payload?.result.metrics;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex h-[82vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[#1f2b40] bg-[#0a0f1a] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#1a2436] px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-[#e6edf7]">{title}</h3>
            <p className="text-[11px] text-[#617189]">
              Auditoría histórica de 2 años con flechas de entrada/salida y niveles SL/TP adaptativos
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#1a2436] bg-[#0d1320] text-[#93a4bd] transition hover:text-[#e6edf7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Compact KPI Strip */}
        {metrics && (
          <div className="grid grid-cols-2 gap-2 border-b border-[#1a2436] bg-[#080d17] px-5 py-2.5 sm:grid-cols-5">
            <MiniStat
              label="Win Rate"
              value={`${metrics.winRatePct.toFixed(1)}%`}
              cls="text-emerald-400"
            />
            <MiniStat
              label="Trades (2A)"
              value={`${metrics.totalTrades} (${metrics.winningTrades}G/${metrics.losingTrades}P)`}
            />
            <MiniStat
              label="Profit Factor"
              value={metrics.profitFactor >= 999 ? "∞" : metrics.profitFactor.toFixed(2)}
              cls={metrics.profitFactor >= 1.2 ? "text-emerald-400" : "text-amber-300"}
            />
            <MiniStat
              label="Retorno 2A"
              value={`${metrics.netReturnPct >= 0 ? "+" : ""}${metrics.netReturnPct.toFixed(1)}%`}
              cls={metrics.netReturnPct >= 0 ? "text-emerald-400" : "text-rose-400"}
            />
            <MiniStat
              label="Max Drawdown"
              value={`-${metrics.maxDrawdownPct.toFixed(1)}%`}
              cls="text-rose-400"
            />
          </div>
        )}

        {/* Chart Area */}
        <div className="relative flex-1 p-3">
          {loading ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-xs text-[#93a4bd]">
              <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
              <span>Cargando velas y operaciones históricas...</span>
            </div>
          ) : error ? (
            <div className="flex h-full items-center justify-center text-xs text-rose-300">
              {error}
            </div>
          ) : payload ? (
            <CandlestickChart
              candles={payload.candles}
              visibleFromTime={payload.visibleFromTime}
              symbol={payload.result.symbol}
              timeframe={payload.result.timeframe}
              currencyLabel={payload.result.market === "CRYPTO" ? "USDT" : "USD"}
              warmupCount={payload.warmupCount}
              overlays={payload.result.overlays}
              trades={payload.result.trades}
              showMarkers={true}
              showOverlays={true}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

function MiniStat({
  label,
  value,
  cls,
}: {
  label: string;
  value: string;
  cls?: string;
}) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-[#617189]">{label}</div>
      <div className={`font-mono text-xs font-semibold tabular-nums text-[#e6edf7] ${cls ?? ""}`}>
        {value}
      </div>
    </div>
  );
}
