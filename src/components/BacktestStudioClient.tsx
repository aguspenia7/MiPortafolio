"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Moon,
  Plus,
  Search,
  Sun,
  X,
} from "lucide-react";
import { ChartAuditModal } from "@/components/ChartAuditModal";
import { DividendCalculatorPanel } from "@/components/DividendCalculatorPanel";
import { MethodologyModal } from "@/components/MethodologyModal";
import { PaperPortfolioPanel } from "@/components/PaperPortfolioPanel";
import { PortfolioBuilderModal } from "@/components/PortfolioBuilderModal";
import { PortfoliosHubPanel } from "@/components/PortfoliosHubPanel";
import { SignalRadarPanel } from "@/components/SignalRadarPanel";
import { BacktestRunResult } from "@/lib/backtest/types";
import {
  ArgentinaMacroData,
  CURRENCY_STORAGE_KEY,
  CurrencyMode,
  isValidCurrencyMode,
} from "@/lib/argentina/cedears";
import type {
  PaperPortfolioState,
  PortfoliosLeaderboardResponse,
} from "@/lib/paper/portfolio";
import type { InvestorStrategyId } from "@/lib/paper/presets";
import type { AssetOpportunityAnalysis } from "@/lib/portfolio/opportunities";
import { RadarSignal } from "@/lib/radar/evaluator";
import { Candle, MarketType } from "@/lib/types";
import {
  EXPERIENCE_LEVELS,
  EXPERIENCE_STORAGE_KEY,
  ExperienceLevel,
  isValidExperienceLevel,
} from "@/lib/ui/experience";

type AppView = "PORTFOLIOS" | "PORTFOLIO" | "DIVIDENDS" | "RADAR";

export function BacktestStudioClient() {
  const [view, setView] = useState<AppView>("PORTFOLIOS");
  const [selectedAccountId, setSelectedAccountId] = useState("preset-balanced-6040");
  const [portfolio, setPortfolio] = useState<PaperPortfolioState | null>(null);
  const [leaderboard, setLeaderboard] = useState<PortfoliosLeaderboardResponse | null>(null);
  const [activeSignals, setActiveSignals] = useState<RadarSignal[]>([]);
  const [rebalancingAll, setRebalancingAll] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isDark, setIsDark] = useState(false);
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>("INTERMEDIATE");
  const [currencyMode, setCurrencyMode] = useState<CurrencyMode>("USD");
  const [argMacro, setArgMacro] = useState<ArgentinaMacroData | null>(null);
  const macroFetchedRef = React.useRef(false);
  const [backfillingAnnual, setBackfillingAnnual] = useState(false);
  const [focusYear, setFocusYear] = useState<number | null>(null);
  const backfillTriggeredRef = React.useRef(false);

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

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
    try {
      const saved = localStorage.getItem(EXPERIENCE_STORAGE_KEY);
      if (isValidExperienceLevel(saved)) {
        setExperienceLevel(saved);
      }
      const savedCur = localStorage.getItem(CURRENCY_STORAGE_KEY);
      if (isValidCurrencyMode(savedCur)) {
        setCurrencyMode(savedCur);
      }
    } catch {
      // ignore storage failure
    }
  }, []);

  useEffect(() => {
    if (currencyMode !== "ARS" || macroFetchedRef.current) return;
    macroFetchedRef.current = true;
    fetch("/api/argentina/macro")
      .then(async (r) => {
        if (r.ok) {
          const data = (await r.json()) as ArgentinaMacroData;
          setArgMacro(data);
        } else {
          macroFetchedRef.current = false;
        }
      })
      .catch(() => {
        macroFetchedRef.current = false;
      });
  }, [currencyMode]);

  const handleChangeCurrency = useCallback((next: CurrencyMode) => {
    setCurrencyMode(next);
    try {
      localStorage.setItem(CURRENCY_STORAGE_KEY, next);
    } catch {
      // ignore storage failure
    }
  }, []);

  const handleChangeExperience = useCallback((next: ExperienceLevel) => {
    setExperienceLevel(next);
    try {
      localStorage.setItem(EXPERIENCE_STORAGE_KEY, next);
    } catch {
      // ignore storage failure
    }
    if (next !== "PRO") {
      setView((prev) => (prev === "RADAR" ? "PORTFOLIOS" : prev));
    }
  }, []);

  const toggleTheme = useCallback(() => {
    const nextDark = !document.documentElement.classList.contains("dark");
    if (nextDark) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
    setIsDark(nextDark);
    try {
      localStorage.setItem("quantradar-theme", nextDark ? "dark" : "light");
    } catch {
      // ignore storage failure
    }
    window.dispatchEvent(new CustomEvent("quantradar-theme-change", { detail: { isDark: nextDark } }));
  }, []);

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

        // Automatically backfill 2026 YTD, 2025 & 2024 simulations once in background if missing/stale
        if (json.needsBackfill && !backfillTriggeredRef.current) {
          backfillTriggeredRef.current = true;
          setBackfillingAnnual(true);
          fetch("/api/portfolios/backfill-annual", { method: "POST" })
            .then(async (bfRes) => {
              if (bfRes.ok) {
                const bfJson = await bfRes.json();
                if (bfJson.leaderboard) {
                  setLeaderboard(bfJson.leaderboard as PortfoliosLeaderboardResponse);
                }
                if (bfJson.hydratedCount > 0) {
                  const pRes = await fetch(
                    `/api/paper?accountId=${encodeURIComponent(selectedAccountId)}&sync=0`,
                  );
                  if (pRes.ok) {
                    const pJson = (await pRes.json()) as PaperPortfolioState;
                    setPortfolio(pJson);
                  }
                }
              }
            })
            .catch(() => {})
            .finally(() => setBackfillingAnnual(false));
        }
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
    (accountId: string, opts?: { openHistoryYear?: number }) => {
      setSelectedAccountId(accountId);
      setFocusYear(opts?.openHistoryYear ?? null);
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

  const handleSearchSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const q = searchQuery.trim().toLowerCase();
      if (!q || !leaderboard) return;
      const match = leaderboard.portfolios.find(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.symbols.some((s) => s.toLowerCase() === q),
      );
      if (match) {
        handleSelectPortfolio(match.id);
      } else {
        setView("PORTFOLIOS");
      }
    },
    [searchQuery, leaderboard, handleSelectPortfolio],
  );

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
          side: "LONG",
          entryPrice: sig.currentPrice,
          stopLoss: 0,
          takeProfit: 0,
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
          stopLoss: 0,
          takeProfit: 0,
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
        showToast("Preferencias actualizadas. Recalculando estudio...");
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
        `Estudio listo (${(json.elapsedMs / 1000).toFixed(1)}s) · ${json.autoOpenedCount} compra(s) en oportunidad real.`,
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
          ? `Cartera "${meta.name}" creada (${meta.openPositionsCount} compra(s) en oportunidad real).`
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
          `Se detectaron ${meta.autoOpenedCount} entrada(s): ${meta.autoOpenedSymbols.slice(0, 4).join(", ")}.`,
        );
      }
      void syncPortfolio(false, selectedAccountId);
      void fetchLeaderboard(false);
    },
    [showToast, syncPortfolio, fetchLeaderboard, selectedAccountId],
  );

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Crisp Top Navigation (Mockup C light / Mockup B carbon dark) */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 lg:px-8">
          <div className="flex h-full items-center gap-6 lg:gap-8">
            {/* Minimalist geometric brand mark */}
            <button
              type="button"
              onClick={() => {
                setView("PORTFOLIOS");
                void fetchLeaderboard(false);
              }}
              className="flex shrink-0 items-center gap-2.5 text-left"
            >
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                className="text-[var(--brand-accent)]"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.75" />
                <circle cx="12" cy="12" r="4.5" stroke="currentColor" strokeWidth="1.5" opacity="0.6" />
                <line x1="12" y1="12" x2="18.2" y2="5.8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                <circle cx="12" cy="12" r="1.5" fill="currentColor" />
              </svg>
              <span className="text-[15px] font-bold tracking-tight text-[var(--text-primary)]">
                QuantRadar
              </span>
            </button>

            {/* Underline Navigation Tabs */}
            <nav className="hidden h-full items-center gap-6 md:flex">
              <NavTab
                active={view === "PORTFOLIOS"}
                onClick={() => {
                  setView("PORTFOLIOS");
                  void fetchLeaderboard(false);
                }}
              >
                Carteras
              </NavTab>
              <NavTab
                active={view === "PORTFOLIO"}
                onClick={() => {
                  setView("PORTFOLIO");
                  void syncPortfolio(false, selectedAccountId);
                }}
              >
                Mi Cartera
              </NavTab>
              <NavTab
                active={view === "DIVIDENDS"}
                onClick={() => setView("DIVIDENDS")}
              >
                Vivir de Dividendos
              </NavTab>
              {experienceLevel === "PRO" && (
                <NavTab
                  active={view === "RADAR"}
                  onClick={() => setView("RADAR")}
                  badge={activeSignals.length > 0 ? activeSignals.length : undefined}
                >
                  Estudio de Mercado
                </NavTab>
              )}
            </nav>
          </div>

          {/* Right Controls: Search + CTA + Theme Switch + Help */}
          <div className="flex items-center gap-2.5">
            <form onSubmit={handleSearchSubmit} className="relative hidden lg:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (view !== "PORTFOLIOS" && e.target.value.trim().length > 0) {
                    setView("PORTFOLIOS");
                  }
                }}
                placeholder="Buscar acción, bono o cartera..."
                className="h-9 w-56 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] pl-9 pr-3 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition focus:border-[var(--border-strong)] focus:bg-[var(--bg-card)] xl:w-64"
              />
            </form>

            <button
              type="button"
              onClick={() => setShowBuilderModal(true)}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-3.5 text-xs font-semibold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Armar mi Cartera</span>
              <span className="sm:hidden">Armar</span>
            </button>

            <div
              className="hidden items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 sm:flex"
              role="group"
              aria-label="Moneda"
            >
              {(["USD", "ARS"] as const).map((cur) => {
                const active = currencyMode === cur;
                return (
                  <button
                    key={cur}
                    type="button"
                    title={
                      cur === "ARS"
                        ? "Modo Argentina: CEDEARs en pesos, inflación INDEC y Dólar CCL"
                        : "Modo Dólares (USD)"
                    }
                    onClick={() => handleChangeCurrency(cur)}
                    className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition ${
                      active
                        ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {cur === "ARS" ? "AR$ ARS" : "USD"}
                  </button>
                );
              })}
            </div>

            <div
              className="hidden items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 sm:flex"
              role="group"
              aria-label="Nivel de detalle"
            >
              {EXPERIENCE_LEVELS.map((lvl) => {
                const active = experienceLevel === lvl.id;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    title={lvl.description}
                    onClick={() => handleChangeExperience(lvl.id)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                      active
                        ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {lvl.shortLabel}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              title={isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro Carbon Noir"}
              aria-label={isDark ? "Activar modo claro" : "Activar modo oscuro"}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setShowMethodology(true)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              title="Metodología, estrategias profesionales y patrones"
              aria-label="Metodología"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Compact Mobile Tabs */}
        <div className="flex items-center gap-5 overflow-x-auto border-t border-[var(--border-subtle)] px-4 md:hidden">
          <NavTab
            mobile
            active={view === "PORTFOLIOS"}
            onClick={() => {
              setView("PORTFOLIOS");
              void fetchLeaderboard(false);
            }}
          >
            Carteras
          </NavTab>
          <NavTab
            mobile
            active={view === "PORTFOLIO"}
            onClick={() => {
              setView("PORTFOLIO");
              void syncPortfolio(false, selectedAccountId);
            }}
          >
            Mi Cartera
          </NavTab>
          <NavTab
            mobile
            active={view === "DIVIDENDS"}
            onClick={() => setView("DIVIDENDS")}
          >
            Dividendos
          </NavTab>
          {experienceLevel === "PRO" && (
            <NavTab
              mobile
              active={view === "RADAR"}
              onClick={() => setView("RADAR")}
            >
              Mercado
            </NavTab>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:hidden">
            <button
              type="button"
              onClick={() => handleChangeCurrency(currencyMode === "ARS" ? "USD" : "ARS")}
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-primary)]"
            >
              {currencyMode === "ARS" ? "ARS" : "USD"}
            </button>
            <div className="flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
              {EXPERIENCE_LEVELS.map((lvl) => {
                const active = experienceLevel === lvl.id;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => handleChangeExperience(lvl.id)}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      active
                        ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                        : "text-[var(--text-muted)]"
                    }`}
                  >
                    {lvl.id === "BEGINNER" ? "Simple" : lvl.id === "INTERMEDIATE" ? "Med" : "Pro"}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      {/* Slim Live Argentina Macro Bar when ARS (CEDEARs) mode is active */}
      {currencyMode === "ARS" && (
        <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-2 text-[11px] lg:px-8">
            <span className="font-medium text-[var(--text-primary)]">
              Modo Argentina (CEDEARs en Pesos) · Precios convertidos con paridad BYMA y Dólar CCL real
            </span>
            {argMacro ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                <span>
                  CCL:{" "}
                  <strong className="text-[var(--text-primary)]">
                    ${argMacro.live.ccl.toLocaleString("es-AR", { maximumFractionDigits: 0 })}
                  </strong>
                </span>
                <span>
                  MEP:{" "}
                  <strong className="text-[var(--text-primary)]">
                    ${argMacro.live.mep.toLocaleString("es-AR", { maximumFractionDigits: 0 })}
                  </strong>
                </span>
                {argMacro.annualMacro[2026] && (
                  <span>
                    Inflación 2026:{" "}
                    <strong className="text-[var(--warning)]">
                      +{argMacro.annualMacro[2026].inflationPct.toFixed(1)}%
                    </strong>
                  </span>
                )}
              </div>
            ) : (
              <span className="text-[var(--text-muted)]">Cargando CCL e inflación INDEC…</span>
            )}
          </div>
        </div>
      )}

      {/* Subtle Toast Notifications */}
      {(toast || error) && (
        <div className="mx-auto w-full max-w-7xl px-4 pt-4 lg:px-8">
          {toast && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--positive)]/25 bg-[var(--positive-soft)] px-4 py-2.5 text-xs font-medium text-[var(--positive)]">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {toast}
              </span>
              <button type="button" onClick={() => setToast(null)}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          {error && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--negative)]/25 bg-[var(--negative-soft)] px-4 py-2.5 text-xs font-medium text-[var(--negative)]">
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {error}
              </span>
              <button type="button" onClick={() => setError(null)}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">
        {view === "PORTFOLIOS" && (
          <PortfoliosHubPanel
            leaderboard={leaderboard}
            searchQuery={searchQuery}
            rebalancing={rebalancingAll}
            backfillingAnnual={backfillingAnnual}
            experienceLevel={experienceLevel}
            currencyMode={currencyMode}
            argMacro={argMacro}
            onSelectPortfolio={handleSelectPortfolio}
            onOpenBuilder={() => setShowBuilderModal(true)}
            onOpenDividends={() => setView("DIVIDENDS")}
            onRebalanceNow={handleRebalanceAll}
            onDeleteCustom={handleDeleteCustom}
          />
        )}

        {view === "DIVIDENDS" && (
          <DividendCalculatorPanel
            experienceLevel={experienceLevel}
            currencyMode={currencyMode}
            argMacro={argMacro}
            onCreated={handlePortfolioCreated}
          />
        )}

        {view === "PORTFOLIO" && (
          <PaperPortfolioPanel
            portfolio={portfolio}
            allPortfolios={leaderboard?.portfolios ?? []}
            syncing={syncing}
            experienceLevel={experienceLevel}
            currencyMode={currencyMode}
            argMacro={argMacro}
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
            initialFocusYear={focusYear}
            onConsumeFocusYear={() => setFocusYear(null)}
          />
        )}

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
        experienceLevel={experienceLevel}
        currencyMode={currencyMode}
        argMacro={argMacro}
        onClose={() => setShowBuilderModal(false)}
        onCreated={handlePortfolioCreated}
        onOpenDividendCalculator={() => {
          setShowBuilderModal(false);
          setView("DIVIDENDS");
        }}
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

function NavTab({
  active,
  onClick,
  children,
  badge,
  mobile = false,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  badge?: number;
  mobile?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold transition sm:text-[13px] ${
        mobile ? "py-2.5" : "h-full"
      } ${
        active
          ? "text-[var(--text-primary)]"
          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      }`}
    >
      {children}
      {badge !== undefined && (
        <span className="rounded-full bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--text-secondary)]">
          {badge}
        </span>
      )}
      {active && (
        <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-[var(--text-primary)]" />
      )}
    </button>
  );
}
