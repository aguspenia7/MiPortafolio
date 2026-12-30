"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Layers,
  Plus,
  Radar,
  Wallet,
  X,
} from "lucide-react";
import { ChartAuditModal } from "@/components/ChartAuditModal";
import { MethodologyModal } from "@/components/MethodologyModal";
import { PaperPortfolioPanel } from "@/components/PaperPortfolioPanel";
import { PortfolioBuilderModal } from "@/components/PortfolioBuilderModal";
import { PortfoliosHubPanel } from "@/components/PortfoliosHubPanel";
import { SignalRadarPanel } from "@/components/SignalRadarPanel";
import { BacktestRunResult } from "@/lib/backtest/types";
import type {
  PaperPortfolioState,
  PortfoliosLeaderboardResponse,
} from "@/lib/paper/portfolio";
import type { InvestorStrategyId } from "@/lib/paper/presets";
import type { AssetOpportunityAnalysis } from "@/lib/portfolio/opportunities";
import { RadarSignal } from "@/lib/radar/evaluator";
import { Candle, MarketType } from "@/lib/types";

type AppView = "PORTFOLIOS" | "PORTFOLIO" | "RADAR";

export function BacktestStudioClient() {
  const [view, setView] = useState<AppView>("PORTFOLIOS");
  const [selectedAccountId, setSelectedAccountId] = useState("preset-balanced-6040");
  const [portfolio, setPortfolio] = useState<PaperPortfolioState | null>(null);
  const [leaderboard, setLeaderboard] = useState<PortfoliosLeaderboardResponse | null>(null);
  const [activeSignals, setActiveSignals] = useState<RadarSignal[]>([]);
  const [rebalancingAll, setRebalancingAll] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [showBuilderModal, setShowBuilderModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showMethodology, setShowMethodology] = useState(false);

  const [auditModal, setAuditModal] = useState<{
    open: boolean;
    title: string;
    loading: boolean;
    error: string | null;
    payload: {
      result: BacktestRunResult;
      candles: Candle[];
      visibleFromTime: number;
      warmupCount: number;
    } | null;
  }>({
    open: false,
    title: "",
    loading: false,
    error: null,
    payload: null,
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 4200);
  }, []);

  const fetchLeaderboard = useCallback(async (syncPrices = false) => {
    try {
      const res = await fetch(`/api/portfolios?sync=${syncPrices ? "1" : "0"}`);
      if (res.ok) {
        const json = (await res.json()) as PortfoliosLeaderboardResponse;
        setLeaderboard(json);
      }
    } catch {
      // ignore transient network error
    }
  }, []);

  const syncPortfolio = useCallback(
    async (force = false, targetId?: string) => {
      const accId = targetId ?? selectedAccountId;
      setSyncing(true);
      try {
        const res = await fetch(
          `/api/paper?accountId=${encodeURIComponent(accId)}&sync=1${force ? "&force=1" : ""}`,
        );
        if (res.ok) {
          const json = (await res.json()) as PaperPortfolioState;
          setPortfolio(json);
        }
      } catch {
        // ignore transient network error during poll
      } finally {
        setSyncing(false);
      }
    },
    [selectedAccountId],
  );

  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      await fetchLeaderboard(false);
      if (!cancelled) await syncPortfolio(false, selectedAccountId);
    };
    void poll();
    const id = setInterval(() => {
      if (view === "PORTFOLIO") {
        void syncPortfolio(false, selectedAccountId);
      }
    }, 60_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [syncPortfolio, fetchLeaderboard, selectedAccountId, view]);

  const handleSelectPortfolio = useCallback(
    (accountId: string) => {
      setSelectedAccountId(accountId);
      setView("PORTFOLIO");
      void syncPortfolio(false, accountId);
    },
    [syncPortfolio],
  );

  const openSymbols = useMemo(() => {
    const s = new Set<string>();
    for (const p of portfolio?.openPositions ?? []) {
      s.add(p.symbol.toUpperCase());
    }
    return s;
  }, [portfolio]);

  const handleOpenInDemo = useCallback(
    async (sig: RadarSignal) => {
      setError(null);
      const res = await fetch("/api/paper/positions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: selectedAccountId,
          signalKey: sig.signalKey,
          symbol: sig.symbol,
          market: sig.market,
          timeframe: sig.timeframe,
          patternId: sig.patternId,
          patternName: sig.patternName,
          side: sig.side,
          entryPrice: sig.currentPrice,
          stopLoss: sig.stopLoss,
          takeProfit: sig.takeProfit,
          leverage: 1,
          signalScore: sig.signalScore,
          priceVenue: sig.liveVenue,
          sourceWinRatePct: sig.winRatePct,
          sourceWilsonPct: sig.wilsonWinRatePct,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo abrir la operación.");
        return;
      }
      setPortfolio(json.portfolio as PaperPortfolioState);
      void fetchLeaderboard(false);
      showToast(`Comprado en ${json.portfolio.account.name}: ${sig.symbol}.`);
    },
    [selectedAccountId, fetchLeaderboard, showToast],
  );

  const handleBuyOpportunity = useCallback(
    async (opp: AssetOpportunityAnalysis) => {
      setError(null);
      const res = await fetch("/api/paper/positions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: selectedAccountId,
          signalKey: `opp:${opp.symbol}:${Date.now()}`,
          symbol: opp.symbol,
          market: opp.market,
          timeframe: "1d",
          patternId: opp.activePattern?.patternId ?? "opportunity_target_entry",
          patternName:
            opp.activePattern?.patternName ?? `Entrada planificada (${opp.primaryStrategy})`,
          side: "LONG",
          entryPrice: opp.currentPrice,
          stopLoss: opp.stopLossPrice,
          takeProfit: opp.targetSellPrice,
          leverage: 1,
          signalScore: opp.opportunityScore,
          priceVenue: opp.liveVenue,
          sourceWinRatePct: opp.activePattern?.winRatePct ?? 60,
          sourceWilsonPct: opp.activePattern?.wilsonWinRatePct ?? 53,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo comprar el activo.");
        return;
      }
      setPortfolio(json.portfolio as PaperPortfolioState);
      void fetchLeaderboard(false);
      showToast(
        `Compra registrada en ${json.portfolio.account.name}: ${opp.symbol} a $${opp.currentPrice.toFixed(2)}.`,
      );
    },
    [selectedAccountId, fetchLeaderboard, showToast],
  );

  const handleUpdateSettings = useCallback(
    async (patch: {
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
    }) => {
      const res = await fetch("/api/paper", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...patch, accountId: selectedAccountId }),
      });
      const json = await res.json();
      if (res.ok) {
        setPortfolio(json as PaperPortfolioState);
        void fetchLeaderboard(false);
        showToast("Preferencias de cartera actualizadas. Recalculando estudio...");
      } else {
        setError(json.error || "No se pudieron actualizar las preferencias.");
      }
    },
    [selectedAccountId, fetchLeaderboard, showToast],
  );

  const handleClosePosition = useCallback(
    async (id: string, sellPct = 100) => {
      setError(null);
      const res = await fetch(`/api/paper/positions/${id}/close`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sellPct }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo ejecutar la venta.");
        return;
      }
      setPortfolio(json.portfolio as PaperPortfolioState);
      void fetchLeaderboard(false);
      showToast(
        sellPct < 100
          ? `Venta parcial (${sellPct}%) ejecutada. Efectivo sumado a tu liquidez.`
          : "Posición vendida. Efectivo acreditado a tu liquidez.",
      );
    },
    [fetchLeaderboard, showToast],
  );

  const handleResetAccount = useCallback(async () => {
    const res = await fetch("/api/paper/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accountId: selectedAccountId, initialBalance: 10000 }),
    });
    if (res.ok) {
      const json = (await res.json()) as PaperPortfolioState;
      setPortfolio(json);
      void fetchLeaderboard(false);
      showToast("Cartera reiniciada a $10,000 en efectivo.");
    }
  }, [selectedAccountId, fetchLeaderboard, showToast]);

  const handleRebalanceAll = useCallback(async () => {
    setRebalancingAll(true);
    setError(null);
    try {
      const res = await fetch("/api/portfolios/rebalance", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Error buscando oportunidades.");
        return;
      }
      setLeaderboard(json.leaderboard as PortfoliosLeaderboardResponse);
      void syncPortfolio(false, selectedAccountId);
      showToast(
        `Estudio listo (${(json.elapsedMs / 1000).toFixed(1)}s) · ${json.autoOpenedCount} nueva(s) compra(s) en oportunidad real.`,
      );
    } catch {
      setError("Error de red buscando oportunidades.");
    } finally {
      setRebalancingAll(false);
    }
  }, [selectedAccountId, syncPortfolio, showToast]);

  const handleDeleteCustom = useCallback(
    async (accountId: string) => {
      const res = await fetch(`/api/portfolios/${encodeURIComponent(accountId)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo eliminar la cartera.");
        return;
      }
      if (selectedAccountId === accountId) {
        setSelectedAccountId("preset-balanced-6040");
        void syncPortfolio(false, "preset-balanced-6040");
      }
      await fetchLeaderboard(false);
      showToast("Cartera eliminada.");
    },
    [selectedAccountId, syncPortfolio, fetchLeaderboard, showToast],
  );

  const handlePortfolioCreated = useCallback(
    async (meta: {
      id: string;
      name: string;
      openPositionsCount: number;
      lastDecisionSummary: string | null;
    }) => {
      setSelectedAccountId(meta.id);
      await syncPortfolio(false, meta.id);
      await fetchLeaderboard(false);
      setView("PORTFOLIO");
      showToast(
        meta.openPositionsCount > 0
          ? `Cartera "${meta.name}" creada (${meta.openPositionsCount} compra(s) en oportunidad real, liquidez protegida).`
          : `Cartera "${meta.name}" creada con 100% en liquidez esperando precios objetivo.`,
      );
    },
    [fetchLeaderboard, syncPortfolio, showToast],
  );

  const handleViewChart = useCallback(
    async (params: {
      symbol: string;
      market: MarketType;
      timeframe: "15m" | "1h" | "4h" | "1d";
      patternId: string;
      patternName: string;
    }) => {
      setAuditModal({
        open: true,
        title: `${params.symbol} (${params.timeframe}) · ${params.patternName}`,
        loading: true,
        error: null,
        payload: null,
      });

      try {
        const res = await fetch("/api/radar/audit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...params, lookbackDays: 730 }),
        });
        const json = await res.json();
        if (!res.ok) {
          setAuditModal((prev) => ({
            ...prev,
            loading: false,
            error: json.error || "No se pudo cargar el gráfico.",
          }));
          return;
        }
        setAuditModal((prev) => ({
          ...prev,
          loading: false,
          payload: json,
        }));
      } catch {
        setAuditModal((prev) => ({
          ...prev,
          loading: false,
          error: "Error de red cargando el gráfico.",
        }));
      }
    },
    [],
  );

  const handleScanCompleted = useCallback(
    (meta: { autoOpenedCount: number; autoOpenedSymbols: string[] }) => {
      if (meta.autoOpenedCount > 0) {
        showToast(
          `Se detectaron ${meta.autoOpenedCount} entrada(s) en oportunidad real: ${meta.autoOpenedSymbols.slice(0, 4).join(", ")}.`,
        );
      }
      void syncPortfolio(false, selectedAccountId);
      void fetchLeaderboard(false);
    },
    [showToast, syncPortfolio, fetchLeaderboard, selectedAccountId],
  );

  const equity = portfolio?.summary.equityUsd ?? 10000;
  const retPct = portfolio?.summary.totalReturnPct ?? 0;

  return (
    <div className="flex min-h-screen flex-col">
      {/* Clean Investor-Focused Header */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[#1a2436] bg-[#070b12]/92 px-4 backdrop-blur-md lg:px-6">
        <button
          type="button"
          onClick={() => {
            setView("PORTFOLIOS");
            void fetchLeaderboard(false);
          }}
          className="flex items-center gap-2.5"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
            <Layers className="h-4 w-4" />
          </div>
          <span className="hidden text-sm font-semibold tracking-tight text-[#e6edf7] sm:inline">
            QuantRadar
          </span>
        </button>

        {/* 3 Clear Views */}
        <nav className="flex items-center gap-1 rounded-xl border border-[#1a2436] bg-[#0d1320] p-1">
          <button
            type="button"
            onClick={() => {
              setView("PORTFOLIOS");
              void fetchLeaderboard(false);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              view === "PORTFOLIOS"
                ? "border border-emerald-500/35 bg-emerald-500/15 text-emerald-200"
                : "border border-transparent text-[#93a4bd] hover:text-[#e6edf7]"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Carteras
            {leaderboard && (
              <span className="rounded-full bg-emerald-500/20 px-1.5 font-mono text-[10px] text-emerald-200">
                {leaderboard.portfolios.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setView("PORTFOLIO");
              void syncPortfolio(false, selectedAccountId);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              view === "PORTFOLIO"
                ? "border border-cyan-500/35 bg-cyan-500/15 text-cyan-200"
                : "border border-transparent text-[#93a4bd] hover:text-[#e6edf7]"
            }`}
          >
            <Wallet className="h-3.5 w-3.5" />
            Mi Cartera
          </button>

          <button
            type="button"
            onClick={() => setView("RADAR")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              view === "RADAR"
                ? "border border-amber-500/35 bg-amber-500/15 text-amber-200"
                : "border border-transparent text-[#93a4bd] hover:text-[#e6edf7]"
            }`}
          >
            <Radar className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Estudio de Mercado</span>
            <span className="sm:hidden">Mercado</span>
            {activeSignals.length > 0 && (
              <span className="rounded-full bg-amber-500/20 px-1.5 font-mono text-[10px] text-amber-200">
                {activeSignals.length}
              </span>
            )}
          </button>
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowBuilderModal(true)}
            className="hidden items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-[#04110b] transition hover:bg-emerald-400 md:inline-flex"
          >
            <Plus className="h-3.5 w-3.5" />
            Armar Cartera
          </button>

          <button
            type="button"
            onClick={() => setView("PORTFOLIO")}
            className="hidden items-center gap-2 rounded-xl border border-[#1a2436] bg-[#0d1320] px-3 py-1.5 font-mono text-xs tabular-nums transition hover:border-[#26334a] sm:inline-flex"
            title={portfolio?.account.name ?? "Cartera seleccionada"}
          >
            <span className="font-semibold text-[#e6edf7]">
              ${equity.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span className={retPct >= 0 ? "text-emerald-400" : "text-rose-400"}>
              {retPct >= 0 ? "+" : ""}
              {retPct.toFixed(1)}%
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowMethodology(true)}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#1a2436] bg-[#0d1320] text-[#93a4bd] transition hover:border-cyan-500/40 hover:text-cyan-200"
            title="Metodología, estrategias profesionales y 22 patrones"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Toasts */}
      {(toast || error) && (
        <div className="mx-auto w-full max-w-6xl px-4 pt-3 lg:px-8">
          {toast && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-200">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                {toast}
              </span>
              <button type="button" onClick={() => setToast(null)}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          {error && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-rose-400" />
                {error}
              </span>
              <button type="button" onClick={() => setError(null)}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Views */}
      <main className="flex-1">
        {view === "PORTFOLIOS" && (
          <PortfoliosHubPanel
            leaderboard={leaderboard}
            rebalancing={rebalancingAll}
            onSelectPortfolio={handleSelectPortfolio}
            onOpenBuilder={() => setShowBuilderModal(true)}
            onRebalanceNow={handleRebalanceAll}
            onDeleteCustom={handleDeleteCustom}
          />
        )}

        {view === "PORTFOLIO" && (
          <PaperPortfolioPanel
            portfolio={portfolio}
            allPortfolios={leaderboard?.portfolios ?? []}
            syncing={syncing}
            onSyncNow={() => syncPortfolio(true, selectedAccountId)}
            onSelectPortfolio={handleSelectPortfolio}
            onBackToHub={() => {
              setView("PORTFOLIOS");
              void fetchLeaderboard(false);
            }}
            onUpdateSettings={handleUpdateSettings}
            onBuyOpportunity={handleBuyOpportunity}
            onClosePosition={handleClosePosition}
            onResetAccount={handleResetAccount}
            onViewChart={handleViewChart}
          />
        )}

        {/* Mounted on demand so landing page loads instantaneously */}
        {view === "RADAR" && (
          <SignalRadarPanel
            openSymbols={openSymbols}
            onOpenInDemo={handleOpenInDemo}
            onViewChart={handleViewChart}
            onScanCompleted={handleScanCompleted}
            onSignalsUpdated={setActiveSignals}
          />
        )}
      </main>

      <PortfolioBuilderModal
        open={showBuilderModal}
        onClose={() => setShowBuilderModal(false)}
        onCreated={handlePortfolioCreated}
      />

      <ChartAuditModal
        open={auditModal.open}
        title={auditModal.title}
        loading={auditModal.loading}
        error={auditModal.error}
        payload={auditModal.payload}
        onClose={() => setAuditModal((prev) => ({ ...prev, open: false }))}
      />

      <MethodologyModal
        open={showMethodology}
        onClose={() => setShowMethodology(false)}
      />
    </div>
  );
}
