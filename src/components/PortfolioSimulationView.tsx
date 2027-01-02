"use client";

import React, { useMemo } from "react";
import { Loader2, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArgentinaMacroData,
  CurrencyMode,
  computeSimulationArsSummary,
  formatArs,
  formatUsdExact,
} from "@/lib/argentina/cedears";
import type { PortfolioSimulationResult } from "@/lib/portfolio/simulator";
import type { ExperienceLevel } from "@/lib/ui/experience";
import { AssetLogo } from "./AssetLogo";
import { TradeAnnotatedEquityChart } from "./TradeAnnotatedEquityChart";

interface PortfolioSimulationViewProps {
  simulation: PortfolioSimulationResult | null;
  years: 1 | 2 | 3;
  loading: boolean;
  experienceLevel?: ExperienceLevel;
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
  experienceLevel = "INTERMEDIATE",
  currencyMode = "USD",
  argMacro = null,
  onChangeYears,
  onRefresh,
}: PortfolioSimulationViewProps) {
  const isPro = experienceLevel === "PRO";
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
  const liquidityData = useMemo(
    () =>
      equityCurve.map((pt) => ({
        ...pt,
        saleColumnPct:
          (pt.soldProceedsUsd ?? 0) > 0 && (pt.intradayPeakCashPct ?? 0) > pt.cashPct
            ? pt.intradayPeakCashPct
            : null,
      })),
    [equityCurve],
  );
  const saleColumnCount = liquidityData.filter((d) => d.saleColumnPct !== null).length;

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

      {/* Argentina ARS & USD Banner */}
      {isArs && argMacro && (() => {
        const startUsd =
          simulation.monthlyContributionUsd > 0
            ? simulation.totalContributedUsd
            : Math.max(1, strategy.finalEquity - strategy.netReturnUsd);
        const perf = computeSimulationArsSummary({
          startUsd,
          endUsd: strategy.finalEquity,
          fromDate: simulation.fromDate,
          toDate: simulation.toDate,
          macro: argMacro,
          monthlyDeposits:
            simulation.monthlyContributionUsd > 0
              ? simulation.monthlyPlanHistory
              : undefined,
        });
        return (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <KpiCard
              label="Retorno en Pesos (ARS)"
              value={fmtSignedPct(perf.arsReturnPct)}
              valueCls={perf.arsReturnPct >= 0 ? "text-[var(--positive)]" : "text-[var(--negative)]"}
              sub={`${formatArs(perf.startArs)} → ${formatArs(perf.endArs)} · CCL ${fmtSignedPct(perf.cclChangePct)}`}
            />
            <KpiCard
              label="Retorno en Dólares (USD)"
              value={`${fmtSignedPct(perf.usdReturnPct)} USD`}
              valueCls={perf.usdReturnPct >= 0 ? "text-[var(--positive)]" : "text-[var(--negative)]"}
              sub={`${formatUsdExact(perf.startUsd, 0)} → ${formatUsdExact(perf.endUsd)}`}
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

        <div className="w-full">
          <TradeAnnotatedEquityChart
            equityCurve={equityCurve}
            trades={trades}
            chartEvents={simulation.chartEvents}
            strategyLabel="Estrategia MiPortafolio"
            height={305}
            proMode={isPro}
            currencyMode={currencyMode}
            argMacro={argMacro}
          />
        </div>
      </div>

      {/* Historical Cash % with intraday sale-spike columns */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h4 className="text-sm font-semibold text-[var(--text-primary)]">
              Porcentaje en Efectivo (Liquidez Protegida)
            </h4>
            {saleColumnCount > 0 && (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[#10b981]">
                <span className="inline-block h-2.5 w-1.5 rounded-sm bg-[#10b981]" />
                Columna verde = liquidez liberada por venta ({saleColumnCount})
              </span>
            )}
          </div>
          <span className="font-mono text-xs text-[var(--text-secondary)]">
            Prom. {strategy.avgCashPct.toFixed(1)}%
          </span>
        </div>
        <div className="h-[165px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={liquidityData}>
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
                  const pt = payload[0].payload as typeof liquidityData[number];
                  return (
                    <div className="max-w-[260px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-2.5 py-1.5 font-mono text-[10px] shadow-md">
                      <div className="text-[var(--text-muted)]">{pt.date}</div>
                      <div className="font-medium text-[var(--text-primary)]">
                        Efectivo al cierre: {pt.cashPct.toFixed(1)}% ({fmtUsd(pt.cashUsd)})
                      </div>
                      {pt.saleColumnPct != null && (
                        <div className="font-semibold text-[#10b981]">
                          Pico al vender: {pt.saleColumnPct.toFixed(1)}%
                        </div>
                      )}
                      {pt.cashEventSummary && (
                        <div className="mt-0.5 font-sans text-[10px] text-[var(--text-secondary)]">
                          {pt.cashEventSummary}
                        </div>
                      )}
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
              <Bar
                dataKey="saleColumnPct"
                barSize={6}
                fill="#10b981"
                fillOpacity={0.8}
                radius={[3, 3, 0, 0]}
                isAnimationActive={false}
              />
            </ComposedChart>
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
                          {isPro && t.entryProThesis ? (
                            <div className="max-w-[340px] space-y-1">
                              <div className="flex flex-wrap gap-1">
                                {t.entryProThesis.tags.map((tag, ti) => (
                                  <span
                                    key={ti}
                                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[9.5px] font-semibold text-[var(--text-primary)]"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                              <div className="text-[10.5px] leading-snug text-[var(--text-secondary)]">
                                <span className="font-semibold text-[#10b981]">C:</span>{" "}
                                {t.entryProThesis.summary}
                              </div>
                              {t.exitReason !== "YEAR_END" && t.exitReason !== "END_OF_DATA" && t.exitProThesis ? (
                                <div className="text-[10.5px] leading-snug text-[var(--text-muted)]">
                                  <span className="font-semibold text-[#ef4444]">V:</span>{" "}
                                  {t.exitProThesis.summary}
                                </div>
                              ) : (
                                <span className="text-[10px] text-[var(--text-muted)]">
                                  {t.exitReason}
                                </span>
                              )}
                            </div>
                          ) : (
                            <>
                              <div className="max-w-[170px] truncate" title={t.entryReason}>
                                {t.entryReason}
                              </div>
                              <span className="text-[10px] text-[var(--text-muted)]">
                                {t.exitReason}
                              </span>
                            </>
                          )}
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
