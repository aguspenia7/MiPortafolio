"use client";

import React, { useMemo } from "react";
import { CalendarDays, PiggyBank, TrendingUp } from "lucide-react";
import {
  ArgentinaMacroData,
  CurrencyMode,
  formatArs,
  getCedearSpec,
} from "@/lib/argentina/cedears";
import type { AssetOpportunityAnalysis } from "@/lib/portfolio/opportunities";
import type { PortfolioSimulationResult } from "@/lib/portfolio/simulator";
import type { ExperienceLevel } from "@/lib/ui/experience";
import { AssetLogo } from "./AssetLogo";

interface MonthlyPlanAdvisorCardProps {
  monthlyUsd: number;
  opportunities: AssetOpportunityAnalysis[];
  simulation: PortfolioSimulationResult | null;
  currencyMode?: CurrencyMode;
  argMacro?: ArgentinaMacroData | null;
  experienceLevel?: ExperienceLevel;
}

function fmtUsd(v: number): string {
  return `$${Math.abs(v).toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export function MonthlyPlanAdvisorCard({
  monthlyUsd,
  opportunities,
  simulation,
  currencyMode = "USD",
  argMacro = null,
  experienceLevel = "INTERMEDIATE",
}: MonthlyPlanAdvisorCardProps) {
  const isArs = currencyMode === "ARS" && argMacro !== null;
  const ccl = argMacro?.live.ccl ?? 1;
  const isSimple = experienceLevel === "BEGINNER";

  // Build this month's actionable allocation call from current live opportunities
  const monthlyCall = useMemo(() => {
    const buyNow = opportunities
      .filter((o) => o.status === "BUY_NOW")
      .sort((a, b) => b.opportunityScore - a.opportunityScore);
    const nearZone = opportunities
      .filter((o) => o.status === "NEAR_ZONE")
      .sort((a, b) => b.opportunityScore - a.opportunityScore);

    const picks = buyNow.length > 0 ? buyNow.slice(0, 2) : nearZone.slice(0, 2);

    if (picks.length === 0) {
      const watch = opportunities
        .filter((o) => o.status === "WAITING_PULLBACK")
        .sort((a, b) => b.distanceToTargetPct - a.distanceToTargetPct)
        .slice(0, 2);
      return {
        action: "HOLD_CASH" as const,
        allocations: [] as Array<{
          opp: AssetOpportunityAnalysis;
          usd: number;
          pct: number;
        }>,
        watch,
      };
    }

    if (picks.length === 1) {
      return {
        action: "BUY" as const,
        allocations: [{ opp: picks[0], usd: monthlyUsd, pct: 100 }],
        watch: [] as AssetOpportunityAnalysis[],
      };
    }

    const firstPct = buyNow.length >= 2 ? 60 : buyNow.length === 1 ? 65 : 50;
    const firstUsd = Math.round((monthlyUsd * firstPct) / 100);
    const secondUsd = Math.max(0, monthlyUsd - firstUsd);
    return {
      action: "BUY" as const,
      allocations: [
        { opp: picks[0], usd: firstUsd, pct: firstPct },
        { opp: picks[1], usd: secondUsd, pct: 100 - firstPct },
      ],
      watch: [] as AssetOpportunityAnalysis[],
    };
  }, [opportunities, monthlyUsd]);

  const history = simulation?.monthlyPlanHistory ?? [];
  const lastHistory = history.slice().reverse();

  return (
    <div className="mt-4 space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4">
      {/* Actionable Call for THIS MONTH */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
            {monthlyCall.action === "BUY" ? (
              <TrendingUp className="h-4 w-4 text-[var(--positive)]" />
            ) : (
              <PiggyBank className="h-4 w-4 text-[var(--liquidity)]" />
            )}
            <span>
              {isSimple
                ? `Tu plan para este mes (${isArs ? formatArs(monthlyUsd * ccl) : `${fmtUsd(monthlyUsd)} USD`})`
                : `¿Qué hacer este mes con tus ${fmtUsd(monthlyUsd)} USD${isArs ? ` (≈ ${formatArs(monthlyUsd * ccl)})` : ""}?`}
            </span>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
              monthlyCall.action === "BUY"
                ? "bg-[var(--positive-soft)] text-[var(--positive)]"
                : "bg-[var(--liquidity-soft)] text-[var(--liquidity)]"
            }`}
          >
            {isSimple
              ? monthlyCall.action === "BUY"
                ? "Buen momento para invertir"
                : "Guardar efectivo este mes"
              : monthlyCall.action === "BUY"
                ? "Oportunidad activa"
                : "Guardar liquidez"}
          </span>
        </div>

        {monthlyCall.action === "BUY" ? (
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {monthlyCall.allocations.map(({ opp, usd, pct }) => {
              const cedear = isArs ? getCedearSpec(opp.symbol) : null;
              return (
                <div
                  key={opp.symbol}
                  className="flex items-start justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <AssetLogo symbol={opp.symbol} size={isSimple ? "md" : "sm"} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isSimple ? (
                          <span className="text-xs font-bold text-[var(--text-primary)]">
                            {opp.companyName}
                          </span>
                        ) : (
                          <>
                            <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                              {opp.symbol}
                            </span>
                            <span className="text-[11px] text-[var(--text-muted)]">
                              {opp.companyName}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[var(--text-secondary)]">
                        {isSimple ? "Buen precio hoy para sumar." : opp.headline}
                      </p>
                      {!isSimple && isArs && cedear && (
                        <span className="mt-1 inline-block font-mono text-[10px] text-[var(--text-muted)]">
                          {cedear.isLocalArg ? "BYMA" : `CEDEAR ${cedear.ratio}:1`}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono tabular-nums">
                    {isSimple ? (
                      <div className="text-sm font-bold text-[var(--positive)]">
                        {isArs ? formatArs(usd * ccl) : `${fmtUsd(usd)} USD`}
                      </div>
                    ) : (
                      <>
                        <div className="text-xs font-semibold text-[var(--positive)]">
                          {fmtUsd(usd)} USD
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {isArs ? formatArs(usd * ccl) : `${pct}% del mes`}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 text-xs text-[var(--text-secondary)]">
            <p className="font-medium text-[var(--text-primary)]">
              {isSimple
                ? `Este mes te conviene guardar tus ${isArs ? formatArs(monthlyUsd * ccl) : `${fmtUsd(monthlyUsd)} USD`} esperando un mejor precio.`
                : `Este mes guardá tus ${fmtUsd(monthlyUsd)} USD en efectivo esperando un mejor precio.`}
            </p>
            {!isSimple && monthlyCall.watch.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {monthlyCall.watch.map((w) => (
                  <span
                    key={w.symbol}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-1 font-mono text-[10.5px]"
                  >
                    <AssetLogo symbol={w.symbol} size="xs" />
                    <span className="font-semibold text-[var(--text-primary)]">{w.symbol}</span>
                    <span className="text-[var(--text-muted)]">
                      esperamos ${w.targetBuyPrice.toFixed(2)}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Month-by-month DCA decision history — Moderado & Pro only */}
      {!isSimple && lastHistory.length > 0 && (
        <div className="border-t border-[var(--border-subtle)] pt-3">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
            <CalendarDays className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <span>
              Historial mes a mes aportando {fmtUsd(monthlyUsd)} USD/mes ({lastHistory.length} meses)
            </span>
          </div>
          <div className="max-h-48 divide-y divide-[var(--border-subtle)] overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)]">
            {lastHistory.map((m) => (
              <div
                key={m.month}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="w-16 shrink-0 font-mono font-semibold text-[var(--text-primary)]">
                    {m.month}
                  </span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold ${
                      m.action === "BUY"
                        ? "bg-[var(--positive-soft)] text-[var(--positive)]"
                        : "bg-[var(--liquidity-soft)] text-[var(--liquidity)]"
                    }`}
                  >
                    {m.action === "BUY" ? "Compra" : "Efectivo"}
                  </span>
                  <span className="truncate text-[var(--text-secondary)]">
                    {m.summary}
                  </span>
                </div>
                <div className="shrink-0 font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
                  Aportado {fmtUsd(m.totalContributedUsd)} →{" "}
                  <span className="font-semibold text-[var(--text-primary)]">
                    {fmtUsd(m.endEquityUsd)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
