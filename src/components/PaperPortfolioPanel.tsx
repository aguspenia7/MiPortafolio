"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Bot,
  CheckCircle2,
  Download,
  LineChart as LineChartIcon,
  Loader2,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Target,
  TrendingDown,
  TrendingUp,
  Wallet,
  XCircle,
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
  PortfolioLeaderboardCard,
} from "@/lib/paper/portfolio";
import {
  CATEGORY_META,
  INVESTOR_STRATEGIES,
  INVESTOR_STRATEGY_LIST,
  InvestorStrategyId,
  PortfolioCategory,
  RISK_PROFILE_DEFAULTS,
  RiskProfile,
} from "@/lib/paper/presets";
import type { AssetOpportunityAnalysis } from "@/lib/portfolio/opportunities";
import type { PortfolioSimulationResult } from "@/lib/portfolio/simulator";
import type { MarketType } from "@/lib/types";
import { PortfolioOpportunitiesView } from "./PortfolioOpportunitiesView";
import { PortfolioSimulationView } from "./PortfolioSimulationView";

interface PaperPortfolioPanelProps {
  portfolio: PaperPortfolioState | null;
  allPortfolios?: PortfolioLeaderboardCard[];
  syncing: boolean;
  onSyncNow: () => Promise<void>;
  onSelectPortfolio?: (accountId: string) => void;
  onBackToHub?: () => void;
  onUpdateSettings: (patch: {
    autoFollowEnabled?: boolean;
    allocationPct?: number;
    maxOpenPositions?: number;
    feePct?: number;
    maxLeverage?: number;
    autoLeverage?: boolean;
    allowShorts?: boolean;
    investorStrategy?: InvestorStrategyId;
    minCashReservePct?: number;
    symbols?: string[];
  }) => Promise<void>;
  onBuyOpportunity: (opp: AssetOpportunityAnalysis) => Promise<void>;
  onClosePosition: (id: string, sellPct?: number) => Promise<void>;
  onResetAccount: () => Promise<void>;
  onViewChart: (params: {
    symbol: string;
    market: MarketType;
    timeframe: "15m" | "1h" | "4h" | "1d";
    patternId: string;
    patternName: string;
  }) => Promise<void>;
}

type WorkspaceTab = "OPPORTUNITIES" | "SIMULATION" | "LIVE";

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

function fmtIsoDate(iso: string): string {
  return new Date(iso).toLocaleString("es-AR", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function PaperPortfolioPanel({
  portfolio,
  allPortfolios = [],
  syncing,
  onSyncNow,
  onSelectPortfolio,
  onBackToHub,
  onUpdateSettings,
  onBuyOpportunity,
  onClosePosition,
  onResetAccount,
  onViewChart,
}: PaperPortfolioPanelProps) {
  const [subTab, setSubTab] = useState<WorkspaceTab>("OPPORTUNITIES");
  const [showConfig, setShowConfig] = useState(false);
  const [closingKey, setClosingKey] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const [simYears, setSimYears] = useState<1 | 2 | 3>(2);
  const [studyLoading, setStudyLoading] = useState(false);
  const [studyError, setStudyError] = useState<string | null>(null);
  const [studyWarnings, setStudyWarnings] = useState<string[]>([]);
  const [opportunities, setOpportunities] = useState<AssetOpportunityAnalysis[]>([]);
  const [simulation, setSimulation] = useState<PortfolioSimulationResult | null>(null);

  const accountId = portfolio?.account.id ?? "";
  const symbolsKey = portfolio?.account.symbols.join(",") ?? "";
  const strategyKey = portfolio?.account.investorStrategy ?? "";
  const reserveKey = portfolio?.account.minCashReservePct ?? 25;

  const fetchStudy = useCallback(
    async (targetId: string, yearsVal: 1 | 2 | 3) => {
      if (!targetId) return;
      setStudyLoading(true);
      setStudyError(null);
      try {
        const res = await fetch(
          `/api/portfolios/${encodeURIComponent(targetId)}/analyze?years=${yearsVal}`,
        );
        const json = await res.json();
        if (!res.ok) {
          setStudyError(json.error || "No se pudo analizar la cartera.");
          return;
        }
        setOpportunities((json.opportunities ?? []) as AssetOpportunityAnalysis[]);
        setSimulation((json.simulation ?? null) as PortfolioSimulationResult | null);
        setStudyWarnings((json.warnings ?? []) as string[]);
      } catch {
        setStudyError("Error de red analizando oportunidades y simulación.");
      } finally {
        setStudyLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!accountId) return;
    void fetchStudy(accountId, simYears);
  }, [accountId, simYears, symbolsKey, strategyKey, reserveKey, fetchStudy]);

  if (!portfolio) {
    return (
      <div className="mx-auto flex max-w-6xl items-center justify-center py-24 text-xs text-[#93a4bd]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-emerald-400" />
        Cargando tu cartera...
      </div>
    );
  }

  const { account, summary, openPositions, closedPositions, snapshots, decisions = [] } =
    portfolio;
  const isUp = summary.totalReturnUsd >= 0;
  const cashPct =
    summary.equityUsd > 0
      ? Math.min(100, Math.max(0, (summary.cashUsd / summary.equityUsd) * 100))
      : 100;
  const investedPct = Math.max(0, 100 - cashPct);

  const catMeta =
    CATEGORY_META[account.category as PortfolioCategory] ?? CATEGORY_META.CUSTOM;
  const riskMeta =
    RISK_PROFILE_DEFAULTS[account.riskProfile as RiskProfile] ??
    RISK_PROFILE_DEFAULTS.MODERADO;
  const stratMeta =
    INVESTOR_STRATEGIES[account.investorStrategy as InvestorStrategyId] ??
    INVESTOR_STRATEGIES.BALANCED_QUANT;

  const chartData =
    snapshots.length >= 2
      ? snapshots.map((s) => ({ time: s.time, equity: Number(s.equityUsd.toFixed(2)) }))
      : [
          {
            time: Math.floor(Date.now() / 1000) - 3600,
            equity: account.initialBalance,
          },
          {
            time: Math.floor(Date.now() / 1000),
            equity: Number(summary.equityUsd.toFixed(2)),
          },
        ];

  const handleClose = async (id: string, sellPct = 100) => {
    setClosingKey(`${id}:${sellPct}`);
    try {
      await onClosePosition(id, sellPct);
    } finally {
      setClosingKey(null);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      await onResetAccount();
      setConfirmReset(false);
      setShowConfig(false);
    } finally {
      setResetting(false);
    }
  };

  const handleExportClosedCsv = () => {
    const header = [
      "Symbol",
      "Market",
      "Side",
      "Pattern",
      "EntryPrice",
      "ExitPrice",
      "AllocatedUSD",
      "RealizedPnL_USD",
      "Return_Pct",
      "CloseReason",
      "ClosedAt",
    ].join(",");
    const rows = closedPositions.map((c) =>
      [
        c.symbol,
        c.market,
        c.side,
        `"${c.patternName.replace(/"/g, '""')}"`,
        c.entryPrice,
        c.exitPrice,
        c.allocatedUsd.toFixed(2),
        c.realizedPnlUsd.toFixed(2),
        c.realizedPnlPct.toFixed(2),
        c.closeReason,
        c.closedAt,
      ].join(","),
    );
    const blob = new Blob([`${header}\n${rows.join("\n")}`], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `quantradar-${account.id}-trades.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-4 py-6 lg:p-8">
      {/* Top Switcher Bar */}
      {(onBackToHub || allPortfolios.length > 1) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {onBackToHub && (
            <button
              type="button"
              onClick={onBackToHub}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1a2436] bg-[#0b111d] px-3 py-1.5 text-xs font-medium text-[#cbd5e1] transition hover:border-emerald-500/40 hover:text-emerald-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Todas las Carteras
            </button>
          )}

          {onSelectPortfolio && allPortfolios.length > 0 && (
            <select
              value={account.id}
              onChange={(e) => onSelectPortfolio(e.target.value)}
              className="rounded-xl border border-[#1a2436] bg-[#0b111d] px-3 py-1.5 text-xs font-medium text-[#e6edf7] outline-none focus:border-emerald-500/40"
            >
              {allPortfolios.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.summary.totalReturnPct >= 0 ? "+" : ""}
                  {p.summary.totalReturnPct.toFixed(2)}%)
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {/* Portfolio Hero Card */}
      <div className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5 lg:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#93a4bd]">
              <Wallet className="h-4 w-4 text-emerald-400" />
              <span className="font-semibold text-[#f1f5f9]">{account.name}</span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${riskMeta.badgeClass}`}
              >
                {riskMeta.label}
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${stratMeta.badgeClass}`}
              >
                {stratMeta.shortLabel}
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${catMeta.badgeClass}`}
              >
                {catMeta.label}
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap items-baseline gap-3">
              <span className="font-mono text-3xl font-bold tracking-tight tabular-nums text-[#f1f5f9] lg:text-4xl">
                {fmtUsd(summary.equityUsd)}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-mono text-xs font-semibold tabular-nums ${
                  isUp
                    ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                    : "border-rose-500/35 bg-rose-500/10 text-rose-300"
                }`}
              >
                {isUp ? (
                  <TrendingUp className="h-3.5 w-3.5" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5" />
                )}
                {fmtSignedUsd(summary.totalReturnUsd)} ({isUp ? "+" : ""}
                {summary.totalReturnPct.toFixed(2)}%)
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowConfig((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1a2436] bg-[#0d1320] px-3 py-2 text-xs font-medium text-[#cbd5e1] transition hover:border-[#26334a]"
            >
              <Settings2 className="h-3.5 w-3.5" />
              Preferencias
            </button>

            <button
              type="button"
              onClick={() => void onSyncNow()}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-[#04110b] transition hover:bg-emerald-400 disabled:opacity-60"
            >
              {syncing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Actualizar precios
            </button>
          </div>
        </div>

        {/* Liquidity Allocation Bar */}
        <div className="mt-4 rounded-xl border border-[#1a2436] bg-[#080d17] p-3.5">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono text-amber-200">
              Liquidez disponible: {fmtUsd(summary.cashUsd)} ({cashPct.toFixed(1)}%)
              <span className="ml-2 text-[10px] text-[#617189]">
                Piso protegido: {account.minCashReservePct}%
              </span>
            </span>
            <span className="font-mono text-emerald-300">
              Invertido: {fmtUsd(summary.investedUsd)} ({investedPct.toFixed(1)}%) ·{" "}
              {summary.openCount}/{account.maxOpenPositions} pos.
            </span>
          </div>
          <div className="relative flex h-2.5 w-full overflow-hidden rounded-full bg-[#1a2436]">
            <div
              className="h-full bg-emerald-500 transition-all"
              style={{ width: `${investedPct}%` }}
            />
            <div
              className="h-full bg-amber-400/75 transition-all"
              style={{ width: `${cashPct}%` }}
            />
          </div>
        </div>

        {/* Collapsible Preferences */}
        {showConfig && (
          <div className="mt-4 space-y-4 rounded-xl border border-[#1a2436] bg-[#080d17] p-4">
            <div className="flex flex-wrap items-end gap-3 text-xs">
              <label className="block">
                <span className="mb-1 block text-[10px] text-[#617189]">
                  Estrategia profesional
                </span>
                <select
                  value={account.investorStrategy}
                  onChange={(e) =>
                    void onUpdateSettings({
                      investorStrategy: e.target.value as InvestorStrategyId,
                    })
                  }
                  className="rounded-lg border border-[#1a2436] bg-[#0d1320] px-2.5 py-1.5 text-xs text-cyan-200 outline-none"
                >
                  {INVESTOR_STRATEGY_LIST.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label} ({s.guru})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-[10px] text-[#617189]">
                  Piso de liquidez (%)
                </span>
                <input
                  type="number"
                  min={0}
                  max={80}
                  defaultValue={account.minCashReservePct}
                  onBlur={(e) => {
                    const val = Math.min(80, Math.max(0, Number(e.target.value) || 25));
                    void onUpdateSettings({ minCashReservePct: val });
                  }}
                  className="w-24 rounded-lg border border-[#1a2436] bg-[#0d1320] px-2.5 py-1.5 font-mono text-xs text-amber-200 outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[10px] text-[#617189]">
                  % por compra
                </span>
                <input
                  type="number"
                  min={5}
                  max={50}
                  defaultValue={account.allocationPct}
                  onBlur={(e) => {
                    const val = Math.min(50, Math.max(5, Number(e.target.value) || 16));
                    void onUpdateSettings({ allocationPct: val });
                  }}
                  className="w-20 rounded-lg border border-[#1a2436] bg-[#0d1320] px-2.5 py-1.5 font-mono text-xs text-[#e6edf7] outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[10px] text-[#617189]">
                  Máx. posiciones
                </span>
                <input
                  type="number"
                  min={1}
                  max={15}
                  defaultValue={account.maxOpenPositions}
                  onBlur={(e) => {
                    const val = Math.min(15, Math.max(1, Math.round(Number(e.target.value) || 5)));
                    void onUpdateSettings({ maxOpenPositions: val });
                  }}
                  className="w-20 rounded-lg border border-[#1a2436] bg-[#0d1320] px-2.5 py-1.5 font-mono text-xs text-[#e6edf7] outline-none"
                />
              </label>

              <button
                type="button"
                onClick={() =>
                  void onUpdateSettings({ autoFollowEnabled: !account.autoFollowEnabled })
                }
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  account.autoFollowEnabled
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                    : "border-[#1a2436] bg-[#0d1320] text-[#93a4bd]"
                }`}
              >
                Auto-oportunidades: {account.autoFollowEnabled ? "ON" : "OFF"}
              </button>
            </div>

            {/* Reset & advanced note */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1a2436] pt-3 text-[11px]">
              <span className="text-[#617189]">
                Modo Spot x1 por defecto (sin liquidación). Comisión simulada: {account.feePct}%.
              </span>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reiniciar a $10.000
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-rose-300">¿Volver a 100% efectivo ($10,000)?</span>
                  <button
                    type="button"
                    onClick={() => void handleReset()}
                    disabled={resetting}
                    className="rounded-lg bg-rose-500 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-400"
                  >
                    {resetting ? "Reiniciando..." : "Confirmar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="text-xs text-[#93a4bd] hover:text-[#e6edf7]"
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 3 Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#1a2436] bg-[#0b111d] p-1.5">
        <SubTabButton
          active={subTab === "OPPORTUNITIES"}
          onClick={() => setSubTab("OPPORTUNITIES")}
        >
          <Target className="h-3.5 w-3.5" />
          Oportunidades &amp; Plan de Compra
          {opportunities.filter((o) => o.status === "BUY_NOW").length > 0 && (
            <span className="rounded-full bg-emerald-500/20 px-1.5 font-mono text-[10px] text-emerald-300">
              {opportunities.filter((o) => o.status === "BUY_NOW").length}
            </span>
          )}
        </SubTabButton>

        <SubTabButton
          active={subTab === "SIMULATION"}
          onClick={() => setSubTab("SIMULATION")}
        >
          <LineChartIcon className="h-3.5 w-3.5" />
          Simulación Histórica ({simYears}A)
          {simulation && (
            <span
              className={`font-mono text-[10px] ${
                simulation.strategy.netReturnPct >= 0
                  ? "text-emerald-300"
                  : "text-rose-300"
              }`}
            >
              {simulation.strategy.netReturnPct >= 0 ? "+" : ""}
              {simulation.strategy.netReturnPct.toFixed(0)}%
            </span>
          )}
        </SubTabButton>

        <SubTabButton active={subTab === "LIVE"} onClick={() => setSubTab("LIVE")}>
          <Activity className="h-3.5 w-3.5" />
          Posiciones &amp; Seguimiento
          {openPositions.length > 0 && (
            <span className="rounded-full bg-cyan-500/20 px-1.5 font-mono text-[10px] text-cyan-200">
              {openPositions.length}
            </span>
          )}
        </SubTabButton>
      </div>

      {/* Sub-Tab Content */}
      {subTab === "OPPORTUNITIES" && (
        <PortfolioOpportunitiesView
          portfolio={portfolio}
          opportunities={opportunities}
          loading={studyLoading}
          error={studyError}
          warnings={studyWarnings}
          onRefresh={() => fetchStudy(account.id, simYears)}
          onUpdateSymbols={async (nextSymbols) => {
            await onUpdateSettings({ symbols: nextSymbols });
          }}
          onBuyAsset={onBuyOpportunity}
          onSellPosition={handleClose}
          onViewChart={onViewChart}
        />
      )}

      {subTab === "SIMULATION" && (
        <PortfolioSimulationView
          simulation={simulation}
          years={simYears}
          loading={studyLoading}
          onChangeYears={(y) => setSimYears(y)}
          onRefresh={() => fetchStudy(account.id, simYears)}
        />
      )}

      {subTab === "LIVE" && (
        <div className="flex flex-col gap-5">
          {/* Live Equity Curve */}
          <div className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#e6edf7]">
                Evolución del Saldo en Seguimiento (USD)
              </h3>
              <span className="font-mono text-[10px] text-[#617189]">
                Capital base: {fmtUsd(account.initialBalance)}
              </span>
            </div>

            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="paperEqFill" x1="0" y1="0" x2="0" y2="1">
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
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(30,41,59,0.55)" />
                  <XAxis
                    dataKey="time"
                    tickFormatter={fmtShortDate}
                    stroke="#617189"
                    fontSize={10}
                    tickLine={false}
                    minTickGap={48}
                  />
                  <YAxis
                    stroke="#617189"
                    fontSize={10}
                    tickLine={false}
                    domain={["auto", "auto"]}
                    tickFormatter={(v: number) => `$${v.toLocaleString("en-US")}`}
                    width={68}
                  />
                  <ReferenceLine
                    y={account.initialBalance}
                    stroke="#475569"
                    strokeDasharray="4 4"
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as { time: number; equity: number };
                      const diff = pt.equity - account.initialBalance;
                      return (
                        <div className="rounded-lg border border-[#26334a] bg-[#0d1320]/95 px-3 py-2 font-mono text-[11px] shadow-xl">
                          <div className="text-[10px] text-[#617189]">{fmtShortDate(pt.time)}</div>
                          <div className="mt-0.5 font-semibold text-[#e6edf7]">
                            {fmtUsd(pt.equity)} ({fmtSignedUsd(diff)})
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
                    fill="url(#paperEqFill)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Open Positions with Partial (50%) & Full (100%) Sell */}
          <div className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#e6edf7]">
                Posiciones Abiertas ({openPositions.length})
              </h3>
              <span className="text-[11px] text-[#617189]">
                Podés vender parcial (50%) o total para sumar liquidez
              </span>
            </div>

            {openPositions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#26334a] py-8 text-center text-xs text-[#617189]">
                Todavía no hay posiciones abiertas — conservás 100% en efectivo esperando una
                oportunidad real en la pestaña{" "}
                <button
                  type="button"
                  onClick={() => setSubTab("OPPORTUNITIES")}
                  className="text-emerald-300 hover:underline"
                >
                  Oportunidades &amp; Plan de Compra
                </button>
                .
              </div>
            ) : (
              <div className="space-y-2.5">
                {openPositions.map((p) => {
                  const pnlPos = p.unrealizedPnlUsd >= 0;
                  const span =
                    p.side === "LONG"
                      ? p.takeProfit - p.stopLoss
                      : p.stopLoss - p.takeProfit;
                  const rawProg =
                    p.side === "LONG"
                      ? (p.currentPrice - p.stopLoss) / (span || 1)
                      : (p.stopLoss - p.currentPrice) / (span || 1);
                  const progressPct = Math.min(100, Math.max(0, rawProg * 100));

                  return (
                    <div
                      key={p.id}
                      className="flex flex-col gap-3 rounded-xl border border-[#1a2436] bg-[#0d1320] p-4 md:flex-row md:items-center md:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                              p.side === "LONG"
                                ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                                : "border-rose-500/35 bg-rose-500/15 text-rose-300"
                            }`}
                          >
                            {p.side}
                          </span>
                          <span className="font-mono text-sm font-bold text-[#e6edf7]">
                            {p.symbol}
                          </span>
                          {p.leverage > 1 && (
                            <span className="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                              x{p.leverage}
                            </span>
                          )}
                          <span className="truncate text-[11px] text-[#93a4bd]">
                            {p.patternName}
                          </span>
                        </div>

                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-[#93a4bd] tabular-nums">
                          <span>Compra: ${fmtPrice(p.entryPrice)}</span>
                          <span className="text-[#e6edf7]">
                            Actual: ${fmtPrice(p.currentPrice)}
                          </span>
                          <span>Invertido: {fmtUsd(p.allocatedUsd)}</span>
                        </div>

                        <div className="mt-2.5 max-w-md">
                          <div className="mb-1 flex justify-between font-mono text-[10px]">
                            <span className="text-rose-400">SL ${fmtPrice(p.stopLoss)}</span>
                            <span className="text-emerald-400">Obj. ${fmtPrice(p.takeProfit)}</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1a2436]">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-400 transition-all"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 md:flex-col md:items-end">
                        <div className="text-right font-mono tabular-nums">
                          <div
                            className={`text-sm font-bold ${
                              pnlPos ? "text-emerald-400" : "text-rose-400"
                            }`}
                          >
                            {fmtSignedUsd(p.unrealizedPnlUsd)}
                          </div>
                          <div
                            className={`text-[11px] ${
                              pnlPos ? "text-emerald-400/90" : "text-rose-400/90"
                            }`}
                          >
                            {pnlPos ? "+" : ""}
                            {p.unrealizedPnlPct.toFixed(2)}%
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={closingKey === `${p.id}:50`}
                            onClick={() => void handleClose(p.id, 50)}
                            className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-200 transition hover:bg-amber-500/20 disabled:opacity-50"
                          >
                            {closingKey === `${p.id}:50` ? "..." : "Vender 50%"}
                          </button>
                          <button
                            type="button"
                            disabled={closingKey === `${p.id}:100`}
                            onClick={() => void handleClose(p.id, 100)}
                            className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-medium text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
                          >
                            {closingKey === `${p.id}:100` ? "..." : "Vender 100%"}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Decision Log */}
          <div className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="inline-flex items-center gap-2 text-xs font-semibold text-[#e6edf7]">
                <Bot className="h-4 w-4 text-emerald-400" />
                Bitácora de Decisiones ({decisions.length})
              </h3>
              <span className="text-[11px] text-[#617189]">
                Compras, ventas parciales/totales y preservación de liquidez
              </span>
            </div>

            {decisions.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#26334a] py-6 text-center text-xs text-[#617189]">
                Sin decisiones registradas todavía.
              </p>
            ) : (
              <div className="space-y-2">
                {decisions.slice(0, 12).map((d) => {
                  const badgeCls =
                    d.action === "BUY"
                      ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                      : d.action === "SELL"
                        ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
                        : d.action === "ROTATE"
                          ? "border-amber-500/35 bg-amber-500/15 text-amber-200"
                          : "border-[#26334a] bg-[#121a2b] text-[#93a4bd]";

                  return (
                    <div
                      key={d.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1a2436] bg-[#080d17] px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <span
                          className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${badgeCls}`}
                        >
                          {d.action}
                        </span>
                        {d.symbol && (
                          <span className="shrink-0 font-mono text-[11px] font-semibold text-[#e6edf7]">
                            {d.symbol}
                          </span>
                        )}
                        <span className="truncate text-[11px] text-[#93a4bd]">{d.reason}</span>
                      </div>
                      <div className="shrink-0 font-mono text-[10px] text-[#617189] tabular-nums">
                        {fmtUsd(d.equityUsd)} · {fmtIsoDate(d.createdAt)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Closed Trades */}
          {closedPositions.length > 0 && (
            <div className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[#e6edf7]">
                  Operaciones Cerradas ({closedPositions.length})
                  <span className="ml-2 font-mono text-[11px] font-normal text-[#617189]">
                    Win Rate {summary.winRatePct.toFixed(1)}% · PF{" "}
                    {summary.profitFactor >= 999 ? "∞" : summary.profitFactor.toFixed(2)}
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={handleExportClosedCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1a2436] bg-[#0d1320] px-2.5 py-1 text-[11px] font-medium text-[#cbd5e1] transition hover:border-cyan-500/40 hover:text-cyan-200"
                >
                  <Download className="h-3 w-3" />
                  Exportar CSV
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs tabular-nums">
                  <thead className="border-b border-[#1a2436] text-[10px] uppercase tracking-wider text-[#617189]">
                    <tr>
                      <th className="pb-2">Activo</th>
                      <th className="pb-2">Detalle</th>
                      <th className="pb-2">In → Out</th>
                      <th className="pb-2 text-right">Resultado</th>
                      <th className="pb-2 text-center">Motivo</th>
                      <th className="pb-2 text-right">Cierre</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1a2436]/60 font-mono text-[11px]">
                    {closedPositions.map((c) => {
                      const win = c.realizedPnlUsd >= 0;
                      return (
                        <tr key={c.id}>
                          <td className="py-2.5 font-semibold text-[#e6edf7]">{c.symbol}</td>
                          <td className="py-2.5 font-sans text-[#93a4bd]">{c.patternName}</td>
                          <td className="py-2.5 text-[#cbd5e1]">
                            ${fmtPrice(c.entryPrice)} → ${fmtPrice(c.exitPrice)}
                          </td>
                          <td
                            className={`py-2.5 text-right font-semibold ${
                              win ? "text-emerald-400" : "text-rose-400"
                            }`}
                          >
                            {fmtSignedUsd(c.realizedPnlUsd)} ({win ? "+" : ""}
                            {c.realizedPnlPct.toFixed(1)}%)
                          </td>
                          <td className="py-2.5 text-center">
                            <span className="inline-flex items-center gap-1 rounded bg-[#121a2b] px-2 py-0.5 text-[10px] text-[#cbd5e1]">
                              {win ? (
                                <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                              ) : (
                                <XCircle className="h-3 w-3 text-rose-400" />
                              )}
                              {c.closeReason}
                            </span>
                          </td>
                          <td className="py-2.5 text-right text-[10px] text-[#617189]">
                            {fmtIsoDate(c.closedAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 rounded-xl border border-dashed border-[#26334a] bg-[#0a0f1a] px-4 py-3 text-[11px] text-[#93a4bd]">
            <ShieldCheck className="h-4 w-4 text-cyan-400" />
            Seguimiento en vivo con precios de mercado (Yahoo Finance, Hyperliquid y Binance).
          </div>
        </div>
      )}
    </div>
  );
}

function SubTabButton({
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
      className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition sm:flex-none ${
        active
          ? "border border-emerald-500/35 bg-emerald-500/15 text-emerald-200"
          : "border border-transparent text-[#93a4bd] hover:bg-[#121a2b] hover:text-[#e6edf7]"
      }`}
    >
      {children}
    </button>
  );
}
