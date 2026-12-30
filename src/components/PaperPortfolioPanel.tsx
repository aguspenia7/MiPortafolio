"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldCheck,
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
  PortfolioCategory,
  RISK_PROFILE_DEFAULTS,
  RiskProfile,
} from "@/lib/paper/presets";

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
  }) => Promise<void>;
  onClosePosition: (id: string) => Promise<void>;
  onResetAccount: () => Promise<void>;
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

function fmtIsoDate(iso: string): string {
  return new Date(iso).toLocaleString("es-AR", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function venueBadgeLabel(venue: string): string {
  if (venue === "HYPERLIQUID_24_7") return "Perp 24/7";
  if (venue === "BINANCE_24_7") return "Binance 24/7";
  return "Yahoo";
}

export function PaperPortfolioPanel({
  portfolio,
  allPortfolios = [],
  syncing,
  onSyncNow,
  onSelectPortfolio,
  onBackToHub,
  onUpdateSettings,
  onClosePosition,
  onResetAccount,
}: PaperPortfolioPanelProps) {
  const [showConfig, setShowConfig] = useState(false);
  const [closingId, setClosingId] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  if (!portfolio) {
    return (
      <div className="mx-auto flex max-w-6xl items-center justify-center py-24 text-xs text-[#93a4bd]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-emerald-400" />
        Cargando Cartera Demo 24/7...
      </div>
    );
  }

  const { account, summary, openPositions, closedPositions, snapshots, decisions = [] } =
    portfolio;
  const isUp = summary.totalReturnUsd >= 0;
  const catMeta =
    CATEGORY_META[account.category as PortfolioCategory] ?? CATEGORY_META.CUSTOM;
  const riskMeta =
    RISK_PROFILE_DEFAULTS[account.riskProfile as RiskProfile] ??
    RISK_PROFILE_DEFAULTS.MODERADO;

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

  const handleClose = async (id: string) => {
    setClosingId(id);
    try {
      await onClosePosition(id);
    } finally {
      setClosingId(null);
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
      "Timeframe",
      "Side",
      "Leverage",
      "Pattern",
      "EntryPrice",
      "ExitPrice",
      "MarginUSD",
      "NotionalUSD",
      "RealizedPnL_USD",
      "ROE_Pct",
      "CloseReason",
      "OpenedAt",
      "ClosedAt",
    ].join(",");
    const rows = closedPositions.map((c) =>
      [
        c.symbol,
        c.market,
        c.timeframe,
        c.side,
        `x${c.leverage}`,
        `"${c.patternName.replace(/"/g, '""')}"`,
        c.entryPrice,
        c.exitPrice,
        c.allocatedUsd.toFixed(2),
        c.notionalUsd.toFixed(2),
        c.realizedPnlUsd.toFixed(2),
        c.realizedPnlPct.toFixed(2),
        c.closeReason,
        c.openedAt,
        c.closedAt,
      ].join(","),
    );
    const blob = new Blob([`${header}\n${rows.join("\n")}`], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "quantradar-demo-trades.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-4 lg:p-6">
      {/* Switcher Bar */}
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

      {/* Hero Balance Card */}
      <div className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5 lg:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#93a4bd]">
              <Wallet className="h-4 w-4 text-emerald-400" />
              <span className="font-semibold text-[#e6edf7]">{account.name}</span>
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${catMeta.badgeClass}`}>
                {catMeta.label}
              </span>
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${riskMeta.badgeClass}`}>
                {riskMeta.label}
              </span>
              <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-amber-200">
                Ciclo {account.cycleYear}
              </span>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                24/7 Live · Sync 30s
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-3">
              <span className="font-mono text-3xl font-bold tracking-tight tabular-nums text-[#e6edf7] lg:text-4xl">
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

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                void onUpdateSettings({ autoFollowEnabled: !account.autoFollowEnabled })
              }
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                account.autoFollowEnabled
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                  : "border-[#1a2436] bg-[#0d1320] text-[#93a4bd] hover:text-[#e6edf7]"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  account.autoFollowEnabled ? "bg-emerald-400" : "bg-[#475569]"
                }`}
              />
              Auto-seguir: {account.autoFollowEnabled ? "ON" : "OFF"}
            </button>

            <button
              type="button"
              onClick={() => setShowConfig((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1a2436] bg-[#0d1320] px-3 py-2 text-xs font-medium text-[#cbd5e1] transition hover:border-[#26334a]"
            >
              <Settings2 className="h-3.5 w-3.5" />
              Ajustes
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
              Actualizar
            </button>
          </div>
        </div>

        {/* Sub-metrics */}
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[#1a2436] pt-4 sm:grid-cols-3 lg:grid-cols-6">
          <StatItem label="Margen disponible" value={fmtUsd(summary.cashUsd)} />
          <StatItem
            label="Margen usado"
            value={`${fmtUsd(summary.investedUsd)} (${summary.openCount}/${account.maxOpenPositions})`}
          />
          <StatItem label="Exposición notional" value={fmtUsd(summary.totalNotionalUsd)} />
          <StatItem
            label="PnL abierto en vivo"
            value={fmtSignedUsd(summary.unrealizedPnlUsd)}
            cls={
              summary.unrealizedPnlUsd > 0
                ? "text-emerald-400"
                : summary.unrealizedPnlUsd < 0
                  ? "text-rose-400"
                  : undefined
            }
          />
          <StatItem
            label="Win Rate / PF"
            value={
              summary.closedCount > 0
                ? `${summary.winRatePct.toFixed(1)}% · PF ${summary.profitFactor >= 999 ? "∞" : summary.profitFactor.toFixed(2)}`
                : "Sin cerradas"
            }
          />
          <StatItem
            label="Max Drawdown"
            value={`-${summary.maxDrawdownPct.toFixed(2)}%`}
            cls={summary.maxDrawdownPct > 0 ? "text-rose-400" : undefined}
          />
        </div>

        {/* Collapsible settings */}
        {showConfig && (
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4 rounded-xl border border-[#1a2436] bg-[#080d17] p-4">
            <div className="flex flex-wrap gap-3 text-xs">
              <label className="block">
                <span className="mb-1 block text-[10px] text-[#617189]">
                  % margen por trade
                </span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  defaultValue={account.allocationPct}
                  onBlur={(e) => {
                    const val = Math.min(100, Math.max(1, Number(e.target.value) || 10));
                    void onUpdateSettings({ allocationPct: val });
                  }}
                  className="w-24 rounded-lg border border-[#1a2436] bg-[#0d1320] px-2.5 py-1.5 font-mono text-xs text-[#e6edf7] outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[10px] text-[#617189]">
                  Palanca máx.
                </span>
                <select
                  value={account.maxLeverage}
                  onChange={(e) =>
                    void onUpdateSettings({ maxLeverage: Number(e.target.value) })
                  }
                  className="rounded-lg border border-[#1a2436] bg-[#0d1320] px-2.5 py-1.5 font-mono text-xs text-amber-300 outline-none"
                >
                  <option value={1}>x1 (Spot)</option>
                  <option value={2}>x2</option>
                  <option value={3}>x3</option>
                  <option value={5}>x5</option>
                  <option value={10}>x10</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-[10px] text-[#617189]">
                  Operar Shorts
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void onUpdateSettings({ allowShorts: !account.allowShorts })
                  }
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    account.allowShorts
                      ? "border-cyan-500/40 bg-cyan-500/15 text-cyan-200"
                      : "border-[#1a2436] bg-[#0d1320] text-[#93a4bd]"
                  }`}
                >
                  {account.allowShorts ? "Long + Short" : "Solo Long"}
                </button>
              </label>

              <label className="block">
                <span className="mb-1 block text-[10px] text-[#617189]">
                  Palanca auto
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void onUpdateSettings({ autoLeverage: !account.autoLeverage })
                  }
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    account.autoLeverage
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                      : "border-[#1a2436] bg-[#0d1320] text-[#93a4bd]"
                  }`}
                >
                  {account.autoLeverage ? "Por calidad (x2-x10)" : `Fija x${account.maxLeverage}`}
                </button>
              </label>

              <label className="block">
                <span className="mb-1 block text-[10px] text-[#617189]">
                  Máx. abiertas
                </span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  defaultValue={account.maxOpenPositions}
                  onBlur={(e) => {
                    const val = Math.min(20, Math.max(1, Math.round(Number(e.target.value) || 5)));
                    void onUpdateSettings({ maxOpenPositions: val });
                  }}
                  className="w-20 rounded-lg border border-[#1a2436] bg-[#0d1320] px-2.5 py-1.5 font-mono text-xs text-[#e6edf7] outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[10px] text-[#617189]">
                  Comisión (%)
                </span>
                <input
                  type="number"
                  min={0}
                  max={5}
                  step={0.01}
                  defaultValue={account.feePct}
                  onBlur={(e) => {
                    const val = Math.min(5, Math.max(0, Number(e.target.value) || 0.1));
                    void onUpdateSettings({ feePct: val });
                  }}
                  className="w-20 rounded-lg border border-[#1a2436] bg-[#0d1320] px-2.5 py-1.5 font-mono text-xs text-[#e6edf7] outline-none"
                />
              </label>
            </div>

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
                <span className="text-[11px] text-rose-300">¿Borrar historial demo?</span>
                <button
                  type="button"
                  onClick={() => void handleReset()}
                  disabled={resetting}
                  className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-400"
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
        )}
      </div>

      {/* Equity Curve */}
      <div className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[#e6edf7]">
            Evolución del Saldo Demo (USD)
          </h3>
          <span className="font-mono text-[10px] text-[#617189]">
            Base inicial: {fmtUsd(account.initialBalance)}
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

      {/* Open Leveraged Positions */}
      <div className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[#e6edf7]">
            Posiciones Abiertas en Futuros 24/7 ({openPositions.length})
          </h3>
          <span className="text-[11px] text-[#617189]">
            Margen aislado · Cierre automático por SL / TP / Liquidación
          </span>
        </div>

        {openPositions.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#26334a] py-8 text-center text-xs text-[#617189]">
            Sin posiciones abiertas. Hacé clic en &ldquo;Seguir xN&rdquo; en cualquier señal del
            Radar o dejá activo Auto-seguir.
          </p>
        ) : (
          <div className="space-y-2.5">
            {openPositions.map((p) => {
              const isLong = p.side === "LONG";
              const pnlPos = p.unrealizedPnlUsd >= 0;
              const span = isLong ? p.takeProfit - p.stopLoss : p.stopLoss - p.takeProfit;
              const rawProg = isLong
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
                          isLong
                            ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                            : "border-rose-500/35 bg-rose-500/15 text-rose-300"
                        }`}
                      >
                        {p.side}
                      </span>
                      <span className="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                        x{p.leverage}
                      </span>
                      <span className="font-mono text-sm font-bold text-[#e6edf7]">
                        {p.symbol}
                      </span>
                      <span className="rounded bg-[#121a2b] px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                        {p.timeframe}
                      </span>
                      <span className="rounded bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[9px] text-cyan-300">
                        {venueBadgeLabel(p.priceVenue)}
                      </span>
                      <span className="truncate text-[11px] text-[#93a4bd]">
                        {p.patternName}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-[#93a4bd] tabular-nums">
                      <span>In: ${fmtPrice(p.entryPrice)}</span>
                      <span className="text-[#e6edf7]">
                        Actual: ${fmtPrice(p.currentPrice)}
                      </span>
                      <span>Margen: {fmtUsd(p.allocatedUsd)}</span>
                      <span className="text-cyan-300">
                        Notional: {fmtUsd(p.notionalUsd)}
                      </span>
                      {p.liquidationPrice && (
                        <span className="text-rose-300/80">
                          Liq: ${fmtPrice(p.liquidationPrice)}
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 max-w-md">
                      <div className="mb-1 flex justify-between font-mono text-[10px]">
                        <span className="text-rose-400">SL ${fmtPrice(p.stopLoss)}</span>
                        <span className="text-emerald-400">TP ${fmtPrice(p.takeProfit)}</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1a2436]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-400 transition-all"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 md:flex-col md:items-end md:gap-2">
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
                        ROE {pnlPos ? "+" : ""}
                        {p.unrealizedPnlPct.toFixed(2)}%
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={closingId === p.id}
                      onClick={() => void handleClose(p.id)}
                      className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-[11px] font-medium text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
                    >
                      {closingId === p.id ? "Cerrando..." : "Cerrar"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Autonomous 24/7 Decision Log */}
      <div className="rounded-2xl border border-[#1a2436] bg-[#0b111d] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="inline-flex items-center gap-2 text-xs font-semibold text-[#e6edf7]">
            <Bot className="h-4 w-4 text-emerald-400" />
            Bitácora de Decisiones 24/7 ({decisions.length})
          </h3>
          <span className="text-[11px] text-[#617189]">
            Compras, ventas, rotaciones y cierres anuales automáticos
          </span>
        </div>

        {decisions.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#26334a] py-6 text-center text-xs text-[#617189]">
            Esperando la próxima evaluación autónoma 24/7 para registrar decisiones.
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
                      : d.action === "YEAR_ROLLOVER"
                        ? "border-cyan-500/35 bg-cyan-500/15 text-cyan-200"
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
                Expectancy {fmtSignedUsd(summary.expectancyUsd)}/trade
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
            <table className="w-full min-w-[720px] border-collapse text-left text-xs tabular-nums">
              <thead className="border-b border-[#1a2436] text-[10px] uppercase tracking-wider text-[#617189]">
                <tr>
                  <th className="pb-2">Activo</th>
                  <th className="pb-2">Lado / Lev</th>
                  <th className="pb-2">Patrón</th>
                  <th className="pb-2">In → Out</th>
                  <th className="pb-2 text-right">PnL / ROE</th>
                  <th className="pb-2 text-center">Motivo</th>
                  <th className="pb-2 text-right">Cierre</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a2436]/60 font-mono text-[11px]">
                {closedPositions.map((c) => {
                  const win = c.realizedPnlUsd >= 0;
                  return (
                    <tr key={c.id}>
                      <td className="py-2.5 font-semibold text-[#e6edf7]">
                        {c.symbol}{" "}
                        <span className="text-[10px] font-normal text-cyan-300">
                          {c.timeframe}
                        </span>
                      </td>
                      <td className="py-2.5">
                        <span
                          className={
                            c.side === "LONG" ? "text-emerald-300" : "text-rose-300"
                          }
                        >
                          {c.side}
                        </span>{" "}
                        <span className="text-amber-300">x{c.leverage}</span>
                      </td>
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

      {/* Subtle Bybit Readiness Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[#26334a] bg-[#0a0f1a] px-4 py-3 text-[11px] text-[#93a4bd]">
        <span className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-cyan-400" />
          Precios perpetuos en vivo <strong>24/7</strong> (Hyperliquid{" "}
          <code className="font-mono text-cyan-300">xyz</code> + Binance) · Adaptador{" "}
          <code className="font-mono text-cyan-300">BybitBroker</code> V5 listo para Testnet/Live.
        </span>
      </div>
    </div>
  );
}

function StatItem({
  label,
  value,
  cls,
}: {
  label: string;
  value: string;
  cls?: string;
}) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-[#617189]">{label}</div>
      <div
        className={`mt-1 font-mono text-sm font-semibold tabular-nums text-[#e6edf7] ${
          cls ?? ""
        }`}
      >
        {value}
      </div>
    </div>
  );
}
