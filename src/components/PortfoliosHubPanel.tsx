"use client";

import React, { useState } from "react";
import {
  ArrowUpRight,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  Wallet,
} from "lucide-react";
import type {
  PortfolioLeaderboardCard,
  PortfoliosLeaderboardResponse,
} from "@/lib/paper/portfolio";
import {
  CATEGORY_META,
  INVESTOR_STRATEGIES,
  InvestorStrategyId,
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

type HubTab =
  | "ALL"
  | "CONSERVATIVE"
  | "QUALITY"
  | "GROWTH"
  | "CUSTOM"
  | "HISTORY";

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
  const w = 104;
  const h = 30;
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
        Cargando carteras modelo y oportunidades...
      </div>
    );
  }

  const { cycle, portfolios, annualHistory } = leaderboard;
  const conservativeList = portfolios.filter(
    (p) => p.riskProfile === "CONSERVADOR" || p.category === "BONDS",
  );
  const qualityList = portfolios.filter(
    (p) =>
      p.category === "DIVIDENDS" ||
      p.category === "SP500_BONDS" ||
      p.category === "GOLD" ||
      p.investorStrategy === "BUFFETT_VALUE" ||
      p.investorStrategy === "DALIO_ALL_WEATHER",
  );
  const growthList = portfolios.filter(
    (p) =>
      p.category === "TECH" ||
      p.category === "AI" ||
      p.category === "CRYPTO" ||
      p.riskProfile === "AGRESIVO",
  );
  const customs = portfolios.filter((p) => !p.isPreset);

  const visibleList: PortfolioLeaderboardCard[] =
    tab === "CONSERVATIVE"
      ? conservativeList
      : tab === "QUALITY"
        ? qualityList
        : tab === "GROWTH"
          ? growthList
          : tab === "CUSTOM"
            ? customs
            : portfolios;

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
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 py-6 lg:p-8">
      {/* Executive Investor Hero */}
      <div className="relative overflow-hidden rounded-2xl border border-[#1a2436] bg-[#0b111d] p-6 lg:p-7">
        <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-emerald-500/8 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-48 w-48 rounded-full bg-cyan-500/6 blur-3xl" />

        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Estrategias Profesionales · Liquidez Protegida · Simulación Multi-Año
            </div>
            <h1 className="mt-3 text-xl font-bold tracking-tight text-[#f1f5f9] lg:text-2xl">
              Armá tu cartera según tus preferencias. Comprá solo cuando hay oportunidad.
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#93a4bd] lg:text-[13px]">
              Estudiamos acciones, bonos del Tesoro, ETFs, oro y cripto con soportes, resistencias,
              patrones de los últimos años y criterios de inversores profesionales (Buffett, Minervini,
              Dalio y Antonacci). Tu cartera conserva liquidez y te explica exactamente qué precio busca.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenBuilder}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-[#04110b] transition hover:bg-emerald-400"
            >
              <Plus className="h-4 w-4" />
              Armar mi Cartera
            </button>

            <button
              type="button"
              onClick={() => void onRebalanceNow()}
              disabled={rebalancing}
              className="inline-flex items-center gap-2 rounded-xl border border-[#1f2b40] bg-[#0d1320] px-3.5 py-2.5 text-xs font-medium text-[#cbd5e1] transition hover:border-cyan-500/40 hover:text-cyan-200 disabled:opacity-50"
            >
              {rebalancing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Buscar oportunidades ahora
            </button>
          </div>
        </div>

        {/* 3 concise value pillars */}
        <div className="relative mt-5 grid grid-cols-1 gap-3 border-t border-[#1a2436] pt-4 sm:grid-cols-3">
          <MiniPillar
            icon={<Wallet className="h-3.5 w-3.5 text-amber-300" />}
            title="Nunca te quedás sin efectivo"
            text="Mantenemos reserva de liquidez mínima (15%–30%) esperando descuentos reales."
          />
          <MiniPillar
            icon={<Sparkles className="h-3.5 w-3.5 text-emerald-300" />}
            title="Precios objetivo explicados"
            text="Cada activo muestra su zona de compra, soporte, resistencia y por qué esperar."
          />
          <MiniPillar
            icon={<Trophy className="h-3.5 w-3.5 text-cyan-300" />}
            title="Simulación 1A / 2A / 3A"
            text="Probá cómo habría rendido tu cartera frente a Buy & Hold antes y después de editarla."
          />
        </div>
      </div>

      {/* Category / Profile Filters */}
      <div className="flex flex-wrap items-center gap-1.5">
        <TabButton active={tab === "ALL"} onClick={() => setTab("ALL")}>
          Todas ({portfolios.length})
        </TabButton>
        <TabButton active={tab === "CONSERVATIVE"} onClick={() => setTab("CONSERVATIVE")}>
          Conservadoras &amp; Bonos ({conservativeList.length})
        </TabButton>
        <TabButton active={tab === "QUALITY"} onClick={() => setTab("QUALITY")}>
          Calidad &amp; Refugio ({qualityList.length})
        </TabButton>
        <TabButton active={tab === "GROWTH"} onClick={() => setTab("GROWTH")}>
          Crecimiento, IA &amp; Cripto ({growthList.length})
        </TabButton>
        <TabButton active={tab === "CUSTOM"} onClick={() => setTab("CUSTOM")}>
          Mis Carteras ({customs.length})
        </TabButton>
        <TabButton active={tab === "HISTORY"} onClick={() => setTab("HISTORY")}>
          Historial Anual
        </TabButton>
      </div>

      {/* Cards or Annual History */}
      {tab === "HISTORY" ? (
        <div className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5">
          <div className="mb-3 flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-300" />
            <h2 className="text-sm font-semibold text-[#e6edf7]">
              Resultados Históricos Anuales (Ciclo {cycle.year} en curso · día {cycle.dayOfYear}/{cycle.totalDaysInYear})
            </h2>
          </div>

          {annualHistory.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#26334a] px-6 py-12 text-center">
              <p className="text-xs font-medium text-[#cbd5e1]">
                Todavía no cerró el ciclo {cycle.year}.
              </p>
              <p className="mt-1 text-[11px] text-[#617189]">
                Al cerrar cada año, el sistema archiva el desempeño real de cada cartera acá y podés seguir
                viendo la simulación histórica de 1, 2 y 3 años entrando a cualquier cartera.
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
            Todavía no armaste una cartera personalizada.
          </p>
          <p className="mt-1 text-[11px] text-[#617189]">
            Elegí bonos, dividendos, S&amp;P 500, Big Tech, oro o cripto y previsualizá su simulación antes de crearla.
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
            const cat =
              CATEGORY_META[p.category as PortfolioCategory] ?? CATEGORY_META.CUSTOM;
            const risk =
              RISK_PROFILE_DEFAULTS[p.riskProfile as RiskProfile] ??
              RISK_PROFILE_DEFAULTS.MODERADO;
            const strat =
              INVESTOR_STRATEGIES[p.investorStrategy as InvestorStrategyId] ??
              INVESTOR_STRATEGIES.BALANCED_QUANT;
            const isUp = p.summary.totalReturnPct >= 0;
            const cashPct = Math.min(100, Math.max(0, p.summary.cashPct ?? 100));
            const investedPct = Math.max(0, 100 - cashPct);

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
                  {/* Top Badges */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${risk.badgeClass}`}
                      >
                        {risk.label}
                      </span>
                      <span
                        className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${strat.badgeClass}`}
                      >
                        {strat.shortLabel}
                      </span>
                      <span
                        className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${cat.badgeClass}`}
                      >
                        {cat.label}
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

                  {/* Name & Description */}
                  <div className="mt-3">
                    <h3 className="text-sm font-semibold text-[#f1f5f9]">{p.name}</h3>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#617189]">
                      {p.description}
                    </p>
                  </div>

                  {/* Equity + Return % + Sparkline */}
                  <div className="mt-4 flex items-end justify-between gap-3">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-[#617189]">
                        Seguimiento en vivo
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

                  {/* Cash Liquidity vs Invested Bar */}
                  <div className="mt-3.5 rounded-xl bg-[#080d17] px-3 py-2">
                    <div className="mb-1 flex items-center justify-between font-mono text-[10px]">
                      <span className="text-amber-200">
                        Liquidez {cashPct.toFixed(0)}% (piso {p.minCashReservePct}%)
                      </span>
                      <span className="text-emerald-300">
                        Invertido {investedPct.toFixed(0)}%
                      </span>
                    </div>
                    <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[#1a2436]">
                      <div
                        className="h-full bg-emerald-500 transition-all"
                        style={{ width: `${investedPct}%` }}
                      />
                      <div
                        className="h-full bg-amber-400/70 transition-all"
                        style={{ width: `${cashPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Assets preview */}
                  <div className="mt-3 flex flex-wrap gap-1">
                    {p.symbols.length === 0 ? (
                      <span className="rounded bg-[#121a2b] px-1.5 py-0.5 font-mono text-[9px] text-cyan-300">
                        Selección global diversificada
                      </span>
                    ) : (
                      <>
                        {p.symbols.slice(0, 6).map((sym) => (
                          <span
                            key={sym}
                            className="rounded bg-[#0d1320] px-1.5 py-0.5 font-mono text-[9px] text-[#93a4bd]"
                          >
                            {sym}
                          </span>
                        ))}
                        {p.symbols.length > 6 && (
                          <span className="rounded bg-[#0d1320] px-1.5 py-0.5 font-mono text-[9px] text-[#617189]">
                            +{p.symbols.length - 6}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Footer CTA */}
                <div className="space-y-2 border-t border-[#1a2436] pt-3">
                  <div className="flex items-center justify-between text-[10px] text-[#617189]">
                    <span className="truncate pr-2 text-[#93a4bd]">
                      {p.lastDecisionSummary || "Esperando oportunidades de compra..."}
                    </span>
                    <span className="shrink-0 font-mono">{fmtRelativeTime(p.lastDecisionAt)}</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-medium text-emerald-300">
                    <span>Ver oportunidades y simulación</span>
                    <span className="transition group-hover:translate-x-0.5">→</span>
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

function MiniPillar({
  icon,
  title,
  text,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
}) {
  return (
    <div className="flex items-start gap-2.5 text-xs">
      <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[#1f2b40] bg-[#080d17]">
        {icon}
      </div>
      <div>
        <div className="font-semibold text-[#e6edf7]">{title}</div>
        <div className="mt-0.5 text-[11px] text-[#617189]">{text}</div>
      </div>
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
