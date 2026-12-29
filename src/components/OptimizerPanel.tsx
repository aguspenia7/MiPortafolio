"use client";

import React, { useState } from "react";
import { AlertTriangle, Check, Loader2, Sparkles, Trophy } from "lucide-react";
import {
  DEFAULT_FAST_GRID,
  DEFAULT_SL_GRID,
  DEFAULT_SLOW_GRID,
  DEFAULT_TP_GRID,
  OptimizeMode,
  OptimizerResponse,
} from "@/lib/backtest/optimizer";
import { StrategyConfig } from "@/lib/backtest/types";

interface OptimizerPanelProps {
  config: StrategyConfig;
  onApplyConfig: (nextConfig: StrategyConfig) => void;
}

function parseNumberList(input: string): number[] {
  return input
    .split(/[,\s;]+/)
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
}

export function OptimizerPanel({ config, onApplyConfig }: OptimizerPanelProps) {
  const [mode, setMode] = useState<OptimizeMode>("RISK_GRID");
  const [slInput, setSlInput] = useState(DEFAULT_SL_GRID.join(", "));
  const [tpInput, setTpInput] = useState(DEFAULT_TP_GRID.join(", "));
  const [fastInput, setFastInput] = useState(DEFAULT_FAST_GRID.join(", "));
  const [slowInput, setSlowInput] = useState(DEFAULT_SLOW_GRID.join(", "));

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<OptimizerResponse | null>(null);

  const handleOptimize = async () => {
    setLoading(true);
    setError(null);

    try {
      const payload =
        mode === "RISK_GRID"
          ? {
              config,
              mode,
              stopLossValues: parseNumberList(slInput),
              takeProfitValues: parseNumberList(tpInput),
            }
          : {
              config,
              mode,
              fastPeriods: parseNumberList(fastInput).map((n) => Math.round(n)),
              slowPeriods: parseNumberList(slowInput).map((n) => Math.round(n)),
            };

      const res = await fetch("/api/backtest/optimize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();

      if (!res.ok) {
        setError(json.error || "No se pudo ejecutar el optimizador.");
        return;
      }

      setResponse(json as OptimizerResponse);
    } catch {
      setError("Error de red ejecutando la optimización.");
    } finally {
      setLoading(false);
    }
  };

  const best = response?.results[0] ?? null;

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[#1a2436] bg-[#0b111d] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[#e6edf7]">
            <Sparkles className="h-4 w-4 text-amber-400" />
            Optimizador Grid Search ({config.symbol} · {config.timeframe})
          </h3>
          <p className="mt-0.5 text-[11px] text-[#617189]">
            Prueba automáticamente combinaciones (máx. 64) y ordena por Retorno Neto y Profit Factor.
          </p>
        </div>

        <div className="flex rounded-lg border border-[#1a2436] bg-[#0d1320] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMode("RISK_GRID")}
            className={`rounded-md px-3 py-1.5 font-medium transition ${
              mode === "RISK_GRID"
                ? "bg-emerald-500/15 text-emerald-300"
                : "text-[#93a4bd] hover:text-[#e6edf7]"
            }`}
          >
            TP% × SL%
          </button>
          <button
            type="button"
            onClick={() => setMode("MA_GRID")}
            className={`rounded-md px-3 py-1.5 font-medium transition ${
              mode === "MA_GRID"
                ? "bg-cyan-500/15 text-cyan-300"
                : "text-[#93a4bd] hover:text-[#e6edf7]"
            }`}
          >
            Media Rápida × Lenta
          </button>
        </div>
      </div>

      {/* Parameter inputs */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {mode === "RISK_GRID" ? (
          <>
            <div>
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#617189]">
                Stop Loss (%) — separados por coma
              </label>
              <input
                type="text"
                value={slInput}
                onChange={(e) => setSlInput(e.target.value)}
                className="w-full rounded-lg border border-[#1a2436] bg-[#0d1320] px-3 py-2 font-mono text-xs text-[#e6edf7] outline-none focus:border-cyan-500/60"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#617189]">
                Take Profit (%) — separados por coma
              </label>
              <input
                type="text"
                value={tpInput}
                onChange={(e) => setTpInput(e.target.value)}
                className="w-full rounded-lg border border-[#1a2436] bg-[#0d1320] px-3 py-2 font-mono text-xs text-[#e6edf7] outline-none focus:border-cyan-500/60"
              />
            </div>
          </>
        ) : (
          <>
            <div>
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#617189]">
                Períodos Media Rápida
              </label>
              <input
                type="text"
                value={fastInput}
                onChange={(e) => setFastInput(e.target.value)}
                className="w-full rounded-lg border border-[#1a2436] bg-[#0d1320] px-3 py-2 font-mono text-xs text-[#e6edf7] outline-none focus:border-cyan-500/60"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#617189]">
                Períodos Media Lenta
              </label>
              <input
                type="text"
                value={slowInput}
                onChange={(e) => setSlowInput(e.target.value)}
                className="w-full rounded-lg border border-[#1a2436] bg-[#0d1320] px-3 py-2 font-mono text-xs text-[#e6edf7] outline-none focus:border-cyan-500/60"
              />
            </div>
          </>
        )}

        <div className="flex items-end">
          <button
            type="button"
            onClick={() => void handleOptimize()}
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-[#181002] transition hover:bg-amber-400 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Optimizando...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Ejecutar Optimizador
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {best && response && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3">
          <div className="flex items-center gap-2.5 text-xs">
            <Trophy className="h-5 w-5 text-amber-300" />
            <div>
              <div className="font-semibold text-amber-200">
                Mejor combinación: {best.label}
              </div>
              <div className="font-mono text-[11px] text-[#e6edf7]">
                Retorno:{" "}
                <span className={best.metrics.netReturnPct >= 0 ? "text-emerald-300" : "text-rose-300"}>
                  {best.metrics.netReturnPct >= 0 ? "+" : ""}
                  {best.metrics.netReturnPct.toFixed(2)}%
                </span>{" "}
                · Win Rate {best.metrics.winRatePct.toFixed(1)}% · PF{" "}
                {best.metrics.profitFactor.toFixed(2)} · Max DD -
                {best.metrics.maxDrawdownPct.toFixed(2)}% ({response.testedCombinations} probadas en{" "}
                {response.elapsedMs}ms)
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onApplyConfig(best.appliedConfig)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-[#04110b] transition hover:bg-emerald-400"
          >
            <Check className="h-3.5 w-3.5" />
            Aplicar mejor
          </button>
        </div>
      )}

      {response && response.results.length > 0 && (
        <div className="max-h-[380px] overflow-auto rounded-lg border border-[#1a2436]">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs tabular-nums">
            <thead className="sticky top-0 bg-[#0d1320] text-[10px] uppercase tracking-wider text-[#617189]">
              <tr>
                <th className="px-3 py-2">#</th>
                <th className="px-3 py-2">Combinación</th>
                <th className="px-3 py-2 text-right">Retorno %</th>
                <th className="px-3 py-2 text-right">Alpha B&amp;H</th>
                <th className="px-3 py-2 text-right">Win Rate</th>
                <th className="px-3 py-2 text-right">Profit Factor</th>
                <th className="px-3 py-2 text-right">Max DD</th>
                <th className="px-3 py-2 text-right">Trades</th>
                <th className="px-3 py-2 text-center">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a2436]/70 font-mono text-[11px]">
              {response.results.map((c, idx) => (
                <tr
                  key={c.id}
                  className={idx === 0 ? "bg-amber-500/5" : "hover:bg-[#121a2b]/70"}
                >
                  <td className="px-3 py-2 text-[#617189]">{idx + 1}</td>
                  <td className="px-3 py-2 font-semibold text-[#e6edf7]">{c.label}</td>
                  <td
                    className={`px-3 py-2 text-right font-semibold ${
                      c.metrics.netReturnPct >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {c.metrics.netReturnPct >= 0 ? "+" : ""}
                    {c.metrics.netReturnPct.toFixed(2)}%
                  </td>
                  <td
                    className={`px-3 py-2 text-right ${
                      c.metrics.alphaVsBuyAndHoldPct >= 0 ? "text-cyan-300" : "text-[#93a4bd]"
                    }`}
                  >
                    {c.metrics.alphaVsBuyAndHoldPct >= 0 ? "+" : ""}
                    {c.metrics.alphaVsBuyAndHoldPct.toFixed(2)}%
                  </td>
                  <td className="px-3 py-2 text-right text-[#cbd5e1]">
                    {c.metrics.winRatePct.toFixed(1)}%
                  </td>
                  <td className="px-3 py-2 text-right text-[#cbd5e1]">
                    {c.metrics.profitFactor >= 999 ? "∞" : c.metrics.profitFactor.toFixed(2)}
                  </td>
                  <td className="px-3 py-2 text-right text-rose-400">
                    -{c.metrics.maxDrawdownPct.toFixed(2)}%
                  </td>
                  <td className="px-3 py-2 text-right text-[#93a4bd]">
                    {c.metrics.totalTrades}
                  </td>
                  <td className="px-3 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => onApplyConfig(c.appliedConfig)}
                      className="rounded border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
                    >
                      Aplicar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
