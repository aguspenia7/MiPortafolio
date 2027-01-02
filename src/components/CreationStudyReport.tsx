"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import {
  ArgentinaMacroData,
  CurrencyMode,
  computeCedearPriceArs,
  formatArs,
  formatUsdExact,
  getCedearSpec,
} from "@/lib/argentina/cedears";
import type { PortfolioStudyAndSimulationResult } from "@/lib/portfolio/analyze-service";
import type { OpportunityStatus } from "@/lib/portfolio/opportunities";
import type { SimulatedPortfolioTrade } from "@/lib/portfolio/simulator";
import type { ExperienceLevel } from "@/lib/ui/experience";
import { AssetLogo } from "./AssetLogo";

interface CreationStudyReportProps {
  portfolioName: string;
  initialCapitalUsd: number;
  study: PortfolioStudyAndSimulationResult;
  currencyMode?: CurrencyMode;
  argMacro?: ArgentinaMacroData | null;
  experienceLevel?: ExperienceLevel;
  compact?: boolean;
}

function fmtUsd(v: number): string {
  return formatUsdExact(v);
}

function fmtSignedUsd(v: number): string {
  return `${v >= 0 ? "+" : "-"}${formatUsdExact(Math.abs(v))}`;
}

const EXIT_REASON_LABELS: Record<SimulatedPortfolioTrade["exitReason"], string> = {
  TP: "Objetivo alcanzado",
  SL: "Stop Loss",
  TRAILING_SL: "Protección ganancia",
  STRATEGY_EXIT: "Salida estrategia",
  ROTATION: "Rotación trimestral",
  PARTIAL_TRIM: "Toma parcial",
  STRUCTURAL_EXIT: "Cambio tendencia",
  YEAR_END: "Mantenida al cierre",
  END_OF_DATA: "Mantenida hoy",
};

const STATUS_META: Record<
  OpportunityStatus,
  { label: string; badgeClass: string }
> = {
  BUY_NOW: {
    label: "Comprar ahora",
    badgeClass: "bg-[var(--positive-soft)] text-[var(--positive)]",
  },
  NEAR_ZONE: {
    label: "Cerca de zona",
    badgeClass: "bg-[var(--brand-accent-soft)] text-[var(--brand-accent)]",
  },
  WAITING_PULLBACK: {
    label: "Esperando precio",
    badgeClass: "bg-[var(--warning-soft)] text-[var(--warning)]",
  },
  TAKE_PROFIT: {
    label: "Toma de ganancia",
    badgeClass: "bg-[var(--warning-soft)] text-[var(--warning)]",
  },
  AVOID_DOWNTREND: {
    label: "Evitar baja",
    badgeClass: "bg-[var(--negative-soft)] text-[var(--negative)]",
  },
};

export function CreationStudyReport({
  portfolioName,
  initialCapitalUsd,
  study,
  currencyMode = "USD",
  argMacro = null,
  experienceLevel = "INTERMEDIATE",
  compact = false,
}: CreationStudyReportProps) {
  const isArs = currencyMode === "ARS" && argMacro !== null;
  const isSimple = experienceLevel === "BEGINNER";

  // Sort annual reports descending for selector buttons (e.g. 2026, 2025, 2024)
  const yearsDesc = useMemo(
    () => [...study.annualBacktests].sort((a, b) => b.year - a.year),
    [study.annualBacktests],
  );
  const [selectedYear, setSelectedYear] = useState<number>(
    yearsDesc[0]?.year ?? 0,
  );

  const activeReport = useMemo(
    () =>
      yearsDesc.find((r) => r.year === selectedYear) ?? yearsDesc[0] ?? null,
    [yearsDesc, selectedYear],
  );

  // Compute compounded multi-year summary strictly chronologically
  const compounded = useMemo(() => {
    if (study.annualBacktests.length === 0) return null;
    const asc = [...study.annualBacktests].sort((a, b) => a.year - b.year);
    const firstYear = asc[0].year;
    const lastYear = asc[asc.length - 1].year;
    const baseUsd = Math.max(100, initialCapitalUsd);

    let stratUsd = baseUsd;
    let bhUsd = baseUsd;
    let worstDdPct = 0;
    let totalTrades = 0;
    let winningTrades = 0;
    let cashSum = 0;

    for (const r of asc) {
      stratUsd *= 1 + r.simulation.strategy.netReturnPct / 100;
      bhUsd *= 1 + r.simulation.buyAndHold.netReturnPct / 100;
      if (r.simulation.strategy.maxDrawdownPct > worstDdPct) {
        worstDdPct = r.simulation.strategy.maxDrawdownPct;
      }
      totalTrades += r.simulation.strategy.totalTrades;
      winningTrades += r.simulation.strategy.winningTrades;
      cashSum += r.simulation.strategy.avgCashPct;
    }

    const cumUsdPct = (stratUsd / baseUsd - 1) * 100;
    const cumBhUsdPct = (bhUsd / baseUsd - 1) * 100;
    const alphaPp = cumUsdPct - cumBhUsdPct;
    const winRatePct = totalTrades > 0 ? (winningTrades / totalTrades) * 100 : 0;
    const avgCashPct = cashSum / asc.length;

    const liveCcl = argMacro?.live.ccl ?? 1;
    const startCcl =
      isArs && argMacro
        ? argMacro.annualMacro[firstYear]?.cclStart ?? liveCcl
        : 1;
    const endCcl =
      isArs && argMacro
        ? argMacro.annualMacro[lastYear]?.cclEnd ?? liveCcl
        : 1;
    const startArs = baseUsd * startCcl;
    const endArs = stratUsd * endCcl;
    const cumArsPct = startArs > 0 ? (endArs / startArs - 1) * 100 : cumUsdPct;

    return {
      firstYear,
      lastYear,
      yearCount: asc.length,
      baseUsd,
      endUsd: stratUsd,
      cumUsdPct,
      cumBhUsdPct,
      alphaPp,
      worstDdPct,
      totalTrades,
      winRatePct,
      avgCashPct,
      startArs,
      endArs,
      cumArsPct,
    };
  }, [study.annualBacktests, initialCapitalUsd, isArs, argMacro]);

  const trades = activeReport?.simulation.trades ?? [];
  const cclLive = argMacro?.live.ccl ?? 1;

  return (
    <div className={`flex flex-col ${compact ? "gap-4" : "gap-5"}`}>
      {/* Causality transparency notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-[var(--positive-soft)] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-[var(--text-primary)]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--positive)]" />
        <span>
          <strong className="font-semibold">Estudio estrictamente causal (sin saber el futuro):</strong>{" "}
          cada día se evaluó solo con los precios y señales disponibles hasta esa fecha en{" "}
          <strong>{portfolioName}</strong>, reflejando tanto ganancias como caídas y pérdidas genuinas.
        </span>
      </div>

      {/* Multi-year compounded KPI summary */}
      {compounded && (
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
            <div className="text-[10.5px] font-medium text-[var(--text-muted)]">
              Acumulado ({compounded.firstYear}–{compounded.lastYear})
            </div>
            <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)] sm:text-base">
              {isArs ? formatArs(compounded.endArs) : fmtUsd(compounded.endUsd)}
            </div>
            {isArs && (
              <div className="font-mono text-[10.5px] text-[var(--text-secondary)]">
                ({formatUsdExact(compounded.endUsd)})
              </div>
            )}
            <div
              className={`mt-0.5 font-mono text-[11px] font-medium tabular-nums ${
                (isArs ? compounded.cumArsPct : compounded.cumUsdPct) >= 0
                  ? "text-[var(--positive)]"
                  : "text-[var(--negative)]"
              }`}
            >
              {isArs ? (
                <>
                  {compounded.cumArsPct >= 0 ? "+" : ""}
                  {compounded.cumArsPct.toFixed(1)}% AR$ ·{" "}
                  <span
                    className={
                      compounded.cumUsdPct >= 0
                        ? "text-[var(--positive)]"
                        : "text-[var(--negative)]"
                    }
                  >
                    {compounded.cumUsdPct >= 0 ? "+" : ""}
                    {compounded.cumUsdPct.toFixed(1)}% USD
                  </span>
                </>
              ) : (
                <>
                  {compounded.cumUsdPct >= 0 ? "+" : ""}
                  {compounded.cumUsdPct.toFixed(1)}% USD
                </>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
            <div className="text-[10.5px] font-medium text-[var(--text-muted)]">
              vs Buy &amp; Hold (día 1)
            </div>
            <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)] sm:text-base">
              {compounded.cumBhUsdPct >= 0 ? "+" : ""}
              {compounded.cumBhUsdPct.toFixed(1)}% USD
            </div>
            <div
              className={`mt-0.5 font-mono text-[11px] font-medium tabular-nums ${
                compounded.alphaPp >= 0
                  ? "text-[var(--positive)]"
                  : "text-[var(--negative)]"
              }`}
            >
              {compounded.alphaPp >= 0 ? "+" : ""}
              {compounded.alphaPp.toFixed(1)} pp de diferencia
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
            <div className="text-[10.5px] font-medium text-[var(--text-muted)]">
              Peor caída máxima
            </div>
            <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--negative)] sm:text-base">
              -{compounded.worstDdPct.toFixed(1)}%
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              Caja prom. {compounded.avgCashPct.toFixed(0)}%
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
            <div className="text-[10.5px] font-medium text-[var(--text-muted)]">
              Operaciones / Acierto
            </div>
            <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)] sm:text-base">
              {compounded.totalTrades} op.
            </div>
            <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {compounded.winRatePct.toFixed(0)}% ganadoras
            </div>
          </div>
        </div>
      )}

      {/* Year-by-year selector cards */}
      {yearsDesc.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-[var(--text-primary)]">
              Rendimiento año por año (tocá un año para ver qué hubiera hecho la app)
            </h4>
            <span className="text-[10.5px] text-[var(--text-muted)]">
              Arrancando cada año con US$ {initialCapitalUsd.toLocaleString("en-US")}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {yearsDesc.map((rep) => {
              const s = rep.simulation.strategy;
              const bh = rep.simulation.buyAndHold;
              const active = activeReport?.year === rep.year;
              const winUsd = s.netReturnPct >= 0;
              const macro = isArs && argMacro ? argMacro.annualMacro[rep.year] : null;
              const startCcl = macro?.cclStart ?? cclLive;
              const endCcl = macro?.cclEnd ?? cclLive;
              const startArs = rep.initialCapital * startCcl;
              const endArs = s.finalEquity * endCcl;
              const arsRetPct =
                startArs > 0 ? (endArs / startArs - 1) * 100 : s.netReturnPct;

              return (
                <button
                  key={rep.year}
                  type="button"
                  onClick={() => setSelectedYear(rep.year)}
                  className={`rounded-xl border p-3.5 text-left transition ${
                    active
                      ? "border-[var(--text-primary)] bg-[var(--bg-card)] shadow-sm ring-1 ring-[var(--text-primary)]/10"
                      : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {rep.year}
                      {rep.isYearToDate ? " (en curso)" : ""}
                    </span>
                    <span className="font-mono text-[10.5px] text-[var(--text-muted)]">
                      {s.totalTrades} op.
                    </span>
                  </div>

                  <div className="mt-1.5 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                    {isArs ? formatArs(endArs) : fmtUsd(s.finalEquity)}
                  </div>
                  {isArs && (
                    <div className="font-mono text-[10.5px] text-[var(--text-secondary)]">
                      ({formatUsdExact(s.finalEquity)})
                    </div>
                  )}

                  <div
                    className={`mt-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                      (isArs ? arsRetPct : s.netReturnPct) >= 0
                        ? "text-[var(--positive)]"
                        : "text-[var(--negative)]"
                    }`}
                  >
                    {isArs ? (
                      <>
                        {arsRetPct >= 0 ? "+" : ""}
                        {arsRetPct.toFixed(1)}% AR$ ·{" "}
                        <span
                          className={
                            winUsd
                              ? "text-[var(--positive)]"
                              : "text-[var(--negative)]"
                          }
                        >
                          {winUsd ? "+" : ""}
                          {s.netReturnPct.toFixed(1)}% USD
                        </span>
                      </>
                    ) : (
                      <>
                        {winUsd ? "+" : ""}
                        {s.netReturnPct.toFixed(1)}% USD
                      </>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t border-[var(--border-subtle)] pt-1.5 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                    <span>
                      B&amp;H {bh.netReturnPct >= 0 ? "+" : ""}
                      {bh.netReturnPct.toFixed(1)}%
                    </span>
                    {s.dividendReturnPct >= 0.1 && (
                      <span className="text-[var(--positive)]">
                        +{s.dividendReturnPct.toFixed(1)}% div.
                      </span>
                    )}
                    <span className="text-[var(--negative)]">
                      DD -{s.maxDrawdownPct.toFixed(1)}%
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected year operations list */}
      {activeReport && (
        <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
            <div>
              <h4 className="text-xs font-semibold text-[var(--text-primary)]">
                ¿Qué hubiera hecho la app en {activeReport.year}?
              </h4>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                {activeReport.simulation.fromDate} → {activeReport.simulation.toDate} · Liquidez promedio{" "}
                {activeReport.simulation.strategy.avgCashPct.toFixed(0)}%
              </p>
            </div>
            <span className="rounded bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[10.5px] font-medium text-[var(--text-secondary)]">
              {trades.length} movimiento{trades.length === 1 ? "" : "s"}
            </span>
          </div>

          {trades.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-[var(--text-secondary)]">
              En {activeReport.year} la app protegió el capital en efectivo porque ninguno de los
              activos elegidos dio una oportunidad válida con tendencia saludable.
            </div>
          ) : (
            <div className={`${compact ? "max-h-60" : "max-h-80"} divide-y divide-[var(--border-subtle)] overflow-y-auto`}>
              {trades.map((t, idx) => {
                const win = t.pnlUsd >= 0;
                const held = t.exitReason === "YEAR_END" || t.exitReason === "END_OF_DATA";
                return (
                  <div
                    key={`${t.symbol}-${t.entryDate}-${idx}`}
                    className="flex flex-col gap-1.5 px-4 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <AssetLogo symbol={t.symbol} size="xs" />
                        <span className="font-mono font-semibold text-[var(--text-primary)]">
                          {t.symbol}
                        </span>
                        <span className="font-mono text-[10.5px] text-[var(--text-muted)]">
                          {t.entryDate} → {held ? "al cierre" : t.exitDate}
                        </span>
                        <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                          {EXIT_REASON_LABELS[t.exitReason]}
                        </span>
                      </div>
                      {!isSimple && (
                        <p className="line-clamp-1 text-[11px] text-[var(--text-secondary)]">
                          {t.entryReason}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center justify-between gap-4 font-mono tabular-nums sm:flex-col sm:items-end sm:gap-0">
                      <span
                        className={`text-xs font-semibold ${
                          win ? "text-[var(--positive)]" : "text-[var(--negative)]"
                        }`}
                      >
                        {fmtSignedUsd(t.pnlUsd)} ({win ? "+" : ""}
                        {t.pnlPct.toFixed(1)}%)
                      </span>
                      <span className="text-[10px] text-[var(--text-muted)]">
                        US$ {t.entryPrice.toFixed(2)} → US$ {t.exitPrice.toFixed(2)}
                        {t.dividendUsd >= 0.05 ? ` · +US$ ${t.dividendUsd.toFixed(2)} div` : ""}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Opportunities the app looks for today */}
      {study.opportunities.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
          <div className="border-b border-[var(--border-subtle)] px-4 py-3">
            <h4 className="text-xs font-semibold text-[var(--text-primary)]">
              Oportunidades que busca la app hoy en tu selección
            </h4>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              Precio actual vs zona objetivo de compra que monitorea el motor.
            </p>
          </div>
          <div className={`${compact ? "max-h-52" : "max-h-72"} divide-y divide-[var(--border-subtle)] overflow-y-auto`}>
            {study.opportunities.map((op) => {
              const meta = STATUS_META[op.status];
              const cedear = isArs ? getCedearSpec(op.symbol) : null;
              const arsPrice =
                isArs && cedear
                  ? computeCedearPriceArs(op.currentPrice, cclLive, cedear.ratio)
                  : null;
              const targetArsPrice =
                isArs && cedear
                  ? computeCedearPriceArs(op.targetBuyPrice, cclLive, cedear.ratio)
                  : null;

              return (
                <div
                  key={op.symbol}
                  className="flex flex-col gap-1.5 px-4 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <AssetLogo symbol={op.symbol} size="xs" />
                      <span className="font-mono font-semibold text-[var(--text-primary)]">
                        {op.symbol}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      {isArs && cedear && (
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          {cedear.isLocalArg ? "BYMA" : `CEDEAR ${cedear.ratio}:1`}
                        </span>
                      )}
                    </div>
                    <p className="line-clamp-1 text-[11px] text-[var(--text-secondary)]">
                      {op.headline}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-4 font-mono text-[11px] tabular-nums sm:flex-col sm:items-end sm:gap-0">
                    <span className="font-semibold text-[var(--text-primary)]">
                      Hoy:{" "}
                      {arsPrice !== null
                        ? `${formatArs(arsPrice)} (US$ ${op.currentPrice.toFixed(2)})`
                        : fmtUsd(op.currentPrice)}
                    </span>
                    <span className="text-[10.5px] text-[var(--text-muted)]">
                      Buscamos:{" "}
                      {targetArsPrice !== null
                        ? `${formatArs(targetArsPrice)} (US$ ${op.targetBuyPrice.toFixed(2)})`
                        : fmtUsd(op.targetBuyPrice)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Warnings for tickers without enough history */}
      {study.warnings.length > 0 && (
        <div className="flex items-start gap-2 rounded-lg border border-[var(--warning)]/25 bg-[var(--warning-soft)] px-3 py-2 text-[11px] text-[var(--warning)]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{study.warnings.join(" · ")}</span>
        </div>
      )}
    </div>
  );
}
