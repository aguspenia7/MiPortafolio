"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CalendarClock,
  Download,
  Loader2,
  Pencil,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Trash2,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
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
import { getAssetProfile } from "@/lib/portfolio/fundamentals";
import { buildPortfolioNotifications } from "@/lib/paper/notifications";
import type {
  PaperPortfolioState,
  PortfolioLeaderboardCard,
} from "@/lib/paper/portfolio";
import {
  INVESTOR_STRATEGIES,
  INVESTOR_STRATEGY_LIST,
  InvestorStrategyId,
  RISK_PROFILE_DEFAULTS,
  RiskProfile,
} from "@/lib/paper/presets";
import type { AssetOpportunityAnalysis } from "@/lib/portfolio/opportunities";
import type {
  AnnualBacktestReport,
  PortfolioSimulationResult,
} from "@/lib/portfolio/simulator";
import type { MarketType } from "@/lib/types";
import type { ExperienceLevel } from "@/lib/ui/experience";
import { AssetLogo } from "./AssetLogo";
import {
  OpportunityInspectorCard,
  OpportunityTable,
} from "./PortfolioOpportunitiesView";
import { PortfolioSimulationView } from "./PortfolioSimulationView";
import { PortfolioYearlyReplayView } from "./PortfolioYearlyReplayView";
import { PortfolioNotificationsList } from "./PortfolioNotificationsList";
import { MonthlyPlanAdvisorCard } from "./MonthlyPlanAdvisorCard";
import {
  PortfolioOperationsList,
  TradeAnnotatedEquityChart,
} from "./TradeAnnotatedEquityChart";

interface PaperPortfolioPanelProps {
  portfolio: PaperPortfolioState | null;
  allPortfolios?: PortfolioLeaderboardCard[];
  syncing: boolean;
  experienceLevel?: ExperienceLevel;
  currencyMode?: CurrencyMode;
  argMacro?: ArgentinaMacroData | null;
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
  initialFocusYear?: number | null;
  onConsumeFocusYear?: () => void;
  initialSubTab?: WorkspaceTab | null;
  onConsumeInitialSubTab?: () => void;
  onEditPortfolio?: () => void;
  onDeletePortfolio?: () => Promise<void>;
  backLabel?: string;
}

export type WorkspaceTab = "PLAN" | "ANNUAL" | "SIMULATION" | "LIVE" | "NOTIFICATIONS";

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
  if (Math.abs(v) >= 1) {
    return v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  return v.toFixed(4);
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
  experienceLevel = "INTERMEDIATE",
  currencyMode = "USD",
  argMacro = null,
  onSyncNow,
  onSelectPortfolio,
  onBackToHub,
  onUpdateSettings,
  onBuyOpportunity,
  onClosePosition,
  onResetAccount,
  onViewChart,
  initialFocusYear = null,
  onConsumeFocusYear,
  initialSubTab = null,
  onConsumeInitialSubTab,
  onEditPortfolio,
  onDeletePortfolio,
  backLabel = "Carteras",
}: PaperPortfolioPanelProps) {
  const [subTab, setSubTab] = useState<WorkspaceTab>("PLAN");
  const [selectedReplayYear, setSelectedReplayYear] = useState<number | null>(null);
  const [showConfig, setShowConfig] = useState(false);
  const [closingKey, setClosingKey] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const [simYears, setSimYears] = useState<1 | 2 | 3>(2);
  const [fundingMode, setFundingMode] = useState<"LUMP_SUM" | "MONTHLY">("LUMP_SUM");
  const [monthlyUsd, setMonthlyUsd] = useState<number>(100);
  const [studyLoading, setStudyLoading] = useState(false);
  const [studyError, setStudyError] = useState<string | null>(null);
  const [studyWarnings, setStudyWarnings] = useState<string[]>([]);
  const [opportunities, setOpportunities] = useState<AssetOpportunityAnalysis[]>([]);
  const [simulation, setSimulation] = useState<PortfolioSimulationResult | null>(null);
  const [annualReports, setAnnualReports] = useState<AnnualBacktestReport[]>([]);
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const [simSymbolFilter, setSimSymbolFilter] = useState<string>("ALL");
  const [selectedSimTradeKey, setSelectedSimTradeKey] = useState<string | null>(null);
  const isSimple = experienceLevel === "BEGINNER";
  const isPro = experienceLevel === "PRO";
  const isArs = currencyMode === "ARS" && argMacro !== null;
  const ccl = argMacro?.live.ccl ?? 0;

  useEffect(() => {
    if (isSimple && subTab === "SIMULATION") {
      setSubTab("PLAN");
    }
  }, [isSimple, subTab]);

  useEffect(() => {
    if (initialFocusYear) {
      setSubTab("ANNUAL");
      setSelectedReplayYear(initialFocusYear);
      onConsumeFocusYear?.();
    }
  }, [initialFocusYear, onConsumeFocusYear]);

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
      onConsumeInitialSubTab?.();
    }
  }, [initialSubTab, onConsumeInitialSubTab]);

  const portfolioNotifications = useMemo(() => {
    if (!portfolio) return [];
    return buildPortfolioNotifications({
      accountId: portfolio.account.id,
      accountName: portfolio.account.name,
      isPreset: portfolio.account.isPreset,
      openPositions: portfolio.openPositions,
      closedPositions: portfolio.closedPositions,
      decisions: portfolio.decisions ?? [],
    });
  }, [portfolio]);

  const tradeAlertsCount = useMemo(
    () =>
      portfolioNotifications.filter(
        (n) => n.kind === "BUY" || n.kind === "SELL" || n.kind === "ROTATE",
      ).length,
    [portfolioNotifications],
  );

  const accountId = portfolio?.account.id ?? "";
  const accountMonthlyCfg = portfolio?.account.monthlyContributionUsd ?? 0;
  const symbolsKey = portfolio?.account.symbols.join(",") ?? "";
  const strategyKey = portfolio?.account.investorStrategy ?? "";
  const reserveKey = portfolio?.account.minCashReservePct ?? 25;

  // Sync funding mode whenever user switches to a portfolio configured with monthly contributions
  useEffect(() => {
    if (!accountId) return;
    if (accountMonthlyCfg > 0) {
      setFundingMode("MONTHLY");
      setMonthlyUsd(accountMonthlyCfg);
    } else {
      setFundingMode("LUMP_SUM");
    }
  }, [accountId, accountMonthlyCfg]);

  const fetchStudy = useCallback(
    async (targetId: string, yearsVal: 1 | 2 | 3, monthlyVal = 0) => {
      if (!targetId) return;
      setStudyLoading(true);
      setStudyError(null);
      try {
        const qs = new URLSearchParams({ years: String(yearsVal) });
        if (monthlyVal > 0) qs.set("monthlyUsd", String(Math.round(monthlyVal)));
        const res = await fetch(
          `/api/portfolios/${encodeURIComponent(targetId)}/analyze?${qs.toString()}`,
        );
        const json = await res.json();
        if (!res.ok) {
          setStudyError(json.error || "No se pudo analizar la cartera.");
          return;
        }
        const nextOpps = (json.opportunities ?? []) as AssetOpportunityAnalysis[];
        const nextAnnual = (json.annualBacktests ?? []) as AnnualBacktestReport[];
        setOpportunities(nextOpps);
        setSimulation((json.simulation ?? null) as PortfolioSimulationResult | null);
        setAnnualReports(nextAnnual);
        setSelectedReplayYear((prev) =>
          prev && nextAnnual.some((r) => r.year === prev)
            ? prev
            : (nextAnnual[0]?.year ?? null),
        );
        setStudyWarnings((json.warnings ?? []) as string[]);
        setSelectedSymbol((prev) =>
          prev && nextOpps.some((o) => o.symbol === prev)
            ? prev
            : (nextOpps[0]?.symbol ?? null),
        );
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
    const activeMonthly = fundingMode === "MONTHLY" ? Math.max(20, monthlyUsd || 100) : 0;
    const timer = setTimeout(() => {
      void fetchStudy(accountId, simYears, activeMonthly);
    }, fundingMode === "MONTHLY" ? 280 : 0);
    return () => clearTimeout(timer);
  }, [accountId, simYears, fundingMode, monthlyUsd, symbolsKey, strategyKey, reserveKey, fetchStudy]);

  if (!portfolio) {
    return (
      <div className="mx-auto flex max-w-7xl items-center justify-center py-28 text-xs text-[var(--text-secondary)]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[var(--text-muted)]" />
        Cargando tu cartera...
      </div>
    );
  }

  const { account, summary, openPositions, closedPositions, snapshots, decisions = [] } =
    portfolio;
  const cashPct =
    summary.equityUsd > 0
      ? Math.min(100, Math.max(0, (summary.cashUsd / summary.equityUsd) * 100))
      : 100;
  const investedPct = Math.max(0, 100 - cashPct);
  const stratMeta =
    INVESTOR_STRATEGIES[account.investorStrategy as InvestorStrategyId] ??
    INVESTOR_STRATEGIES.BALANCED_QUANT;
  const riskMeta =
    RISK_PROFILE_DEFAULTS[account.riskProfile as RiskProfile] ??
    RISK_PROFILE_DEFAULTS.MODERADO;

  const activeOpp =
    opportunities.find((o) => o.symbol === selectedSymbol) ?? opportunities[0] ?? null;

  const liveIsUp = summary.totalReturnUsd >= 0;
  const liveChartData =
    snapshots.length >= 2
      ? snapshots.map((s) => ({ time: s.time, equity: Number(s.equityUsd.toFixed(2)) }))
      : [
          { time: Math.floor(Date.now() / 1000) - 3600, equity: account.initialBalance },
          { time: Math.floor(Date.now() / 1000), equity: Number(summary.equityUsd.toFixed(2)) },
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
    a.download = `miportafolio-${account.id}-trades.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
      {/* Breadcrumb & Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {onBackToHub && (
            <button
              type="button"
              onClick={onBackToHub}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {backLabel}
            </button>
          )}
          {!account.isPreset && onEditPortfolio && (
            <button
              type="button"
              onClick={onEditPortfolio}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
            >
              <Pencil className="h-3.5 w-3.5" />
              Editar
            </button>
          )}

          {!account.isPreset && onDeletePortfolio && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`¿Eliminar la cartera "${account.name}"? Esta acción no se puede deshacer.`)) {
                  void onDeletePortfolio();
                }
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--negative)] transition hover:border-[var(--negative)]/40 hover:bg-[var(--negative-soft)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Eliminar
            </button>
          )}

          {!isSimple && (
            <>
              <span className="text-[var(--border-strong)]">/</span>
              <span className="text-xs font-medium text-[var(--text-muted)]">
                {riskMeta.label} · {stratMeta.shortLabel}
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSelectPortfolio && allPortfolios.length > 0 && (
            <select
              value={account.id}
              onChange={(e) => onSelectPortfolio(e.target.value)}
              className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
            >
              {allPortfolios.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}

          {!account.isPreset && onEditPortfolio && (
            <button
              type="button"
              onClick={onEditPortfolio}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
            >
              <Pencil className="h-3.5 w-3.5" />
              Editar
            </button>
          )}

          {!account.isPreset && onDeletePortfolio && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`¿Eliminar la cartera "${account.name}"? Esta acción no se puede deshacer.`)) {
                  void onDeletePortfolio();
                }
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--negative)] transition hover:border-[var(--negative)]/40 hover:bg-[var(--negative-soft)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Eliminar
            </button>
          )}

          {!isSimple && (
            <button
              type="button"
              onClick={() => setShowConfig((v) => !v)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
            >
              <Settings2 className="h-3.5 w-3.5" />
              Preferencias
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              void onSyncNow();
              void fetchStudy(
                account.id,
                simYears,
                fundingMode === "MONTHLY" ? Math.max(20, monthlyUsd || 100) : 0,
              );
            }}
            disabled={syncing || studyLoading}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)] disabled:opacity-50"
          >
            {syncing || studyLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Actualizar
          </button>
        </div>
      </div>

      {/* Collapsible Preferences Drawer */}
      {showConfig && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-5">
          <div className="flex flex-wrap items-end gap-4 text-xs">
            <label className="block">
              <span className="mb-1 block text-[11px] text-[var(--text-muted)]">
                Estrategia profesional
              </span>
              <select
                value={account.investorStrategy}
                onChange={(e) =>
                  void onUpdateSettings({
                    investorStrategy: e.target.value as InvestorStrategyId,
                  })
                }
                className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs text-[var(--text-primary)] outline-none"
              >
                {INVESTOR_STRATEGY_LIST.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label} ({s.guru})
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] text-[var(--text-muted)]">
                Liquidez mínima (%)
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
                className="h-9 w-24 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 font-mono text-xs text-[var(--text-primary)] outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] text-[var(--text-muted)]">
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
                className="h-9 w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 font-mono text-xs text-[var(--text-primary)] outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] text-[var(--text-muted)]">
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
                className="h-9 w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 font-mono text-xs text-[var(--text-primary)] outline-none"
              />
            </label>

            <button
              type="button"
              onClick={() =>
                void onUpdateSettings({ autoFollowEnabled: !account.autoFollowEnabled })
              }
              className={`h-9 rounded-lg border px-3 text-xs font-medium transition ${
                account.autoFollowEnabled
                  ? "border-[var(--positive)]/35 bg-[var(--positive-soft)] text-[var(--positive)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]"
              }`}
            >
              Auto-oportunidades: {account.autoFollowEnabled ? "ON" : "OFF"}
            </button>

            <div className="ml-auto">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--negative)] hover:border-[var(--negative)]/40"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reiniciar a $10,000
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleReset()}
                    disabled={resetting}
                    className="h-9 rounded-lg bg-[var(--negative)] px-3 text-xs font-semibold text-white"
                  >
                    {resetting ? "Reiniciando..." : "Confirmar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="text-xs text-[var(--text-secondary)]"
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Clean Sub-navigation Underline Tabs */}
      <div className="flex items-center gap-6 overflow-x-auto border-b border-[var(--border-subtle)] pb-px">
        <SubTab active={subTab === "PLAN"} onClick={() => setSubTab("PLAN")}>
          {isSimple ? "Resumen" : "Plan de Compra & Simulación"}
        </SubTab>
        <SubTab active={subTab === "ANNUAL"} onClick={() => setSubTab("ANNUAL")}>
          {isSimple
            ? "Año por año"
            : annualReports.length > 0
              ? `Historial ${annualReports.map((r) => r.year).join(" · ")}`
              : "Historial Anual"}
        </SubTab>
        {!isSimple && (
          <SubTab active={subTab === "SIMULATION"} onClick={() => setSubTab("SIMULATION")}>
            Simulación Detallada ({simYears}A)
          </SubTab>
        )}
        <SubTab active={subTab === "LIVE"} onClick={() => setSubTab("LIVE")}>
          {isSimple
            ? "Mis Inversiones"
            : `Posiciones & Historial (${openPositions.length})`}
        </SubTab>
        <SubTab active={subTab === "NOTIFICATIONS"} onClick={() => setSubTab("NOTIFICATIONS")}>
          <span className="inline-flex items-center gap-1.5">
            Notificaciones
            {tradeAlertsCount > 0 && (
              <span className="rounded-full bg-[var(--positive-soft)] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[var(--positive)]">
                {tradeAlertsCount}
              </span>
            )}
          </span>
        </SubTab>
      </div>

      {/* Prominent Funding Mode Banner (Capital inicial único vs Aporte mensual) */}
      {(subTab === "PLAN" || subTab === "ANNUAL") && (
        <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 shadow-[0_1px_2px_rgba(11,13,16,0.03)]">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setFundingMode("LUMP_SUM")}
              className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                fundingMode === "LUMP_SUM"
                  ? "border-[var(--text-primary)] bg-[var(--bg-subtle)] shadow-sm"
                  : "border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]"
              }`}
            >
              <div
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  fundingMode === "LUMP_SUM"
                    ? "bg-[var(--cta-bg)] text-[var(--cta-text)]"
                    : "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                }`}
              >
                <Wallet className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  {isSimple ? "Poniendo un monto inicial" : "Capital inicial único"}
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  {(() => {
                    const activeRep =
                      subTab === "ANNUAL"
                        ? annualReports.find((r) => r.year === selectedReplayYear) ??
                          annualReports[0] ??
                          null
                        : null;
                    if (isArs && argMacro && activeRep) {
                      const s = computeSimulationArsSummary({
                        startUsd: activeRep.initialCapital,
                        endUsd: activeRep.simulation.strategy.finalEquity,
                        fromDate: activeRep.simulation.fromDate,
                        toDate: activeRep.simulation.toDate,
                        macro: argMacro,
                        isYearToDate: activeRep.isYearToDate,
                      });
                      return `Con ${formatArs(s.startArs)} (${formatUsdExact(s.startUsd, 0)}) · CCL inicio ${activeRep.year}`;
                    }
                    if (isArs && argMacro && subTab === "PLAN" && simulation) {
                      const s = computeSimulationArsSummary({
                        startUsd: account.initialBalance,
                        endUsd: simulation.strategy.finalEquity,
                        fromDate: simulation.fromDate,
                        toDate: simulation.toDate,
                        macro: argMacro,
                      });
                      return `Con ${formatArs(s.startArs)} (${formatUsdExact(s.startUsd, 0)}) · CCL inicio ${simulation.fromDate.slice(0, 4)}`;
                    }
                    if (isArs && ccl > 0) {
                      return `Con ${formatArs(account.initialBalance * ccl)} (${formatUsdExact(account.initialBalance, 0)}) al CCL de hoy`;
                    }
                    return isSimple
                      ? `Entrando una sola vez con ${formatUsdExact(account.initialBalance, 0)}`
                      : `Entrando con ${formatUsdExact(account.initialBalance, 0)} al inicio del período.`;
                  })()}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setFundingMode("MONTHLY")}
              className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                fundingMode === "MONTHLY"
                  ? "border-[var(--positive)] bg-[var(--positive-soft)] shadow-sm"
                  : "border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]"
              }`}
            >
              <div
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  fundingMode === "MONTHLY"
                    ? "bg-[var(--positive)] text-white"
                    : "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                }`}
              >
                <CalendarClock className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    {isSimple ? "Sumando plata todos los meses" : "Aporte mensual (DCA)"}
                  </span>
                  <span className="rounded-full bg-[var(--positive-soft)] px-2 py-0.5 text-[9.5px] font-semibold text-[var(--positive)]">
                    Recomendado
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  {isSimple
                    ? `Agregando US$ ${monthlyUsd}/mes de forma automática`
                    : `Sumá liquidez cada mes (ej. US$ ${monthlyUsd}/mes) y seguí las compras automáticas de la app.`}
                </div>
              </div>
            </button>
          </div>

          {fundingMode === "MONTHLY" && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-[var(--text-primary)]">
                  {isSimple ? "¿Cuánto ponés por mes? (USD)" : "Aporte mensual (USD):"}
                </span>
                {(isSimple ? [50, 100, 200, 500] : [50, 100, 200, 500, 1000]).map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setMonthlyUsd(amt)}
                    className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                      monthlyUsd === amt
                        ? "border-[var(--text-primary)] bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                        : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    ${amt}
                  </button>
                ))}
                <input
                  type="number"
                  min={20}
                  max={100000}
                  value={monthlyUsd}
                  onChange={(e) => setMonthlyUsd(Math.max(20, Number(e.target.value) || 0))}
                  className="h-7 w-20 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 font-mono text-[11px] text-[var(--text-primary)] outline-none"
                />
              </div>
              {isArs && ccl > 0 && (
                <span className="font-mono text-[11px] font-medium text-[var(--text-secondary)]">
                  ≈ {formatArs(monthlyUsd * ccl)}/mes al CCL
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Main 2-Column Workspace (Mockup C light / Mockup B carbon dark) */}
      {subTab === "PLAN" && (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left Column (8/12) */}
          <div className="flex flex-col gap-6 lg:col-span-8">
            {/* Hero Title + Growth Highlight (Simple) OR Live Balance + Liquidity Meter (Mod/Pro) */}
            {isSimple ? (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-[0_1px_2px_rgba(11,13,16,0.03)] sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                      {account.name}
                    </h1>
                    {account.description && (
                      <p className="mt-1 line-clamp-1 text-xs text-[var(--text-secondary)]">
                        {account.description}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
                    {([1, 2, 3] as const).map((y) => (
                      <button
                        key={y}
                        type="button"
                        disabled={studyLoading}
                        onClick={() => setSimYears(y)}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                          simYears === y
                            ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                            : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {y === 1 ? "1 año" : `${y} años`}
                      </button>
                    ))}
                  </div>
                </div>

                {simulation ? (() => {
                  const heroStartUsd =
                    fundingMode === "MONTHLY"
                      ? simulation.totalContributedUsd
                      : account.initialBalance;
                  const heroArs =
                    isArs && argMacro
                      ? computeSimulationArsSummary({
                          startUsd: heroStartUsd,
                          endUsd: simulation.strategy.finalEquity,
                          fromDate: simulation.fromDate,
                          toDate: simulation.toDate,
                          macro: argMacro,
                          monthlyDeposits:
                            fundingMode === "MONTHLY"
                              ? simulation.monthlyPlanHistory
                              : undefined,
                        })
                      : null;
                  const mainPct = heroArs
                    ? heroArs.arsReturnPct
                    : simulation.strategy.netReturnPct;
                  const mainPos = mainPct >= 0;
                  const usdPos = simulation.strategy.netReturnPct >= 0;

                  return (
                    <div
                      className={`mt-4 rounded-xl border p-4 sm:p-5 ${
                        mainPos
                          ? "border-emerald-500/25 bg-emerald-500/[0.06]"
                          : "border-red-500/25 bg-red-500/[0.06]"
                      }`}
                    >
                      {fundingMode === "LUMP_SUM" ? (
                        <div>
                          <div className="text-xs font-medium text-[var(--text-secondary)]">
                            {heroArs
                              ? `Si ponías ${formatArs(heroArs.startArs)} (${formatUsdExact(heroArs.startUsd, 0)}) hace ${simYears === 1 ? "1 año" : `${simYears} años`}, hoy tendrías`
                              : `Si ponías ${formatUsdExact(account.initialBalance, 0)} hace ${simYears === 1 ? "1 año" : `${simYears} años`}, hoy tendrías`}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-3">
                            <span className="font-mono text-3xl font-bold tracking-tight tabular-nums text-[var(--text-primary)] sm:text-4xl">
                              {heroArs
                                ? formatArs(heroArs.endArs)
                                : formatUsdExact(simulation.strategy.finalEquity)}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-full px-3 py-1 font-mono text-xs font-bold tabular-nums ${
                                mainPos
                                  ? "bg-emerald-500/15 text-[var(--positive)]"
                                  : "bg-red-500/15 text-[var(--negative)]"
                              }`}
                            >
                              {mainPos ? "+" : ""}
                              {mainPct.toFixed(1)}%{heroArs ? " en pesos" : ""}
                            </span>
                          </div>
                          {heroArs && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
                              <span className="font-medium text-[var(--text-secondary)]">
                                ({formatUsdExact(heroArs.endUsd)})
                              </span>
                              <span
                                className={`font-semibold ${
                                  usdPos ? "text-[var(--positive)]" : "text-[var(--negative)]"
                                }`}
                              >
                                {usdPos ? "+" : ""}
                                {heroArs.usdReturnPct.toFixed(1)}% en dólares
                              </span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <div className="text-xs font-medium text-[var(--text-secondary)]">
                              Pusiste en total ({simulation.monthlyPlanHistory.length} meses)
                            </div>
                            <div className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums text-[var(--text-primary)] sm:text-3xl">
                              {heroArs
                                ? formatArs(heroArs.startArs)
                                : formatUsdExact(simulation.totalContributedUsd, 0)}
                            </div>
                            {heroArs && (
                              <div className="mt-0.5 font-mono text-xs text-[var(--text-secondary)]">
                                ({formatUsdExact(heroArs.startUsd, 0)})
                              </div>
                            )}
                          </div>
                          <div>
                            <div className="text-xs font-medium text-[var(--text-secondary)]">
                              Hoy tendrías
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2.5">
                              <span className="font-mono text-2xl font-bold tracking-tight tabular-nums text-[var(--text-primary)] sm:text-3xl">
                                {heroArs
                                  ? formatArs(heroArs.endArs)
                                  : formatUsdExact(simulation.strategy.finalEquity)}
                              </span>
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums ${
                                  mainPos
                                    ? "bg-emerald-500/15 text-[var(--positive)]"
                                    : "bg-red-500/15 text-[var(--negative)]"
                                }`}
                              >
                                {mainPos ? "+" : ""}
                                {mainPct.toFixed(1)}%
                              </span>
                            </div>
                            {heroArs && (
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
                                <span className="text-[var(--text-secondary)]">
                                  ({formatUsdExact(heroArs.endUsd)})
                                </span>
                                <span
                                  className={`font-semibold ${
                                    usdPos ? "text-[var(--positive)]" : "text-[var(--negative)]"
                                  }`}
                                >
                                  {usdPos ? "+" : ""}
                                  {heroArs.usdReturnPct.toFixed(1)}% en dólares
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })() : (
                  <div className="mt-4 flex h-24 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs text-[var(--text-muted)]">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Calculando cuánto habría crecido tu plata…
                  </div>
                )}

                <div className="mt-3.5 flex flex-wrap items-center gap-2 text-[11px] font-medium text-[var(--text-secondary)]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--positive)]" />
                  <span>
                    Gestión automática · {investedPct.toFixed(0)}% invertido hoy ·{" "}
                    {cashPct.toFixed(0)}% guardado esperando buenos precios
                  </span>
                </div>
              </div>
            ) : (
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                {account.name}
              </h1>
              <p className="mt-1 text-xs font-medium text-[var(--text-muted)]">
                {isArs && argMacro
                  ? `Capital inicial: ${formatArs(
                      account.initialBalance *
                        (argMacro.annualMacro[account.cycleYear]?.cclStart ?? ccl),
                    )} (US$ ${account.initialBalance.toLocaleString("en-US")})`
                  : `Capital inicial: US$ ${account.initialBalance.toLocaleString("en-US")}`}
              </p>

              <div className="mt-2.5 flex flex-wrap items-baseline gap-3">
                <span className="font-mono text-4xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
                  {isArs ? formatArs(summary.equityUsd * ccl) : fmtUsd(summary.equityUsd)}
                </span>
                {isArs && (
                  <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                    ≈ {fmtUsd(summary.equityUsd)} USD
                  </span>
                )}
                <span
                  className={`font-mono text-sm font-medium tabular-nums ${
                    liveIsUp ? "text-[var(--positive)]" : "text-[var(--negative)]"
                  }`}
                >
                  {liveIsUp ? "↗ +" : "↘ "}
                  {summary.totalReturnPct.toFixed(2)}% USD en {account.cycleYear}
                  {account.cycleYear < 2027 ? " (desde 01/01)" : " (en vivo)"}
                </span>
                {simulation && (
                  <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                    · Sim. {simYears}A: {simulation.strategy.netReturnPct >= 0 ? "+" : ""}
                    {simulation.strategy.netReturnPct.toFixed(1)}%
                  </span>
                )}
              </div>

              {/* Clean Pill-Free Liquidity Meter */}
              <div className="mt-4">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className="h-full rounded-full bg-[var(--liquidity)] transition-all"
                    style={{ width: `${cashPct}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-[var(--text-secondary)]">
                  <strong className="font-mono font-medium text-[var(--text-primary)]">
                    {cashPct.toFixed(0)}% disponible (
                    {isArs ? formatArs(summary.cashUsd * ccl) : fmtUsd(summary.cashUsd)})
                  </strong>{" "}
                  esperando oportunidades · {investedPct.toFixed(0)}% invertido · Piso mínimo{" "}
                  {account.minCashReservePct}%
                </p>
              </div>
            </div>
            )}

            {/* Clean Comparison Chart Card */}
            <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    {fundingMode === "MONTHLY"
                      ? isSimple
                        ? `Aportando US$ ${monthlyUsd} por mes`
                        : `Aportando US$ ${monthlyUsd}/mes`
                      : isSimple
                        ? "Cómo habría crecido tu plata"
                        : "Rendimiento acumulado"}
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {isSimple
                      ? "Cada logo muestra cuándo la app compró o vendió una empresa."
                      : fundingMode === "MONTHLY"
                        ? `Qué habría pasado sumando US$ ${monthlyUsd} cada mes siguiendo las oportunidades de la app`
                        : `Siguiendo nuestras oportunidades vs invertir todo el día 1 (Buy & Hold)`}
                  </p>
                </div>

                {!account.isPreset && onEditPortfolio && (
            <button
              type="button"
              onClick={onEditPortfolio}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
            >
              <Pencil className="h-3.5 w-3.5" />
              Editar
            </button>
          )}

          {!account.isPreset && onDeletePortfolio && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`¿Eliminar la cartera "${account.name}"? Esta acción no se puede deshacer.`)) {
                  void onDeletePortfolio();
                }
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--negative)] transition hover:border-[var(--negative)]/40 hover:bg-[var(--negative-soft)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Eliminar
            </button>
          )}

          {!isSimple && (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
                    {([1, 2, 3] as const).map((y) => (
                      <button
                        key={y}
                        type="button"
                        disabled={studyLoading}
                        onClick={() => setSimYears(y)}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                          simYears === y
                            ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                            : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {y}A
                      </button>
                    ))}
                  </div>
                  </div>
                )}
              </div>

              <div className="mt-4 w-full">
                {studyLoading && !simulation ? (
                  <div className="flex h-[260px] items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Calculando curva histórica...
                  </div>
                ) : simulation && simulation.equityCurve.length > 0 ? (
                  <TradeAnnotatedEquityChart
                    equityCurve={simulation.equityCurve}
                    trades={simulation.trades}
                    chartEvents={simulation.chartEvents}
                    strategyLabel="Estrategia MiPortafolio"
                    height={270}
                    symbolFilter={simSymbolFilter}
                    selectedTradeKey={selectedSimTradeKey}
                    simpleMode={isSimple}
                    proMode={isPro}
                    currencyMode={currencyMode}
                    argMacro={argMacro}
                    onSelectTrade={(key) =>
                      setSelectedSimTradeKey((prev) => (prev === key ? null : key))
                    }
                  />
                ) : (
                  <div className="flex h-[230px] items-center justify-center text-xs text-[var(--text-muted)]">
                    Sin datos de simulación disponibles.
                  </div>
                )}
              </div>

              {!isSimple && simulation && (
                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-4">
                  {fundingMode === "MONTHLY" && (
                    <MiniMetric
                      label="Total aportado"
                      value={fmtUsd(simulation.totalContributedUsd)}
                      sub={`${simulation.monthlyPlanHistory.length} meses`}
                    />
                  )}
                  <MiniMetric
                    label={fundingMode === "MONTHLY" ? "Tendrías hoy" : "Estrategia"}
                    value={
                      fundingMode === "MONTHLY"
                        ? `${fmtUsd(simulation.strategy.finalEquity)} (${simulation.strategy.netReturnPct >= 0 ? "+" : ""}${simulation.strategy.netReturnPct.toFixed(1)}%)`
                        : `${simulation.strategy.netReturnPct >= 0 ? "+" : ""}${simulation.strategy.netReturnPct.toFixed(1)}%`
                    }
                    positive={simulation.strategy.netReturnPct >= 0}
                  />
                  <MiniMetric
                    label={fundingMode === "MONTHLY" ? "Si comprabas ciego" : "Buy & Hold"}
                    value={`${simulation.buyAndHold.netReturnPct >= 0 ? "+" : ""}${simulation.buyAndHold.netReturnPct.toFixed(1)}%`}
                  />
                  {fundingMode === "LUMP_SUM" && (
                    <>
                      <MiniMetric
                        label="Caída máxima"
                        value={`-${simulation.strategy.maxDrawdownPct.toFixed(1)}%`}
                        sub={`vs -${simulation.buyAndHold.maxDrawdownPct.toFixed(1)}%`}
                      />
                      <MiniMetric
                        label="Caja promedio"
                        value={`${simulation.strategy.avgCashPct.toFixed(0)}% USD`}
                        sub={`${simulation.strategy.totalTrades} trades`}
                      />
                    </>
                  )}
                  {fundingMode === "MONTHLY" && (
                    <MiniMetric
                      label="Caja promedio"
                      value={`${simulation.strategy.avgCashPct.toFixed(0)}% USD`}
                      sub={`${simulation.strategy.totalTrades} compras/ventas`}
                    />
                  )}
                </div>
              )}

              {fundingMode === "MONTHLY" && (
                <MonthlyPlanAdvisorCard
                  monthlyUsd={Math.max(20, monthlyUsd || 100)}
                  opportunities={opportunities}
                  simulation={simulation}
                  currencyMode={currencyMode}
                  argMacro={argMacro}
                  experienceLevel={experienceLevel}
                />
              )}

              {!isSimple && simulation && simulation.trades.length > 0 && (
                <PortfolioOperationsList
                  trades={simulation.trades}
                  symbolFilter={simSymbolFilter}
                  selectedTradeKey={selectedSimTradeKey}
                  proMode={isPro}
                  onChangeSymbolFilter={(sym) => {
                    setSimSymbolFilter(sym);
                    setSelectedSimTradeKey(null);
                  }}
                  onSelectTrade={(key) =>
                    setSelectedSimTradeKey((prev) => (prev === key ? null : key))
                  }
                />
              )}
            </section>

            {/* Warnings or Error */}
            {annualReports.length > 0 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {annualReports.slice(0, 3).map((rep) => {
                  const s = rep.simulation.strategy;
                  const repStartUsd =
                    rep.simulation.monthlyContributionUsd > 0
                      ? rep.simulation.totalContributedUsd
                      : rep.initialCapital;
                  const yrArs = isArs && argMacro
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
                  const dispPct = yrArs ? yrArs.arsReturnPct : s.netReturnPct;
                  const dispPos = dispPct >= 0;

                  if (isSimple) {
                    return (
                      <button
                        key={rep.year}
                        type="button"
                        onClick={() => {
                          setSelectedReplayYear(rep.year);
                          setSubTab("ANNUAL");
                        }}
                        className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3.5 text-left transition hover:border-[var(--border-strong)]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--text-primary)]">
                            {rep.year}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 font-mono text-[10.5px] font-bold tabular-nums ${
                              dispPos
                                ? "bg-emerald-500/15 text-[var(--positive)]"
                                : "bg-red-500/15 text-[var(--negative)]"
                            }`}
                          >
                            {dispPos ? "+" : ""}
                            {dispPct.toFixed(1)}%
                          </span>
                        </div>
                        <div>
                          <div className="font-mono text-lg font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
                            {yrArs ? formatArs(yrArs.endArs) : formatUsdExact(s.finalEquity)}
                          </div>
                          {yrArs && (
                            <div className="font-mono text-[10.5px] text-[var(--text-secondary)]">
                              ({formatUsdExact(yrArs.endUsd)})
                            </div>
                          )}
                        </div>
                        <span className="text-[11px] font-medium text-[var(--text-muted)]">
                          Ver año →
                        </span>
                      </button>
                    );
                  }

                  return (
                    <button
                      key={rep.year}
                      type="button"
                      onClick={() => {
                        setSelectedReplayYear(rep.year);
                        setSubTab("ANNUAL");
                      }}
                      className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3.5 text-left transition hover:border-[var(--border-strong)]"
                    >
                      <div className="flex items-center justify-between text-[10.5px] font-medium text-[var(--text-muted)]">
                        <span>{rep.isYearToDate ? `${rep.year} (En curso)` : rep.year}</span>
                        <span>{s.totalTrades} op. →</span>
                      </div>
                      <div>
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {yrArs
                            ? `Arrancó: ${formatArs(yrArs.startArs)} (${formatUsdExact(yrArs.startUsd, 0)})`
                            : `Arrancó: ${formatUsdExact(repStartUsd, 0)}`}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-baseline gap-2 font-mono tabular-nums">
                          <span className="text-[15px] font-semibold text-[var(--text-primary)]">
                            {yrArs ? formatArs(yrArs.endArs) : formatUsdExact(s.finalEquity)}
                          </span>
                          <span
                            className={`text-[11px] font-semibold ${
                              dispPos ? "text-[var(--positive)]" : "text-[var(--negative)]"
                            }`}
                          >
                            {dispPos ? "+" : ""}
                            {dispPct.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {studyError && (
              <div className="rounded-lg border border-[var(--negative)]/25 bg-[var(--negative-soft)] px-4 py-2.5 text-xs text-[var(--negative)]">
                {studyError}
              </div>
            )}
            {studyWarnings.length > 0 && (
              <div className="rounded-lg border border-[var(--warning)]/25 bg-[var(--warning-soft)] px-4 py-2 text-[11px] text-[var(--warning)]">
                Algunos tickers no devolvieron historial completo: {studyWarnings.join(" · ")}
              </div>
            )}

            {/* Clean Scannable Table */}
            <OpportunityTable
              portfolio={portfolio}
              opportunities={opportunities}
              selectedSymbol={activeOpp?.symbol ?? null}
              loading={studyLoading}
              experienceLevel={experienceLevel}
              currencyMode={currencyMode}
              argMacro={argMacro}
              onSelectSymbol={setSelectedSymbol}
              onUpdateSymbols={async (nextSymbols) => {
                await onUpdateSettings({ symbols: nextSymbols });
              }}
              onBuyAsset={onBuyOpportunity}
            />
          </div>

          {/* Right Column Sticky Inspector (4/12) */}
          <div className="lg:col-span-4">
            <OpportunityInspectorCard
              opportunity={activeOpp}
              portfolio={portfolio}
              loading={studyLoading}
              experienceLevel={experienceLevel}
              currencyMode={currencyMode}
              argMacro={argMacro}
              onBuyAsset={onBuyOpportunity}
              onSellPosition={handleClose}
              onViewChart={onViewChart}
            />
          </div>
        </div>
      )}

      {/* Genuine Year-by-Year Replay (2026 YTD, 2025 & 2024) */}
      {subTab === "ANNUAL" && (
        <PortfolioYearlyReplayView
          reports={annualReports}
          selectedYear={selectedReplayYear}
          loading={studyLoading}
          experienceLevel={experienceLevel}
          currencyMode={currencyMode}
          argMacro={argMacro}
          onSelectYear={setSelectedReplayYear}
        />
      )}

      {/* Detailed Simulation View */}
      {subTab === "SIMULATION" && (
        <PortfolioSimulationView
          simulation={simulation}
          years={simYears}
          loading={studyLoading}
          experienceLevel={experienceLevel}
          currencyMode={currencyMode}
          argMacro={argMacro}
          onChangeYears={(y) => setSimYears(y)}
          onRefresh={() => fetchStudy(account.id, simYears)}
        />
      )}

      {/* Per-portfolio live notifications tab */}
      {subTab === "NOTIFICATIONS" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-5 py-4">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Notificaciones en vivo · {account.name}
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Cada compra, venta o rotación automática ejecutada en esta cartera con fecha, cantidad y monto exacto.
              </p>
              <p className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--positive)]" />
                Solo horario regular (09:30–16:00 ET) · Precios reales de mercado (sin pre-market ni after-hours)
              </p>
            </div>
            <button
              type="button"
              onClick={() => void onSyncNow()}
              disabled={syncing}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)] disabled:opacity-50"
            >
              {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Actualizar
            </button>
          </div>
          <PortfolioNotificationsList
            notifications={portfolioNotifications}
            currencyMode={currencyMode}
            argMacro={argMacro}
            experienceLevel={experienceLevel}
          />
        </div>
      )}

      {/* Live Positions, Decision Log & Closed Trades */}
      {subTab === "LIVE" && (
        <div className="flex flex-col gap-5">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                {isSimple
                  ? "Evolución de tu cartera en vivo"
                  : "Evolución del Seguimiento en Vivo"}
              </h3>
              {!account.isPreset && onEditPortfolio && (
            <button
              type="button"
              onClick={onEditPortfolio}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
            >
              <Pencil className="h-3.5 w-3.5" />
              Editar
            </button>
          )}

          {!account.isPreset && onDeletePortfolio && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`¿Eliminar la cartera "${account.name}"? Esta acción no se puede deshacer.`)) {
                  void onDeletePortfolio();
                }
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--negative)] transition hover:border-[var(--negative)]/40 hover:bg-[var(--negative-soft)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Eliminar
            </button>
          )}

          {!isSimple && (
                <span className="font-mono text-xs text-[var(--text-muted)]">
                  Base: {fmtUsd(account.initialBalance)}
                </span>
              )}
            </div>

            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={liveChartData}>
                  <defs>
                    <linearGradient id="liveEqGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="5%"
                        stopColor={liveIsUp ? "var(--positive)" : "var(--negative)"}
                        stopOpacity={0.18}
                      />
                      <stop
                        offset="95%"
                        stopColor={liveIsUp ? "var(--positive)" : "var(--negative)"}
                        stopOpacity={0.01}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis
                    dataKey="time"
                    tickFormatter={fmtShortDate}
                    stroke="var(--text-muted)"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={52}
                  />
                  <YAxis
                    stroke="var(--text-muted)"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                    domain={["auto", "auto"]}
                    tickFormatter={(v: number) => `$${v.toLocaleString("en-US")}`}
                    width={62}
                  />
                  <ReferenceLine
                    y={account.initialBalance}
                    stroke="var(--border-strong)"
                    strokeDasharray="4 4"
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as { time: number; equity: number };
                      return (
                        <div className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 py-2 font-mono text-[11px] shadow-md">
                          <div className="text-[10px] text-[var(--text-muted)]">
                            {fmtShortDate(pt.time)}
                          </div>
                          <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                            {fmtUsd(pt.equity)} ({fmtSignedUsd(pt.equity - account.initialBalance)})
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="equity"
                    stroke={liveIsUp ? "var(--positive)" : "var(--negative)"}
                    strokeWidth={2}
                    fill="url(#liveEqGrad)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Open Positions */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
            <h3 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
              Posiciones Abiertas ({openPositions.length})
            </h3>
            {openPositions.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--border-subtle)] py-10 text-center text-xs text-[var(--text-muted)]">
                Sin posiciones abiertas — conservás 100% en liquidez esperando una oportunidad.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {openPositions.map((p) => {
                  const pnlPos = p.unrealizedPnlUsd >= 0;
                  if (isSimple) {
                    const companyName = getAssetProfile(p.symbol).companyName;
                    return (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-4 py-4"
                      >
                        <div className="flex items-center gap-3">
                          <AssetLogo symbol={p.symbol} size="md" />
                          <div>
                            <div className="text-sm font-bold text-[var(--text-primary)]">
                              {companyName}
                            </div>
                            <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
                              Invertido:{" "}
                              <span className="font-mono font-medium text-[var(--text-primary)]">
                                {isArs && ccl > 0
                                  ? `${formatArs(p.allocatedUsd * ccl)} (${formatUsdExact(p.allocatedUsd, 0)})`
                                  : formatUsdExact(p.allocatedUsd)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="text-right font-mono tabular-nums">
                            <div
                              className={`text-sm font-bold ${
                                pnlPos ? "text-[var(--positive)]" : "text-[var(--negative)]"
                              }`}
                            >
                              {pnlPos ? "+" : ""}
                              {p.unrealizedPnlPct.toFixed(1)}%
                            </div>
                            <div
                              className={`text-[11px] font-medium ${
                                pnlPos ? "text-[var(--positive)]" : "text-[var(--negative)]"
                              }`}
                            >
                              {isArs && ccl > 0
                                ? `${pnlPos ? "+" : "-"}${formatArs(Math.abs(p.unrealizedPnlUsd) * ccl)} (${pnlPos ? "+" : "-"}${formatUsdExact(p.unrealizedPnlUsd)})`
                                : fmtSignedUsd(p.unrealizedPnlUsd)}
                            </div>
                          </div>

                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[10.5px] font-medium text-[var(--text-secondary)]">
                            <ShieldCheck className="h-3 w-3 text-[var(--positive)]" />
                            Gestionada por la app
                          </span>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-4 py-4"
                    >
                      <div className="flex items-center gap-3">
                        <AssetLogo symbol={p.symbol} size="md" />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-semibold text-[var(--text-primary)]">
                              {p.symbol}
                            </span>
                            <span className="text-xs text-[var(--text-muted)]">
                              {p.patternName}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap gap-x-4 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                            <span>Prom. compra ${fmtPrice(p.entryPrice)}</span>
                            <span>Actual ${fmtPrice(p.currentPrice)}</span>
                            <span>Invertido {fmtUsd(p.allocatedUsd)}</span>
                            <span className="font-sans text-[var(--text-muted)]">
                              Buy &amp; Hold
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="text-right font-mono tabular-nums">
                          <div
                            className={`text-sm font-semibold ${
                              pnlPos ? "text-[var(--positive)]" : "text-[var(--negative)]"
                            }`}
                          >
                            {fmtSignedUsd(p.unrealizedPnlUsd)}
                          </div>
                          <div
                            className={`text-[11px] ${
                              pnlPos ? "text-[var(--positive)]" : "text-[var(--negative)]"
                            }`}
                          >
                            {pnlPos ? "+" : ""}
                            {p.unrealizedPnlPct.toFixed(2)}%
                          </div>
                        </div>

                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[10.5px] font-medium text-[var(--text-secondary)]">
                          <ShieldCheck className="h-3 w-3 text-[var(--positive)]" />
                          Gestionada por la app
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Decision Log — Intermedio & Pro */}
          {!account.isPreset && onEditPortfolio && (
            <button
              type="button"
              onClick={onEditPortfolio}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
            >
              <Pencil className="h-3.5 w-3.5" />
              Editar
            </button>
          )}

          {!account.isPreset && onDeletePortfolio && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`¿Eliminar la cartera "${account.name}"? Esta acción no se puede deshacer.`)) {
                  void onDeletePortfolio();
                }
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--negative)] transition hover:border-[var(--negative)]/40 hover:bg-[var(--negative-soft)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Eliminar
            </button>
          )}

          {!isSimple && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
              <h3 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
                Bitácora de Decisiones ({decisions.length})
              </h3>
              {decisions.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                  Sin decisiones registradas todavía.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)] text-xs">
                  {decisions.slice(0, 12).map((d) => (
                    <div
                      key={d.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <span className="shrink-0 rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--text-secondary)]">
                          {d.action}
                        </span>
                        {d.symbol && (
                          <span className="inline-flex shrink-0 items-center gap-1.5 font-mono font-semibold text-[var(--text-primary)]">
                            <AssetLogo symbol={d.symbol} size="xs" />
                            {d.symbol}
                          </span>
                        )}
                        <span className="truncate text-[var(--text-secondary)]">{d.reason}</span>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                        {fmtUsd(d.equityUsd)} · {fmtIsoDate(d.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Closed Trades */}
          {closedPositions.length > 0 && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Operaciones Cerradas ({closedPositions.length})
                </h3>
                {!account.isPreset && onEditPortfolio && (
            <button
              type="button"
              onClick={onEditPortfolio}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
            >
              <Pencil className="h-3.5 w-3.5" />
              Editar
            </button>
          )}

          {!account.isPreset && onDeletePortfolio && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`¿Eliminar la cartera "${account.name}"? Esta acción no se puede deshacer.`)) {
                  void onDeletePortfolio();
                }
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--negative)] transition hover:border-[var(--negative)]/40 hover:bg-[var(--negative-soft)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Eliminar
            </button>
          )}

          {!isSimple && (
                  <button
                    type="button"
                    onClick={handleExportClosedCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)]"
                  >
                    <Download className="h-3 w-3" />
                    Exportar CSV
                  </button>
                )}
              </div>
              {isSimple ? (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {closedPositions.map((c) => {
                    const win = c.realizedPnlUsd >= 0;
                    const companyName = getAssetProfile(c.symbol).companyName;
                    return (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-3 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <AssetLogo symbol={c.symbol} size="sm" />
                          <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                            {companyName}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2.5 font-mono tabular-nums">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                              win
                                ? "bg-emerald-500/15 text-[var(--positive)]"
                                : "bg-red-500/15 text-[var(--negative)]"
                            }`}
                          >
                            {win ? "+" : ""}
                            {c.realizedPnlPct.toFixed(1)}%
                          </span>
                          <span
                            className={`text-xs font-semibold ${
                              win ? "text-[var(--positive)]" : "text-[var(--negative)]"
                            }`}
                          >
                            {isArs && ccl > 0
                              ? `${win ? "+" : "-"}${formatArs(Math.abs(c.realizedPnlUsd) * ccl)}`
                              : fmtSignedUsd(c.realizedPnlUsd)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-left text-xs tabular-nums">
                  <thead className="border-b border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-muted)]">
                    <tr>
                      <th className="pb-2">Activo</th>
                      <th className="pb-2">Detalle</th>
                      <th className="pb-2">Compra → Venta</th>
                      <th className="pb-2 text-right">Resultado</th>
                      <th className="pb-2 text-right">Cierre</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] font-mono text-[11px]">
                    {closedPositions.map((c) => {
                      const win = c.realizedPnlUsd >= 0;
                      return (
                        <tr key={c.id}>
                          <td className="py-2.5 font-semibold text-[var(--text-primary)]">
                            {c.symbol}
                          </td>
                          <td className="py-2.5 font-sans text-[var(--text-secondary)]">
                            {c.patternName}
                          </td>
                          <td className="py-2.5 text-[var(--text-secondary)]">
                            ${fmtPrice(c.entryPrice)} → ${fmtPrice(c.exitPrice)}
                          </td>
                          <td
                            className={`py-2.5 text-right font-medium ${
                              win ? "text-[var(--positive)]" : "text-[var(--negative)]"
                            }`}
                          >
                            {fmtSignedUsd(c.realizedPnlUsd)} ({win ? "+" : ""}
                            {c.realizedPnlPct.toFixed(1)}%)
                          </td>
                          <td className="py-2.5 text-right text-[var(--text-muted)]">
                            {fmtIsoDate(c.closedAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SubTab({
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

function MiniMetric({
  label,
  value,
  sub,
  positive,
}: {
  label: string;
  value: string;
  sub?: string;
  positive?: boolean;
}) {
  return (
    <div>
      <div className="text-[11px] text-[var(--text-muted)]">{label}</div>
      <div
        className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
          positive === true
            ? "text-[var(--positive)]"
            : positive === false
              ? "text-[var(--negative)]"
              : "text-[var(--text-primary)]"
        }`}
      >
        {value}
      </div>
      {sub && <div className="text-[10px] text-[var(--text-muted)]">{sub}</div>}
    </div>
  );
}
