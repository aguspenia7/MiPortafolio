"use client";

import React, { useState } from "react";
import {
  ArrowUpRight,
  CalendarClock,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Trophy,
} from "lucide-react";
import type {
  PortfolioLeaderboardCard,
  PortfoliosLeaderboardResponse,
} from "@/lib/paper/portfolio";
import {
  CATEGORY_META,
  PortfolioCategory,
  RISK_PROFILE_DEFAULTS,
  RiskProfile,
} from "@/lib/paper/presets";

interface PortfoliosHubPanelProps {
  leaderboard: PortfoliosLeaderboardResponse | null;
  rebalancing: boolean;
  onSelectPortfolio: (accountId: string) => void;
  onOpenBuilder: () => void;
  onRebalanceNow: () => Promise<void>;
  onDeleteCustom: (accountId: string) => Promise<void>;
}

type HubTab = "ALL" | "PRESETS" | "CUSTOM" | "HISTORY";

function fmtUsd(v: number): string {
  return `$${Math.abs(v).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtRelativeTime(iso: string | null): string {
  if (!iso) return "Pendiente";
  const diffMs = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diffMs / 60_000);
  if (min < 1) return "Ahora";
  if (min < 60) return `Hace ${min}m`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `Hace ${hrs}h`;
  return `Hace ${Math.floor(hrs / 24)}d`;
}

function MiniSparkline({ values, positive }: { values: number[]; positive: boolean }) {
  const pts = values.length >= 2 ? values : [10000, 10000];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;
  const w = 120;
  const h = 32;
  const coords = pts
    .map((v, i) => {
      const x = (i / (pts.length - 1)) * w;
      const y = h - 3 - ((v - min) / span) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible">
      <polyline
        fill="none"
        stroke={positive ? "#10b981" : "#f43f5e"}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
}

export function PortfoliosHubPanel({
  leaderboard,
  rebalancing,
  onSelectPortfolio,
  onOpenBuilder,
  onRebalanceNow,
  onDeleteCustom,
}: PortfoliosHubPanelProps) {
  const [tab, setTab] = useState<HubTab>("ALL");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  if (!leaderboard) {
    return (
      <div className="mx-auto flex max-w-6xl items-center justify-center py-24 text-xs text-[#93a4bd]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-emerald-400" />
        Cargando carteras autónomas 24/7...
      </div>
    );
  }

  const { cycle, portfolios, annualHistory } = leaderboard;
  const presets = portfolios.filter((p) => p.isPreset);
  const customs = portfolios.filter((p) => !p.isPreset);

  const visibleList: PortfolioLeaderboardCard[] =
    tab === "PRESETS" ? presets : tab === "CUSTOM" ? customs : portfolios;

  const handleDelete = async (e: React.MouseEvent, id: string, name: string) => {
    e.stopPropagation();
    if (!window.confirm(`¿Eliminar la cartera "${name}"?`)) return;
    setDeletingId(id);
    try {
      await onDeleteCustom(id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-4 py-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#f1f5f9]">
            Carteras Autónomas 24/7
          </h1>
          <p className="mt-0.5 text-xs text-[#617189]">
            Cada cartera decide sola cuándo comprar, vender o rotar 24/7 buscando el máximo % anual.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void onRebalanceNow()}
            disabled={rebalancing}
            className="inline-flex items-center gap-2 rounded-xl border border-[#1f2b40] bg-[#0d1320] px-3.5 py-2 text-xs font-medium text-[#cbd5e1] transition hover:border-cyan-500/40 hover:text-cyan-200 disabled:opacity-50"
          >
            {rebalancing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Evaluar 24/7 ahora
          </button>

          <button
            type="button"
            onClick={onOpenBuilder}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-[#04110b] transition hover:bg-emerald-400"
          >
            <Plus className="h-3.5 w-3.5" />
            Armar mi Cartera
          </button>
        </div>
      </div>

      {/* Annual Competition Progress Banner */}
      <div className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-300">
              <CalendarClock className="h-4 w-4" />
            </div>
            <div>
              <div className="font-semibold text-[#e6edf7]">
                Competencia Anual {cycle.year}
              </div>
              <div className="text-[11px] text-[#617189]">
                Día {cycle.dayOfYear}/{cycle.totalDaysInYear} · Faltan{" "}
                <span className="font-mono text-amber-300">{cycle.daysRemaining} días</span> para
                el cierre anual (31/12) y reinicio automático en $10,000.
              </div>
            </div>
          </div>

          <span className="font-mono text-xs font-semibold text-emerald-400 tabular-nums">
            {cycle.progressPct.toFixed(1)}% del año
          </span>
        </div>

        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#1a2436]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all"
            style={{ width: `${Math.min(100, Math.max(1, cycle.progressPct))}%` }}
          />
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        <TabButton active={tab === "ALL"} onClick={() => setTab("ALL")}>
          Todas ({portfolios.length})
        </TabButton>
        <TabButton active={tab === "PRESETS"} onClick={() => setTab("PRESETS")}>
          Principales ({presets.length})
        </TabButton>
        <TabButton active={tab === "CUSTOM"} onClick={() => setTab("CUSTOM")}>
          Mis Carteras ({customs.length})
        </TabButton>
        <TabButton active={tab === "HISTORY"} onClick={() => setTab("HISTORY")}>
          Historial Anual
        </TabButton>
      </div>

      {/* Body */}
      {tab === "HISTORY" ? (
        <div className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5">
          <div className="mb-3 flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-300" />
            <h2 className="text-sm font-semibold text-[#e6edf7]">
              Resultados Históricos Anuales
            </h2>
          </div>

          {annualHistory.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#26334a] px-6 py-12 text-center">
              <p className="text-xs font-medium text-[#cbd5e1]">
                Todavía no cerró el ciclo {cycle.year}.
              </p>
              <p className="mt-1 text-[11px] text-[#617189]">
                Cada 31 de diciembre a las 00:00 UTC, el sistema cierra posiciones, archiva el
                ranking ganador acá y reinicia todas las carteras en $10,000 para el año siguiente.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs tabular-nums">
                <thead className="border-b border-[#1a2436] text-[10px] uppercase tracking-wider text-[#617189]">
                  <tr>
                    <th className="pb-2">Año</th>
                    <th className="pb-2">Cartera</th>
                    <th className="pb-2 text-right">Inicial → Final</th>
                    <th className="pb-2 text-right">Retorno %</th>
                    <th className="pb-2 text-right">Trades / WR</th>
                    <th className="pb-2 text-right">Max DD</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1a2436]/60 font-mono text-[11px]">
                  {annualHistory.map((r) => {
                    const win = r.returnPct >= 0;
                    return (
                      <tr key={r.id}>
                        <td className="py-2.5 text-amber-300">{r.year}</td>
                        <td className="py-2.5 font-sans font-medium text-[#e6edf7]">
                          {r.accountName}
                        </td>
                        <td className="py-2.5 text-right text-[#cbd5e1]">
                          {fmtUsd(r.startEquity)} → {fmtUsd(r.endEquity)}
                        </td>
                        <td
                          className={`py-2.5 text-right font-semibold ${
                            win ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {win ? "+" : ""}
                          {r.returnPct.toFixed(2)}%
                        </td>
                        <td className="py-2.5 text-right text-[#93a4bd]">
                          {r.totalTrades} · {r.winRatePct.toFixed(0)}%
                        </td>
                        <td className="py-2.5 text-right text-rose-400">
                          -{r.maxDrawdownPct.toFixed(2)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : visibleList.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#26334a] bg-[#0b111d] px-6 py-16 text-center">
          <p className="text-xs font-medium text-[#cbd5e1]">
            Todavía no creaste carteras personalizadas.
          </p>
          <p className="mt-1 text-[11px] text-[#617189]">
            Combiná Tecnológicas, S&amp;P 500, Bonos, Oro, IA o Cripto en segundos.
          </p>
          <button
            type="button"
            onClick={onOpenBuilder}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-[#04110b] hover:bg-emerald-400"
          >
            <Plus className="h-3.5 w-3.5" />
            Armar mi Cartera
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleList.map((p) => {
            const rankIdx = portfolios.findIndex((x) => x.id === p.id) + 1;
            const cat =
              CATEGORY_META[p.category as PortfolioCategory] ?? CATEGORY_META.CUSTOM;
            const risk =
              RISK_PROFILE_DEFAULTS[p.riskProfile as RiskProfile] ??
              RISK_PROFILE_DEFAULTS.MODERADO;
            const isUp = p.summary.totalReturnPct >= 0;

            return (
              <div
                key={p.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectPortfolio(p.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") onSelectPortfolio(p.id);
                }}
                className="group flex cursor-pointer flex-col justify-between gap-4 rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5 text-left transition hover:border-emerald-500/40"
              >
                <div>
                  {/* Rank + Badges + Delete */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          rankIdx === 1
                            ? "bg-amber-500/20 text-amber-200"
                            : "bg-[#121a2b] text-[#93a4bd]"
                        }`}
                      >
                        #{rankIdx}
                      </span>
                      <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${cat.badgeClass}`}>
                        {cat.label}
                      </span>
                      <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${risk.badgeClass}`}>
                        {risk.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      {!p.isPreset && (
                        <button
                          type="button"
                          disabled={deletingId === p.id}
                          onClick={(e) => void handleDelete(e, p.id, p.name)}
                          className="flex h-6 w-6 items-center justify-center rounded-md text-[#617189] hover:bg-rose-500/15 hover:text-rose-300"
                          title="Eliminar cartera"
                        >
                          {deletingId === p.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Trash2 className="h-3 w-3" />
                          )}
                        </button>
                      )}
                      <ArrowUpRight className="h-4 w-4 text-[#475569] transition group-hover:text-emerald-400" />
                    </div>
                  </div>

                  {/* Name & Desc */}
                  <div className="mt-3">
                    <h3 className="text-sm font-semibold text-[#f1f5f9]">{p.name}</h3>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#617189]">
                      {p.description}
                    </p>
                  </div>

                  {/* Hero YTD % + Sparkline */}
                  <div className="mt-4 flex items-end justify-between gap-3">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-[#617189]">
                        Retorno {p.cycleYear}
                      </div>
                      <div
                        className={`mt-0.5 font-mono text-2xl font-bold tracking-tight tabular-nums ${
                          isUp ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {isUp ? "+" : ""}
                        {p.summary.totalReturnPct.toFixed(2)}%
                      </div>
                      <div className="font-mono text-[11px] text-[#93a4bd] tabular-nums">
                        {fmtUsd(p.summary.equityUsd)}
                      </div>
                    </div>

                    <MiniSparkline values={p.sparkline} positive={isUp} />
                  </div>

                  {/* Rules & Assets */}
                  <div className="mt-3.5 flex flex-wrap gap-1">
                    <span className="rounded bg-[#121a2b] px-1.5 py-0.5 font-mono text-[9px] text-amber-300">
                      {p.maxLeverage === 1 ? "Spot x1" : `Hasta x${p.maxLeverage}`}
                    </span>
                    <span className="rounded bg-[#121a2b] px-1.5 py-0.5 font-mono text-[9px] text-[#93a4bd]">
                      {p.allowShorts ? "Long+Short" : "Solo Long"}
                    </span>
                    {p.symbols.length === 0 ? (
                      <span className="rounded bg-[#121a2b] px-1.5 py-0.5 font-mono text-[9px] text-cyan-300">
                        Todos (64 activos)
                      </span>
                    ) : (
                      <>
                        {p.symbols.slice(0, 5).map((sym) => (
                          <span
                            key={sym}
                            className="rounded bg-[#0d1320] px-1.5 py-0.5 font-mono text-[9px] text-[#93a4bd]"
                          >
                            {sym}
                          </span>
                        ))}
                        {p.symbols.length > 5 && (
                          <span className="rounded bg-[#0d1320] px-1.5 py-0.5 font-mono text-[9px] text-[#617189]">
                            +{p.symbols.length - 5}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Footer stats + last decision */}
                <div className="space-y-2.5 border-t border-[#1a2436] pt-3">
                  <div className="grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums">
                    <div>
                      <div className="text-[9px] uppercase text-[#617189]">Abiertas</div>
                      <div className="text-[#e6edf7]">
                        {p.summary.openCount}/{p.maxOpenPositions}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase text-[#617189]">Win Rate</div>
                      <div className="text-[#e6edf7]">
                        {p.summary.closedCount > 0
                          ? `${p.summary.winRatePct.toFixed(0)}%`
                          : "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase text-[#617189]">Max DD</div>
                      <div className="text-rose-400">
                        -{p.summary.maxDrawdownPct.toFixed(2)}%
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg bg-[#080d17] px-2.5 py-1.5 text-[10px]">
                    <div className="flex items-center justify-between gap-2 text-[#617189]">
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-400/90">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                        Auto 24/7
                      </span>
                      <span className="font-mono">{fmtRelativeTime(p.lastDecisionAt)}</span>
                    </div>
                    <p className="mt-0.5 truncate text-[#93a4bd]">
                      {p.lastDecisionSummary || "Esperando próxima evaluación..."}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
        active
          ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-200"
          : "border-[#1a2436] bg-[#0b111d] text-[#93a4bd] hover:text-[#e6edf7]"
      }`}
    >
      {children}
    </button>
  );
}
