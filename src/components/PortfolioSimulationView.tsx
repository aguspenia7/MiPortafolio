"use client";

import React from "react";
import { Loader2, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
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
import {
  ArgentinaMacroData,
  CurrencyMode,
  computeArsPerformance,
} from "@/lib/argentina/cedears";
import type { PortfolioSimulationResult } from "@/lib/portfolio/simulator";
import { AssetLogo } from "./AssetLogo";

interface PortfolioSimulationViewProps {
  simulation: PortfolioSimulationResult | null;
  years: 1 | 2 | 3;
  loading: boolean;
  currencyMode?: CurrencyMode;
  argMacro?: ArgentinaMacroData | null;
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
  currencyMode = "USD",
  argMacro = null,
  onChangeYears,
  onRefresh,
}: PortfolioSimulationViewProps) {
  const isArs = currencyMode === "ARS" && argMacro !== null;
  if (loading && !simulation) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] py-20 text-xs text-[var(--text-secondary)]">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" />
        <span>Simulando rendimiento histórico...</span>
      </div>
    );
  }

  if (!simulation || simulation.equityCurve.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] py-16 text-center text-xs text-[var(--text-muted)]">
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
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Simulación Detallada: Oportunidades + Liquidez vs Buy &amp; Hold
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {simulation.fromDate} → {simulation.toDate} · {simulation.assetsSimulated.length}{" "}
            activos · {simulation.tradingDays} ruedas diarias · Total Return (precio + dividendos/cupones)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
            {([1, 2, 3] as const).map((y) => (
              <button
                key={y}
                type="button"
                disabled={loading}
                onClick={() => onChangeYears(y)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  years === y
                    ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {y}A
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void onRefresh()}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] disabled:opacity-50"
            title="Recalcular simulación"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Argentina ARS / Inflation / Real USD Banner */}
      {isArs && argMacro && (() => {
        const perf = computeArsPerformance({
          usdReturnPct: strategy.netReturnPct,
          fromDate: simulation.fromDate,
          toDate: simulation.toDate,
          macro: argMacro,
        });
        return (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <KpiCard
              label="Retorno en Pesos (ARS)"
              value={fmtSignedPct(perf.arsReturnPct)}
              valueCls={perf.arsReturnPct >= 0 ? "text-[var(--positive)]" : "text-[var(--negative)]"}
              sub={`CCL ${fmtSignedPct(perf.cclChangePct)} (${simulation.fromDate} → ${simulation.toDate})`}
            />
            <KpiCard
              label={`vs Inflación INDEC (+${perf.inflationPct.toFixed(1)}%)`}
              value={fmtSignedPct(perf.realVsInflationPct)}
              valueCls={perf.realVsInflationPct >= 0 ? "text-[var(--positive)]" : "text-[var(--negative)]"}
              sub={perf.realVsInflationPct >= 0 ? "Retorno real sobre inflación" : "Debajo de inflación"}
            />
            <KpiCard
              label="Retorno Real en Dólares"
              value={`${fmtSignedPct(perf.usdReturnPct)} USD`}
              valueCls={perf.usdReturnPct >= 0 ? "text-[var(--positive)]" : "text-[var(--negative)]"}
              sub={`En USD constantes (CCL)`}
            />
          </div>
        );
      })()}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard
          label="Siguiendo Oportunidades"
          value={fmtSignedPct(strategy.netReturnPct)}
          valueCls={strategy.netReturnPct >= 0 ? "text-[var(--positive)]" : "text-[var(--negative)]"}
          sub={
            strategy.dividendReturnPct >= 0.05
              ? `Precio ${fmtSignedPct(strategy.priceReturnPct)} · Div. +${strategy.dividendReturnPct.toFixed(2)}% (${fmtUsd(strategy.dividendReturnUsd)})`
              : `${fmtUsd(strategy.finalEquity)} · CAGR ${fmtSignedPct(strategy.cagrPct)}`
          }
        />
        <KpiCard
          label="Buy & Hold (todo el día 1)"
          value={fmtSignedPct(buyAndHold.netReturnPct)}
          sub={`${fmtUsd(buyAndHold.finalEquity)} · α ${fmtSignedPct(alphaPct)}`}
          subCls={beatsBh ? "text-[var(--positive)]" : "text-[var(--text-muted)]"}
        />
        <KpiCard
          label="Caída Máxima"
          value={`-${strategy.maxDrawdownPct.toFixed(1)}%`}
          sub={
            lowerDd
              ? `vs -${buyAndHold.maxDrawdownPct.toFixed(1)}% (−${drawdownReductionPct.toFixed(1)} pp)`
              : `vs -${buyAndHold.maxDrawdownPct.toFixed(1)}%`
          }
        />
        <KpiCard
          label="Liquidez Promedio"
          value={`${strategy.avgCashPct.toFixed(0)}%`}
          sub={`${strategy.totalTrades} trades · WR ${strategy.winRatePct.toFixed(0)}% · PF ${strategy.profitFactor >= 999 ? "∞" : strategy.profitFactor.toFixed(2)}`}
        />
      </div>

      {/* Main Comparison Chart */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-[var(--text-primary)]">
            Evolución del Capital (USD)
          </h4>
          <span className="text-[11px] text-[var(--text-muted)]">
            Simulación histórica — no garantiza rendimientos futuros
          </span>
        </div>

        <div className="h-[290px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={equityCurve}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
              <XAxis
                dataKey="date"
                stroke="var(--text-muted)"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                minTickGap={56}
              />
              <YAxis
                stroke="var(--text-muted)"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                domain={["auto", "auto"]}
                tickFormatter={(v: number) => `$${(v / 1000).toFixed(1)}k`}
                width={52}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pt = payload[0].payload as typeof equityCurve[number];
                  return (
                    <div className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 py-2 font-mono text-[11px] shadow-md">
                      <div className="text-[10px] text-[var(--text-muted)]">{pt.date}</div>
                      <div className="mt-1 font-semibold text-[var(--text-primary)]">
                        Estrategia: {fmtUsd(pt.strategyEquity)}
                      </div>
                      <div className="text-[var(--text-secondary)]">
                        Buy &amp; Hold: {fmtUsd(pt.buyAndHoldEquity)}
                      </div>
                      <div className="mt-0.5 text-[var(--text-muted)]">
                        Liquidez: {pt.cashPct.toFixed(1)}%
                      </div>
                    </div>
                  );
                }}
              />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              <Line
                type="monotone"
                dataKey="strategyEquity"
                name="Estrategia MiPortafolio"
                stroke="var(--brand-accent)"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="buyAndHoldEquity"
                name="Buy & Hold"
                stroke="var(--chart-benchmark)"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Historical Cash % */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
        <div className="mb-3 flex items-center justify-between">
          <h4 className="text-sm font-semibold text-[var(--text-primary)]">
            Porcentaje en Efectivo (Liquidez Protegida)
          </h4>
          <span className="font-mono text-xs text-[var(--text-secondary)]">
            Prom. {strategy.avgCashPct.toFixed(1)}%
          </span>
        </div>
        <div className="h-[150px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={equityCurve}>
              <defs>
                <linearGradient id="cashAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--liquidity)" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="var(--liquidity)" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
              <XAxis
                dataKey="date"
                stroke="var(--text-muted)"
                fontSize={10}
                tickLine={false}
                axisLine={false}
                minTickGap={56}
              />
              <YAxis
                stroke="var(--text-muted)"
                fontSize={10}
                tickLine={false}
                axisLine={false}
                domain={[0, 100]}
                tickFormatter={(v: number) => `${v}%`}
                width={38}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pt = payload[0].payload as typeof equityCurve[number];
                  return (
                    <div className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-2.5 py-1.5 font-mono text-[10px] shadow-md">
                      <div className="text-[var(--text-muted)]">{pt.date}</div>
                      <div className="font-medium text-[var(--text-primary)]">
                        Efectivo: {pt.cashPct.toFixed(1)}% ({fmtUsd(pt.cashUsd)})
                      </div>
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="cashPct"
                stroke="var(--liquidity)"
                strokeWidth={1.5}
                fill="url(#cashAreaGrad)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Breakdown & Trades */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 lg:col-span-2">
          <h4 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
            Aporte por Activo ({perAssetStats.length})
          </h4>
          {perAssetStats.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Sin operaciones en este período.</p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {perAssetStats.map((a) => {
                const pos = a.netPnlUsd >= 0;
                return (
                  <div
                    key={a.symbol}
                    className="flex items-center justify-between py-2.5 font-mono text-xs tabular-nums"
                  >
                    <div className="flex items-center gap-2.5">
                      <AssetLogo symbol={a.symbol} size="sm" />
                      <div>
                        <span className="font-semibold text-[var(--text-primary)]">{a.symbol}</span>
                        <span className="ml-2 text-[11px] text-[var(--text-muted)]">
                          {a.trades} tr · {a.winRatePct.toFixed(0)}%
                        </span>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        pos ? "text-[var(--positive)]" : "text-[var(--negative)]"
                      }`}
                    >
                      {pos ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                      {pos ? "+" : "-"}
                      {fmtUsd(a.netPnlUsd)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 lg:col-span-3">
          <h4 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
            Operaciones Simuladas ({trades.length})
          </h4>
          {trades.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              Ningún activo alcanzó precio objetivo en este horizonte.
            </p>
          ) : (
            <div className="max-h-[340px] overflow-x-auto overflow-y-auto">
              <table className="w-full min-w-[520px] border-collapse text-left text-xs tabular-nums">
                <thead className="sticky top-0 border-b border-[var(--border-subtle)] bg-[var(--bg-card)] text-[11px] font-medium text-[var(--text-muted)]">
                  <tr>
                    <th className="pb-2.5">Activo</th>
                    <th className="pb-2.5">Fechas</th>
                    <th className="pb-2.5">Motivo</th>
                    <th className="pb-2.5 text-right">Resultado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] font-mono text-[11px]">
                  {trades.slice(0, 40).map((t, idx) => {
                    const win = t.pnlUsd >= 0;
                    return (
                      <tr key={`${t.symbol}-${t.entryDate}-${idx}`}>
                        <td className="py-2.5 font-semibold text-[var(--text-primary)]">
                          <span className="inline-flex items-center gap-2">
                            <AssetLogo symbol={t.symbol} size="xs" />
                            {t.symbol}
                          </span>
                        </td>
                        <td className="py-2.5 text-[var(--text-secondary)]">
                          <div>{t.entryDate} → {t.exitDate}</div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            ${t.entryPrice.toFixed(2)} → ${t.exitPrice.toFixed(2)} ({t.holdingDays}d)
                          </div>
                        </td>
                        <td className="py-2.5 font-sans text-[11px] text-[var(--text-secondary)]">
                          <div className="max-w-[170px] truncate" title={t.entryReason}>
                            {t.entryReason}
                          </div>
                          <span className="text-[10px] text-[var(--text-muted)]">
                            {t.exitReason}
                          </span>
                        </td>
                        <td
                          className={`py-2.5 text-right font-medium ${
                            win ? "text-[var(--positive)]" : "text-[var(--negative)]"
                          }`}
                        >
                          <div>{win ? "+" : "-"}{fmtUsd(t.pnlUsd)}</div>
                          <div className="text-[10px]">{fmtSignedPct(t.pnlPct)}</div>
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

function KpiCard({
  label,
  value,
  sub,
  valueCls = "text-[var(--text-primary)]",
  subCls = "text-[var(--text-secondary)]",
}: {
  label: string;
  value: string;
  sub: string;
  valueCls?: string;
  subCls?: string;
}) {
  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
      <div className="text-[11px] font-medium text-[var(--text-muted)]">{label}</div>
      <div className={`mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums ${valueCls}`}>
        {value}
      </div>
      <div className={`mt-1 font-mono text-[11px] ${subCls}`}>{sub}</div>
    </div>
  );
}
