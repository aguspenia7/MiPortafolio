"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Menu,
  Search,
  Settings,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { AdminPanel } from "@/components/AdminPanel";
import { AppSidebar } from "@/components/AppSidebar";
import { AuthModal } from "@/components/AuthModal";
import { ChartAuditModal } from "@/components/ChartAuditModal";
import { DividendCalculatorPanel } from "@/components/DividendCalculatorPanel";
import { LegalDisclaimerModal } from "@/components/LegalDisclaimerModal";
import { LiveNotificationsPanel } from "@/components/LiveNotificationsPanel";
import { MethodologyModal } from "@/components/MethodologyModal";
import { MyPortfoliosPanel } from "@/components/MyPortfoliosPanel";
import { PaperPortfolioPanel, WorkspaceTab } from "@/components/PaperPortfolioPanel";
import { PortfolioBuilderModal } from "@/components/PortfolioBuilderModal";
import {
  EditablePortfolioTarget,
  PortfolioEditModal,
} from "@/components/PortfolioEditModal";
import { PortfoliosHubPanel } from "@/components/PortfoliosHubPanel";
import { ProGateCard } from "@/components/ProGateCard";
import { SettingsModal } from "@/components/SettingsModal";
import { SignalRadarPanel } from "@/components/SignalRadarPanel";
import { UpgradeModal } from "@/components/UpgradeModal";
import { AuthUserDTO, LAUNCH_FREE_MODE } from "@/lib/auth/plans";
import { BacktestRunResult } from "@/lib/backtest/types";
import {
  ArgentinaMacroData,
  CURRENCY_STORAGE_KEY,
  CurrencyMode,
  isValidCurrencyMode,
} from "@/lib/argentina/cedears";
import { MarketSessionStatus, isRegularMarketOpen } from "@/lib/market/hours";
import type { PortfolioNotificationItem } from "@/lib/paper/notifications";
import type {
  PaperPortfolioState,
  PortfoliosLeaderboardResponse,
} from "@/lib/paper/portfolio";
import type { InvestorStrategyId } from "@/lib/paper/presets";
import type { AssetOpportunityAnalysis } from "@/lib/portfolio/opportunities";
import { RadarSignal } from "@/lib/radar/evaluator";
import { Candle, MarketType } from "@/lib/types";
import {
  EXPERIENCE_STORAGE_KEY,
  ExperienceLevel,
  isValidExperienceLevel,
} from "@/lib/ui/experience";

type AppView =
  | "PORTFOLIOS"
  | "LIVE_2027"
  | "MY_PORTFOLIOS"
  | "NOTIFICATIONS"
  | "PORTFOLIO"
  | "DIVIDENDS"
  | "RADAR"
  | "ADMIN";

const LAST_SEEN_NOTIF_KEY = "miportafolio-last-seen-notif";

export function BacktestStudioClient() {
  const [view, setView] = useState<AppView>("PORTFOLIOS");
  const [returnView, setReturnView] = useState<"PORTFOLIOS" | "LIVE_2027" | "MY_PORTFOLIOS">("PORTFOLIOS");
  const [selectedAccountId, setSelectedAccountId] = useState("preset-balanced-6040");
  const [portfolio, setPortfolio] = useState<PaperPortfolioState | null>(null);
  const [leaderboard, setLeaderboard] = useState<PortfoliosLeaderboardResponse | null>(null);
  const [notifications, setNotifications] = useState<PortfolioNotificationItem[]>([]);
  const [byAccountTradeCount, setByAccountTradeCount] = useState<Record<string, number>>({});
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [lastSeenNotifAt, setLastSeenNotifAt] = useState<string | null>(null);
  const [activeSignals, setActiveSignals] = useState<RadarSignal[]>([]);
  const [rebalancingAll, setRebalancingAll] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isDark, setIsDark] = useState(false);
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>("INTERMEDIATE");
  const [currencyMode, setCurrencyMode] = useState<CurrencyMode>("ARS");
  const [argMacro, setArgMacro] = useState<ArgentinaMacroData | null>(null);
  const macroFetchedRef = React.useRef(false);
  const [backfillingAnnual, setBackfillingAnnual] = useState(false);
  const [focusYear, setFocusYear] = useState<number | null>(null);
  const [initialPortfolioTab, setInitialPortfolioTab] = useState<WorkspaceTab | null>(null);
  const [editingPortfolio, setEditingPortfolio] = useState<EditablePortfolioTarget | null>(null);
  const [usaMarketStatus, setUsaMarketStatus] = useState<MarketSessionStatus | null>(null);
  const backfillTriggeredRef = React.useRef(false);

  const [showBuilderModal, setShowBuilderModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showMethodology, setShowMethodology] = useState(false);
  const [showLegalModal, setShowLegalModal] = useState(false);

  const [authUser, setAuthUser] = useState<AuthUserDTO | null>(null);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<"login" | "register">("login");
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<string | null>(null);
  const isPro = Boolean(authUser?.isPro);
  const canExplorePro = LAUNCH_FREE_MODE || isPro;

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
    setUsaMarketStatus(isRegularMarketOpen("USA"));
    const id = setInterval(() => {
      setUsaMarketStatus(isRegularMarketOpen("USA"));
    }, 60_000);
    return () => clearInterval(id);
  }, []);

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
      const savedNotif = localStorage.getItem(LAST_SEEN_NOTIF_KEY);
      if (savedNotif) {
        setLastSeenNotifAt(savedNotif);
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

  const fetchMe = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me");
      if (res.ok) {
        const json = await res.json();
        const nextUser = (json.user ?? null) as AuthUserDTO | null;
        setAuthUser(nextUser);
        setGoogleEnabled(Boolean(json.googleEnabled));
        if (!nextUser?.isPro && !LAUNCH_FREE_MODE) {
          setExperienceLevel((prev) => (prev === "PRO" ? "INTERMEDIATE" : prev));
        }
      }
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    void fetchMe();
  }, [fetchMe]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const welcome = params.get("welcome");
    const authError = params.get("authError");
    const cartera = params.get("cartera")?.trim();
    const vista = params.get("vista")?.trim().toLowerCase();

    if (cartera) {
      setSelectedAccountId(cartera);
      setReturnView("PORTFOLIOS");
      setView("PORTFOLIO");
    } else if (vista === "dividendos") {
      setView("DIVIDENDS");
    } else if (vista === "carteras-2027") {
      setView("LIVE_2027");
    } else if (vista === "mis-carteras") {
      setView("MY_PORTFOLIOS");
    } else if (vista === "notificaciones") {
      setView("NOTIFICATIONS");
    }

    if (!welcome && !authError) return;
    if (welcome === "google") {
      setToast("¡Sesión iniciada con Google correctamente!");
      setTimeout(() => setToast(null), 4500);
    } else if (authError) {
      const map: Record<string, string> = {
        google_not_configured: "El inicio de sesión con Google todavía no está configurado en el servidor.",
        google_state_invalid: "La sesión de Google venció. Intentá nuevamente.",
        google_token_failed: "No se pudo validar tu acceso con Google.",
        google_profile_failed: "No se pudo leer tu perfil de Google.",
        google_callback_error: "Ocurrió un error al volver de Google.",
      };
      setError(map[authError] ?? "No se pudo completar el inicio de sesión con Google.");
    }
    window.history.replaceState({}, "", window.location.pathname);
  }, []);

  const openAuthModal = useCallback((mode: "login" | "register" = "login") => {
    setAuthInitialMode(mode);
    setShowAuthModal(true);
  }, []);

  const openUpgradeModal = useCallback((reason?: string) => {
    setUpgradeReason(reason ?? null);
    setShowUpgradeModal(true);
  }, []);

  const requestProAccess = useCallback(
    (reason?: string) => {
      if (LAUNCH_FREE_MODE && !authUser) {
        openAuthModal("register");
        return;
      }
      openUpgradeModal(reason);
    },
    [authUser, openAuthModal, openUpgradeModal],
  );

  const handleChangeExperience = useCallback(
    (next: ExperienceLevel) => {
      if (next === "PRO" && !canExplorePro) {
        requestProAccess("Modo Pro completo");
        return;
      }
      setExperienceLevel(next);
      try {
        localStorage.setItem(EXPERIENCE_STORAGE_KEY, next);
      } catch {
        // ignore storage failure
      }
      if (next !== "PRO") {
        setView((prev) => (prev === "RADAR" ? "PORTFOLIOS" : prev));
      }
    },
    [canExplorePro, requestProAccess],
  );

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

  const fetchNotifications = useCallback(async () => {
    setNotificationsLoading(true);
    try {
      const res = await fetch("/api/notifications?limit=120");
      if (res.ok) {
        const json = await res.json();
        setNotifications((json.notifications ?? []) as PortfolioNotificationItem[]);
        setByAccountTradeCount((json.byAccountTradeCount ?? {}) as Record<string, number>);
      } else if (res.status === 403 || res.status === 401) {
        setNotifications([]);
        setByAccountTradeCount({});
      }
    } catch {
      // ignore transient error
    } finally {
      setNotificationsLoading(false);
    }
  }, []);

  const handleAuthenticated = useCallback(
    async (user: AuthUserDTO) => {
      setAuthUser(user);
      showToast(`¡Hola, ${user.name || user.email.split("@")[0]}!`);
      await Promise.all([fetchLeaderboard(false), user.isPro ? fetchNotifications() : Promise.resolve()]);
    },
    [fetchLeaderboard, fetchNotifications, showToast],
  );

  const handleUpgraded = useCallback(
    async (user: AuthUserDTO, msg: string) => {
      setAuthUser(user);
      showToast(msg);
      await Promise.all([fetchLeaderboard(false), fetchNotifications()]);
    },
    [fetchLeaderboard, fetchNotifications, showToast],
  );

  const handleLogout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setAuthUser(null);
    setNotifications([]);
    setByAccountTradeCount({});
    if (!LAUNCH_FREE_MODE) {
      setExperienceLevel((prev) => (prev === "PRO" ? "INTERMEDIATE" : prev));
    }
    setView((prev) =>
      prev === "ADMIN" || (!LAUNCH_FREE_MODE && prev === "RADAR")
        ? "PORTFOLIOS"
        : prev,
    );
    await fetchLeaderboard(false);
    showToast("Sesión cerrada.");
  }, [fetchLeaderboard, showToast]);

  const markNotificationsSeen = useCallback(() => {
    const nowIso = new Date().toISOString();
    setLastSeenNotifAt(nowIso);
    try {
      localStorage.setItem(LAST_SEEN_NOTIF_KEY, nowIso);
    } catch {
      // ignore
    }
  }, []);

  const unreadNotificationsCount = useMemo(() => {
    const trades = notifications.filter(
      (n) => n.kind === "BUY" || n.kind === "SELL" || n.kind === "ROTATE",
    );
    if (!lastSeenNotifAt) {
      const cutoff = Date.now() - 24 * 60 * 60 * 1000;
      return trades.filter((n) => new Date(n.createdAt).getTime() >= cutoff).length;
    }
    const seenMs = new Date(lastSeenNotifAt).getTime();
    return trades.filter((n) => new Date(n.createdAt).getTime() > seenMs).length;
  }, [notifications, lastSeenNotifAt]);

  const myPortfoliosCount = useMemo(
    () => (leaderboard?.portfolios ?? []).filter((p) => !p.isPreset).length,
    [leaderboard],
  );

  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      await Promise.all([fetchLeaderboard(false), fetchNotifications()]);
      if (!cancelled) await syncPortfolio(false, selectedAccountId);
    };
    void poll();
    const id = setInterval(() => {
      if (view === "PORTFOLIO") {
        void syncPortfolio(false, selectedAccountId);
      }
      void fetchNotifications();
    }, 60_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [syncPortfolio, fetchLeaderboard, fetchNotifications, selectedAccountId, view]);

  const handleSelectPortfolio = useCallback(
    (
      accountId: string,
      opts?: { openHistoryYear?: number; initialTab?: WorkspaceTab },
    ) => {
      if (view === "PORTFOLIOS" || view === "LIVE_2027" || view === "MY_PORTFOLIOS") {
        setReturnView(view);
      }
      setSelectedAccountId(accountId);
      setFocusYear(opts?.openHistoryYear ?? null);
      setInitialPortfolioTab(opts?.initialTab ?? null);
      setView("PORTFOLIO");
      void syncPortfolio(false, accountId);
    },
    [syncPortfolio, view],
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
      void fetchNotifications();
      if (
        json.marketStatus &&
        !json.marketStatus.usaOpen &&
        json.marketStatus.deferredCount > 0
      ) {
        showToast(
          `Mercado EE.UU. cerrado (${json.marketStatus.usaSessionLabel}) · ${json.marketStatus.deferredCount} orden(es) aguardando la apertura regular (09:30–16:00 ET).`,
        );
      } else {
        showToast(
          `Estudio listo (${(json.elapsedMs / 1000).toFixed(1)}s) · ${json.autoOpenedCount} compra(s) en oportunidad real.`,
        );
      }
    } catch {
      setError("Error de red buscando oportunidades.");
    } finally {
      setRebalancingAll(false);
    }
  }, [selectedAccountId, syncPortfolio, fetchNotifications, showToast]);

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
        if (view === "PORTFOLIO") setView("MY_PORTFOLIOS");
      }
      await Promise.all([fetchLeaderboard(false), fetchNotifications()]);
      showToast("Cartera eliminada.");
    },
    [selectedAccountId, syncPortfolio, fetchLeaderboard, fetchNotifications, view, showToast],
  );

  const handlePortfolioCreated = useCallback(
    async (meta: {
      id: string;
      name: string;
      openPositionsCount: number;
      lastDecisionSummary: string | null;
    }) => {
      setReturnView("MY_PORTFOLIOS");
      setSelectedAccountId(meta.id);
      setInitialPortfolioTab("PLAN");
      await Promise.all([
        syncPortfolio(false, meta.id),
        fetchLeaderboard(false),
        fetchNotifications(),
      ]);
      setView("PORTFOLIO");
      showToast(
        meta.openPositionsCount > 0
          ? `Cartera "${meta.name}" creada (${meta.openPositionsCount} compra(s) en oportunidad real).`
          : `Cartera "${meta.name}" creada con 100% en liquidez esperando precios objetivo.`,
      );
    },
    [fetchLeaderboard, fetchNotifications, syncPortfolio, showToast],
  );

  const handlePortfolioEdited = useCallback(
    async (updated: PaperPortfolioState) => {
      setPortfolio(updated);
      await Promise.all([fetchLeaderboard(false), fetchNotifications()]);
      showToast(`Cartera "${updated.account.name}" actualizada.`);
    },
    [fetchLeaderboard, fetchNotifications, showToast],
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
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Persistent Left Sidebar (desktop) + Slide-over Drawer (mobile) */}
      <AppSidebar
        view={view}
        currencyMode={currencyMode}
        experienceLevel={experienceLevel}
        argMacro={argMacro}
        user={authUser}
        canExplorePro={canExplorePro}
        radarBadge={activeSignals.length}
        myPortfoliosCount={myPortfoliosCount}
        unreadNotificationsCount={unreadNotificationsCount}
        activePortfolioIsPreset={portfolio?.account.isPreset ?? true}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNavigate={(next) => {
          setView(next);
          if (next === "PORTFOLIOS" || next === "LIVE_2027" || next === "MY_PORTFOLIOS") {
            void fetchLeaderboard(false);
          }
          if (next === "NOTIFICATIONS" && isPro) {
            markNotificationsSeen();
            void fetchNotifications();
          }
          if (next === "PORTFOLIO") void syncPortfolio(false, selectedAccountId);
        }}
        onOpenBuilder={() => {
          if (!authUser) {
            openAuthModal("register");
            return;
          }
          if (!isPro && myPortfoliosCount >= 1) {
            openUpgradeModal("carteras personalizadas ilimitadas");
            return;
          }
          setShowBuilderModal(true);
        }}
        onOpenSettings={() => setShowSettingsModal(true)}
        onOpenAuth={() => openAuthModal("login")}
        onOpenUpgrade={openUpgradeModal}
        onLogout={() => void handleLogout()}
        onChangeExperience={handleChangeExperience}
      />

      {/* Right Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-[236px]">
        {/* Ultra-clean 56px Top Bar (only mobile menu, search, and compact country/currency badge) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 px-4 backdrop-blur-md lg:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] lg:hidden"
              aria-label="Abrir menú"
            >
              <Menu className="h-4 w-4" />
            </button>

            <form onSubmit={handleSearchSubmit} className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (
                    view !== "PORTFOLIOS" &&
                    view !== "LIVE_2027" &&
                    e.target.value.trim().length > 0
                  ) {
                    setView("PORTFOLIOS");
                  }
                }}
                placeholder={
                  currencyMode === "ARS"
                    ? "Buscar empresa, CEDEAR o cartera..."
                    : "Buscar acción, bono o cartera..."
                }
                className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] pl-9 pr-8 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none transition focus:border-[var(--border-strong)] focus:bg-[var(--bg-card)]"
              />
              {searchQuery.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-[var(--text-muted)] transition hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </form>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {usaMarketStatus && (
              <span
                title={`${usaMarketStatus.label} (${usaMarketStatus.nyTimeLabel}) · ${usaMarketStatus.scheduleNote}`}
                className={`hidden h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium md:inline-flex ${
                  usaMarketStatus.isOpen
                    ? "border-emerald-500/25 bg-[var(--positive-soft)] text-[var(--positive)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    usaMarketStatus.isOpen
                      ? "animate-pulse bg-[var(--positive)]"
                      : "bg-[var(--text-muted)]"
                  }`}
                />
                {usaMarketStatus.shortLabel}
              </span>
            )}

            <button
              type="button"
              onClick={() => {
                setView("NOTIFICATIONS");
                if (isPro) {
                  markNotificationsSeen();
                  void fetchNotifications();
                }
              }}
              className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
              title="Notificaciones de compras y ventas en vivo"
              aria-label="Notificaciones"
            >
              <Bell className="h-4 w-4 text-[var(--text-secondary)]" />
              {isPro && unreadNotificationsCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--positive)] px-1 font-mono text-[9.5px] font-bold text-white">
                  {unreadNotificationsCount > 9 ? "9+" : unreadNotificationsCount}
                </span>
              )}
            </button>

            {isPro ? (
              <button
                type="button"
                onClick={() => openUpgradeModal()}
                className="hidden h-9 shrink-0 items-center gap-1 rounded-lg border border-emerald-500/30 bg-[var(--positive-soft)] px-2.5 font-mono text-[10.5px] font-bold text-[var(--positive)] sm:inline-flex"
                title={
                  LAUNCH_FREE_MODE && authUser?.plan !== "PRO"
                    ? "Acceso Pro gratis durante el lanzamiento"
                    : "Tu plan Pro está activo"
                }
              >
                <Sparkles className="h-3 w-3" />
                PRO
              </button>
            ) : LAUNCH_FREE_MODE ? (
              <button
                type="button"
                onClick={() => openAuthModal("register")}
                className="hidden h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-3 text-[11px] font-semibold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)] sm:inline-flex"
              >
                <Sparkles className="h-3 w-3" />
                Crear cuenta gratis
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openUpgradeModal("MiPortafolio Pro")}
                className="hidden h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-3 text-[11px] font-semibold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)] sm:inline-flex"
              >
                <Sparkles className="h-3 w-3" />
                Pasar a Pro
              </button>
            )}

            {!authUser && !LAUNCH_FREE_MODE && (
              <button
                type="button"
                onClick={() => openAuthModal("login")}
                className="hidden h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-[11px] font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)] sm:inline-flex"
              >
                <User className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                Ingresar
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowSettingsModal(true)}
              className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
              title="Cambiar país/moneda, nivel de detalle o tema"
            >
              <span className="font-mono text-[11px] font-semibold">
                {currencyMode === "ARS" ? "AR$ · ARS" : "US$ · USD"}
              </span>
              <span className="hidden h-3.5 w-px bg-[var(--border-subtle)] sm:inline-block" />
              <Settings className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            </button>
          </div>
        </header>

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
              mode="HISTORICAL"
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
              onOpenLive2027={() => {
                setView("LIVE_2027");
                void fetchLeaderboard(false);
              }}
              onRebalanceNow={handleRebalanceAll}
              onDeleteCustom={handleDeleteCustom}
              onClearSearch={() => setSearchQuery("")}
            />
          )}

          {view === "LIVE_2027" &&
            (canExplorePro ? (
              <PortfoliosHubPanel
                mode="LIVE_2027"
                leaderboard={leaderboard}
                searchQuery={searchQuery}
                rebalancing={rebalancingAll}
                backfillingAnnual={backfillingAnnual}
                experienceLevel={experienceLevel}
                currencyMode={currencyMode}
                argMacro={argMacro}
                byAccountTradeCount={byAccountTradeCount}
                onSelectPortfolio={handleSelectPortfolio}
                onOpenNotifications={(accountId) =>
                  handleSelectPortfolio(accountId, { initialTab: "NOTIFICATIONS" })
                }
                onOpenBuilder={() => setShowBuilderModal(true)}
                onOpenDividends={() => setView("DIVIDENDS")}
                onRebalanceNow={handleRebalanceAll}
                onDeleteCustom={handleDeleteCustom}
                onClearSearch={() => setSearchQuery("")}
              />
            ) : (
              <ProGateCard
                title="Carteras 2027 en vivo"
                description="Seguí en tiempo real la evolución de las carteras modelo durante el ciclo 2027, con compras y ventas ejecutadas únicamente en horario regular de mercado."
                highlights={[
                  "Ranking en vivo de las carteras modelo 2027",
                  "Precios regulares oficiales Yahoo Finance (09:30–16:00 ET)",
                  "Acceso a Modo Pro y notificaciones automáticas",
                  "Carteras personalizadas ilimitadas en Mis Carteras",
                ]}
                currencyMode={currencyMode}
                isLaunchFree={LAUNCH_FREE_MODE}
                isAuthenticated={Boolean(authUser)}
                onUnlock={() => requestProAccess("Carteras 2027 en vivo")}
              />
            ))}

          {view === "MY_PORTFOLIOS" && (
            <MyPortfoliosPanel
              portfolios={leaderboard?.portfolios ?? []}
              byAccountTradeCount={byAccountTradeCount}
              rebalancing={rebalancingAll}
              experienceLevel={experienceLevel}
              currencyMode={currencyMode}
              argMacro={argMacro}
              user={authUser}
              onOpenAuth={() => openAuthModal("login")}
              onOpenUpgrade={openUpgradeModal}
              onCreateNew={() => {
                if (!authUser) {
                  openAuthModal("register");
                  return;
                }
                if (!isPro && myPortfoliosCount >= 1) {
                  openUpgradeModal("carteras personalizadas ilimitadas");
                  return;
                }
                setShowBuilderModal(true);
              }}
              onOpenPortfolio={(accountId, opts) =>
                handleSelectPortfolio(accountId, { initialTab: opts?.initialTab })
              }
              onEditPortfolio={(p) =>
                setEditingPortfolio({
                  id: p.id,
                  name: p.name,
                  description: p.description,
                  symbols: p.symbols,
                  riskProfile: p.riskProfile,
                  investorStrategy: p.investorStrategy,
                  minCashReservePct: p.minCashReservePct,
                  monthlyContributionUsd: p.monthlyContributionUsd,
                })
              }
              onDeletePortfolio={handleDeleteCustom}
              onRefreshAll={handleRebalanceAll}
            />
          )}

          {view === "NOTIFICATIONS" &&
            (isPro ? (
              <LiveNotificationsPanel
                notifications={notifications}
                portfolios={leaderboard?.portfolios ?? []}
                loading={notificationsLoading}
                currencyMode={currencyMode}
                argMacro={argMacro}
                experienceLevel={experienceLevel}
                onRefresh={fetchNotifications}
                onOpenPortfolio={(accountId) =>
                  handleSelectPortfolio(accountId, { initialTab: "NOTIFICATIONS" })
                }
              />
            ) : (
              <ProGateCard
                title="Notificaciones en vivo"
                description="Enterate al instante de cada compra, venta o rotación que ejecutan tus carteras personalizadas y las carteras modelo."
                highlights={[
                  "Historial unificado por cartera y global",
                  "Precio exacto, cantidad y motivo de cada operación",
                  "Solo en horario regular NYSE/NASDAQ (09:30–16:00 ET)",
                  "Carteras personalizadas ilimitadas y Modo Pro",
                ]}
                currencyMode={currencyMode}
                isLaunchFree={LAUNCH_FREE_MODE}
                isAuthenticated={Boolean(authUser)}
                onUnlock={() => requestProAccess("Notificaciones en vivo")}
              />
            ))}

          {view === "DIVIDENDS" && (
            <DividendCalculatorPanel
              experienceLevel={experienceLevel}
              currencyMode={currencyMode}
              argMacro={argMacro}
              onRequireAuth={() => openAuthModal("register")}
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
              onSyncNow={() => {
                void fetchNotifications();
                return syncPortfolio(true, selectedAccountId);
              }}
              onSelectPortfolio={handleSelectPortfolio}
              backLabel={
                returnView === "MY_PORTFOLIOS"
                  ? "Mis Carteras"
                  : returnView === "LIVE_2027"
                    ? "Carteras 2027"
                    : "Carteras"
              }
              onBackToHub={() => {
                setView(returnView);
                void fetchLeaderboard(false);
              }}
              onEditPortfolio={() => {
                if (!portfolio || portfolio.account.isPreset) return;
                setEditingPortfolio({
                  id: portfolio.account.id,
                  name: portfolio.account.name,
                  description: portfolio.account.description,
                  symbols: portfolio.account.symbols,
                  riskProfile: portfolio.account.riskProfile,
                  investorStrategy: portfolio.account.investorStrategy,
                  minCashReservePct: portfolio.account.minCashReservePct,
                  monthlyContributionUsd: portfolio.account.monthlyContributionUsd,
                });
              }}
              onDeletePortfolio={
                portfolio && !portfolio.account.isPreset
                  ? () => handleDeleteCustom(portfolio.account.id)
                  : undefined
              }
              onUpdateSettings={handleUpdateSettings}
              onBuyOpportunity={handleBuyOpportunity}
              onClosePosition={handleClosePosition}
              onResetAccount={handleResetAccount}
              onViewChart={handleViewChart}
              initialFocusYear={focusYear}
              onConsumeFocusYear={() => setFocusYear(null)}
              initialSubTab={initialPortfolioTab}
              onConsumeInitialSubTab={() => setInitialPortfolioTab(null)}
            />
          )}

          {view === "RADAR" &&
            (canExplorePro ? (
              <SignalRadarPanel
                openSymbols={openSymbols}
                onOpenInDemo={handleOpenInDemo}
                onViewChart={handleViewChart}
                onScanCompleted={handleScanCompleted}
                onSignalsUpdated={setActiveSignals}
              />
            ) : (
              <ProGateCard
                title="Estudio de Mercado Pro"
                description="Escaneo técnico avanzado, auditoría histórica y tesis cuantitativas completas para inversores avanzados."
                highlights={[
                  "Cruces de medias, soportes, resistencias y RSI/ADX",
                  "Fundamentales reales en vivo vía Yahoo Finance",
                  "Auditoría visual de velas y señales",
                  "Carteras personalizadas ilimitadas y alertas en vivo",
                ]}
                currencyMode={currencyMode}
                isLaunchFree={LAUNCH_FREE_MODE}
                isAuthenticated={Boolean(authUser)}
                onUnlock={() => requestProAccess("Estudio de Mercado Pro")}
              />
            ))}

          {view === "ADMIN" && authUser?.isAdmin && (
            <AdminPanel onToast={showToast} />
          )}
        </main>

        <footer className="mt-12 border-t border-[var(--border-subtle)] bg-[var(--bg-card)]/60">
          <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-5 text-[11px] text-[var(--text-muted)] sm:flex-row sm:items-center sm:justify-between lg:px-8">
            <div className="space-y-0.5">
              <div className="font-medium text-[var(--text-secondary)]">
                © 2027 MiPortafolio · Córdoba, Argentina
              </div>
              <p className="max-w-xl leading-snug">
                Herramienta informativa y de simulación cuantitativa. No constituye asesoramiento
                financiero personalizado ni custodia fondos.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <button
                type="button"
                onClick={() => setShowMethodology(true)}
                className="transition hover:text-[var(--text-primary)]"
              >
                Metodología
              </button>
              <button
                type="button"
                onClick={() => setShowLegalModal(true)}
                className="transition hover:text-[var(--text-primary)]"
              >
                Aviso Legal y CNV
              </button>
              <button
                type="button"
                onClick={() => setShowSettingsModal(true)}
                className="transition hover:text-[var(--text-primary)]"
              >
                Configuración
              </button>
              <span className="font-mono text-[10.5px] text-[var(--text-muted)]">
                NYSE/NASDAQ 09:30–16:00 ET
              </span>
            </div>
          </div>
        </footer>
      </div>

      <SettingsModal
        open={showSettingsModal}
        currencyMode={currencyMode}
        experienceLevel={experienceLevel}
        isDark={isDark}
        isPro={canExplorePro}
        onChangeCurrency={handleChangeCurrency}
        onChangeExperience={handleChangeExperience}
        onToggleTheme={toggleTheme}
        onOpenMethodology={() => setShowMethodology(true)}
        onOpenLegal={() => setShowLegalModal(true)}
        onOpenUpgrade={requestProAccess}
        onClose={() => setShowSettingsModal(false)}
      />

      <PortfolioBuilderModal
        open={showBuilderModal}
        experienceLevel={experienceLevel}
        currencyMode={currencyMode}
        argMacro={argMacro}
        onClose={() => setShowBuilderModal(false)}
        onCreated={handlePortfolioCreated}
        onRequireAuth={() => openAuthModal("login")}
        onRequireUpgrade={openUpgradeModal}
        onOpenDividendCalculator={() => {
          setShowBuilderModal(false);
          setView("DIVIDENDS");
        }}
      />

      <PortfolioEditModal
        open={editingPortfolio !== null}
        portfolio={editingPortfolio}
        experienceLevel={experienceLevel}
        currencyMode={currencyMode}
        argMacro={argMacro}
        onClose={() => setEditingPortfolio(null)}
        onSaved={handlePortfolioEdited}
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
        onOpenLegal={() => setShowLegalModal(true)}
      />

      <LegalDisclaimerModal
        open={showLegalModal}
        onClose={() => setShowLegalModal(false)}
      />

      <AuthModal
        open={showAuthModal}
        initialMode={authInitialMode}
        googleEnabled={googleEnabled}
        onClose={() => setShowAuthModal(false)}
        onAuthenticated={handleAuthenticated}
      />

      <UpgradeModal
        open={showUpgradeModal}
        reason={upgradeReason}
        currencyMode={currencyMode}
        user={authUser}
        onClose={() => setShowUpgradeModal(false)}
        onOpenAuth={(m) => {
          setShowUpgradeModal(false);
          openAuthModal(m ?? "login");
        }}
        onUpgraded={handleUpgraded}
      />
    </div>
  );
}
