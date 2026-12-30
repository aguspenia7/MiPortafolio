"use client";

import React from "react";
import {
  ArrowRight,
  BarChart3,
  Check,
  Loader2,
  Plus,
  Radar,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Trophy,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  PaperPortfolioState,
  PortfoliosLeaderboardResponse,
} from "@/lib/paper/portfolio";
import { CATEGORY_META, PortfolioCategory } from "@/lib/paper/presets";
import type { RadarSignal } from "@/lib/radar/evaluator";
import type { MarketType } from "@/lib/types";

interface OverviewPanelProps {
  portfolio: PaperPortfolioState | null;
  leaderboard?: PortfoliosLeaderboardResponse | null;
  activeSignals: RadarSignal[];
  scanningRadar: boolean;
  syncingPortfolio: boolean;
  openSymbols: Set<string>;
  onOpenInDemo: (sig: RadarSignal) => Promise<void>;
  onViewChart: (params: {
    symbol: string;
    market: MarketType;
    timeframe: "15m" | "1h" | "4h" | "1d";
    patternId: string;
    patternName: string;
  }) => Promise<void>;
  onRefreshAll: () => Promise<void>;
  onNavigate: (view: "CARTERAS" | "RADAR" | "PORTFOLIO") => void;
  onSelectPortfolio?: (accountId: string) => void;
  onOpenBuilder?: () => void;
}

function fmtUsd(v: number): string {
  return `$${Math.abs(v).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtSignedUsd(v: number): string {
  const sign = v > 0 ? "+" : v < 0 ? "-" : "";
  return `${sign}${fmtUsd(v)}`;
}

function fmtPrice(v: number): string {
  if (!Number.isFinite(v)) return "—";
  if (Math.abs(v) >= 1000) {
    return v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (Math.abs(v) >= 1) {
    return v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  }
  return v.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 6 });
}

function fmtShortDate(unixSec: number): string {
  return new Date(unixSec * 1000).toLocaleDateString("es-AR", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

const GRADE_BADGE: Record<string, string> = {
  "A+": "bg-amber-500/20 text-amber-200 border-amber-400/40",
  A: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
  B: "bg-cyan-500/15 text-cyan-300 border-cyan-500/35",
  C: "bg-[#121a2b] text-[#93a4bd] border-[#26334a]",
};

export function OverviewPanel({
  portfolio,
  leaderboard,
  activeSignals,
  scanningRadar,
  syncingPortfolio,
  openSymbols,
  onOpenInDemo,
  onViewChart,
  onRefreshAll,
  onNavigate,
  onSelectPortfolio,
  onOpenBuilder,
}: OverviewPanelProps) {
  const equity = portfolio?.summary.equityUsd ?? 10000;
  const initialBalance = portfolio?.account.initialBalance ?? 10000;
  const totalReturnUsd = portfolio?.summary.totalReturnUsd ?? 0;
  const totalReturnPct = portfolio?.summary.totalReturnPct ?? 0;
  const unrealized = portfolio?.summary.unrealizedPnlUsd ?? 0;
  const openCount = portfolio?.summary.openCount ?? 0;
  const maxOpen = portfolio?.account.maxOpenPositions ?? 5;
  const notional = portfolio?.summary.totalNotionalUsd ?? 0;
  const closedCount = portfolio?.summary.closedCount ?? 0;
  const winsCount = portfolio?.summary.winsCount ?? 0;
  const lossesCount = portfolio?.summary.lossesCount ?? 0;
  const winRate = portfolio?.summary.winRatePct ?? 0;
  const realized = portfolio?.summary.realizedPnlUsd ?? 0;

  const isUp = totalReturnUsd >= 0;
  const openUp = unrealized >= 0;

  const topSignals = activeSignals
    .slice()
    .sort((a, b) => b.signalScore - a.signalScore)
    .slice(0, 4);
  const bestSignal = topSignals[0] ?? null;

  const chartData =
    portfolio && portfolio.snapshots.length >= 2
      ? portfolio.snapshots.map((s) => ({
          time: s.time,
          equity: Number(s.equityUsd.toFixed(2)),
        }))
      : [
          { time: Math.floor(Date.now() / 1000) - 3600, equity: initialBalance },
          { time: Math.floor(Date.now() / 1000), equity: Number(equity.toFixed(2)) },
        ];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 py-6 lg:p-8">
      {/* Subtle Top Greeting + Quick Sync */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#e6edf7]">
            Panel General
          </h1>
          <p className="mt-0.5 text-xs text-[#617189]">
            Monitoreo 24/7 · Futuros perpetuos en demo (Hyperliquid + Binance)
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onRefreshAll()}
          disabled={syncingPortfolio || scanningRadar}
          className="inline-flex items-center gap-2 rounded-xl border border-[#1f2b40] bg-[#0d1320] px-3.5 py-2 text-xs font-medium text-[#cbd5e1] transition hover:border-emerald-500/40 hover:text-emerald-200 disabled:opacity-50"
        >
          {syncingPortfolio || scanningRadar ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          Actualizar todo
        </button>
      </div>

      {/* 4 Big High-Impact Numbers */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Hero 1: Saldo Total */}
        <button
          type="button"
          onClick={() => onNavigate("PORTFOLIO")}
          className="group relative overflow-hidden rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5 text-left transition hover:border-emerald-500/40"
        >
          <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-emerald-500/8 blur-2xl" />
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-[#617189]">
            <span>Saldo Total</span>
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] normal-case text-emerald-400">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              24/7 Live
            </span>
          </div>
          <div className="mt-3 font-mono text-3xl font-bold tracking-tight tabular-nums text-[#f1f5f9]">
            {fmtUsd(equity)}
          </div>
          <div className="mt-2 flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums">
            <span
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 ${
                isUp ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"
              }`}
            >
              {isUp ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
              {fmtSignedUsd(totalReturnUsd)} ({isUp ? "+" : ""}
              {totalReturnPct.toFixed(2)}%)
            </span>
          </div>
        </button>

        {/* Hero 2: PnL Abierto */}
        <button
          type="button"
          onClick={() => onNavigate("PORTFOLIO")}
          className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5 text-left transition hover:border-cyan-500/40"
        >
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#617189]">
            PnL Abierto
          </div>
          <div
            className={`mt-3 font-mono text-3xl font-bold tracking-tight tabular-nums ${
              unrealized === 0
                ? "text-[#e6edf7]"
                : openUp
                  ? "text-emerald-400"
                  : "text-rose-400"
            }`}
          >
            {fmtSignedUsd(unrealized)}
          </div>
          <div className="mt-2 font-mono text-xs text-[#93a4bd] tabular-nums">
            {openCount}/{maxOpen} abiertas · Exp. {fmtUsd(notional)}
          </div>
        </button>

        {/* Hero 3: Win Rate Demo */}
        <button
          type="button"
          onClick={() => onNavigate("PORTFOLIO")}
          className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5 text-left transition hover:border-cyan-500/40"
        >
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#617189]">
            Win Rate Demo
          </div>
          <div className="mt-3 font-mono text-3xl font-bold tracking-tight tabular-nums text-[#f1f5f9]">
            {closedCount > 0 ? `${winRate.toFixed(1)}%` : "—"}
          </div>
          <div className="mt-2 font-mono text-xs text-[#93a4bd] tabular-nums">
            {closedCount > 0
              ? `${winsCount}G / ${lossesCount}P · Real. ${fmtSignedUsd(realized)}`
              : "Esperando cierres"}
          </div>
        </button>

        {/* Hero 4: Señales Activas */}
        <button
          type="button"
          onClick={() => onNavigate("RADAR")}
          className="group rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5 text-left transition hover:border-emerald-500/40"
        >
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-[#617189]">
            <span>Señales Activas</span>
            <Radar className="h-3.5 w-3.5 text-emerald-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="font-mono text-3xl font-bold tracking-tight tabular-nums text-emerald-400">
              {scanningRadar && activeSignals.length === 0 ? "…" : activeSignals.length}
            </span>
            {bestSignal && (
              <span
                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                  GRADE_BADGE[bestSignal.qualityGrade] ?? GRADE_BADGE.C
                }`}
              >
                Top {bestSignal.qualityGrade} · x{bestSignal.recommendedLeverage}
              </span>
            )}
          </div>
          <div className="mt-2 font-mono text-xs text-[#93a4bd]">
            {scanningRadar
              ? "Escaneando 60 activos..."
              : bestSignal
                ? `${bestSignal.symbol} ${bestSignal.side} (${bestSignal.winRatePct.toFixed(0)}% WR)`
                : "Sin señales en filtro actual"}
          </div>
        </button>
      </div>

      {/* 2-Column Clean Executive Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        {/* Left: Equity Curve + Active Positions */}
        <section className="flex flex-col gap-4 rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5 lg:col-span-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#e6edf7]">Cartera Demo en Vivo</h2>
              <p className="text-[11px] text-[#617189]">
                Evolución del saldo sobre base inicial {fmtUsd(initialBalance)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("PORTFOLIO")}
              className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300 transition hover:text-cyan-200"
            >
              Ver Cartera
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="overviewEqFill" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="5%"
                      stopColor={isUp ? "#10b981" : "#f43f5e"}
                      stopOpacity={0.28}
                    />
                    <stop
                      offset="95%"
                      stopColor={isUp ? "#10b981" : "#f43f5e"}
                      stopOpacity={0.01}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(30,41,59,0.5)" />
                <XAxis
                  dataKey="time"
                  tickFormatter={fmtShortDate}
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
                  width={66}
                />
                <ReferenceLine
                  y={initialBalance}
                  stroke="#475569"
                  strokeDasharray="4 4"
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const pt = payload[0].payload as { time: number; equity: number };
                    return (
                      <div className="rounded-lg border border-[#26334a] bg-[#0d1320]/95 px-3 py-2 font-mono text-[11px] shadow-xl">
                        <div className="text-[10px] text-[#617189]">{fmtShortDate(pt.time)}</div>
                        <div className="mt-0.5 font-semibold text-[#e6edf7]">
                          {fmtUsd(pt.equity)} ({fmtSignedUsd(pt.equity - initialBalance)})
                        </div>
                      </div>
                    );
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="equity"
                  stroke={isUp ? "#10b981" : "#f43f5e"}
                  strokeWidth={2}
                  fill="url(#overviewEqFill)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Compact Open Positions List */}
          <div className="border-t border-[#1a2436] pt-3.5">
            <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-[#617189]">
              Posiciones Abiertas ({openCount})
            </div>

            {!portfolio || portfolio.openPositions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#26334a] py-5 text-center text-xs text-[#617189]">
                Todavía no hay posiciones abiertas en demo.
              </div>
            ) : (
              <div className="divide-y divide-[#1a2436]/70">
                {portfolio.openPositions.slice(0, 5).map((p) => {
                  const pos = p.unrealizedPnlUsd >= 0;
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-3 py-2.5 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2 font-mono">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            p.side === "LONG"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          {p.side === "LONG" ? "L" : "S"} x{p.leverage}
                        </span>
                        <span className="font-semibold text-[#e6edf7]">{p.symbol}</span>
                        <span className="hidden truncate text-[11px] text-[#617189] sm:inline">
                          ${fmtPrice(p.currentPrice)}
                        </span>
                      </div>
                      <div
                        className={`text-right font-mono font-semibold tabular-nums ${
                          pos ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {fmtSignedUsd(p.unrealizedPnlUsd)}{" "}
                        <span className="text-[10px] opacity-85">
                          ({pos ? "+" : ""}
                          {p.unrealizedPnlPct.toFixed(1)}%)
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Right: Top Radar Signals */}
        <section className="flex flex-col justify-between gap-4 rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5 lg:col-span-2">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#e6edf7]">
                  Radar de Señales
                </h2>
                <p className="text-[11px] text-[#617189]">
                  Mejores oportunidades validadas ahora
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("RADAR")}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300 transition hover:text-emerald-200"
              >
                Ver Radar
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {scanningRadar && topSignals.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-[#1a2436] bg-[#080d17] py-14 text-xs text-[#93a4bd]">
                <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
                <span>Buscando patrones de alto acierto...</span>
              </div>
            ) : topSignals.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#26334a] py-12 text-center text-xs text-[#617189]">
                No hay señales activas ahora mismo.
                <div className="mt-2">
                  <button
                    type="button"
                    onClick={() => onNavigate("RADAR")}
                    className="text-cyan-300 hover:underline"
                  >
                    Abrir Radar para ajustar filtros →
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {topSignals.map((sig) => {
                  const isLong = sig.side === "LONG";
                  const inPortfolio = openSymbols.has(sig.symbol.toUpperCase());
                  return (
                    <div
                      key={sig.signalKey}
                      className="rounded-xl border border-[#1a2436] bg-[#080d17] p-3.5 transition hover:border-[#26334a]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-mono">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              isLong
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-rose-500/15 text-rose-300"
                            }`}
                          >
                            {sig.side}
                          </span>
                          <span className="text-xs font-bold text-[#e6edf7]">
                            {sig.symbol}
                          </span>
                          <span className="text-[10px] text-cyan-400">{sig.timeframe}</span>
                        </div>

                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            GRADE_BADGE[sig.qualityGrade] ?? GRADE_BADGE.C
                          }`}
                        >
                          {sig.qualityGrade} · x{sig.recommendedLeverage}
                        </span>
                      </div>

                      <div className="mt-1.5 truncate text-[11px] font-medium text-[#cbd5e1]">
                        {sig.patternName}
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 font-mono text-[11px] tabular-nums">
                          <span>
                            <span className="text-[#617189]">WR </span>
                            <strong className="text-emerald-400">
                              {sig.winRatePct.toFixed(0)}%
                            </strong>
                          </span>
                          <span>
                            <span className="text-[#617189]">PF </span>
                            <strong className="text-[#e6edf7]">
                              {sig.profitFactor >= 999 ? "∞" : sig.profitFactor.toFixed(2)}
                            </strong>
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void onViewChart({
                                symbol: sig.symbol,
                                market: sig.market,
                                timeframe: sig.timeframe as "1h" | "4h" | "1d",
                                patternId: sig.patternId,
                                patternName: sig.patternName,
                              })
                            }
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#1f2b40] bg-[#0d1320] text-[#93a4bd] hover:border-cyan-500/40 hover:text-cyan-200"
                            title="Ver gráfico"
                          >
                            <BarChart3 className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            disabled={inPortfolio}
                            onClick={() => void onOpenInDemo(sig)}
                            className={`inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition ${
                              inPortfolio
                                ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                                : "bg-emerald-500 text-[#04110b] hover:bg-emerald-400"
                            }`}
                          >
                            {inPortfolio ? (
                              <>
                                <Check className="h-3 w-3" /> En cartera
                              </>
                            ) : (
                              <>
                                <Wallet className="h-3 w-3" /> x{sig.recommendedLeverage}
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate("RADAR")}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#1f2b40] bg-[#0d1320] py-2.5 text-xs font-medium text-[#cbd5e1] transition hover:border-emerald-500/40 hover:text-emerald-200"
          >
            Explorar los 64 activos en el Radar
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>
      </div>

      {/* Annual Leaderboard Preview */}
      {leaderboard && leaderboard.portfolios.length > 0 && (
        <section className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-[#e6edf7]">
                <Trophy className="h-4 w-4 text-amber-300" />
                Ranking Anual {leaderboard.cycle.year} · Principales Carteras
              </h2>
              <p className="mt-0.5 text-[11px] text-[#617189]">
                Día {leaderboard.cycle.dayOfYear}/{leaderboard.cycle.totalDaysInYear} · Cada
                cartera compra y vende 24/7 buscando el máximo % de fin de año.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {onOpenBuilder && (
                <button
                  type="button"
                  onClick={onOpenBuilder}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-[#04110b] transition hover:bg-emerald-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Armar mi Cartera
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate("CARTERAS")}
                className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300 transition hover:text-cyan-200"
              >
                Ver todas ({leaderboard.portfolios.length})
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {leaderboard.portfolios.slice(0, 4).map((p, idx) => {
              const isPos = p.summary.totalReturnPct >= 0;
              const cat =
                CATEGORY_META[p.category as PortfolioCategory] ?? CATEGORY_META.CUSTOM;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectPortfolio?.(p.id)}
                  className="rounded-xl border border-[#1a2436] bg-[#080d17] p-3.5 text-left transition hover:border-emerald-500/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        idx === 0
                          ? "bg-amber-500/20 text-amber-200"
                          : "bg-[#121a2b] text-[#93a4bd]"
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[9px] font-medium ${cat.badgeClass}`}
                    >
                      {cat.label}
                    </span>
                  </div>
                  <div className="mt-2 truncate text-xs font-semibold text-[#e6edf7]">
                    {p.name}
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between font-mono tabular-nums">
                    <span
                      className={`text-base font-bold ${
                        isPos ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {isPos ? "+" : ""}
                      {p.summary.totalReturnPct.toFixed(2)}%
                    </span>
                    <span className="text-[11px] text-[#93a4bd]">
                      {fmtUsd(p.summary.equityUsd)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
