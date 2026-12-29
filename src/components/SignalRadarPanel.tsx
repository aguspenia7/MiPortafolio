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
  "A+": "border-amber-400/50 bg-amber-500/20 text-amber-200",
  A: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  B: "border-cyan-500/40 bg-cyan-500/15 text-cyan-300",
  C: "border-[#26334a] bg-[#121a2b] text-[#93a4bd]",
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
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 p-4 lg:p-6">
      {/* Minimalist Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1a2436] bg-[#0b111d] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-[#1a2436] bg-[#0d1320] p-0.5 text-xs">
            {(
              [
                ["ALL", "Todos"],
                ["USA", "Tech & USA"],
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
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "text-[#93a4bd] hover:text-[#e6edf7]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex rounded-lg border border-[#1a2436] bg-[#0d1320] p-0.5 font-mono text-xs">
            {RADAR_TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => toggleTimeframe(tf)}
                className={`rounded-md px-2.5 py-1.5 font-medium transition ${
                  timeframes.includes(tf)
                    ? "bg-cyan-500/15 text-cyan-300"
                    : "text-[#617189] hover:text-[#e6edf7]"
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <select
            value={autoRefreshSec}
            onChange={(e) => setAutoRefreshSec(Number(e.target.value) as 0 | 120 | 300)}
            className="rounded-lg border border-[#1a2436] bg-[#0d1320] px-2.5 py-1.5 text-xs text-[#cbd5e1] outline-none"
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
                ? "border-cyan-500/35 bg-cyan-500/10 text-cyan-300"
                : "border-[#1a2436] bg-[#0d1320] text-[#617189]"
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
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
              showFilters
                ? "border-cyan-500/40 bg-cyan-500/15 text-cyan-200"
                : "border-[#1a2436] bg-[#0d1320] text-[#cbd5e1] hover:border-[#26334a]"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filtros &amp; Activos ({enabledCount})
          </button>

          <button
            type="button"
            onClick={() => void runScan()}
            disabled={scanning}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-[#04110b] transition hover:bg-emerald-400 disabled:opacity-60"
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
        <div className="space-y-4 rounded-2xl border border-[#1a2436] bg-[#0b111d] p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <label className="block">
              <span className="mb-1 block text-[10px] text-[#617189]">Dirección</span>
              <select
                value={sideFilter}
                onChange={(e) => setSideFilter(e.target.value as "ALL" | "LONG" | "SHORT")}
                className="w-full rounded-lg border border-[#1a2436] bg-[#0d1320] px-2.5 py-1.5 text-xs text-[#e6edf7] outline-none"
              >
                <option value="ALL">LONG &amp; SHORT</option>
                <option value="LONG">Solo LONG</option>
                <option value="SHORT">Solo SHORT</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] text-[#617189]">Win Rate mín. (%)</span>
              <input
                type="number"
                min={0}
                max={95}
                value={minWinRatePct}
                onChange={(e) => setMinWinRatePct(Math.min(95, Math.max(0, Number(e.target.value) || 0)))}
                className="w-full rounded-lg border border-[#1a2436] bg-[#0d1320] px-2.5 py-1.5 font-mono text-xs text-[#e6edf7] outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] text-[#617189]">Mín. trades (2A)</span>
              <input
                type="number"
                min={1}
                max={100}
                value={minTrades}
                onChange={(e) => setMinTrades(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-lg border border-[#1a2436] bg-[#0d1320] px-2.5 py-1.5 font-mono text-xs text-[#e6edf7] outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] text-[#617189]">Profit Factor mín.</span>
              <input
                type="number"
                min={0}
                max={10}
                step={0.1}
                value={minProfitFactor}
                onChange={(e) => setMinProfitFactor(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-lg border border-[#1a2436] bg-[#0d1320] px-2.5 py-1.5 font-mono text-xs text-[#e6edf7] outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] text-[#617189]">Antigüedad máx.</span>
              <select
                value={maxSignalAgeBars}
                onChange={(e) => setMaxSignalAgeBars(Number(e.target.value))}
                className="w-full rounded-lg border border-[#1a2436] bg-[#0d1320] px-2.5 py-1.5 text-xs text-[#e6edf7] outline-none"
              >
                <option value={0}>Solo última vela</option>
                <option value={1}>Últimas 2 velas</option>
                <option value={2}>Últimas 3 velas</option>
                <option value={4}>Últimas 5 velas</option>
              </select>
            </label>
          </div>

          <div className="border-t border-[#1a2436] pt-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#93a4bd]">
                Watchlist 24/7 ({enabledCount}/{watchlist.length} activos)
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleSeedAllDefaults()}
                  className="rounded-lg border border-[#26334a] bg-[#0d1320] px-2.5 py-1 text-[11px] text-[#cbd5e1] hover:border-emerald-500/40 hover:text-emerald-200"
                >
                  Restaurar 60 activos
                </button>
                <select
                  value={newMarket}
                  onChange={(e) => setNewMarket(e.target.value as MarketType)}
                  className="rounded-lg border border-[#1a2436] bg-[#0d1320] px-2 py-1 text-xs text-[#e6edf7] outline-none"
                >
                  <option value="USA">Tech &amp; USA</option>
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
                  className="w-28 rounded-lg border border-[#1a2436] bg-[#0d1320] px-2.5 py-1 font-mono text-xs text-[#e6edf7] outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleAddWatchlistItem()}
                  className="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-2.5 py-1 text-xs font-semibold text-[#041318] hover:bg-cyan-400"
                >
                  <Plus className="h-3 w-3" />
                  Sumar
                </button>
              </div>
            </div>
            {watchlistError && <p className="mb-2 text-xs text-rose-400">{watchlistError}</p>}
            <div className="max-h-[180px] flex flex-wrap gap-1.5 overflow-y-auto">
              {watchlist.map((item) => (
                <div
                  key={item.id}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 font-mono text-[11px] ${
                    item.enabled
                      ? item.market === "CRYPTO"
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                        : item.market === "COMMODITIES"
                          ? "border-amber-500/30 bg-amber-500/10 text-amber-200"
                          : "border-cyan-500/30 bg-cyan-500/10 text-cyan-200"
                      : "border-[#1a2436] bg-[#0d1320] text-[#617189] line-through"
                  }`}
                >
                  <button type="button" onClick={() => void handleToggleItem(item)}>
                    {item.symbol}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteItem(item.id)}
                    className="text-[#617189] hover:text-rose-400"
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
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{scanError}</span>
        </div>
      )}

      {scanData?.warnings && scanData.warnings.length > 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-[11px] text-amber-200">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span className="truncate">{scanData.warnings.join(" · ")}</span>
        </div>
      )}

      {/* Clean Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab("SIGNALS")}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              subTab === "SIGNALS"
                ? "border border-[#26334a] bg-[#121a2b] text-[#e6edf7]"
                : "text-[#617189] hover:text-[#cbd5e1]"
            }`}
          >
            Señales Activas ({activeSignals.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("TOP")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              subTab === "TOP"
                ? "border border-[#26334a] bg-[#121a2b] text-[#e6edf7]"
                : "text-[#617189] hover:text-[#cbd5e1]"
            }`}
          >
            <Sparkles className="h-3 w-3 text-cyan-400" />
            Ranking Histórico ({topPatterns.length})
          </button>
        </div>

        {scanData && (
          <span className="font-mono text-[11px] text-[#617189]">
            22 patrones × {scanData.scannedPairs} activos · {(scanData.elapsedMs / 1000).toFixed(1)}s
          </span>
        )}
      </div>

      {/* Loading */}
      {scanning && !scanData && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#1a2436] bg-[#0b111d] py-20 text-xs text-[#93a4bd]">
          <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
          <span>Escaneando 60 activos 24/7 con 22 patrones profesionales...</span>
        </div>
      )}

      {/* Active Signals Grid */}
      {subTab === "SIGNALS" && scanData && (
        activeSignals.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[#26334a] bg-[#0b111d] py-16 text-center">
            <ShieldCheck className="h-8 w-8 text-[#334155]" />
            <div>
              <p className="text-sm font-medium text-[#e6edf7]">
                No hay señales activas ahora mismo
              </p>
              <p className="mt-1 max-w-md text-xs text-[#617189]">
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
              className="rounded-xl border border-[#26334a] bg-[#0d1320] px-3.5 py-2 text-xs font-medium text-[#cbd5e1] hover:border-cyan-500/40 hover:text-cyan-200"
            >
              Ampliar filtros (WR ≥ 45%)
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
            {activeSignals.map((sig) => {
              const isLong = sig.side === "LONG";
              const isInPortfolio = openSymbols.has(sig.symbol.toUpperCase());
              const isOpening = openingKey === sig.signalKey;
              const is247 = sig.liveVenue !== "YAHOO_MARKET";

              return (
                <div
                  key={sig.signalKey}
                  className={`flex flex-col justify-between rounded-2xl border bg-[#0b111d] p-4 transition ${
                    sig.isNew
                      ? "border-emerald-500/60 shadow-lg shadow-emerald-500/10"
                      : "border-[#1a2436] hover:border-[#26334a]"
                  }`}
                >
                  <div>
                    {/* Header */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10px] font-bold ${
                            isLong
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          {isLong ? (
                            <TrendingUp className="h-3 w-3" />
                          ) : (
                            <TrendingDown className="h-3 w-3" />
                          )}
                          {sig.side}
                        </span>
                        <span className="font-mono text-sm font-bold text-[#e6edf7]">
                          {sig.symbol}
                        </span>
                        <span className="font-mono text-[11px] text-cyan-400">
                          {sig.timeframe}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            GRADE_STYLE[sig.qualityGrade] ?? GRADE_STYLE.C
                          }`}
                          title={`Score cuantitativo ${sig.signalScore}/100`}
                        >
                          {sig.qualityGrade} · x{sig.recommendedLeverage}
                        </span>
                      </div>

                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#617189]">
                        <Clock className="h-2.5 w-2.5" />
                        {sig.barsAgo === 0 ? "Ahora" : `-${sig.barsAgo}v`}
                      </span>
                    </div>

                    {/* Pattern */}
                    <div className="mt-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#e6edf7]">
                          {sig.patternName}
                        </span>
                        {is247 && (
                          <span className="shrink-0 rounded bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[9px] text-cyan-300">
                            24/7 Perp
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#93a4bd]">{sig.triggerReason}</p>
                      <p className="mt-1 font-mono text-[10px] text-[#617189]">
                        {fmtRelativeTime(sig.signalTime, sig.timeframe)} · Actual $
                        {fmtPrice(sig.currentPrice)}
                      </p>
                    </div>

                    {/* Levels */}
                    <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-[#1a2436] bg-[#080d17] p-2.5 font-mono text-[11px] tabular-nums">
                      <div>
                        <div className="text-[9px] text-[#617189]">ENTRADA</div>
                        <div className="font-semibold text-[#e6edf7]">
                          ${fmtPrice(sig.currentPrice)}
                        </div>
                        <div className="text-[9px] text-cyan-300">R:R {sig.riskRewardRatio}x</div>
                      </div>
                      <div>
                        <div className="text-[9px] text-[#617189]">SL</div>
                        <div className="font-semibold text-rose-300">
                          ${fmtPrice(sig.stopLoss)}
                        </div>
                        <div className="text-[9px] text-rose-400">-{sig.stopLossPct.toFixed(1)}%</div>
                      </div>
                      <div>
                        <div className="text-[9px] text-[#617189]">TP</div>
                        <div className="font-semibold text-emerald-300">
                          ${fmtPrice(sig.takeProfit)}
                        </div>
                        <div className="text-[9px] text-emerald-400">
                          +{sig.takeProfitPct.toFixed(1)}%
                        </div>
                      </div>
                    </div>

                    {/* Historical Proof */}
                    <div className="mt-3 flex items-center justify-between text-[11px] tabular-nums">
                      <div className="flex flex-wrap items-center gap-2.5 font-mono">
                        <span>
                          <span className="text-[#617189]">WR </span>
                          <strong className="text-emerald-400">{sig.winRatePct.toFixed(0)}%</strong>
                        </span>
                        <span>
                          <span className="text-[#617189]">PF </span>
                          <strong className="text-[#e6edf7]">
                            {sig.profitFactor >= 999 ? "∞" : sig.profitFactor.toFixed(2)}
                          </strong>
                        </span>
                        <span className="text-[#617189]">{sig.totalTrades}t</span>
                        {sig.consistentBothYears && (
                          <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300">
                            2A ✓
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5">
                        {sig.recentOutcomes.map((o, idx) =>
                          o === "WON" ? (
                            <CheckCircle2 key={idx} className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <XCircle key={idx} className="h-3.5 w-3.5 text-rose-400" />
                          ),
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Clean 2-action footer */}
                  <div className="mt-3.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isInPortfolio || isOpening}
                      onClick={() => void handleFollowDemo(sig)}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                        isInPortfolio
                          ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                          : "bg-emerald-500 text-[#04110b] hover:bg-emerald-400 disabled:opacity-60"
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
                          Seguir x{sig.recommendedLeverage}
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
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#1f2b40] bg-[#0d1320] py-2 text-xs font-medium text-[#cbd5e1] transition hover:border-cyan-500/40 hover:text-cyan-200"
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
        <div className="overflow-auto rounded-2xl border border-[#1a2436] bg-[#0b111d]">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs tabular-nums">
            <thead className="sticky top-0 bg-[#0d1320] text-[10px] uppercase tracking-wider text-[#617189]">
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
            <tbody className="divide-y divide-[#1a2436]/70 font-mono text-[11px]">
              {topPatterns.map((p) => (
                <tr key={p.id} className="hover:bg-[#121a2b]/60">
                  <td className="px-4 py-2.5">
                    <span className="font-semibold text-[#e6edf7]">{p.symbol}</span>{" "}
                    <span className="text-[10px] text-cyan-400">{p.timeframe}</span>
                    <span className={`ml-1.5 text-[10px] ${p.side === "LONG" ? "text-emerald-400" : "text-rose-400"}`}>
                      {p.side === "LONG" ? "L" : "S"}
                    </span>
                    {p.hasActiveSignal && (
                      <span className="ml-2 rounded bg-emerald-500/20 px-1.5 py-0.5 font-sans text-[9px] font-bold text-emerald-300">
                        ACTIVA
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 font-sans text-[#cbd5e1]">
                    {p.patternName}
                    {p.consistentBothYears && (
                      <span className="ml-1.5 rounded bg-emerald-500/10 px-1 py-0.5 font-mono text-[9px] text-emerald-300">
                        2A✓
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                        GRADE_STYLE[p.qualityGrade] ?? GRADE_STYLE.C
                      }`}
                    >
                      {p.qualityGrade} · x{p.recommendedLeverage}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-emerald-400">
                    {p.winRatePct.toFixed(1)}%
                  </td>
                  <td className="px-3 py-2.5 text-right text-cyan-300">
                    {p.wilsonWinRatePct.toFixed(1)}%
                  </td>
                  <td className="px-3 py-2.5 text-right text-[#93a4bd]">
                    {p.totalTrades} ({p.winningTrades}G)
                  </td>
                  <td className="px-3 py-2.5 text-right text-[#e6edf7]">
                    {p.profitFactor >= 999 ? "∞" : p.profitFactor.toFixed(2)}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-semibold ${
                      p.netReturnPct >= 0 ? "text-emerald-400" : "text-rose-400"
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
                      className="rounded-lg border border-[#1f2b40] bg-[#0d1320] px-2.5 py-1 font-sans text-[10px] font-medium text-[#cbd5e1] hover:border-cyan-500/40 hover:text-cyan-200"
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
