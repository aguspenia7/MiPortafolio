"use client";

import React, { useState } from "react";
import {
  ArrowDown,
  ArrowUpRight,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
} from "lucide-react";
import {
  ArgentinaMacroData,
  CurrencyMode,
  formatArs,
  isPortfolioCedearFriendly,
} from "@/lib/argentina/cedears";
import type {
  PortfolioLeaderboardCard,
  PortfoliosLeaderboardResponse,
} from "@/lib/paper/portfolio";
import {
  INVESTOR_STRATEGIES,
  InvestorStrategyId,
  RISK_PROFILE_DEFAULTS,
  RiskProfile,
} from "@/lib/paper/presets";
import type { ExperienceLevel } from "@/lib/ui/experience";
import { AssetLogoStack } from "./AssetLogo";

interface PortfoliosHubPanelProps {
  leaderboard: PortfoliosLeaderboardResponse | null;
  searchQuery?: string;
  rebalancing: boolean;
  backfillingAnnual?: boolean;
  experienceLevel?: ExperienceLevel;
  currencyMode?: CurrencyMode;
  argMacro?: ArgentinaMacroData | null;
  onSelectPortfolio: (accountId: string, opts?: { openHistoryYear?: number }) => void;
  onOpenBuilder: () => void;
  onOpenDividends?: () => void;
  onRebalanceNow: () => Promise<void>;
  onDeleteCustom: (accountId: string) => Promise<void>;
}

type HubTab =
  | "ALL"
  | "CEDEARS"
  | "ARGENTINA"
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
  const w = 88;
  const h = 28;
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
        stroke={positive ? "var(--positive)" : "var(--negative)"}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
}

export function PortfoliosHubPanel({
  leaderboard,
  searchQuery = "",
  rebalancing,
  backfillingAnnual = false,
  experienceLevel = "INTERMEDIATE",
  currencyMode = "USD",
  argMacro = null,
  onSelectPortfolio,
  onOpenBuilder,
  onOpenDividends,
  onRebalanceNow,
  onDeleteCustom,
}: PortfoliosHubPanelProps) {
  const [tab, setTab] = useState<HubTab>("ALL");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const isSimple = experienceLevel === "BEGINNER";
  const isArs = currencyMode === "ARS" && argMacro !== null;

  React.useEffect(() => {
    if (isSimple && tab === "HISTORY") setTab("ALL");
  }, [isSimple, tab]);

  if (!leaderboard) {
    return (
      <div className="mx-auto flex max-w-7xl items-center justify-center py-28 text-xs text-[var(--text-secondary)]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[var(--text-muted)]" />
        Cargando carteras modelo...
      </div>
    );
  }

  const { cycle, portfolios, annualHistory } = leaderboard;
  const q = searchQuery.trim().toLowerCase();

  const matchesSearch = (p: PortfolioLeaderboardCard) => {
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      p.symbols.some((s) => s.toLowerCase().includes(q)) ||
      (INVESTOR_STRATEGIES[p.investorStrategy as InvestorStrategyId]?.label
        .toLowerCase()
        .includes(q) ?? false)
    );
  };

  const cedearsList = portfolios.filter(
    (p) => (p.category === "CEDEARS" || isPortfolioCedearFriendly(p.symbols)) && matchesSearch(p),
  );
  const argentinaList = portfolios.filter(
    (p) => p.category === "ARGENTINA" && matchesSearch(p),
  );
  const conservativeList = portfolios.filter(
    (p) => (p.riskProfile === "CONSERVADOR" || p.category === "BONDS") && matchesSearch(p),
  );
  const qualityList = portfolios.filter(
    (p) =>
      (p.category === "DIVIDENDS" ||
        p.category === "SP500_BONDS" ||
        p.category === "GOLD" ||
        p.investorStrategy === "BUFFETT_VALUE" ||
        p.investorStrategy === "DALIO_ALL_WEATHER") &&
      matchesSearch(p),
  );
  const growthList = portfolios.filter(
    (p) =>
      (p.category === "TECH" ||
        p.category === "AI" ||
        p.category === "CRYPTO" ||
        p.riskProfile === "AGRESIVO") &&
      matchesSearch(p),
  );
  const customs = portfolios.filter((p) => !p.isPreset && matchesSearch(p));
  const allFiltered = portfolios.filter(matchesSearch);

  const visibleList: PortfolioLeaderboardCard[] =
    tab === "CEDEARS"
      ? cedearsList
      : tab === "ARGENTINA"
        ? argentinaList
        : tab === "CONSERVATIVE"
          ? conservativeList
          : tab === "QUALITY"
            ? qualityList
            : tab === "GROWTH"
              ? growthList
              : tab === "CUSTOM"
                ? customs
                : allFiltered;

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
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-7 px-4 py-6 lg:px-8 lg:py-8">
      {/* Welcoming Editorial Hero + 3 Value Pillars (hidden while searching) */}
      {q.length === 0 && (
        <div className="flex flex-col gap-4">
          <section className="relative overflow-hidden rounded-2xl border border-black/10 bg-[#0b0d10] text-white shadow-[0_18px_40px_-18px_rgba(11,13,16,0.38)] dark:border-white/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/hero-cordoba-real.jpg"
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover object-center opacity-85"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0b0d10]/88 via-[#0b0d10]/55 to-[#0b0d10]/15" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0b0d10]/70 via-transparent to-[#0b0d10]/30" />

            <div className="relative z-10 max-w-2xl px-6 py-10 sm:px-10 sm:py-12 lg:py-14">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-3 py-1 text-[11px] font-medium text-zinc-200 backdrop-blur-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                {isArs
                  ? "Invertí desde Argentina · Pesos y Dólares"
                  : "MiPortafolio · Gestión Inteligente de Carteras"}
              </div>

              <h1 className="mt-4 text-3xl font-bold leading-[1.12] tracking-tight text-white sm:text-4xl">
                {isArs
                  ? "Hacé crecer tus pesos. Construí tu patrimonio en dólares."
                  : "Buscamos el mayor rendimiento de tu plata."}
              </h1>

              <p className="mt-3.5 max-w-xl text-sm leading-relaxed text-zinc-300 sm:text-[15px]">
                {isArs
                  ? "Estudiamos las mejores empresas del mundo y de Argentina para hacer crecer las carteras de los argentinos con disciplina profesional, comprando en oportunidades reales."
                  : "Estudiamos cada empresa, bono y ETF para comprar en oportunidades reales, cuidar tu capital y generar el mayor retorno posible en cada cartera."}
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    document
                      .getElementById("carteras-grid")
                      ?.scrollIntoView({ behavior: "smooth" })
                  }
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-xs font-semibold text-[#0b0d10] shadow-sm transition hover:bg-zinc-200"
                >
                  Explorar carteras
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onOpenBuilder}
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-4 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/15"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Armar mi cartera
                </button>
                {onOpenDividends && (
                  <button
                    type="button"
                    onClick={onOpenDividends}
                    className="inline-flex h-10 items-center gap-1 px-2 text-xs font-medium text-zinc-200 transition hover:text-white"
                  >
                    Vivir de dividendos
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4.5 shadow-[0_1px_2px_rgba(11,13,16,0.03)]">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-[var(--text-primary)]">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
                Tu plata siempre cuidada
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                Nunca quedás 100% expuesto el primer día. Mantenemos efectivo de reserva esperando
                oportunidades reales de compra.
              </p>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4.5 shadow-[0_1px_2px_rgba(11,13,16,0.03)]">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-[var(--text-primary)]">
                <TrendingUp className="h-4 w-4" />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
                {isArs ? "Invertí en pesos, crecé en dólares" : "Estrategias probadas"}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                {isArs
                  ? "Seguí carteras con CEDEARs y acciones líderes argentinas pensadas para proteger y multiplicar tu patrimonio."
                  : "Combinamos estrategias de Buffett, Dalio, Minervini y Antonacci con control de riesgo y dividendos incluidos."}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4.5 shadow-[0_1px_2px_rgba(11,13,16,0.03)]">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--bg-subtle)] text-[var(--text-primary)]">
                <SlidersHorizontal className="h-4 w-4" />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
                Adaptado a tu experiencia
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                Elegí modo Simple, Moderado o Pro desde el panel izquierdo para ver exactamente el
                nivel de detalle que preferís.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Section Header above Filter Tabs */}
      <section
        id="carteras-grid"
        className="flex scroll-mt-20 flex-wrap items-end justify-between gap-4 pt-2"
      >
        <div>
          <h2 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
            Carteras listas para seguir
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Elegí una cartera según tu perfil y mirá cómo evolucionó año a año.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void onRebalanceNow()}
            disabled={rebalancing}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--text-primary)] shadow-[0_1px_2px_rgba(11,13,16,0.03)] transition hover:border-[var(--border-strong)] disabled:opacity-50"
          >
            {rebalancing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Actualizar
          </button>
        </div>
      </section>

      {/* Clean Underline Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-5 overflow-x-auto border-b border-[var(--border-subtle)] pb-px">
          <TabLink active={tab === "ALL"} onClick={() => setTab("ALL")}>
            Todas ({allFiltered.length})
          </TabLink>
          <TabLink active={tab === "CEDEARS"} onClick={() => setTab("CEDEARS")}>
            CEDEARs ({cedearsList.length})
          </TabLink>
          <TabLink active={tab === "ARGENTINA"} onClick={() => setTab("ARGENTINA")}>
            Acciones Arg ({argentinaList.length})
          </TabLink>
          <TabLink active={tab === "CONSERVATIVE"} onClick={() => setTab("CONSERVATIVE")}>
            Conservadoras
          </TabLink>
          <TabLink active={tab === "QUALITY"} onClick={() => setTab("QUALITY")}>
            Calidad &amp; Refugio
          </TabLink>
          <TabLink active={tab === "GROWTH"} onClick={() => setTab("GROWTH")}>
            Crecimiento &amp; Tech
          </TabLink>
          <TabLink active={tab === "CUSTOM"} onClick={() => setTab("CUSTOM")}>
            Mis Carteras ({customs.length})
          </TabLink>
          {!isSimple && (
            <TabLink active={tab === "HISTORY"} onClick={() => setTab("HISTORY")}>
              Historial Anual
            </TabLink>
          )}
        </div>

        <span className="hidden text-xs text-[var(--text-muted)] xl:inline">
          {portfolios.length} carteras ·{" "}
          {cycle.year < 2027
            ? isArs && argMacro
              ? `En 2027 arrancan con US$ 10k (≈ ${formatArs(10000 * argMacro.live.ccl)})`
              : `Ciclo ${cycle.year} (desde 01/01) · En 2027 arrancan todas en $10,000`
            : `Ciclo ${cycle.year} en vivo`}
        </span>
      </div>

      {/* Cards Grid or Annual History */}
      {tab === "HISTORY" ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Resultados Históricos Anuales
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Ciclo {cycle.year} en curso · Día {cycle.dayOfYear} de {cycle.totalDaysInYear}
          </p>

          {annualHistory.length === 0 ? (
            <div className="mt-5 rounded-lg border border-dashed border-[var(--border-subtle)] px-6 py-14 text-center">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Todavía no cerró el ciclo {cycle.year}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Mientras tanto podés ver la simulación histórica de 1, 2 y 3 años entrando a
                cualquier cartera.
              </p>
            </div>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs tabular-nums">
                <thead className="border-b border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-muted)]">
                  <tr>
                    <th className="pb-3">Año</th>
                    <th className="pb-3">Cartera</th>
                    <th className="pb-3 text-right">Inicial → Final</th>
                    <th className="pb-3 text-right">Retorno</th>
                    <th className="pb-3 text-right">Trades / Acierto</th>
                    <th className="pb-3 text-right">Caída Máx.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] font-mono">
                  {annualHistory.map((r) => {
                    const win = r.returnPct >= 0;
                    return (
                      <tr key={r.id}>
                        <td className="py-3 text-[var(--text-secondary)]">{r.year}</td>
                        <td className="py-3 font-sans font-medium text-[var(--text-primary)]">
                          {r.accountName}
                        </td>
                        <td className="py-3 text-right text-[var(--text-secondary)]">
                          {fmtUsd(r.startEquity)} → {fmtUsd(r.endEquity)}
                        </td>
                        <td
                          className={`py-3 text-right font-semibold ${
                            win ? "text-[var(--positive)]" : "text-[var(--negative)]"
                          }`}
                        >
                          {win ? "+" : ""}
                          {r.returnPct.toFixed(2)}%
                        </td>
                        <td className="py-3 text-right text-[var(--text-secondary)]">
                          {r.totalTrades} · {r.winRatePct.toFixed(0)}%
                        </td>
                        <td className="py-3 text-right text-[var(--negative)]">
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
        <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] px-6 py-16 text-center">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            {q
              ? `No encontramos carteras para "${searchQuery}".`
              : "Todavía no armaste una cartera personalizada."}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Elegí tus bonos, acciones o ETFs favoritos y simulá 2 años antes de crearla.
          </p>
          <button
            type="button"
            onClick={onOpenBuilder}
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-text)] hover:bg-[var(--cta-hover)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Armar mi Cartera
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleList.map((p) => {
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
                className="group flex cursor-pointer flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 text-left shadow-[0_1px_2px_rgba(11,13,16,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[0_12px_28px_-14px_rgba(11,13,16,0.16)]"
              >
                <div>
                  {/* Single restrained metadata line — zero rainbow pills */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[var(--text-muted)]">
                      {isSimple
                        ? `Perfil ${risk.label}`
                        : `${risk.label} · Estilo ${strat.shortLabel}`}
                    </span>

                    <div className="flex items-center gap-1">
                      {!p.isPreset && (
                        <button
                          type="button"
                          disabled={deletingId === p.id}
                          onClick={(e) => void handleDelete(e, p.id, p.name)}
                          className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] transition hover:bg-[var(--negative-soft)] hover:text-[var(--negative)]"
                          title="Eliminar cartera"
                        >
                          {deletingId === p.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Trash2 className="h-3 w-3" />
                          )}
                        </button>
                      )}
                      <ArrowUpRight className="h-4 w-4 text-[var(--text-muted)] transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--text-primary)]" />
                    </div>
                  </div>

                  {/* Title & Desc */}
                  <h3 className="mt-2.5 text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
                    {p.name}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {p.description}
                  </p>

                  {/* Hero return + explicit starting capital + sparkline */}
                  {(() => {
                    const ccl = isArs && argMacro ? argMacro.live.ccl : 1;
                    const yrMacro = isArs && argMacro ? argMacro.annualMacro[p.cycleYear] : null;
                    const startCcl = yrMacro?.cclStart ?? ccl;
                    const startArs = p.summary.initialBalance * startCcl;
                    const arsFactor = (1 + p.summary.totalReturnPct / 100) * (yrMacro ? 1 + yrMacro.cclChangePct / 100 : 1);
                    const arsRetPct = (arsFactor - 1) * 100;
                    const cedearOk = isPortfolioCedearFriendly(p.symbols);

                    return (
                      <div className="mt-5 flex items-end justify-between gap-3">
                        <div className="min-w-0">
                          <div className="mb-1 text-[10.5px] font-medium text-[var(--text-muted)]">
                            {isArs
                              ? `Arrancó con ${formatArs(startArs)} (US$ ${p.summary.initialBalance.toLocaleString("en-US")})`
                              : `Arrancó con US$ ${p.summary.initialBalance.toLocaleString("en-US")}`}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
                              {isArs ? formatArs(p.summary.equityUsd * ccl) : fmtUsd(p.summary.equityUsd)}
                            </div>
                            {isArs && cedearOk && (
                              <span className="rounded bg-[var(--brand-accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--brand-accent)]">
                                {p.category === "ARGENTINA" ? "BYMA" : "CEDEARs"}
                              </span>
                            )}
                          </div>
                          {isArs ? (
                            <div className="mt-0.5 font-mono text-[11px] tabular-nums">
                              <div className={arsRetPct >= 0 ? "font-medium text-[var(--positive)]" : "font-medium text-[var(--negative)]"}>
                                {arsRetPct >= 0 ? "+" : ""}
                                {arsRetPct.toFixed(1)}% en pesos ·{" "}
                                <span className={isUp ? "text-[var(--positive)]" : "text-[var(--negative)]"}>
                                  {isUp ? "+" : ""}
                                  {p.summary.totalReturnPct.toFixed(1)}% USD
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div
                              className={`mt-0.5 font-mono text-xs font-medium tabular-nums ${
                                isUp ? "text-[var(--positive)]" : "text-[var(--negative)]"
                              }`}
                            >
                              {isUp ? "+" : ""}
                              {p.summary.totalReturnPct.toFixed(2)}% en {p.cycleYear}
                              {p.cycleYear < 2027 ? " (desde 01/01)" : " (en vivo)"}
                            </div>
                          )}
                        </div>

                        <MiniSparkline values={p.sparkline} positive={isArs ? arsRetPct >= 0 : isUp} />
                      </div>
                    );
                  })()}

                  {/* Thin minimalist liquidity bar */}
                  <div className="mt-5">
                    <div className="mb-1.5 flex items-center justify-between text-[11px] tabular-nums">
                      <span className="text-[var(--text-secondary)]">
                        {isSimple
                          ? `Efectivo disponible: ${cashPct.toFixed(0)}%`
                          : `${p.summary.openCount} activas · Liquidez ${cashPct.toFixed(0)}%`}
                      </span>
                      {!isSimple && (
                        <span className="text-[var(--text-muted)]">
                          Piso mín. {p.minCashReservePct}%
                        </span>
                      )}
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className="h-full rounded-full bg-[var(--liquidity)] transition-all"
                        style={{ width: `${cashPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Simulated 3-Year Strip (2026 YTD, 2025 & 2024) */}
                  <div className="mt-4 rounded-lg border border-[var(--border-subtle)]/80 bg-[var(--bg-subtle)] px-3 py-2.5">
                    <div className="mb-1.5 flex items-center justify-between text-[10px] font-medium text-[var(--text-muted)]">
                      <span>
                        {isArs
                          ? "Cada año arrancando con US$ 10k en pesos"
                          : "Cada año arrancando con US$ 10,000"}
                      </span>
                      {backfillingAnnual && p.annualSnapshots.length < 3 && (
                        <span>Calculando…</span>
                      )}
                    </div>
                    {p.annualSnapshots.length > 0 ? (
                      <div className="grid grid-cols-3 gap-1.5 font-mono text-[10.5px] tabular-nums">
                        {p.annualSnapshots.slice(0, 3).map((snap) => {
                          const win = snap.returnPct >= 0;
                          const isCurrentYtd = snap.year === cycle.year && cycle.year < 2027;
                          const m = isArs && argMacro ? argMacro.annualMacro[snap.year] : null;
                          const arsFactor = (1 + snap.returnPct / 100) * (m ? 1 + m.cclChangePct / 100 : 1);
                          const arsPct = (arsFactor - 1) * 100;
                          return (
                            <button
                              key={snap.year}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectPortfolio(p.id, { openHistoryYear: snap.year });
                              }}
                              className="flex flex-col rounded-md px-1.5 py-1 text-left transition hover:bg-[var(--bg-card)]"
                              title={`Ver todas las operaciones de ${snap.year}`}
                            >
                              <span className="font-sans text-[10px] text-[var(--text-muted)]">
                                {isCurrentYtd ? `${snap.year} YTD` : snap.year}
                              </span>
                              {isArs && m ? (
                                <>
                                  <span
                                    className={`font-semibold leading-tight ${
                                      arsPct >= 0 ? "text-[var(--positive)]" : "text-[var(--negative)]"
                                    }`}
                                  >
                                    {arsPct >= 0 ? "+" : ""}
                                    {arsPct.toFixed(0)}% AR$
                                  </span>
                                  <span
                                    className={`text-[9.5px] font-medium ${
                                      win ? "text-[var(--positive)]" : "text-[var(--negative)]"
                                    }`}
                                  >
                                    {win ? "+" : ""}
                                    {snap.returnPct.toFixed(1)}% USD
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span className="font-semibold leading-tight text-[var(--text-primary)]">
                                    {fmtUsd(snap.endEquity).replace(".00", "")}
                                  </span>
                                  <span
                                    className={`text-[10px] font-medium ${
                                      win ? "text-[var(--positive)]" : "text-[var(--negative)]"
                                    }`}
                                  >
                                    {win ? "+" : ""}
                                    {snap.returnPct.toFixed(1)}%
                                  </span>
                                </>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {backfillingAnnual
                          ? "Simulando 2026, 2025 y 2024 día por día..."
                          : "Hacé clic para ver simulación 2026, 2025 y 2024 →"}
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer logos + tickers + status */}
                <div className="mt-5 flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3.5 text-[11px]">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <AssetLogoStack
                      symbols={p.symbols.length > 0 ? p.symbols : ["SPY", "QQQ", "TLT", "GOLD"]}
                      max={4}
                    />
                    <span className="hidden truncate font-mono text-[10.5px] text-[var(--text-muted)] sm:inline">
                      {p.symbols.length === 0 ? "Global" : p.symbols.slice(0, 3).join(" · ")}
                    </span>
                  </div>
                  <span className="shrink-0 font-medium text-[var(--text-primary)]">
                    {fmtRelativeTime(p.lastDecisionAt)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function TabLink({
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
      className={`relative whitespace-nowrap pb-3 text-xs font-semibold transition ${
        active
          ? "text-[var(--text-primary)]"
          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      }`}
    >
      {children}
      {active && (
        <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-[var(--text-primary)]" />
      )}
    </button>
  );
}
