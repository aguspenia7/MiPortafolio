"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, ShieldCheck, TrendingDown, TrendingUp } from "lucide-react";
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
import type { AnnualBacktestReport } from "@/lib/portfolio/simulator";
import { getAssetProfile } from "@/lib/portfolio/fundamentals";
import type { ExperienceLevel } from "@/lib/ui/experience";
import { AssetLogo } from "./AssetLogo";
import {
  TradeAnnotatedEquityChart,
  getTradeExitReasonLabel,
  makeTradeKey,
} from "./TradeAnnotatedEquityChart";

interface PortfolioYearlyReplayViewProps {
  reports: AnnualBacktestReport[];
  selectedYear: number | null;
  loading: boolean;
  experienceLevel?: ExperienceLevel;
  currencyMode?: CurrencyMode;
  argMacro?: ArgentinaMacroData | null;
  onSelectYear: (year: number) => void;
}

type TradeOutcomeFilter = "ALL" | "WON" | "LOST";

function fmtUsd(v: number): string {
  return `$${Math.abs(v).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const MONTHS_ES_SHORT = [
  "Ene", "Feb", "Mar", "Abr", "May", "Jun",
  "Jul", "Ago", "Sep", "Oct", "Nov", "Dic",
];

function formatMonthYearEs(isoDate: string): string {
  const parts = isoDate.split("-");
  const yr = parts[0] ?? "";
  const m = Number(parts[1] ?? "1");
  return `${MONTHS_ES_SHORT[Math.max(0, Math.min(11, m - 1))]} ${yr}`;
}

function fmtSignedPct(v: number): string {
  return `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;
}

const EXIT_REASON_LABEL: Record<string, string> = {
  ROTATION: "Rotación trimestral (+20 pts)",
  PARTIAL_TRIM: "Recorte sobrepeso (20%)",
  STRUCTURAL_EXIT: "Salida por deterioro",
  YEAR_END: "En cartera al 31/12",
  END_OF_DATA: "En cartera hoy",
  TP: "Toma de ganancia",
  SL: "Protección",
  TRAILING_SL: "Stop protegido",
  STRATEGY_EXIT: "Rotación",
};

export function PortfolioYearlyReplayView({
  reports,
  selectedYear,
  loading,
  experienceLevel = "INTERMEDIATE",
  currencyMode = "USD",
  argMacro = null,
  onSelectYear,
}: PortfolioYearlyReplayViewProps) {
  const [symbolFilter, setSymbolFilter] = useState<string>("ALL");
  const [outcomeFilter, setOutcomeFilter] = useState<TradeOutcomeFilter>("ALL");
  const [selectedTradeKey, setSelectedTradeKey] = useState<string | null>(null);
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});
  const isSimple = experienceLevel === "BEGINNER";
  const isPro = experienceLevel === "PRO";
  const isArs = currencyMode === "ARS" && argMacro !== null;

  useEffect(() => {
    if (!selectedTradeKey) return;
    const el = rowRefs.current[selectedTradeKey];
    if (el) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [selectedTradeKey]);

  const activeReport =
    reports.find((r) => r.year === selectedYear) ?? reports[0] ?? null;

  const uniqueSymbols = useMemo(() => {
    if (!activeReport) return [];
    return Array.from(
      new Set(activeReport.simulation.trades.map((t) => t.symbol)),
    ).sort();
  }, [activeReport]);

  const filteredTrades = useMemo(() => {
    if (!activeReport) return [];
    return activeReport.simulation.trades
      .map((trade, idx) => ({ trade, key: makeTradeKey(trade, idx) }))
      .sort((a, b) => a.trade.entryDate.localeCompare(b.trade.entryDate))
      .filter(({ trade: t }) => {
        if (symbolFilter !== "ALL" && t.symbol !== symbolFilter) return false;
        if (outcomeFilter === "WON" && t.pnlUsd < 0) return false;
        if (outcomeFilter === "LOST" && t.pnlUsd >= 0) return false;
        return true;
      });
  }, [activeReport, symbolFilter, outcomeFilter]);

  if (loading && reports.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] py-20 text-xs text-[var(--text-secondary)]">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" />
        <span>Simulando año por año de forma estrictamente causal...</span>
      </div>
    );
  }

  if (!activeReport) {
    return (
      <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] py-16 text-center text-xs text-[var(--text-muted)]">
        No hay suficiente historial diario para simular los años anteriores de esta cartera.
      </div>
    );
  }

  const sim = activeReport.simulation;
  const beatsBh = sim.alphaPct >= 0;
  const liquidityData = useMemo(
    () =>
      sim.equityCurve.map((pt) => ({
        ...pt,
        saleColumnPct:
          (pt.soldProceedsUsd ?? 0) > 0 && (pt.intradayPeakCashPct ?? 0) > pt.cashPct
            ? pt.intradayPeakCashPct
            : null,
      })),
    [sim.equityCurve],
  );
  const saleColumnCount = liquidityData.filter((d) => d.saleColumnPct !== null).length;

  return (
    <div className="flex flex-col gap-6">
      {/* Side-by-side Year Cards (2026 YTD, 2025 & 2024) */}
      <div
        className={`grid grid-cols-1 gap-4 ${
          reports.length >= 3 ? "md:grid-cols-3" : "md:grid-cols-2"
        }`}
      >
        {reports.map((rep) => {
          const isActive = rep.year === activeReport.year;
          const s = rep.simulation.strategy;
          const bh = rep.simulation.buyAndHold;
          const isUp = s.netReturnPct >= 0;
          const repStartUsd =
            rep.simulation.monthlyContributionUsd > 0
              ? rep.simulation.totalContributedUsd
              : rep.initialCapital;
          const arsSum = isArs && argMacro
            ? computeSimulationArsSummary({
                startUsd: repStartUsd,
                endUsd: s.finalEquity,
                fromDate: rep.simulation.fromDate,
                toDate: rep.simulation.toDate,
                macro: argMacro,
                isYearToDate: rep.isYearToDate,
                monthlyDeposits:
                  rep.simulation.monthlyContributionUsd > 0
                    ? rep.simulation.monthlyPlanHistory
                    : undefined,
              })
            : null;

          if (isSimple) {
            const mainPct = arsSum ? arsSum.arsReturnPct : s.netReturnPct;
            const mainUp = mainPct >= 0;
            return (
              <button
                key={rep.year}
                type="button"
                onClick={() => {
                  onSelectYear(rep.year);
                  setSymbolFilter("ALL");
                  setOutcomeFilter("ALL");
                  setSelectedTradeKey(null);
                }}
                className={`rounded-2xl border p-5 text-left transition ${
                  isActive
                    ? mainUp
                      ? "border-emerald-500/40 bg-emerald-500/[0.06] shadow-sm"
                      : "border-red-500/40 bg-red-500/[0.06] shadow-sm"
                    : "border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[var(--text-primary)]">
                    {rep.isYearToDate ? `${rep.year} · En curso` : `Año ${rep.year}`}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums ${
                      mainUp
                        ? "bg-emerald-500/15 text-[var(--positive)]"
                        : "bg-red-500/15 text-[var(--negative)]"
                    }`}
                  >
                    {mainUp ? "+" : ""}
                    {mainPct.toFixed(1)}%
                  </span>
                </div>

                <div className="mt-3 text-[11px] font-medium text-[var(--text-secondary)]">
                  {arsSum
                    ? `Con ${formatArs(arsSum.startArs)} (${formatUsdExact(arsSum.startUsd, 0)}) pasabas a`
                    : `Con ${formatUsdExact(repStartUsd, 0)} pasabas a`}
                </div>

                <div className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums text-[var(--text-primary)] sm:text-[26px]">
                  {arsSum ? formatArs(arsSum.endArs) : formatUsdExact(s.finalEquity)}
                </div>

                {arsSum && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
                    <span className="font-medium text-[var(--text-secondary)]">
                      ({formatUsdExact(arsSum.endUsd)})
                    </span>
                    <span
                      className={`font-semibold ${
                        isUp ? "text-[var(--positive)]" : "text-[var(--negative)]"
                      }`}
                    >
                      {isUp ? "+" : ""}
                      {arsSum.usdReturnPct.toFixed(1)}% en dólares
                    </span>
                  </div>
                )}
              </button>
            );
          }

          return (
            <button
              key={rep.year}
              type="button"
              onClick={() => {
                onSelectYear(rep.year);
                setSymbolFilter("ALL");
                setOutcomeFilter("ALL");
                setSelectedTradeKey(null);
              }}
              className={`rounded-xl border p-5 text-left transition ${
                isActive
                  ? "border-[var(--text-primary)] bg-[var(--bg-card)] shadow-sm"
                  : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 hover:border-[var(--border-strong)] hover:bg-[var(--bg-card)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {rep.isYearToDate ? `Año ${rep.year} (En curso)` : `Año ${rep.year}`}
                </span>
                <span className="font-mono text-[10.5px] text-[var(--text-muted)]">
                  {rep.isYearToDate ? "01/01 → Hoy" : `01/01 → 31/12/${rep.year}`}
                </span>
              </div>

              <div className="mt-2.5 text-[11px] font-medium text-[var(--text-muted)]">
                {arsSum
                  ? `Arrancó: ${formatArs(arsSum.startArs)} (${formatUsdExact(arsSum.startUsd, 0)})`
                  : `Arrancó: ${formatUsdExact(repStartUsd, 0)}`}
              </div>

              <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
                <span className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
                  {arsSum ? formatArs(arsSum.endArs) : formatUsdExact(s.finalEquity)}
                </span>
                <span
                  className={`font-mono text-sm font-semibold tabular-nums ${
                    (arsSum ? arsSum.arsReturnPct >= 0 : isUp)
                      ? "text-[var(--positive)]"
                      : "text-[var(--negative)]"
                  }`}
                >
                  {arsSum ? fmtSignedPct(arsSum.arsReturnPct) : fmtSignedPct(s.netReturnPct)}
                </span>
              </div>
              {arsSum && (
                <div className="mt-0.5 font-mono text-[10.5px] text-[var(--text-secondary)]">
                  ({formatUsdExact(arsSum.endUsd)}) · {fmtSignedPct(arsSum.usdReturnPct)} USD
                </div>
              )}

              {s.dividendReturnPct >= 0.05 && (
                <div className="mt-1.5 font-mono text-[10.5px] tabular-nums text-[var(--text-secondary)]">
                  Precio {fmtSignedPct(s.priceReturnPct)} ·{" "}
                  <span className="font-medium text-[var(--positive)]">
                    Div. +{s.dividendReturnPct.toFixed(1)}% ({fmtUsd(s.dividendReturnUsd)})
                  </span>
                </div>
              )}

              <div
                className={`mt-4 grid gap-3 border-t border-[var(--border-subtle)] pt-3 font-mono text-[11px] tabular-nums ${
                  isSimple ? "grid-cols-2" : "grid-cols-3"
                }`}
              >
                <div>
                  <div className="font-sans text-[10px] text-[var(--text-muted)]">
                    Buy &amp; Hold {rep.year}
                  </div>
                  <div className="mt-0.5 font-medium text-[var(--text-secondary)]">
                    {fmtSignedPct(bh.netReturnPct)} ({fmtUsd(bh.finalEquity)})
                  </div>
                </div>
                <div>
                  <div className="font-sans text-[10px] text-[var(--text-muted)]">
                    Operaciones
                  </div>
                  <div className="mt-0.5 font-medium text-[var(--text-primary)]">
                    {isSimple ? s.totalTrades : `${s.totalTrades} · ${s.winRatePct.toFixed(0)}% WR`}
                  </div>
                </div>
                {!isSimple && (
                  <div>
                    <div className="font-sans text-[10px] text-[var(--text-muted)]">
                      Caída máx. / Caja
                    </div>
                    <div className="mt-0.5 font-medium text-[var(--text-secondary)]">
                      -{s.maxDrawdownPct.toFixed(1)}% · {s.avgCashPct.toFixed(0)}%
                    </div>
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Argentina Pesos & Dólares Banner — Moderado & Pro only */}
      {!isSimple && isArs && argMacro && (() => {
        const activeStartUsd =
          sim.monthlyContributionUsd > 0 ? sim.totalContributedUsd : activeReport.initialCapital;
        const perf = computeSimulationArsSummary({
          startUsd: activeStartUsd,
          endUsd: sim.strategy.finalEquity,
          fromDate: sim.fromDate,
          toDate: sim.toDate,
          macro: argMacro,
          isYearToDate: activeReport.isYearToDate,
          monthlyDeposits:
            sim.monthlyContributionUsd > 0 ? sim.monthlyPlanHistory : undefined,
        });
        return (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">
                Rendimiento en Pesos ({activeReport.year})
              </div>
              <div
                className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                  perf.arsReturnPct >= 0 ? "text-[var(--positive)]" : "text-[var(--negative)]"
                }`}
              >
                {perf.arsReturnPct >= 0 ? "+" : ""}
                {perf.arsReturnPct.toFixed(1)}%
              </div>
              <div className="mt-0.5 font-mono text-[10.5px] text-[var(--text-secondary)]">
                {formatArs(perf.startArs)} → {formatArs(perf.endArs)} · CCL {perf.cclChangePct >= 0 ? "+" : ""}
                {perf.cclChangePct.toFixed(1)}%
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">
                Rendimiento en Dólares ({activeReport.year})
              </div>
              <div
                className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                  perf.usdReturnPct >= 0 ? "text-[var(--positive)]" : "text-[var(--negative)]"
                }`}
              >
                {perf.usdReturnPct >= 0 ? "+" : ""}
                {perf.usdReturnPct.toFixed(1)}% USD
              </div>
              <div className="mt-0.5 font-mono text-[10.5px] text-[var(--text-secondary)]">
                {formatUsdExact(perf.startUsd, 0)} → {formatUsdExact(perf.endUsd)}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Zero Look-Ahead Verification Banner — Moderado & Pro only */}
      {!isSimple && (
        <div className="flex flex-wrap items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-3 text-xs text-[var(--text-secondary)]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--positive)]" />
          <div>
            <strong className="text-[var(--text-primary)]">
              Buy &amp; Hold institucional de baja rotación (cero look-ahead bias):
            </strong>{" "}
            al evaluar {activeReport.year}, se descartó físicamente cualquier vela posterior al
            31/12/{activeReport.year}. Invierte el núcleo en los líderes de mayor calidad y tendencia
            6–12M, protege una reserva táctica de efectivo para caídas reales (no ruido) y solo revisa
            rotaciones una vez por trimestre.
          </div>
        </div>
      )}

      {/* Selected Year Equity Curve */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              {isSimple
                ? `Cómo creció tu plata en ${activeReport.year}`
                : `Evolución Ene → Dic ${activeReport.year}`}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {isSimple ? (
                "Tocá cualquier logo para ver qué empresa compró o vendió la app"
              ) : (
                <>
                  {sim.fromDate} → {sim.toDate} · {sim.assetsSimulated.length} activos ·{" "}
                  {beatsBh ? "Superó" : "Debajo de"} Buy &amp; Hold por{" "}
                  <span
                    className={`font-mono font-medium ${
                      beatsBh ? "text-[var(--positive)]" : "text-[var(--text-primary)]"
                    }`}
                  >
                    {sim.alphaPct >= 0 ? "+" : ""}
                    {sim.alphaPct.toFixed(2)} pp
                  </span>
                </>
              )}
            </p>
          </div>
          {!isSimple && (
            <span className="font-mono text-xs text-[var(--text-muted)]">
              {sim.strategy.dividendReturnPct >= 0.05
                ? `Precio ${fmtSignedPct(sim.strategy.priceReturnPct)} · Div. +${sim.strategy.dividendReturnPct.toFixed(1)}% · `
                : ""}
              PF {sim.strategy.profitFactor >= 999 ? "∞" : sim.strategy.profitFactor.toFixed(2)} ·
              Liquidez prom. {sim.strategy.avgCashPct.toFixed(0)}%
            </span>
          )}
        </div>

        <div className="w-full">
          <TradeAnnotatedEquityChart
            equityCurve={sim.equityCurve}
            trades={sim.trades}
            chartEvents={sim.chartEvents}
            strategyLabel={`Siguiendo oportunidades ${activeReport.year}`}
            height={295}
            isYearToDate={activeReport.isYearToDate}
            symbolFilter={symbolFilter}
            selectedTradeKey={selectedTradeKey}
            simpleMode={isSimple}
            proMode={isPro}
            currencyMode={currencyMode}
            argMacro={argMacro}
            onSelectTrade={(key) =>
              setSelectedTradeKey((prev) => (prev === key ? null : key))
            }
          />
        </div>

        {/* Mini Liquidity % strip with intraday sale-spike columns — Intermedio & Pro */}
        {!isSimple && (
          <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
              <div className="flex flex-wrap items-center gap-3">
                <span>Porcentaje en efectivo durante {activeReport.year}</span>
                {saleColumnCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-[10.5px] text-[#10b981]">
                    <span className="inline-block h-2.5 w-1.5 rounded-sm bg-[#10b981]" />
                    Columna verde = liquidez liberada por venta antes de recomprar ({saleColumnCount})
                  </span>
                )}
              </div>
              <span className="font-mono">Prom. {sim.strategy.avgCashPct.toFixed(1)}% USD</span>
            </div>
            <div className="h-[115px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={liquidityData}>
                  <defs>
                    <linearGradient id="yearlyCashGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--liquidity)" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="var(--liquidity)" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="date" hide />
                  <YAxis
                    stroke="var(--text-muted)"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                    domain={[0, 100]}
                    tickFormatter={(v: number) => `${v}%`}
                    width={36}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as typeof liquidityData[number];
                      return (
                        <div className="max-w-[260px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-2.5 py-1.5 font-mono text-[10px] shadow-md">
                          <div className="text-[var(--text-muted)]">{pt.date}</div>
                          <div className="mt-0.5 font-medium text-[var(--text-primary)]">
                            Cierre: {pt.cashPct.toFixed(1)}% ({fmtUsd(pt.cashUsd)})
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
                    strokeWidth={1.4}
                    fill="url(#yearlyCashGrad)"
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
        )}
      </div>

      {/* Per-Asset Breakdown for Selected Year — Moderado & Pro */}
      {!isSimple && sim.perAssetStats.length > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
          <h3 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
            Aporte por Activo en {activeReport.year}
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {sim.perAssetStats.map((a) => {
              const pos = a.netPnlUsd >= 0;
              return (
                <button
                  key={a.symbol}
                  type="button"
                  onClick={() =>
                    setSymbolFilter((prev) => (prev === a.symbol ? "ALL" : a.symbol))
                  }
                  className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-left font-mono text-xs tabular-nums transition ${
                    symbolFilter === a.symbol
                      ? "border-[var(--text-primary)] bg-[var(--bg-subtle)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <AssetLogo symbol={a.symbol} size="sm" />
                    <div>
                      <div className="font-semibold text-[var(--text-primary)]">{a.symbol}</div>
                      <div className="font-sans text-[10px] text-[var(--text-muted)]">
                        {isSimple
                          ? `${a.trades} op.`
                          : `${a.trades} op. · ${a.winRatePct.toFixed(0)}% WR`}
                      </div>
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
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Full Chronological Trades Table (Moderado/Pro) OR Visual Company Cards (Simple) */}
      <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              {isSimple
                ? `Empresas elegidas en ${activeReport.year} (${filteredTrades.length})`
                : `Todas las Operaciones de ${activeReport.year} (${filteredTrades.length})`}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {isSimple
                ? "Tocá una tarjeta para resaltarla en el gráfico de arriba."
                : "Orden cronológico exacto de cada compra y venta que habría ejecutado la cartera"}
            </p>
          </div>

          {!isSimple && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={symbolFilter}
                onChange={(e) => setSymbolFilter(e.target.value)}
                className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 font-mono text-xs text-[var(--text-primary)] outline-none"
              >
                <option value="ALL">Todos los activos</option>
                {uniqueSymbols.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 text-xs">
                {(
                  [
                    ["ALL", "Todas"],
                    ["WON", "Ganadas"],
                    ["LOST", "Perdidas"],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setOutcomeFilter(val)}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      outcomeFilter === val
                        ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {filteredTrades.length === 0 ? (
          <div className="py-14 text-center text-xs text-[var(--text-muted)]">
            {isSimple
              ? `No hubo compras en ${activeReport.year}.`
              : `No hubo operaciones para los filtros seleccionados en ${activeReport.year}.`}
          </div>
        ) : isSimple ? (
          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTrades.map(({ trade: t, key }) => {
              const win = t.pnlUsd >= 0;
              const isHeld =
                t.exitReason === "YEAR_END" || t.exitReason === "END_OF_DATA";
              const isSelected = selectedTradeKey === key;
              const companyName = getAssetProfile(t.symbol).companyName;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    setSelectedTradeKey((prev) => (prev === key ? null : key))
                  }
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-4 text-left transition ${
                    isSelected
                      ? "border-[var(--text-primary)] bg-[var(--bg-subtle)] shadow-sm"
                      : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/35 hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <AssetLogo symbol={t.symbol} size="md" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-[var(--text-primary)]">
                          {companyName}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          {isHeld
                            ? `Desde ${formatMonthYearEs(t.entryDate)}`
                            : `${formatMonthYearEs(t.entryDate)} → ${formatMonthYearEs(t.exitDate)}`}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-[var(--bg-card)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                      {isHeld ? "En cartera" : "Vendida"}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums ${
                        win
                          ? "bg-emerald-500/15 text-[var(--positive)]"
                          : "bg-red-500/15 text-[var(--negative)]"
                      }`}
                    >
                      {win ? "+" : ""}
                      {t.pnlPct.toFixed(0)}%
                    </span>
                    <span
                      className={`font-mono text-xs font-semibold tabular-nums ${
                        win ? "text-[var(--positive)]" : "text-[var(--negative)]"
                      }`}
                    >
                      {win ? "+" : "-"}
                      {formatUsdExact(t.pnlUsd)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs tabular-nums">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[11px] font-medium text-[var(--text-muted)]">
                <tr>
                  <th className="px-5 py-2.5">Activo</th>
                  <th className="px-3 py-2.5">Compra (prom.)</th>
                  <th className="px-3 py-2.5">Venta / Valuación</th>
                  <th className="px-3 py-2.5 text-right">Invertido</th>
                  <th className="px-3 py-2.5">Por qué (compra y salida)</th>
                  <th className="px-5 py-2.5 text-right">Resultado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] font-mono text-[11px]">
                {filteredTrades.map(({ trade: t, key }) => {
                  const win = t.pnlUsd >= 0;
                  const isHeld =
                    t.exitReason === "YEAR_END" || t.exitReason === "END_OF_DATA";
                  const isSelected = selectedTradeKey === key;
                  return (
                    <tr
                      key={key}
                      ref={(el) => {
                        rowRefs.current[key] = el;
                      }}
                      onClick={() =>
                        setSelectedTradeKey((prev) => (prev === key ? null : key))
                      }
                      className={`cursor-pointer transition ${
                        isSelected
                          ? "bg-[var(--brand-accent-soft)]"
                          : "hover:bg-[var(--bg-hover)]"
                      }`}
                    >
                      <td className="px-5 py-3 font-semibold text-[var(--text-primary)]">
                        <span className="inline-flex items-center gap-2">
                          <AssetLogo symbol={t.symbol} size="xs" />
                          {t.symbol}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-[var(--text-secondary)]">
                        <div>{t.entryDate}</div>
                        <div className="text-[10px] font-semibold text-[#10b981]">
                          ${t.entryPrice.toFixed(2)}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-[var(--text-secondary)]">
                        <div>{isHeld && activeReport.isYearToDate ? "Hoy" : t.exitDate}</div>
                        <div
                          className={`text-[10px] font-semibold ${
                            isHeld ? "text-[var(--text-muted)]" : "text-[#ef4444]"
                          }`}
                        >
                          ${t.exitPrice.toFixed(2)} · {t.holdingDays}d
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right text-[var(--text-secondary)]">
                        {fmtUsd(t.investedUsd)}
                      </td>
                      <td className="px-3 py-3 font-sans text-[11px] leading-snug text-[var(--text-secondary)]">
                        <div className={isPro ? "max-w-[360px] text-[var(--text-primary)]" : "max-w-[260px] text-[var(--text-primary)]"}>
                          <span className="font-semibold text-[#10b981]">C:</span>{" "}
                          {isPro && t.entryProThesis ? (
                            <span className="inline">
                              <span className="inline-flex flex-wrap gap-1 align-middle">
                                {t.entryProThesis.tags.map((tag, ti) => (
                                  <span
                                    key={ti}
                                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[9.5px] font-semibold text-[var(--text-primary)]"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </span>
                              <span className="mt-1 block text-[10.5px] leading-snug text-[var(--text-secondary)]">
                                {t.entryProThesis.summary}
                              </span>
                            </span>
                          ) : (
                            t.entryReason
                          )}
                        </div>
                        <div className="mt-1 text-[10.5px] text-[var(--text-muted)]">
                          <span
                            className={`font-semibold ${
                              isHeld ? "text-[var(--text-secondary)]" : "text-[#ef4444]"
                            }`}
                          >
                            {isHeld ? "Estado:" : "V:"}
                          </span>{" "}
                          {isPro && !isHeld && t.exitProThesis ? (
                            <span className="inline">
                              <span className="inline-flex flex-wrap gap-1 align-middle">
                                {t.exitProThesis.tags.map((tag, ti) => (
                                  <span
                                    key={ti}
                                    className="rounded border border-[var(--negative)]/25 bg-[var(--negative-soft)] px-1 py-0.5 font-mono text-[9.5px] font-semibold text-[var(--negative)]"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </span>
                              <span className="mt-0.5 block text-[10.5px] leading-snug text-[var(--text-secondary)]">
                                {t.exitProThesis.summary}
                              </span>
                            </span>
                          ) : (
                            getTradeExitReasonLabel(t.exitReason, activeReport.isYearToDate)
                          )}
                        </div>
                      </td>
                      <td
                        className={`px-5 py-3 text-right font-semibold ${
                          win ? "text-[var(--positive)]" : "text-[var(--negative)]"
                        }`}
                      >
                        <div>
                          {win ? "+" : "-"}
                          {fmtUsd(t.pnlUsd)}
                        </div>
                        <div className="text-[10px] font-medium">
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
  );
}
