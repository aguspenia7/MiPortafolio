"use client";

import React from "react";
import { Loader2, RefreshCw, ShieldCheck, TrendingDown, TrendingUp } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PortfolioSimulationResult } from "@/lib/portfolio/simulator";

interface PortfolioSimulationViewProps {
  simulation: PortfolioSimulationResult | null;
  years: 1 | 2 | 3;
  loading: boolean;
  onChangeYears: (years: 1 | 2 | 3) => void;
  onRefresh: () => Promise<void>;
}

function fmtUsd(v: number): string {
  return `$${Math.abs(v).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtSignedPct(v: number): string {
  return `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;
}

export function PortfolioSimulationView({
  simulation,
  years,
  loading,
  onChangeYears,
  onRefresh,
}: PortfolioSimulationViewProps) {
  if (loading && !simulation) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#1a2436] bg-[#0b111d] py-20 text-xs text-[#93a4bd]">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
        <span>Simulando cómo habría rendido tu cartera siguiendo nuestras oportunidades...</span>
      </div>
    );
  }

  if (!simulation || simulation.equityCurve.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#26334a] bg-[#0b111d] py-16 text-center text-xs text-[#617189]">
        Todavía no hay datos suficientes para simular esta cartera.
      </div>
    );
  }

  const { strategy, buyAndHold, alphaPct, drawdownReductionPct, equityCurve, trades, perAssetStats } =
    simulation;
  const beatsBh = alphaPct >= 0;
  const lowerDd = drawdownReductionPct >= 0;

  return (
    <div className="flex flex-col gap-5">
      {/* Header + Horizon Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1a2436] bg-[#0b111d] p-4">
        <div>
          <h3 className="text-sm font-semibold text-[#f1f5f9]">
            Simulación Histórica: Oportunidades + Liquidez vs Buy &amp; Hold
          </h3>
          <p className="mt-0.5 text-[11px] text-[#617189]">
            Período {simulation.fromDate} → {simulation.toDate} ({simulation.assetsSimulated.length}{" "}
            activos · {simulation.tradingDays} ruedas diarias). Arranque 100% en efectivo, cero look-ahead bias.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-[#1a2436] bg-[#080d17] p-1">
            {([1, 2, 3] as const).map((y) => (
              <button
                key={y}
                type="button"
                disabled={loading}
                onClick={() => onChangeYears(y)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  years === y
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "text-[#93a4bd] hover:text-[#e6edf7]"
                }`}
              >
                {y} {y === 1 ? "Año" : "Años"}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void onRefresh()}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#1f2b40] bg-[#0d1320] text-[#93a4bd] hover:border-emerald-500/40 hover:text-emerald-200 disabled:opacity-50"
            title="Recalcular simulación"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* KPI Comparison Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-4">
          <div className="text-[10px] uppercase tracking-wider text-[#617189]">
            Siguiendo Oportunidades
          </div>
          <div
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              strategy.netReturnPct >= 0 ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {fmtSignedPct(strategy.netReturnPct)}
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#93a4bd]">
            {fmtUsd(strategy.finalEquity)} · CAGR {fmtSignedPct(strategy.cagrPct)}
          </div>
        </div>

        <div className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-4">
          <div className="text-[10px] uppercase tracking-wider text-[#617189]">
            Buy &amp; Hold (todo el día 1)
          </div>
          <div
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              buyAndHold.netReturnPct >= 0 ? "text-[#e6edf7]" : "text-rose-400"
            }`}
          >
            {fmtSignedPct(buyAndHold.netReturnPct)}
          </div>
          <div className="mt-1 flex items-center gap-1.5 font-mono text-[11px]">
            <span className="text-[#93a4bd]">{fmtUsd(buyAndHold.finalEquity)}</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                beatsBh ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-200"
              }`}
            >
              α {fmtSignedPct(alphaPct)}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-4">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#617189]">
            <span>Caída Máxima (DD)</span>
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-bold text-cyan-300">
              -{strategy.maxDrawdownPct.toFixed(1)}%
            </span>
            <span className="text-xs text-[#617189]">vs -{buyAndHold.maxDrawdownPct.toFixed(1)}%</span>
          </div>
          <div className="mt-1 text-[11px] text-[#93a4bd]">
            {lowerDd
              ? `Redujo caída en ${drawdownReductionPct.toFixed(1)} pp`
              : `Mayor DD en ${Math.abs(drawdownReductionPct).toFixed(1)} pp`}
          </div>
        </div>

        <div className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-4">
          <div className="text-[10px] uppercase tracking-wider text-[#617189]">
            Liquidez &amp; Efectividad
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-amber-200">
            {strategy.avgCashPct.toFixed(0)}% USD
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#93a4bd]">
            {strategy.totalTrades} trades · WR {strategy.winRatePct.toFixed(0)}% · PF{" "}
            {strategy.profitFactor >= 999 ? "∞" : strategy.profitFactor.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Main Comparison Chart */}
      <div className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold text-[#e6edf7]">
            Evolución del Capital: Estrategia vs Buy &amp; Hold (USD)
          </h4>
          <span className="text-[10px] text-[#617189]">
            Resultados simulados históricos — no garantizan rendimientos futuros
          </span>
        </div>

        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={equityCurve}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(30,41,59,0.5)" />
              <XAxis
                dataKey="date"
                stroke="#617189"
                fontSize={10}
                tickLine={false}
                minTickGap={52}
              />
              <YAxis
                stroke="#617189"
                fontSize={10}
                tickLine={false}
                domain={["auto", "auto"]}
                tickFormatter={(v: number) => `$${v.toLocaleString("en-US")}`}
                width={68}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pt = payload[0].payload as typeof equityCurve[number];
                  return (
                    <div className="rounded-lg border border-[#26334a] bg-[#0d1320]/95 px-3 py-2 font-mono text-[11px] shadow-xl">
                      <div className="text-[10px] text-[#617189]">{pt.date}</div>
                      <div className="mt-1 text-emerald-400">
                        Estrategia: {fmtUsd(pt.strategyEquity)}
                      </div>
                      <div className="text-[#93a4bd]">
                        Buy &amp; Hold: {fmtUsd(pt.buyAndHoldEquity)}
                      </div>
                      <div className="mt-0.5 text-amber-200">
                        Liquidez: {pt.cashPct.toFixed(1)}% ({pt.openPositions} abiertas)
                      </div>
                    </div>
                  );
                }}
              />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              <Line
                type="monotone"
                dataKey="strategyEquity"
                name="Oportunidades + Liquidez"
                stroke="#10b981"
                strokeWidth={2.2}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="buyAndHoldEquity"
                name="Buy & Hold"
                stroke="#64748b"
                strokeWidth={1.6}
                strokeDasharray="4 4"
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Cash Exposure % Over Time */}
      <div className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5">
        <div className="mb-3 flex items-center justify-between">
          <h4 className="text-xs font-semibold text-[#e6edf7]">
            Porcentaje de Liquidez en Efectivo (USD) a lo largo del tiempo
          </h4>
          <span className="font-mono text-[10px] text-amber-200">
            Promedio: {strategy.avgCashPct.toFixed(1)}% en caja
          </span>
        </div>
        <div className="h-[150px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={equityCurve}>
              <defs>
                <linearGradient id="cashPctFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(30,41,59,0.45)" />
              <XAxis
                dataKey="date"
                stroke="#617189"
                fontSize={10}
                tickLine={false}
                minTickGap={52}
              />
              <YAxis
                stroke="#617189"
                fontSize={10}
                tickLine={false}
                domain={[0, 100]}
                tickFormatter={(v: number) => `${v}%`}
                width={42}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pt = payload[0].payload as typeof equityCurve[number];
                  return (
                    <div className="rounded-lg border border-[#26334a] bg-[#0d1320]/95 px-2.5 py-1.5 font-mono text-[10px] shadow-xl">
                      <div>{pt.date}</div>
                      <div className="text-amber-200">
                        Caja: {pt.cashPct.toFixed(1)}% ({fmtUsd(pt.cashUsd)})
                      </div>
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="cashPct"
                stroke="#f59e0b"
                strokeWidth={1.6}
                fill="url(#cashPctFill)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Per-Asset Breakdown + Recent Simulated Trades */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <div className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5 lg:col-span-2">
          <h4 className="mb-3 text-xs font-semibold text-[#e6edf7]">
            Aporte por Activo ({perAssetStats.length})
          </h4>
          {perAssetStats.length === 0 ? (
            <p className="text-xs text-[#617189]">Sin operaciones en este período.</p>
          ) : (
            <div className="space-y-2">
              {perAssetStats.map((a) => {
                const pos = a.netPnlUsd >= 0;
                return (
                  <div
                    key={a.symbol}
                    className="flex items-center justify-between rounded-xl border border-[#1a2436] bg-[#080d17] px-3 py-2 font-mono text-[11px] tabular-nums"
                  >
                    <div>
                      <span className="font-bold text-[#e6edf7]">{a.symbol}</span>
                      <span className="ml-2 text-[10px] text-[#617189]">
                        {a.trades} tr · {a.winRatePct.toFixed(0)}% WR
                      </span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        pos ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {pos ? (
                        <TrendingUp className="h-3 w-3" />
                      ) : (
                        <TrendingDown className="h-3 w-3" />
                      )}
                      {pos ? "+" : "-"}
                      {fmtUsd(a.netPnlUsd)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5 lg:col-span-3">
          <h4 className="mb-3 text-xs font-semibold text-[#e6edf7]">
            Operaciones Simuladas ({trades.length})
          </h4>
          {trades.length === 0 ? (
            <p className="text-xs text-[#617189]">
              Ningún activo alcanzó precio objetivo en este horizonte.
            </p>
          ) : (
            <div className="max-h-[320px] overflow-x-auto overflow-y-auto">
              <table className="w-full min-w-[540px] border-collapse text-left text-[11px] tabular-nums">
                <thead className="sticky top-0 border-b border-[#1a2436] bg-[#0b111d] text-[10px] uppercase text-[#617189]">
                  <tr>
                    <th className="pb-2">Activo</th>
                    <th className="pb-2">Entrada → Salida</th>
                    <th className="pb-2">Motivo</th>
                    <th className="pb-2 text-right">Resultado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1a2436]/50 font-mono">
                  {trades.slice(0, 40).map((t, idx) => {
                    const win = t.pnlUsd >= 0;
                    return (
                      <tr key={`${t.symbol}-${t.entryDate}-${idx}`}>
                        <td className="py-2 font-bold text-[#e6edf7]">{t.symbol}</td>
                        <td className="py-2 text-[#93a4bd]">
                          <div>
                            {t.entryDate} → {t.exitDate}
                          </div>
                          <div className="text-[10px] text-[#617189]">
                            ${t.entryPrice.toFixed(2)} → ${t.exitPrice.toFixed(2)} ({t.holdingDays}d)
                          </div>
                        </td>
                        <td className="py-2 font-sans text-[10px] text-[#cbd5e1]">
                          <div className="max-w-[180px] truncate" title={t.entryReason}>
                            {t.entryReason}
                          </div>
                          <span className="text-[#617189]">Salida: {t.exitReason}</span>
                        </td>
                        <td
                          className={`py-2 text-right font-semibold ${
                            win ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          <div>
                            {win ? "+" : "-"}
                            {fmtUsd(t.pnlUsd)}
                          </div>
                          <div className="text-[10px] opacity-85">
                            {fmtSignedPct(t.pnlPct)}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
