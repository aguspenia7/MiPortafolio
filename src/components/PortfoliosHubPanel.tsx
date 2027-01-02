"use client";

import React, { useState } from "react";
import {
  ArrowDown,
  ArrowUpRight,
  Bell,
  Loader2,
  Plus,
  Radio,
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
  formatUsdExact,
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
import { getAssetProfile } from "@/lib/portfolio/fundamentals";
import type { ExperienceLevel } from "@/lib/ui/experience";
import { AssetLogoStack } from "./AssetLogo";

const SIMPLE_RISK_META: Record<RiskProfile, { label: string; dot: string }> = {
  CONSERVADOR: { label: "Conservadora", dot: "bg-emerald-500" },
  MODERADO: { label: "Equilibrada", dot: "bg-sky-500" },
  AGRESIVO: { label: "Mayor potencial", dot: "bg-amber-500" },
};

interface PortfoliosHubPanelProps {
  mode?: "HISTORICAL" | "LIVE_2027";
  leaderboard: PortfoliosLeaderboardResponse | null;
  searchQuery?: string;
  rebalancing: boolean;
  backfillingAnnual?: boolean;
  experienceLevel?: ExperienceLevel;
  currencyMode?: CurrencyMode;
  argMacro?: ArgentinaMacroData | null;
  byAccountTradeCount?: Record<string, number>;
  onSelectPortfolio: (
    accountId: string,
    opts?: { openHistoryYear?: number; initialTab?: "PLAN" | "NOTIFICATIONS" },
  ) => void;
  onOpenNotifications?: (accountId: string) => void;
  onOpenBuilder: () => void;
  onOpenDividends?: () => void;
  onOpenLive2027?: () => void;
  onRebalanceNow: () => Promise<void>;
  onDeleteCustom: (accountId: string) => Promise<void>;
  onClearSearch?: () => void;
}

interface HistoricalTrackRecord {
  firstYear: number;
  lastYear: number;
  yearCount: number;
  startUsd: number;
  endUsd: number;
  cumUsdPct: number;
  avgAnnualUsdPct: number;
  startArs: number;
  endArs: number;
  cumArsPct: number;
  sparkPoints: number[];
  positiveYears: number;
}

function computeHistoricalTrackRecord(
  p: PortfolioLeaderboardCard,
  argMacro: ArgentinaMacroData | null,
  isArs: boolean,
): HistoricalTrackRecord | null {
  if (!p.annualSnapshots || p.annualSnapshots.length === 0) return null;
  const snaps = [...p.annualSnapshots].sort((a, b) => a.year - b.year);
  const firstYear = snaps[0].year;
  const lastYear = snaps[snaps.length - 1].year;
  const startUsd = 10_000;

  let curUsd = startUsd;
  const usdPoints: number[] = [startUsd];
  const arsPoints: number[] = [];

  const liveCcl = argMacro?.live.ccl ?? 1;
  const startCcl = isArs && argMacro ? argMacro.annualMacro[firstYear]?.cclStart ?? liveCcl : 1;
  const endCcl = isArs && argMacro ? argMacro.annualMacro[lastYear]?.cclEnd ?? liveCcl : 1;
  const startArs = startUsd * startCcl;
  arsPoints.push(startArs);

  let positiveYears = 0;
  let sumRet = 0;
  for (const s of snaps) {
    sumRet += s.returnPct;
    if (s.returnPct >= 0) positiveYears += 1;
    curUsd = curUsd * (1 + s.returnPct / 100);
    usdPoints.push(curUsd);
    const yrEndCcl = isArs && argMacro ? argMacro.annualMacro[s.year]?.cclEnd ?? endCcl : 1;
    arsPoints.push(curUsd * yrEndCcl);
  }

  const endUsd = curUsd;
  const cumUsdPct = ((endUsd / startUsd) - 1) * 100;
  const avgAnnualUsdPct = sumRet / snaps.length;
  const endArs = endUsd * endCcl;
  const cumArsPct = startArs > 0 ? ((endArs / startArs) - 1) * 100 : cumUsdPct;

  return {
    firstYear,
    lastYear,
    yearCount: snaps.length,
    startUsd,
    endUsd,
    cumUsdPct,
    avgAnnualUsdPct,
    startArs,
    endArs,
    cumArsPct,
    sparkPoints: isArs ? arsPoints : usdPoints,
    positiveYears,
  };
}

type HubTab =
  | "ALL"
  | "CEDEARS"
  | "ARGENTINA"
  | "PHARMA"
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
  mode = "HISTORICAL",
  leaderboard,
  searchQuery = "",
  rebalancing,
  backfillingAnnual = false,
  experienceLevel = "INTERMEDIATE",
  currencyMode = "USD",
  argMacro = null,
  byAccountTradeCount = {},
  onSelectPortfolio,
  onOpenNotifications,
  onOpenBuilder,
  onOpenDividends,
  onOpenLive2027,
  onRebalanceNow,
  onDeleteCustom,
  onClearSearch,
}: PortfoliosHubPanelProps) {
  const [tab, setTab] = useState<HubTab>("ALL");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const isSimple = experienceLevel === "BEGINNER";
  const isArs = currencyMode === "ARS" && argMacro !== null;
  const isLive2027 = mode === "LIVE_2027";

  React.useEffect(() => {
    if (isSimple && tab === "HISTORY") setTab("ALL");
    if (isLive2027 && (tab === "CUSTOM" || tab === "HISTORY")) setTab("ALL");
  }, [isSimple, isLive2027, tab]);

  if (!leaderboard) {
    return (
      <div className="mx-auto flex w-full max-w-7xl animate-pulse flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
        <div className="h-[260px] w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]" />
        <div className="flex items-center justify-between gap-4 pt-2">
          <div className="space-y-2">
            <div className="h-5 w-48 rounded bg-[var(--bg-subtle)]" />
            <div className="h-3 w-72 rounded bg-[var(--bg-subtle)]" />
          </div>
          <div className="h-9 w-36 rounded-lg bg-[var(--bg-subtle)]" />
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="flex h-[240px] flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5"
            >
              <div className="space-y-3">
                <div className="h-3 w-28 rounded bg-[var(--bg-subtle)]" />
                <div className="h-4 w-44 rounded bg-[var(--bg-subtle)]" />
                <div className="h-3 w-full rounded bg-[var(--bg-subtle)]" />
                <div className="mt-4 h-16 w-full rounded-xl bg-[var(--bg-subtle)]" />
              </div>
              <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                <div className="h-5 w-24 rounded-full bg-[var(--bg-subtle)]" />
                <div className="h-3 w-20 rounded bg-[var(--bg-subtle)]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const { cycle, portfolios, annualHistory } = leaderboard;
  const basePortfolios = isLive2027 ? portfolios.filter((p) => p.isPreset) : portfolios;
  const totalOpenToday = basePortfolios.reduce((sum, p) => sum + (p.summary.openCount ?? 0), 0);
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

  const cedearsList = basePortfolios.filter(
    (p) => (p.category === "CEDEARS" || isPortfolioCedearFriendly(p.symbols)) && matchesSearch(p),
  );
  const argentinaList = basePortfolios.filter(
    (p) => p.category === "ARGENTINA" && matchesSearch(p),
  );
  const pharmaList = basePortfolios.filter(
    (p) => p.category === "PHARMA" && matchesSearch(p),
  );
  const conservativeList = basePortfolios.filter(
    (p) => (p.riskProfile === "CONSERVADOR" || p.category === "BONDS") && matchesSearch(p),
  );
  const qualityList = basePortfolios.filter(
    (p) =>
      (p.category === "DIVIDENDS" ||
        p.category === "SP500_BONDS" ||
        p.category === "GOLD" ||
        p.investorStrategy === "BUFFETT_VALUE" ||
        p.investorStrategy === "DALIO_ALL_WEATHER") &&
      matchesSearch(p),
  );
  const growthList = basePortfolios.filter(
    (p) =>
      (p.category === "TECH" ||
        p.category === "AI" ||
        p.category === "PHARMA" ||
        p.category === "CRYPTO" ||
        p.riskProfile === "AGRESIVO") &&
      matchesSearch(p),
  );
  const argAllList = basePortfolios.filter(
    (p) =>
      (p.category === "CEDEARS" ||
        p.category === "ARGENTINA" ||
        isPortfolioCedearFriendly(p.symbols)) &&
      matchesSearch(p),
  );
  const customs = basePortfolios.filter((p) => !p.isPreset && matchesSearch(p));
  const allFiltered = basePortfolios.filter(matchesSearch);

  const rawVisibleList: PortfolioLeaderboardCard[] =
    tab === "CEDEARS"
      ? isSimple
        ? argAllList
        : cedearsList
      : tab === "ARGENTINA"
        ? argentinaList
        : tab === "PHARMA"
          ? pharmaList
          : tab === "CONSERVATIVE"
            ? conservativeList
            : tab === "QUALITY"
              ? qualityList
              : tab === "GROWTH"
                ? growthList
                : tab === "CUSTOM"
                  ? customs
                  : allFiltered;

  const trackById = new Map<string, HistoricalTrackRecord | null>();
  for (const p of rawVisibleList) {
    trackById.set(p.id, computeHistoricalTrackRecord(p, argMacro, isArs));
  }

  const visibleList = [...rawVisibleList].sort((a, b) => {
    const tA = trackById.get(a.id);
    const tB = trackById.get(b.id);
    if (isLive2027) {
      if (b.summary.totalReturnPct !== a.summary.totalReturnPct) {
        return b.summary.totalReturnPct - a.summary.totalReturnPct;
      }
      if (b.summary.openCount !== a.summary.openCount) {
        return b.summary.openCount - a.summary.openCount;
      }
    }
    const rA = tA?.cumUsdPct ?? a.summary.totalReturnPct;
    const rB = tB?.cumUsdPct ?? b.summary.totalReturnPct;
    return rB - rA;
  });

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
      {/* Welcoming Editorial Hero + 3 Value Pillars (Historical Hub) OR Live 2027 Banner */}
      {isLive2027 ? (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-[0_1px_2px_rgba(11,13,16,0.04)]">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-[var(--positive-soft)] px-3 py-1 text-[11px] font-medium text-[var(--positive)]">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--positive)]" />
                Seguimiento en vivo · Ciclo {cycle.year}
              </div>
              <h1 className="mt-3 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                Carteras 2027 en Vivo
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                Todas las carteras modelo arrancaron el 01/01/{cycle.year} con{" "}
                <strong className="font-semibold text-[var(--text-primary)]">
                  {isArs && argMacro
                    ? `${formatArs(10_000 * argMacro.live.ccl)} (US$ 10,000)`
                    : "US$ 10,000"}
                </strong>{" "}
                en efectivo y se van actualizando automáticamente a medida que detectan
                oportunidades reales de compra.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void onRebalanceNow()}
              disabled={rebalancing}
              className="inline-flex h-10 shrink-0 items-center gap-2 self-start rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)] disabled:opacity-50 lg:self-center"
            >
              {rebalancing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Actualizar ahora
            </button>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3 border-t border-[var(--border-subtle)] pt-5 sm:grid-cols-3">
            <div>
              <div className="text-[11px] text-[var(--text-muted)]">Carteras modelo activas</div>
              <div className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                {basePortfolios.length}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--text-muted)]">Posiciones abiertas hoy</div>
              <div className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                {totalOpenToday}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--text-muted)]">Progreso del ciclo {cycle.year}</div>
              <div className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                Día {cycle.dayOfYear} / {cycle.totalDaysInYear}
              </div>
            </div>
          </div>
        </section>
      ) : (
        q.length === 0 && (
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
        )
      )}

      {/* Section Header above Filter Tabs */}
      <section
        id="carteras-grid"
        className="flex scroll-mt-20 flex-wrap items-end justify-between gap-4 pt-2"
      >
        <div>
          <h2 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
            {isLive2027 ? "Seguimiento por categoría" : "Carteras listas para seguir"}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {isLive2027
              ? "Ranking en tiempo real del ciclo 2027 comparando cada cartera modelo."
              : "Rendimiento histórico comprobado (2024–2026) siguiendo oportunidades reales, con dividendos incluidos."}
          </p>
        </div>

        {!isLive2027 && (
          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            {onOpenLive2027 && (
              <button
                type="button"
                onClick={onOpenLive2027}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-emerald-500/25 bg-[var(--positive-soft)] px-3.5 text-xs font-semibold text-[var(--positive)] transition hover:border-emerald-500/50"
              >
                <Radio className="h-3.5 w-3.5" />
                Carteras 2027 en vivo
              </button>
            )}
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
        )}
      </section>

      {/* Clean Underline Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-5 overflow-x-auto border-b border-[var(--border-subtle)] pb-px">
          {isSimple ? (
            <>
              <TabLink active={tab === "ALL"} onClick={() => setTab("ALL")}>
                Todas ({allFiltered.length})
              </TabLink>
              <TabLink active={tab === "CEDEARS"} onClick={() => setTab("CEDEARS")}>
                Argentina &amp; CEDEARs
              </TabLink>
              <TabLink active={tab === "CONSERVATIVE"} onClick={() => setTab("CONSERVATIVE")}>
                Conservadoras
              </TabLink>
              <TabLink active={tab === "GROWTH"} onClick={() => setTab("GROWTH")}>
                Crecimiento
              </TabLink>
              {!isLive2027 && customs.length > 0 && (
                <TabLink active={tab === "CUSTOM"} onClick={() => setTab("CUSTOM")}>
                  Mis Carteras ({customs.length})
                </TabLink>
              )}
            </>
          ) : (
            <>
              <TabLink active={tab === "ALL"} onClick={() => setTab("ALL")}>
                Todas ({allFiltered.length})
              </TabLink>
              <TabLink active={tab === "CEDEARS"} onClick={() => setTab("CEDEARS")}>
                CEDEARs ({cedearsList.length})
              </TabLink>
              <TabLink active={tab === "ARGENTINA"} onClick={() => setTab("ARGENTINA")}>
                Acciones Arg ({argentinaList.length})
              </TabLink>
              <TabLink active={tab === "PHARMA"} onClick={() => setTab("PHARMA")}>
                Salud &amp; Farma ({pharmaList.length})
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
              {!isLive2027 && (
                <TabLink active={tab === "CUSTOM"} onClick={() => setTab("CUSTOM")}>
                  Mis Carteras ({customs.length})
                </TabLink>
              )}
              {!isLive2027 && (
                <TabLink active={tab === "HISTORY"} onClick={() => setTab("HISTORY")}>
                  Historial Anual
                </TabLink>
              )}
            </>
          )}
        </div>

        <span className="hidden text-xs text-[var(--text-muted)] xl:inline">
          {isLive2027
            ? `${basePortfolios.length} carteras modelo · Ciclo ${cycle.year} en vivo`
            : `${basePortfolios.length} carteras · Ordenadas por retorno acumulado`}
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
            {q
              ? "Probá con otro nombre, símbolo o limpiá el filtro para ver todas las carteras."
              : "Elegí tus bonos, acciones o ETFs favoritos y simulá 2 años antes de crearla."}
          </p>
          {q && onClearSearch ? (
            <button
              type="button"
              onClick={onClearSearch}
              className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-4 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
            >
              Limpiar búsqueda
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenBuilder}
              className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-text)] hover:bg-[var(--cta-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
              Armar mi Cartera
            </button>
          )}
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
            const simpleRisk =
              SIMPLE_RISK_META[p.riskProfile as RiskProfile] ?? SIMPLE_RISK_META.MODERADO;
            const cedearOk = isPortfolioCedearFriendly(p.symbols);
            const simpleCompanyNames =
              p.symbols.length === 0
                ? "Diversificada"
                : p.symbols
                    .slice(0, 2)
                    .map((s) => getAssetProfile(s).companyName)
                    .join(", ") + (p.symbols.length > 2 ? " y más" : "");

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
                    {isSimple ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                          <span className={`h-2 w-2 rounded-full ${simpleRisk.dot}`} />
                          {simpleRisk.label}
                        </span>
                        {isArs && cedearOk && (
                          <span className="rounded-full bg-[var(--brand-accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand-accent)]">
                            {p.category === "ARGENTINA" ? "BYMA" : "CEDEARs"}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-[11px] font-medium text-[var(--text-muted)]">
                        {risk.label} · Estilo {strat.shortLabel}
                      </span>
                    )}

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
                  <h3
                    className={`mt-2.5 tracking-tight text-[var(--text-primary)] ${
                      isSimple ? "text-base font-bold" : "text-[15px] font-semibold"
                    }`}
                  >
                    {p.name}
                  </h3>
                  <p
                    className={`mt-1 text-xs leading-relaxed text-[var(--text-secondary)] ${
                      isSimple ? "line-clamp-1" : "line-clamp-2"
                    }`}
                  >
                    {p.description}
                  </p>

                  {/* Hero return + explicit starting capital + sparkline */}
                  {(() => {
                    const track = trackById.get(p.id) ?? null;
                    const useHistorical = !isLive2027 && track !== null;

                    if (isSimple) {
                      if (useHistorical && track) {
                        const mainPositive = isArs ? track.cumArsPct >= 0 : track.cumUsdPct >= 0;
                        const mainPct = isArs ? track.cumArsPct : track.cumUsdPct;
                        return (
                          <div
                            className={`mt-4 rounded-xl border p-3.5 ${
                              mainPositive
                                ? "border-emerald-500/20 bg-emerald-500/[0.06]"
                                : "border-red-500/20 bg-red-500/[0.06]"
                            }`}
                          >
                            <div className="flex items-end justify-between gap-3">
                              <div className="min-w-0">
                                <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                                  {isArs
                                    ? `Con ${formatArs(track.startArs)} (${formatUsdExact(track.startUsd, 0)}) en ${track.firstYear}`
                                    : `Con ${formatUsdExact(track.startUsd, 0)} en ${track.firstYear}`}
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-2xl font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
                                    {isArs ? formatArs(track.endArs) : formatUsdExact(track.endUsd, 0)}
                                  </span>
                                  <span
                                    className={`inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                                      mainPositive
                                        ? "bg-emerald-500/15 text-[var(--positive)]"
                                        : "bg-red-500/15 text-[var(--negative)]"
                                    }`}
                                  >
                                    {mainPositive ? "+" : ""}
                                    {mainPct.toFixed(0)}%
                                  </span>
                                </div>
                                <div className="mt-1 text-[11px] font-medium text-[var(--text-secondary)]">
                                  {isArs
                                    ? `(${formatUsdExact(track.endUsd, 0)}) · ${track.cumUsdPct >= 0 ? "+" : ""}${track.cumUsdPct.toFixed(0)}% USD · ${track.yearCount} años`
                                    : `En los últimos ${track.yearCount} años`}
                                </div>
                              </div>
                              <MiniSparkline values={track.sparkPoints} positive={mainPositive} />
                            </div>
                          </div>
                        );
                      }

                      const ccl = isArs && argMacro ? argMacro.live.ccl : 1;
                      const yrMacro = isArs && argMacro ? argMacro.annualMacro[p.cycleYear] : null;
                      const startCcl = yrMacro?.cclStart ?? ccl;
                      const startArs = p.summary.initialBalance * startCcl;
                      const arsFactor =
                        (1 + p.summary.totalReturnPct / 100) *
                        (yrMacro ? 1 + yrMacro.cclChangePct / 100 : 1);
                      const arsRetPct = (arsFactor - 1) * 100;
                      const mainPositive = isArs ? arsRetPct >= 0 : isUp;
                      const mainPct = isArs ? arsRetPct : p.summary.totalReturnPct;

                      return (
                        <div className="mt-4 space-y-2.5">
                          <div
                            className={`rounded-xl border p-3.5 ${
                              mainPositive
                                ? "border-emerald-500/20 bg-emerald-500/[0.06]"
                                : "border-red-500/20 bg-red-500/[0.06]"
                            }`}
                          >
                            <div className="flex items-end justify-between gap-3">
                              <div className="min-w-0">
                                <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                                  {isArs
                                    ? `Arrancó con ${formatArs(startArs)} (${formatUsdExact(p.summary.initialBalance, 0)})`
                                    : `Arrancó con ${formatUsdExact(p.summary.initialBalance, 0)} → hoy`}
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-2xl font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
                                    {isArs
                                      ? formatArs(p.summary.equityUsd * ccl)
                                      : formatUsdExact(p.summary.equityUsd, 0)}
                                  </span>
                                  <span
                                    className={`inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                                      mainPositive
                                        ? "bg-emerald-500/15 text-[var(--positive)]"
                                        : "bg-red-500/15 text-[var(--negative)]"
                                    }`}
                                  >
                                    {mainPositive ? "+" : ""}
                                    {mainPct.toFixed(1)}%
                                  </span>
                                </div>
                                {isArs && (
                                  <div className="mt-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                                    ({formatUsdExact(p.summary.equityUsd, 0)})
                                  </div>
                                )}
                              </div>
                              <MiniSparkline values={p.sparkline} positive={mainPositive} />
                            </div>
                          </div>
                          <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                            {p.summary.openCount > 0
                              ? `${p.summary.openCount} empresas compradas · ${cashPct.toFixed(0)}% en efectivo`
                              : "Esperando buenos precios para comprar"}
                          </div>
                        </div>
                      );
                    }

                    if (useHistorical && track) {
                      const histUp = track.cumUsdPct >= 0;
                      const histArsUp = track.cumArsPct >= 0;
                      const consistencyPct =
                        track.yearCount > 0 ? (track.positiveYears / track.yearCount) * 100 : 0;

                      return (
                        <>
                          <div className="mt-5 flex items-end justify-between gap-3">
                            <div className="min-w-0">
                              <div className="mb-1 text-[10.5px] font-medium text-[var(--text-muted)]">
                                {isArs
                                  ? `Si invertías en ${track.firstYear}: ${formatArs(track.startArs)} (US$ 10,000)`
                                  : `Si invertías US$ 10,000 en ${track.firstYear}`}
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <div className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
                                  {isArs ? formatArs(track.endArs) : formatUsdExact(track.endUsd, 0)}
                                </div>
                                {isArs && (
                                  <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                                    ({formatUsdExact(track.endUsd, 0)})
                                  </span>
                                )}
                                {isArs && cedearOk && (
                                  <span className="rounded bg-[var(--brand-accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--brand-accent)]">
                                    {p.category === "ARGENTINA" ? "BYMA" : "CEDEARs"}
                                  </span>
                                )}
                              </div>
                              {isArs ? (
                                <div className="mt-0.5 font-mono text-[11px] tabular-nums">
                                  <div
                                    className={
                                      histArsUp
                                        ? "font-medium text-[var(--positive)]"
                                        : "font-medium text-[var(--negative)]"
                                    }
                                  >
                                    {histArsUp ? "+" : ""}
                                    {track.cumArsPct.toFixed(1)}% en pesos ·{" "}
                                    <span
                                      className={
                                        histUp
                                          ? "text-[var(--positive)]"
                                          : "text-[var(--negative)]"
                                      }
                                    >
                                      {histUp ? "+" : ""}
                                      {track.cumUsdPct.toFixed(1)}% USD ({track.firstYear}–
                                      {track.lastYear})
                                    </span>
                                  </div>
                                </div>
                              ) : (
                                <div
                                  className={`mt-0.5 font-mono text-xs font-medium tabular-nums ${
                                    histUp ? "text-[var(--positive)]" : "text-[var(--negative)]"
                                  }`}
                                >
                                  {histUp ? "+" : ""}
                                  {track.cumUsdPct.toFixed(1)}% acumulado ({track.firstYear}–
                                  {track.lastYear})
                                </div>
                              )}
                            </div>

                            <MiniSparkline
                              values={track.sparkPoints}
                              positive={isArs ? histArsUp : histUp}
                            />
                          </div>

                          {/* Historical average & cash discipline bar — hidden in ultra-clean Simple mode */}
                          {!isSimple && (
                            <div className="mt-5">
                              <div className="mb-1.5 flex items-center justify-between text-[11px] tabular-nums">
                                <span className="text-[var(--text-secondary)]">
                                  Promedio anual:{" "}
                                  <strong
                                    className={
                                      track.avgAnnualUsdPct >= 0
                                        ? "font-semibold text-[var(--positive)]"
                                        : "font-semibold text-[var(--negative)]"
                                    }
                                  >
                                    {track.avgAnnualUsdPct >= 0 ? "+" : ""}
                                    {track.avgAnnualUsdPct.toFixed(1)}% USD
                                  </strong>
                                </span>
                                <span className="text-[var(--text-muted)]">
                                  Reserva mín. {p.minCashReservePct}% efectivo
                                </span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                                <div
                                  className="h-full rounded-full bg-[var(--positive)] transition-all"
                                  style={{ width: `${consistencyPct}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </>
                      );
                    }

                    const ccl = isArs && argMacro ? argMacro.live.ccl : 1;
                    const yrMacro = isArs && argMacro ? argMacro.annualMacro[p.cycleYear] : null;
                    const startCcl = yrMacro?.cclStart ?? ccl;
                    const startArs = p.summary.initialBalance * startCcl;
                    const arsFactor =
                      (1 + p.summary.totalReturnPct / 100) *
                      (yrMacro ? 1 + yrMacro.cclChangePct / 100 : 1);
                    const arsRetPct = (arsFactor - 1) * 100;

                    return (
                      <>
                        <div className="mt-5 flex items-end justify-between gap-3">
                          <div className="min-w-0">
                            <div className="mb-1 text-[10.5px] font-medium text-[var(--text-muted)]">
                              {isArs
                                ? `Arrancó el 01/01/${p.cycleYear} con ${formatArs(startArs)} (US$ ${p.summary.initialBalance.toLocaleString("en-US")})`
                                : `Arrancó el 01/01/${p.cycleYear} con US$ ${p.summary.initialBalance.toLocaleString("en-US")}`}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <div className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
                                {isArs
                                  ? formatArs(p.summary.equityUsd * ccl)
                                  : formatUsdExact(p.summary.equityUsd, 0)}
                              </div>
                              {isArs && (
                                <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                                  ({formatUsdExact(p.summary.equityUsd, 0)})
                                </span>
                              )}
                              {isArs && cedearOk && (
                                <span className="rounded bg-[var(--brand-accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--brand-accent)]">
                                  {p.category === "ARGENTINA" ? "BYMA" : "CEDEARs"}
                                </span>
                              )}
                            </div>
                            {isArs ? (
                              <div className="mt-0.5 font-mono text-[11px] tabular-nums">
                                <div
                                  className={
                                    arsRetPct >= 0
                                      ? "font-medium text-[var(--positive)]"
                                      : "font-medium text-[var(--negative)]"
                                  }
                                >
                                  {arsRetPct >= 0 ? "+" : ""}
                                  {arsRetPct.toFixed(1)}% en pesos ·{" "}
                                  <span
                                    className={
                                      isUp ? "text-[var(--positive)]" : "text-[var(--negative)]"
                                    }
                                  >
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
                      </>
                    );
                  })()}

                  {/* Simulated 3-Year Strip (2026 YTD, 2025 & 2024) — Moderado & Pro */}
                  {!isSimple && (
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
                  )}
                </div>

                {/* Footer logos + tickers + status */}
                <div className="mt-5 flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3.5 text-[11px]">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <AssetLogoStack
                      symbols={p.symbols.length > 0 ? p.symbols : ["SPY", "QQQ", "TLT", "GOLD"]}
                      max={isSimple ? 5 : 4}
                    />
                    {isSimple ? (
                      <span className="hidden truncate text-[11px] font-medium text-[var(--text-secondary)] sm:inline">
                        {simpleCompanyNames}
                      </span>
                    ) : (
                      <span className="hidden truncate font-mono text-[10.5px] text-[var(--text-muted)] sm:inline">
                        {p.symbols.length === 0 ? "Global" : p.symbols.slice(0, 3).join(" · ")}
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {isLive2027 && onOpenNotifications && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenNotifications(p.id);
                        }}
                        title="Ver notificaciones de esta cartera"
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                      >
                        <Bell className="h-3 w-3" />
                        {(byAccountTradeCount[p.id] ?? 0) > 0 && (
                          <span className="font-mono text-[10px] text-[var(--positive)]">
                            {byAccountTradeCount[p.id]}
                          </span>
                        )}
                      </button>
                    )}
                    <span
                      className={`shrink-0 ${
                        isSimple
                          ? "text-[11px] font-bold text-[var(--text-primary)]"
                          : "font-mono text-[10.5px] font-medium text-[var(--text-secondary)]"
                      }`}
                    >
                      {isSimple
                        ? "Ver cartera →"
                        : !isLive2027 && p.isPreset
                          ? `${p.cycleYear}: ${p.summary.totalReturnPct >= 0 ? "+" : ""}${p.summary.totalReturnPct.toFixed(1)}%`
                          : fmtRelativeTime(p.lastDecisionAt)}
                    </span>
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
