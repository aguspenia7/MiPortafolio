"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Volume2,
  VolumeX,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { RadarPatternSummary, RadarSignal } from "@/lib/radar/evaluator";
import { MarketType } from "@/lib/types";

interface WatchlistItem {
  id: string;
  symbol: string;
  market: MarketType;
  enabled: boolean;
}

interface RadarScanResponse {
  activeSignals: RadarSignal[];
  topPatterns: RadarPatternSummary[];
  scannedPairs: number;
  lookbackDays: number;
  fromDate: string;
  toDate: string;
  elapsedMs: number;
  scannedAt: string;
  warnings: string[];
  autoOpenedCount?: number;
  autoOpenedSymbols?: string[];
}

interface SignalRadarPanelProps {
  openSymbols: Set<string>;
  onOpenInDemo: (signal: RadarSignal) => Promise<void>;
  onViewChart: (params: {
    symbol: string;
    market: MarketType;
    timeframe: "15m" | "1h" | "4h" | "1d";
    patternId: string;
    patternName: string;
  }) => Promise<void>;
  onScanCompleted?: (meta: { autoOpenedCount: number; autoOpenedSymbols: string[] }) => void;
  onSignalsUpdated?: (signals: RadarSignal[]) => void;
  onScanningChange?: (scanning: boolean) => void;
  externalScanTrigger?: number;
}

const RADAR_TIMEFRAMES: Array<"1h" | "4h" | "1d"> = ["1h", "4h", "1d"];

const GRADE_STYLE: Record<string, string> = {
  "A+": "border-[var(--positive)]/40 bg-[var(--positive-soft)] text-[var(--positive)]",
  A: "border-[var(--positive)]/30 bg-[var(--positive-soft)] text-[var(--positive)]",
  B: "border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-primary)]",
  C: "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]",
};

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

function fmtRelativeTime(unixSec: number, timeframe: string): string {
  const d = new Date(unixSec * 1000);
  if (timeframe === "1d") {
    return d.toLocaleDateString("es-AR", {
      month: "short",
      day: "2-digit",
      timeZone: "UTC",
    });
  }
  return (
    d.toLocaleString("es-AR", {
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "UTC",
    }) + " UTC"
  );
}

function playGentleChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // ignore
  }
}

export function SignalRadarPanel({
  openSymbols,
  onOpenInDemo,
  onViewChart,
  onScanCompleted,
  onSignalsUpdated,
  onScanningChange,
  externalScanTrigger = 0,
}: SignalRadarPanelProps) {
  const [marketFilter, setMarketFilter] = useState<"ALL" | MarketType>("ALL");
  const [timeframes, setTimeframes] = useState<Array<"1h" | "4h" | "1d">>(["4h"]);
  const [sideFilter, setSideFilter] = useState<"ALL" | "LONG" | "SHORT">("ALL");
  const [minWinRatePct, setMinWinRatePct] = useState(55);
  const [minTrades, setMinTrades] = useState(6);
  const [minProfitFactor, setMinProfitFactor] = useState(1.1);
  const [maxSignalAgeBars, setMaxSignalAgeBars] = useState(2);
  const [autoRefreshSec, setAutoRefreshSec] = useState<0 | 120 | 300>(0);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const [subTab, setSubTab] = useState<"SIGNALS" | "TOP">("SIGNALS");
  const [showFilters, setShowFilters] = useState(false);

  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [newSymbol, setNewSymbol] = useState("");
  const [newMarket, setNewMarket] = useState<MarketType>("USA");
  const [watchlistError, setWatchlistError] = useState<string | null>(null);

  const [scanning, setScanning] = useState(false);
  const [openingKey, setOpeningKey] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanData, setScanData] = useState<RadarScanResponse | null>(null);
  const hasScannedRef = useRef(false);

  const loadWatchlist = useCallback(async () => {
    try {
      const res = await fetch("/api/radar/watchlist");
      if (res.ok) {
        const json = await res.json();
        setWatchlist(json.items ?? []);
      }
    } catch {
      // ignore
    }
  }, []);

  const runScan = useCallback(
    async (overrides?: {
      minWinRatePct?: number;
      minTrades?: number;
      minProfitFactor?: number;
      maxSignalAgeBars?: number;
    }) => {
      if (timeframes.length === 0) {
        setScanError("Seleccioná al menos una temporalidad.");
        return;
      }

      setScanning(true);
      onScanningChange?.(true);
      setScanError(null);
      try {
        const res = await fetch("/api/radar/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            marketFilter,
            timeframes,
            lookbackDays: 730,
            minWinRatePct: overrides?.minWinRatePct ?? minWinRatePct,
            minTrades: overrides?.minTrades ?? minTrades,
            minProfitFactor: overrides?.minProfitFactor ?? minProfitFactor,
            maxSignalAgeBars: overrides?.maxSignalAgeBars ?? maxSignalAgeBars,
            sideFilter,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          setScanError(json.error || "No se pudo completar el escaneo.");
          return;
        }

        const payload = json as RadarScanResponse;
        setScanData(payload);
        onSignalsUpdated?.(payload.activeSignals);

        if (
          hasScannedRef.current &&
          soundEnabled &&
          payload.activeSignals.some((s) => s.isNew)
        ) {
          playGentleChime();
        }
        hasScannedRef.current = true;

        onScanCompleted?.({
          autoOpenedCount: payload.autoOpenedCount ?? 0,
          autoOpenedSymbols: payload.autoOpenedSymbols ?? [],
        });
      } catch {
        setScanError("Error de red ejecutando el escaneo.");
      } finally {
        setScanning(false);
        onScanningChange?.(false);
      }
    },
    [
      marketFilter,
      timeframes,
      minWinRatePct,
      minTrades,
      minProfitFactor,
      maxSignalAgeBars,
      sideFilter,
      soundEnabled,
      onScanCompleted,
      onSignalsUpdated,
      onScanningChange,
    ],
  );

  useEffect(() => {
    void loadWatchlist();
    void runScan();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (externalScanTrigger > 0) {
      void runScan();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalScanTrigger]);

  useEffect(() => {
    if (autoRefreshSec === 0) return;
    const id = setInterval(() => {
      void runScan();
    }, autoRefreshSec * 1000);
    return () => clearInterval(id);
  }, [autoRefreshSec, runScan]);

  const toggleTimeframe = (tf: "1h" | "4h" | "1d") => {
    setTimeframes((prev) => {
      if (prev.includes(tf)) {
        if (prev.length === 1) return prev;
        return prev.filter((x) => x !== tf);
      }
      return [...prev, tf];
    });
  };

  const handleAddWatchlistItem = async () => {
    const clean = newSymbol.trim().toUpperCase();
    if (!clean) return;
    setWatchlistError(null);
    const res = await fetch("/api/radar/watchlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ symbol: clean, market: newMarket }),
    });
    const json = await res.json();
    if (!res.ok) {
      setWatchlistError(json.error || "No se pudo agregar.");
      return;
    }
    setNewSymbol("");
    await loadWatchlist();
  };

  const handleToggleItem = async (item: WatchlistItem) => {
    await fetch("/api/radar/watchlist", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, enabled: !item.enabled }),
    });
    await loadWatchlist();
  };

  const handleDeleteItem = async (id: string) => {
    await fetch(`/api/radar/watchlist?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await loadWatchlist();
  };

  const handleSeedAllDefaults = async () => {
    const res = await fetch("/api/radar/watchlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "SEED_DEFAULTS" }),
    });
    if (res.ok) {
      const json = await res.json();
      setWatchlist(json.items ?? []);
    }
  };

  const handleFollowDemo = async (sig: RadarSignal) => {
    setOpeningKey(sig.signalKey);
    try {
      await onOpenInDemo(sig);
    } finally {
      setOpeningKey(null);
    }
  };

  const enabledCount = watchlist.filter((w) => w.enabled).length;
  const activeSignals = scanData?.activeSignals ?? [];
  const topPatterns = scanData?.topPatterns ?? [];

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 lg:px-8">
      {/* Clean Header */}
      <div className="border-b border-[var(--border-subtle)] pb-5">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Estudio de Mercado
        </h1>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Escáner de 22 patrones históricos sobre acciones, bonos del Tesoro, materias primas y cripto.
        </p>
      </div>

      {/* Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 text-xs">
            {(
              [
                ["ALL", "Todos"],
                ["USA", "Acciones & Bonos"],
                ["COMMODITIES", "Materias Primas"],
                ["CRYPTO", "Crypto"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setMarketFilter(val)}
                className={`rounded-md px-2.5 py-1.5 font-medium transition ${
                  marketFilter === val
                    ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 font-mono text-xs">
            {RADAR_TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => toggleTimeframe(tf)}
                className={`rounded-md px-2.5 py-1.5 font-medium transition ${
                  timeframes.includes(tf)
                    ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <select
            value={autoRefreshSec}
            onChange={(e) => setAutoRefreshSec(Number(e.target.value) as 0 | 120 | 300)}
            className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 text-xs text-[var(--text-primary)] outline-none"
          >
            <option value={0}>Auto: Manual</option>
            <option value={120}>Auto: 2 min</option>
            <option value={300}>Auto: 5 min</option>
          </select>

          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
              soundEnabled
                ? "border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)]"
            }`}
            title={soundEnabled ? "Sonido ON" : "Sonido OFF"}
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition ${
              showFilters
                ? "border-[var(--text-primary)] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filtros &amp; Activos ({enabledCount})
          </button>

          <button
            type="button"
            onClick={() => void runScan()}
            disabled={scanning}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)] disabled:opacity-60"
          >
            {scanning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            {scanning ? "Escaneando..." : "Escanear"}
          </button>
        </div>
      </div>

      {/* Collapsible Filters & Watchlist */}
      {showFilters && (
        <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <label className="block">
              <span className="mb-1 block text-[11px] text-[var(--text-muted)]">Dirección</span>
              <select
                value={sideFilter}
                onChange={(e) => setSideFilter(e.target.value as "ALL" | "LONG" | "SHORT")}
                className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 text-xs text-[var(--text-primary)] outline-none"
              >
                <option value="ALL">LONG &amp; SHORT</option>
                <option value="LONG">Solo LONG</option>
                <option value="SHORT">Solo SHORT</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-[var(--text-muted)]">Win Rate mín. (%)</span>
              <input
                type="number"
                min={0}
                max={95}
                value={minWinRatePct}
                onChange={(e) => setMinWinRatePct(Math.min(95, Math.max(0, Number(e.target.value) || 0)))}
                className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 font-mono text-xs text-[var(--text-primary)] outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-[var(--text-muted)]">Mín. trades (2A)</span>
              <input
                type="number"
                min={1}
                max={100}
                value={minTrades}
                onChange={(e) => setMinTrades(Math.max(1, Number(e.target.value) || 1))}
                className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 font-mono text-xs text-[var(--text-primary)] outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-[var(--text-muted)]">Profit Factor mín.</span>
              <input
                type="number"
                min={0}
                max={10}
                step={0.1}
                value={minProfitFactor}
                onChange={(e) => setMinProfitFactor(Math.max(0, Number(e.target.value) || 0))}
                className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 font-mono text-xs text-[var(--text-primary)] outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-[var(--text-muted)]">Antigüedad máx.</span>
              <select
                value={maxSignalAgeBars}
                onChange={(e) => setMaxSignalAgeBars(Number(e.target.value))}
                className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 text-xs text-[var(--text-primary)] outline-none"
              >
                <option value={0}>Solo última vela</option>
                <option value={1}>Últimas 2 velas</option>
                <option value={2}>Últimas 3 velas</option>
                <option value={4}>Últimas 5 velas</option>
              </select>
            </label>
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Lista de seguimiento ({enabledCount}/{watchlist.length} activos)
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleSeedAllDefaults()}
                  className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 text-[11px] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                >
                  Restaurar lista
                </button>
                <select
                  value={newMarket}
                  onChange={(e) => setNewMarket(e.target.value as MarketType)}
                  className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 text-xs text-[var(--text-primary)] outline-none"
                >
                  <option value="USA">Acciones &amp; Bonos</option>
                  <option value="COMMODITIES">Materia Prima</option>
                  <option value="CRYPTO">Crypto</option>
                </select>
                <input
                  type="text"
                  value={newSymbol}
                  onChange={(e) => setNewSymbol(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void handleAddWatchlistItem();
                  }}
                  placeholder={newMarket === "CRYPTO" ? "PEPEUSDT" : newMarket === "COMMODITIES" ? "PLATINUM" : "RIVN"}
                  className="h-8 w-28 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 font-mono text-xs text-[var(--text-primary)] outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleAddWatchlistItem()}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--cta-bg)] px-2.5 text-xs font-semibold text-[var(--cta-text)]"
                >
                  <Plus className="h-3 w-3" />
                  Sumar
                </button>
              </div>
            </div>
            {watchlistError && <p className="mb-2 text-xs text-[var(--negative)]">{watchlistError}</p>}
            <div className="flex max-h-[180px] flex-wrap gap-1.5 overflow-y-auto">
              {watchlist.map((item) => (
                <div
                  key={item.id}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[11px] ${
                    item.enabled
                      ? "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                      : "border-[var(--border-subtle)] bg-transparent text-[var(--text-muted)] line-through"
                  }`}
                >
                  <button type="button" onClick={() => void handleToggleItem(item)}>
                    {item.symbol}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteItem(item.id)}
                    className="text-[var(--text-muted)] hover:text-[var(--negative)]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Alerts */}
      {scanError && (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--negative)]/25 bg-[var(--negative-soft)] px-4 py-2.5 text-xs text-[var(--negative)]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{scanError}</span>
        </div>
      )}

      {scanData?.warnings && scanData.warnings.length > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--warning)]/25 bg-[var(--warning-soft)] px-4 py-2 text-[11px] text-[var(--warning)]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{scanData.warnings.join(" · ")}</span>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-px">
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => setSubTab("SIGNALS")}
            className={`relative pb-2.5 text-xs font-semibold transition ${
              subTab === "SIGNALS"
                ? "text-[var(--text-primary)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Señales Activas ({activeSignals.length})
            {subTab === "SIGNALS" && (
              <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-[var(--text-primary)]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab("TOP")}
            className={`relative inline-flex items-center gap-1.5 pb-2.5 text-xs font-semibold transition ${
              subTab === "TOP"
                ? "text-[var(--text-primary)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Sparkles className="h-3 w-3" />
            Ranking Histórico ({topPatterns.length})
            {subTab === "TOP" && (
              <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-[var(--text-primary)]" />
            )}
          </button>
        </div>

        {scanData && (
          <span className="pb-2 font-mono text-[11px] text-[var(--text-muted)]">
            22 patrones × {scanData.scannedPairs} activos · {(scanData.elapsedMs / 1000).toFixed(1)}s
          </span>
        )}
      </div>

      {/* Loading */}
      {scanning && !scanData && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] py-20 text-xs text-[var(--text-secondary)]">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" />
          <span>Escaneando activos con 22 patrones históricos...</span>
        </div>
      )}

      {/* Active Signals Grid */}
      {subTab === "SIGNALS" && scanData && (
        activeSignals.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] py-16 text-center">
            <ShieldCheck className="h-7 w-7 text-[var(--text-muted)]" />
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                No hay señales activas ahora mismo
              </p>
              <p className="mt-1 max-w-md text-xs text-[var(--text-secondary)]">
                Solo se muestran señales cuando un patrón profesional validado históricamente se
                dispara en las últimas velas.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setMinWinRatePct(45);
                setMinProfitFactor(0.9);
                setMaxSignalAgeBars(4);
                void runScan({ minWinRatePct: 45, minProfitFactor: 0.9, maxSignalAgeBars: 4 });
              }}
              className="h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              Ampliar filtros (WR ≥ 45%)
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {activeSignals.map((sig) => {
              const isLong = sig.side === "LONG";
              const isInPortfolio = openSymbols.has(sig.symbol.toUpperCase());
              const isOpening = openingKey === sig.signalKey;

              return (
                <div
                  key={sig.signalKey}
                  className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 transition hover:border-[var(--border-strong)]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold ${
                            isLong ? "text-[var(--positive)]" : "text-[var(--negative)]"
                          }`}
                        >
                          {isLong ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                          {sig.side}
                        </span>
                        <span className="font-mono text-sm font-bold text-[var(--text-primary)]">
                          {sig.symbol}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">
                          {sig.timeframe}
                        </span>
                      </div>
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                          GRADE_STYLE[sig.qualityGrade] ?? GRADE_STYLE.C
                        }`}
                      >
                        {sig.qualityGrade}
                      </span>
                    </div>

                    <div className="mt-3">
                      <div className="text-xs font-semibold text-[var(--text-primary)]">
                        {sig.patternName}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                        {sig.triggerReason}
                      </p>
                      <p className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] text-[var(--text-muted)]">
                        <Clock className="h-2.5 w-2.5" />
                        {fmtRelativeTime(sig.signalTime, sig.timeframe)} · Actual ${fmtPrice(sig.currentPrice)}
                      </p>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-[var(--bg-subtle)] p-2.5 font-mono text-[11px] tabular-nums">
                      <div>
                        <div className="text-[10px] text-[var(--text-muted)]">ENTRADA</div>
                        <div className="font-semibold text-[var(--text-primary)]">${fmtPrice(sig.currentPrice)}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[var(--text-muted)]">SL</div>
                        <div className="font-semibold text-[var(--negative)]">${fmtPrice(sig.stopLoss)}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[var(--text-muted)]">TP</div>
                        <div className="font-semibold text-[var(--positive)]">${fmtPrice(sig.takeProfit)}</div>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-[11px] tabular-nums">
                      <div className="flex items-center gap-2.5 font-mono">
                        <span className="text-[var(--text-muted)]">
                          WR <strong className="text-[var(--positive)]">{sig.winRatePct.toFixed(0)}%</strong>
                        </span>
                        <span className="text-[var(--text-muted)]">
                          PF <strong className="text-[var(--text-primary)]">{sig.profitFactor >= 999 ? "∞" : sig.profitFactor.toFixed(2)}</strong>
                        </span>
                        <span className="text-[var(--text-muted)]">{sig.totalTrades}t</span>
                      </div>
                      <div className="flex items-center gap-0.5">
                        {sig.recentOutcomes.map((o, idx) =>
                          o === "WON" ? (
                            <CheckCircle2 key={idx} className="h-3.5 w-3.5 text-[var(--positive)]" />
                          ) : (
                            <XCircle key={idx} className="h-3.5 w-3.5 text-[var(--negative)]" />
                          ),
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isInPortfolio || isOpening}
                      onClick={() => void handleFollowDemo(sig)}
                      className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
                        isInPortfolio
                          ? "border border-[var(--positive)]/30 bg-[var(--positive-soft)] text-[var(--positive)]"
                          : "bg-[var(--cta-bg)] text-[var(--cta-text)] hover:bg-[var(--cta-hover)] disabled:opacity-60"
                      }`}
                    >
                      {isInPortfolio ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          En Cartera
                        </>
                      ) : isOpening ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <>
                          <Wallet className="h-3.5 w-3.5" />
                          Comprar
                        </>
                      )}
                    </button>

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
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
                    >
                      <BarChart3 className="h-3.5 w-3.5" />
                      Ver Gráfico
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* Top Patterns Ranking Table */}
      {subTab === "TOP" && scanData && (
        <div className="overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs tabular-nums">
            <thead className="sticky top-0 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[11px] font-medium text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-2.5">Activo</th>
                <th className="px-3 py-2.5">Patrón</th>
                <th className="px-3 py-2.5">Grado</th>
                <th className="px-3 py-2.5 text-right">Win Rate</th>
                <th className="px-3 py-2.5 text-right">Wilson 90%</th>
                <th className="px-3 py-2.5 text-right">Trades</th>
                <th className="px-3 py-2.5 text-right">PF</th>
                <th className="px-3 py-2.5 text-right">Retorno 2A</th>
                <th className="px-4 py-2.5 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] font-mono text-[11px]">
              {topPatterns.map((p) => (
                <tr key={p.id} className="hover:bg-[var(--bg-hover)]">
                  <td className="px-4 py-2.5">
                    <span className="font-semibold text-[var(--text-primary)]">{p.symbol}</span>{" "}
                    <span className="text-[10px] text-[var(--text-muted)]">{p.timeframe}</span>
                    {p.hasActiveSignal && (
                      <span className="ml-2 rounded bg-[var(--positive-soft)] px-1.5 py-0.5 font-sans text-[9px] font-semibold text-[var(--positive)]">
                        ACTIVA
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 font-sans text-[var(--text-secondary)]">
                    {p.patternName}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                        GRADE_STYLE[p.qualityGrade] ?? GRADE_STYLE.C
                      }`}
                    >
                      {p.qualityGrade}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-[var(--positive)]">
                    {p.winRatePct.toFixed(1)}%
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--text-secondary)]">
                    {p.wilsonWinRatePct.toFixed(1)}%
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--text-secondary)]">
                    {p.totalTrades} ({p.winningTrades}G)
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--text-primary)]">
                    {p.profitFactor >= 999 ? "∞" : p.profitFactor.toFixed(2)}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-semibold ${
                      p.netReturnPct >= 0 ? "text-[var(--positive)]" : "text-[var(--negative)]"
                    }`}
                  >
                    {p.netReturnPct >= 0 ? "+" : ""}
                    {p.netReturnPct.toFixed(1)}%
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        void onViewChart({
                          symbol: p.symbol,
                          market: p.market,
                          timeframe: p.timeframe as "1h" | "4h" | "1d",
                          patternId: p.patternId,
                          patternName: p.patternName,
                        })
                      }
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 font-sans text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                    >
                      Ver Gráfico
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
