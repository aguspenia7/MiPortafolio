"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArgentinaMacroData,
  CurrencyMode,
  findCclForDate,
  formatArs,
  formatUsdExact,
} from "@/lib/argentina/cedears";
import type {
  SimulatedChartEvent,
  SimulatedPortfolioTrade,
  SimulationEquityPoint,
} from "@/lib/portfolio/simulator";
import type { ProExecutionThesis } from "@/lib/portfolio/opportunities";
import { getAssetProfile } from "@/lib/portfolio/fundamentals";
import { AssetLogo } from "./AssetLogo";

export interface ChartTradeEvent {
  id: string;
  tradeKey: string;
  symbol: string;
  side: "BUY" | "SELL";
  date: string;
  equity: number;
  price: number;
  reason: string;
  proThesis?: ProExecutionThesis;
  pnlUsd?: number;
  pnlPct?: number;
  trade: SimulatedPortfolioTrade;
  curveIdx: number;
  stackOffsetPx: number;
}

export function makeTradeKey(t: SimulatedPortfolioTrade, idx: number): string {
  return `${t.symbol}|${t.entryDate}|${t.exitDate}|${idx}`;
}

export function getTradeExitReasonLabel(
  reason: SimulatedPortfolioTrade["exitReason"],
  isYearToDate = false,
): string {
  switch (reason) {
    case "ROTATION":
      return "Rotación trimestral (+20 pts)";
    case "PARTIAL_TRIM":
      return "Recorte por sobrepeso (20%)";
    case "STRUCTURAL_EXIT":
      return "Salida por deterioro estructural";
    case "YEAR_END":
      return isYearToDate ? "En cartera hoy" : "Mantenida al 31/12";
    case "END_OF_DATA":
      return "En cartera hoy";
    case "TP":
      return "Toma de ganancia";
    case "SL":
      return "Stop de protección";
    case "TRAILING_SL":
      return "Stop dinámico de ganancia";
    case "STRATEGY_EXIT":
      return "Rotación por estrategia";
    default:
      return reason;
  }
}

function fmtUsd(v: number): string {
  return `$${Math.abs(v).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtSignedPct(v: number): string {
  return `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`;
}

function parseDateMs(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return Date.UTC(y || 1970, (m || 1) - 1, d || 1);
}

function findNearestCurveIndex(
  curve: SimulationEquityPoint[],
  dateStr: string,
): number {
  if (curve.length === 0) return -1;
  const exact = curve.findIndex((p) => p.date === dateStr);
  if (exact >= 0) return exact;

  const target = parseDateMs(dateStr);
  let bestIdx = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < curve.length; i++) {
    const diff = Math.abs(parseDateMs(curve[i].date) - target);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function buildChartTradeEvents(params: {
  equityCurve: SimulationEquityPoint[];
  trades: SimulatedPortfolioTrade[];
  chartEvents?: SimulatedChartEvent[];
  isYearToDate?: boolean;
  symbolFilter?: string;
  maxMarkers?: number;
}): {
  events: ChartTradeEvent[];
  totalBuys: number;
  totalSells: number;
  eventsByDate: Map<string, ChartTradeEvent[]>;
} {
  const {
    equityCurve,
    trades,
    chartEvents,
    isYearToDate = false,
    symbolFilter = "ALL",
    maxMarkers = 36,
  } = params;

  if (equityCurve.length === 0 || (trades.length === 0 && (!chartEvents || chartEvents.length === 0))) {
    return { events: [], totalBuys: 0, totalSells: 0, eventsByDate: new Map() };
  }

  const raw: ChartTradeEvent[] = [];
  let totalBuys = 0;
  let totalSells = 0;

  if (chartEvents && chartEvents.length > 0) {
    // Map each symbol to its primary trade entry so clicking any logo highlights its row below
    const keyBySymbol = new Map<string, { key: string; trade: SimulatedPortfolioTrade }>();
    trades.forEach((t, idx) => {
      if (!keyBySymbol.has(t.symbol)) {
        keyBySymbol.set(t.symbol, { key: makeTradeKey(t, idx), trade: t });
      }
    });

    const minDate = equityCurve[0].date;
    const maxDate = equityCurve[equityCurve.length - 1].date;

    for (const ce of chartEvents) {
      if (symbolFilter !== "ALL" && ce.symbol !== symbolFilter) continue;
      if (ce.date < minDate || ce.date > maxDate) continue;
      const idx = findNearestCurveIndex(equityCurve, ce.date);
      if (idx < 0) continue;

      const matched = keyBySymbol.get(ce.symbol);
      const fallbackTrade: SimulatedPortfolioTrade = matched?.trade ?? {
        symbol: ce.symbol,
        assetClass: "STOCK",
        entryDate: ce.date,
        exitDate: ce.date,
        entryPrice: ce.price,
        exitPrice: ce.price,
        investedUsd: ce.amountUsd,
        pnlUsd: ce.pnlUsd ?? 0,
        pnlPct: ce.pnlPct ?? 0,
        dividendUsd: 0,
        dividendPct: 0,
        holdingDays: 1,
        entryReason: ce.reason,
        exitReason: "YEAR_END",
      };

      const isBuy = ce.side === "BUY";
      if (isBuy) totalBuys += 1;
      else totalSells += 1;

      raw.push({
        id: ce.id,
        tradeKey: matched?.key ?? `${ce.symbol}|${ce.date}`,
        symbol: ce.symbol,
        side: ce.side,
        date: equityCurve[idx].date,
        equity: equityCurve[idx].strategyEquity,
        price: ce.price,
        reason: isBuy
          ? ce.reason
          : getTradeExitReasonLabel(
              ce.reason as SimulatedPortfolioTrade["exitReason"],
              isYearToDate,
            ),
        proThesis: ce.proThesis,
        pnlUsd: ce.pnlUsd,
        pnlPct: ce.pnlPct,
        trade: fallbackTrade,
        curveIdx: idx,
        stackOffsetPx: isBuy ? -26 : 26,
      });
    }
  } else {
    trades.forEach((t, idx) => {
      if (symbolFilter !== "ALL" && t.symbol !== symbolFilter) return;
      const key = makeTradeKey(t, idx);

      const buyIdx = findNearestCurveIndex(equityCurve, t.entryDate);
      if (buyIdx >= 0) {
        totalBuys += 1;
        raw.push({
          id: `${key}|BUY`,
          tradeKey: key,
          symbol: t.symbol,
          side: "BUY",
          date: equityCurve[buyIdx].date,
          equity: equityCurve[buyIdx].strategyEquity,
          price: t.entryPrice,
          reason: t.entryReason,
          proThesis: t.entryProThesis,
          trade: t,
          curveIdx: buyIdx,
          stackOffsetPx: -26,
        });
      }

      const isRealSale = t.exitReason !== "YEAR_END" && t.exitReason !== "END_OF_DATA";
      if (isRealSale) {
        const sellIdx = findNearestCurveIndex(equityCurve, t.exitDate);
        if (sellIdx >= 0) {
          totalSells += 1;
          raw.push({
            id: `${key}|SELL`,
            tradeKey: key,
            symbol: t.symbol,
            side: "SELL",
            date: equityCurve[sellIdx].date,
            equity: equityCurve[sellIdx].strategyEquity,
            price: t.exitPrice,
            reason: getTradeExitReasonLabel(t.exitReason, isYearToDate),
            proThesis: t.exitProThesis,
            pnlUsd: t.pnlUsd,
            pnlPct: t.pnlPct,
            trade: t,
            curveIdx: sellIdx,
            stackOffsetPx: 26,
          });
        }
      }
    });
  }

  // Always populate tooltip lookup with ALL events even if markers are capped
  const eventsByDate = new Map<string, ChartTradeEvent[]>();
  for (const ev of raw) {
    const arr = eventsByDate.get(ev.date) ?? [];
    arr.push(ev);
    eventsByDate.set(ev.date, arr);
  }

  // De-clutter when unfiltered and too many trades exist
  let shown = raw;
  if (symbolFilter === "ALL" && raw.length > maxMarkers) {
    const sells = raw.filter((e) => e.side === "SELL");
    const buys = raw
      .filter((e) => e.side === "BUY")
      .sort((a, b) => (b.trade.investedUsd || 0) - (a.trade.investedUsd || 0));
    const remaining = Math.max(0, maxMarkers - sells.length);
    shown = [...sells, ...buys.slice(0, remaining)];
  }

  shown.sort((a, b) => a.curveIdx - b.curveIdx || (a.side === "BUY" ? -1 : 1));

  // Smart vertical stacking so nearby logos never collide
  const buyCluster: Array<{ idx: number; tier: number }> = [];
  const sellCluster: Array<{ idx: number; tier: number }> = [];
  const minGapBars = Math.max(2, Math.floor(equityCurve.length / 40));

  for (const ev of shown) {
    const bucket = ev.side === "BUY" ? buyCluster : sellCluster;
    const usedTiers = new Set(
      bucket
        .filter((item) => Math.abs(ev.curveIdx - item.idx) <= minGapBars)
        .map((item) => item.tier),
    );
    let tier = 0;
    while (usedTiers.has(tier) && tier < 3) tier += 1;
    bucket.push({ idx: ev.curveIdx, tier });

    const step = 28 + tier * 24;
    ev.stackOffsetPx = ev.side === "BUY" ? -step : step;
  }

  return { events: shown, totalBuys, totalSells, eventsByDate };
}

interface TradeAnnotatedEquityChartProps {
  equityCurve: SimulationEquityPoint[];
  trades: SimulatedPortfolioTrade[];
  chartEvents?: SimulatedChartEvent[];
  strategyLabel: string;
  height?: number;
  isYearToDate?: boolean;
  symbolFilter?: string;
  selectedTradeKey?: string | null;
  simpleMode?: boolean;
  proMode?: boolean;
  currencyMode?: CurrencyMode;
  argMacro?: ArgentinaMacroData | null;
  onSelectTrade?: (tradeKey: string, trade: SimulatedPortfolioTrade) => void;
}

export function TradeAnnotatedEquityChart({
  equityCurve,
  trades,
  chartEvents,
  strategyLabel,
  height = 280,
  isYearToDate = false,
  symbolFilter = "ALL",
  selectedTradeKey = null,
  simpleMode = false,
  proMode = false,
  currencyMode = "USD",
  argMacro = null,
  onSelectTrade,
}: TradeAnnotatedEquityChartProps) {
  const isArs = currencyMode === "ARS" && argMacro !== null;
  const [zoomRange, setZoomRange] = useState<[number, number] | null>(null);
  const [dragStartDate, setDragStartDate] = useState<string | null>(null);
  const [dragEndDate, setDragEndDate] = useState<string | null>(null);
  const [hoveredEventId, setHoveredEventId] = useState<string | null>(null);
  const chartWrapRef = useRef<HTMLDivElement | null>(null);

  // Reset zoom if underlying dataset changes substantially (e.g. switched portfolio or 1A/2A/3A)
  const curveSignature = `${equityCurve[0]?.date ?? ""}|${equityCurve[equityCurve.length - 1]?.date ?? ""}|${equityCurve.length}`;
  useEffect(() => {
    setZoomRange(null);
    setDragStartDate(null);
    setDragEndDate(null);
  }, [curveSignature]);

  const minWindow = Math.min(12, Math.max(4, equityCurve.length));

  // TradingView-style mouse-wheel zoom centered on cursor position
  useEffect(() => {
    const el = chartWrapRef.current;
    if (!el || equityCurve.length <= minWindow) return;

    const handleWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) < 2) return;
      e.preventDefault();
      e.stopPropagation();

      const rect = el.getBoundingClientRect();
      const rawRatio = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
      const anchor = Math.max(0.05, Math.min(0.95, rawRatio));

      setZoomRange((prev) => {
        const curStart = prev ? prev[0] : 0;
        const curEnd = prev ? prev[1] : equityCurve.length - 1;
        const curSpan = curEnd - curStart + 1;
        const factor = e.deltaY < 0 ? 0.78 : 1.28;
        const nextSpan = Math.max(
          minWindow,
          Math.min(equityCurve.length, Math.round(curSpan * factor)),
        );
        if (nextSpan >= equityCurve.length) return null;

        const anchorIdx = curStart + Math.round(curSpan * anchor);
        let nextStart = anchorIdx - Math.round(nextSpan * anchor);
        let nextEnd = nextStart + nextSpan - 1;
        if (nextStart < 0) {
          nextStart = 0;
          nextEnd = nextSpan - 1;
        } else if (nextEnd >= equityCurve.length) {
          nextEnd = equityCurve.length - 1;
          nextStart = Math.max(0, nextEnd - nextSpan + 1);
        }
        return [nextStart, nextEnd];
      });
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [equityCurve.length, minWindow]);

  // Enrich full curve with exact real daily CCL so ARS values match Year Cards to the exact peso
  const enrichedCurve = useMemo(() => {
    const fallbackCcl = argMacro?.live.ccl && argMacro.live.ccl > 0 ? argMacro.live.ccl : 1;
    let prevContribUsd = 0;
    let cumContribArs = 0;
    return equityCurve.map((pt, idx) => {
      const isLastYtd = isYearToDate && idx === equityCurve.length - 1;
      const dayCcl = isArs && argMacro
        ? isLastYtd
          ? fallbackCcl
          : findCclForDate(argMacro.cclHistory, pt.date, fallbackCcl)
        : 1;

      const curContribUsd = pt.contributedUsd ?? 0;
      let plotContributed: number | undefined;
      if (curContribUsd > 0) {
        if (isArs) {
          const deltaUsd = Math.max(0, curContribUsd - prevContribUsd);
          if (idx === 0 || deltaUsd > 0) {
            cumContribArs += (idx === 0 ? curContribUsd : deltaUsd) * dayCcl;
          }
          plotContributed = cumContribArs;
        } else {
          plotContributed = curContribUsd;
        }
        prevContribUsd = curContribUsd;
      }

      return {
        ...pt,
        dayCcl,
        plotStrategyEquity: isArs ? pt.strategyEquity * dayCcl : pt.strategyEquity,
        plotBuyAndHoldEquity: isArs ? pt.buyAndHoldEquity * dayCcl : pt.buyAndHoldEquity,
        plotContributed,
      };
    });
  }, [equityCurve, isArs, argMacro, isYearToDate]);

  const visibleCurve = useMemo(() => {
    if (!zoomRange || enrichedCurve.length < 4) return enrichedCurve;
    const s = Math.max(0, Math.min(enrichedCurve.length - 2, zoomRange[0]));
    const e = Math.max(s + 1, Math.min(enrichedCurve.length - 1, zoomRange[1]));
    return enrichedCurve.slice(s, e + 1);
  }, [enrichedCurve, zoomRange]);

  const hasContributedLine = useMemo(
    () => visibleCurve.some((p) => (p.contributedUsd ?? 0) > 0),
    [visibleCurve],
  );

  const { events: rawEvents, totalBuys, totalSells, eventsByDate } = useMemo(
    () =>
      buildChartTradeEvents({
        equityCurve: visibleCurve,
        trades,
        chartEvents,
        isYearToDate,
        symbolFilter,
        maxMarkers: zoomRange ? 60 : 36,
      }),
    [visibleCurve, trades, chartEvents, isYearToDate, symbolFilter, zoomRange],
  );

  const events = useMemo(() => {
    if (!isArs) return rawEvents;
    return rawEvents.map((ev) => {
      const pt = visibleCurve[ev.curveIdx];
      return pt ? { ...ev, equity: pt.plotStrategyEquity } : ev;
    });
  }, [rawEvents, isArs, visibleCurve]);

  const isZoomed = zoomRange !== null;

  const applyZoom = (nextStart: number, nextEnd: number) => {
    if (equityCurve.length <= minWindow) return;
    const s = Math.max(0, Math.min(equityCurve.length - minWindow, nextStart));
    const e = Math.max(s + minWindow - 1, Math.min(equityCurve.length - 1, nextEnd));
    if (s === 0 && e === equityCurve.length - 1) {
      setZoomRange(null);
    } else {
      setZoomRange([s, e]);
    }
  };

  const handleZoomIn = () => {
    const curStart = zoomRange ? zoomRange[0] : 0;
    const curEnd = zoomRange ? zoomRange[1] : equityCurve.length - 1;
    const span = curEnd - curStart + 1;
    if (span <= minWindow) return;
    const nextSpan = Math.max(minWindow, Math.round(span * 0.55));
    const center = Math.round((curStart + curEnd) / 2);
    const half = Math.floor(nextSpan / 2);
    applyZoom(center - half, center + half);
  };

  const handleZoomOut = () => {
    if (!zoomRange) return;
    const span = zoomRange[1] - zoomRange[0] + 1;
    const nextSpan = Math.min(equityCurve.length, Math.round(span * 1.65));
    if (nextSpan >= equityCurve.length) {
      setZoomRange(null);
      return;
    }
    const center = Math.round((zoomRange[0] + zoomRange[1]) / 2);
    const half = Math.floor(nextSpan / 2);
    applyZoom(center - half, center + half);
  };

  const handlePan = (direction: -1 | 1) => {
    if (!zoomRange) return;
    const span = zoomRange[1] - zoomRange[0] + 1;
    const shift = Math.max(3, Math.round(span * 0.35)) * direction;
    let s = zoomRange[0] + shift;
    let e = zoomRange[1] + shift;
    if (s < 0) {
      s = 0;
      e = Math.min(equityCurve.length - 1, span - 1);
    } else if (e >= equityCurve.length) {
      e = equityCurve.length - 1;
      s = Math.max(0, e - span + 1);
    }
    setZoomRange([s, e]);
  };

  const handleZoomStart = () => {
    const targetSpan = Math.min(equityCurve.length, Math.max(minWindow, 65));
    applyZoom(0, targetSpan - 1);
  };

  const handleMouseUp = () => {
    if (dragStartDate && dragEndDate && dragStartDate !== dragEndDate) {
      const i1 = equityCurve.findIndex((p) => p.date === dragStartDate);
      const i2 = equityCurve.findIndex((p) => p.date === dragEndDate);
      if (i1 >= 0 && i2 >= 0) {
        applyZoom(Math.min(i1, i2), Math.max(i1, i2));
      }
    }
    setDragStartDate(null);
    setDragEndDate(null);
  };

  if (equityCurve.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-xs text-[var(--text-muted)]"
        style={{ height }}
      >
        Sin datos de simulación disponibles.
      </div>
    );
  }

  const capped = symbolFilter === "ALL" && totalBuys + totalSells > events.length;

  return (
    <div className="w-full select-none">
      {/* Marker legend + Zoom/Pan controls */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-[#10b981] bg-[#10b981]/15 text-[7px] font-bold text-[#10b981]">
              C
            </span>
            <span>{simpleMode ? `Compras (${totalBuys})` : `Compra (${totalBuys})`}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-[#ef4444] bg-[#ef4444]/15 text-[7px] font-bold text-[#ef4444]">
              V
            </span>
            <span>{simpleMode ? `Ventas (${totalSells})` : `Venta / Rotación (${totalSells})`}</span>
          </span>
          {symbolFilter !== "ALL" && (
            <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-primary)]">
              Filtrado: {symbolFilter}
            </span>
          )}
        </div>

        {/* Zoom Toolbar */}
        {equityCurve.length > 16 && (
          <div className="flex flex-wrap items-center gap-1">
            {!simpleMode && (
              <button
                type="button"
                onClick={handleZoomStart}
                title="Zoom a los primeros 3 meses (donde suelen agruparse las compras iniciales)"
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                Inicio (3M)
              </button>
            )}
            <button
              type="button"
              onClick={handleZoomIn}
              title="Acercar"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              <ZoomIn className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={!isZoomed}
              title="Alejar"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-35"
            >
              <ZoomOut className="h-3 w-3" />
            </button>
            {isZoomed && (
              <>
                <button
                  type="button"
                  onClick={() => handlePan(-1)}
                  title="Mover izquierda"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handlePan(1)}
                  title="Mover derecha"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomRange(null)}
                  title="Ver todo el período"
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-card)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--text-primary)]"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Todo
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="mb-1.5 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
        <span>
          {simpleMode
            ? isZoomed
              ? "Zoom activo · ruedita para alejar"
              : "Usá la ruedita para hacer zoom"
            : isZoomed
              ? `Zoom: ${visibleCurve[0]?.date} → ${visibleCurve[visibleCurve.length - 1]?.date} (usá la ruedita para alejar)`
              : "Usá la ruedita del mouse o arrastrá sobre el gráfico para hacer zoom (tipo TradingView)"}
        </span>
        <span className="hidden sm:inline">
          {simpleMode
            ? "Tocá un logo para ver la empresa"
            : capped
              ? `Mostrando ${events.length} de ${totalBuys + totalSells} marcas`
              : "Tocá cualquier logo para ver el detalle"}
        </span>
      </div>

      <div ref={chartWrapRef} style={{ height }} className="w-full cursor-crosshair">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={visibleCurve}
            margin={{ top: 44, right: 20, left: 4, bottom: 30 }}
            onMouseDown={(state) => {
              if (state && typeof state.activeLabel === "string") {
                setDragStartDate(state.activeLabel);
                setDragEndDate(state.activeLabel);
              }
            }}
            onMouseMove={(state) => {
              if (dragStartDate && state && typeof state.activeLabel === "string") {
                setDragEndDate(state.activeLabel);
              }
            }}
            onMouseUp={handleMouseUp}
            onMouseLeave={() => {
              if (dragStartDate) handleMouseUp();
            }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="var(--chart-grid)"
              vertical={false}
            />
            <XAxis
              dataKey="date"
              stroke="var(--text-muted)"
              fontSize={11}
              tickLine={false}
              axisLine={false}
              minTickGap={48}
            />
            <YAxis
              stroke="var(--text-muted)"
              fontSize={11}
              tickLine={false}
              axisLine={false}
              domain={["auto", "auto"]}
              padding={{ top: 28, bottom: 28 }}
              tickFormatter={(v: number) =>
                isArs
                  ? v >= 1_000_000
                    ? `$${(v / 1_000_000).toFixed(1)}M`
                    : `$${(v / 1000).toFixed(0)}k`
                  : `US$${(v / 1000).toFixed(1)}k`
              }
              width={isArs ? 62 : 66}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const pt = payload[0].payload as typeof visibleCurve[number];
                const dayEvents = eventsByDate.get(pt.date) ?? [];
                if (simpleMode) {
                  return (
                    <div className="max-w-[270px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 py-2.5 text-[11px] shadow-lg">
                      <div className="font-mono text-[10px] text-[var(--text-muted)]">
                        {pt.date}
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-3">
                        <span className="text-[var(--text-secondary)]">Tu cartera</span>
                        <span className="text-right font-mono text-xs font-bold text-[var(--text-primary)]">
                          {isArs ? (
                            <>
                              {formatArs(pt.plotStrategyEquity)}
                              <span className="block text-[10px] font-medium text-[var(--text-muted)]">
                                ({formatUsdExact(pt.strategyEquity)})
                              </span>
                            </>
                          ) : (
                            formatUsdExact(pt.strategyEquity)
                          )}
                        </span>
                      </div>
                      {pt.contributedUsd !== undefined && pt.contributedUsd > 0 && (
                        <div className="mt-1 flex items-baseline justify-between gap-3">
                          <span className="text-[var(--text-muted)]">Aportaste</span>
                          <span className="text-right font-mono text-[11px] font-medium text-[var(--text-secondary)]">
                            {isArs && pt.plotContributed !== undefined
                              ? `${formatArs(pt.plotContributed)} (${formatUsdExact(pt.contributedUsd, 0)})`
                              : formatUsdExact(pt.contributedUsd, 0)}
                          </span>
                        </div>
                      )}
                      {dayEvents.length > 0 && (
                        <div className="mt-2 space-y-1.5 border-t border-[var(--border-subtle)] pt-2">
                          {dayEvents.slice(0, 3).map((ev) => {
                            const isBuy = ev.side === "BUY";
                            const companyName = getAssetProfile(ev.symbol).companyName;
                            return (
                              <div key={ev.id} className="flex items-center gap-2">
                                <AssetLogo
                                  symbol={ev.symbol}
                                  size="xs"
                                  className={`rounded-full border-2 p-[1px] ${
                                    isBuy ? "border-[#10b981]" : "border-[#ef4444]"
                                  }`}
                                />
                                <div className="min-w-0 flex-1 leading-tight">
                                  <div className="truncate text-[11px] font-semibold text-[var(--text-primary)]">
                                    {isBuy ? `Compró ${companyName}` : `Vendió ${companyName}`}
                                  </div>
                                </div>
                                {!isBuy && ev.pnlPct !== undefined && (
                                  <span
                                    className={`shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ${
                                      (ev.pnlUsd ?? 0) >= 0
                                        ? "bg-[var(--positive-soft)] text-[var(--positive)]"
                                        : "bg-[var(--negative-soft)] text-[var(--negative)]"
                                    }`}
                                  >
                                    {fmtSignedPct(ev.pnlPct)}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                          {dayEvents.length > 3 && (
                            <div className="text-[10px] text-[var(--text-muted)]">
                              +{dayEvents.length - 3} movimiento(s) más ese día
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                }
                return (
                  <div className={`${proMode ? "max-w-[350px]" : "max-w-[290px]"} rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 py-2 font-mono text-[11px] shadow-lg`}>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {pt.date}
                      {isArs ? ` · CCL $${pt.dayCcl.toLocaleString("es-AR", { maximumFractionDigits: 0 })}` : ""}
                    </div>
                    <div className="mt-1 font-semibold text-[var(--text-primary)]">
                      Cartera:{" "}
                      {isArs
                        ? `${formatArs(pt.plotStrategyEquity)} (${formatUsdExact(pt.strategyEquity)})`
                        : formatUsdExact(pt.strategyEquity)}
                    </div>
                    <div className="text-[var(--text-secondary)]">
                      Buy &amp; Hold:{" "}
                      {isArs
                        ? `${formatArs(pt.plotBuyAndHoldEquity)} (${formatUsdExact(pt.buyAndHoldEquity)})`
                        : formatUsdExact(pt.buyAndHoldEquity)}
                    </div>
                    {pt.contributedUsd !== undefined && pt.contributedUsd > 0 && (
                      <div className="text-[var(--text-muted)]">
                        Aportado:{" "}
                        {isArs && pt.plotContributed !== undefined
                          ? `${formatArs(pt.plotContributed)} (${formatUsdExact(pt.contributedUsd, 0)})`
                          : formatUsdExact(pt.contributedUsd, 0)}
                      </div>
                    )}
                    <div className="mt-0.5 text-[var(--text-muted)]">
                      Liquidez: {pt.cashPct.toFixed(0)}% ({pt.openPositions} abiertas)
                    </div>
                    {pt.cashEventSummary && (
                      <div className="mt-1 font-sans text-[10px] font-medium text-[#10b981]">
                        {pt.cashEventSummary}
                      </div>
                    )}

                    {dayEvents.length > 0 && (
                      <div className="mt-2 space-y-1.5 border-t border-[var(--border-subtle)] pt-2">
                        {dayEvents.slice(0, 3).map((ev) => {
                          const isBuy = ev.side === "BUY";
                          return (
                            <div
                              key={ev.id}
                              className="flex items-start gap-2 font-sans"
                            >
                              <AssetLogo
                                symbol={ev.symbol}
                                size="xs"
                                className={`mt-0.5 rounded-full border-2 p-[1px] ${
                                  isBuy
                                    ? "border-[#10b981]"
                                    : "border-[#ef4444]"
                                }`}
                              />
                              <div className="min-w-0 leading-tight">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`rounded px-1 py-0.5 font-mono text-[9px] font-bold ${
                                      isBuy
                                        ? "bg-[#10b981]/15 text-[#10b981]"
                                        : "bg-[#ef4444]/15 text-[#ef4444]"
                                    }`}
                                  >
                                    {isBuy ? "COMPRA" : "VENTA"}
                                  </span>
                                  <span className="font-mono text-[10.5px] font-semibold text-[var(--text-primary)]">
                                    {ev.symbol} @ US$ {ev.price.toFixed(2)}
                                  </span>
                                </div>
                                {!isBuy && ev.pnlPct !== undefined && (
                                  <div
                                    className={`mt-0.5 font-mono text-[10px] font-semibold ${
                                      (ev.pnlUsd ?? 0) >= 0
                                        ? "text-[var(--positive)]"
                                        : "text-[var(--negative)]"
                                    }`}
                                  >
                                    Resultado: {fmtSignedPct(ev.pnlPct)}
                                  </div>
                                )}
                                {proMode && ev.proThesis ? (
                                  <div className="mt-1 space-y-1">
                                    <div className="flex flex-wrap gap-1">
                                      {ev.proThesis.tags.slice(0, 4).map((tag, ti) => (
                                        <span
                                          key={ti}
                                          className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[9px] font-semibold text-[var(--text-primary)]"
                                        >
                                          {tag}
                                        </span>
                                      ))}
                                    </div>
                                    <div className="text-[9.5px] leading-snug text-[var(--text-secondary)]">
                                      {ev.proThesis.summary}
                                    </div>
                                  </div>
                                ) : (
                                  <div className="mt-0.5 line-clamp-2 text-[10px] text-[var(--text-secondary)]">
                                    {ev.reason}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                        {dayEvents.length > 3 && (
                          <div className="font-sans text-[10px] text-[var(--text-muted)]">
                            +{dayEvents.length - 3} movimiento(s) más ese día
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              }}
            />
            <Legend wrapperStyle={{ fontSize: "11px" }} />
            <Line
              type="monotone"
              dataKey="plotStrategyEquity"
              name={simpleMode ? (isArs ? "Tu dinero (ARS)" : "Tu dinero (USD)") : strategyLabel}
              stroke={simpleMode ? "var(--positive)" : "var(--brand-accent)"}
              strokeWidth={simpleMode ? 2.5 : 2}
              dot={false}
              isAnimationActive={false}
            />
            {!simpleMode && (
              <Line
                type="monotone"
                dataKey="plotBuyAndHoldEquity"
                name="Buy & Hold"
                stroke="var(--chart-benchmark)"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                dot={false}
                isAnimationActive={false}
              />
            )}
            {hasContributedLine && (
              <Line
                type="stepAfter"
                dataKey="plotContributed"
                name={simpleMode ? "Lo que aportaste" : "Capital aportado"}
                stroke="#f59e0b"
                strokeWidth={1.3}
                strokeDasharray="3 3"
                dot={false}
                isAnimationActive={false}
              />
            )}
            {dragStartDate && dragEndDate && dragStartDate !== dragEndDate && (
              <ReferenceArea
                x1={dragStartDate}
                x2={dragEndDate}
                strokeOpacity={0.35}
                fill="var(--brand-accent)"
                fillOpacity={0.18}
              />
            )}

            {events.map((ev) => {
              const isBuy = ev.side === "BUY";
              const color = isBuy ? "#10b981" : "#ef4444";
              const isSelected = selectedTradeKey === ev.tradeKey;
              const isHovered = hoveredEventId === ev.id;
              const active = isSelected || isHovered;
              const ringRadius = active ? 13.5 : 11.5;

              return (
                <ReferenceDot
                  key={ev.id}
                  x={ev.date}
                  y={ev.equity}
                  ifOverflow="extendDomain"
                  shape={(dotProps: { cx?: number; cy?: number }) => {
                    const cx = dotProps.cx;
                    const cy = dotProps.cy;
                    if (
                      typeof cx !== "number" ||
                      typeof cy !== "number" ||
                      !Number.isFinite(cx) ||
                      !Number.isFinite(cy)
                    ) {
                      return <g />;
                    }

                    // Keep badge cleanly inside chart vertical area
                    const rawBy = cy + ev.stackOffsetPx;
                    const by = Math.max(18, Math.min(height - 54, rawBy));

                    const titleText = isBuy
                      ? `COMPRA ${ev.symbol} (${ev.date}) @ $${ev.price.toFixed(2)} — ${ev.reason}`
                      : `VENTA ${ev.symbol} (${ev.date}) @ $${ev.price.toFixed(2)} (${ev.pnlPct !== undefined ? fmtSignedPct(ev.pnlPct) : ""}) — ${ev.reason}`;

                    return (
                      <g
                        style={{ cursor: "pointer" }}
                        onMouseEnter={() => setHoveredEventId(ev.id)}
                        onMouseLeave={() =>
                          setHoveredEventId((prev) =>
                            prev === ev.id ? null : prev,
                          )
                        }
                        onClick={() => onSelectTrade?.(ev.tradeKey, ev.trade)}
                      >
                        <title>{titleText}</title>
                        {/* Stem connecting logo badge to exact equity curve point */}
                        <line
                          x1={cx}
                          y1={cy}
                          x2={cx}
                          y2={by}
                          stroke={color}
                          strokeWidth={active ? 1.8 : 1.2}
                          strokeDasharray={active ? undefined : "2 2"}
                          opacity={active ? 0.95 : 0.65}
                        />
                        {/* Exact curve dot */}
                        <circle
                          cx={cx}
                          cy={cy}
                          r={active ? 4 : 2.8}
                          fill={color}
                          stroke="#ffffff"
                          strokeWidth={1.2}
                        />
                        {/* Glow halo when hovered or selected */}
                        {active && (
                          <circle
                            cx={cx}
                            cy={by}
                            r={ringRadius + 3}
                            fill={color}
                            opacity={0.22}
                          />
                        )}
                        {/* Outer colored ring */}
                        <circle
                          cx={cx}
                          cy={by}
                          r={ringRadius}
                          fill="#ffffff"
                          stroke={color}
                          strokeWidth={active ? 2.8 : 2.2}
                        />
                        {/* Company logo rendered via resilient AssetLogo component */}
                        <foreignObject
                          x={cx - 9}
                          y={by - 9}
                          width={18}
                          height={18}
                          style={{ pointerEvents: "none" }}
                        >
                          <div
                            style={{
                              width: 18,
                              height: 18,
                              borderRadius: "9999px",
                              overflow: "hidden",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              background: "#ffffff",
                            }}
                          >
                            <AssetLogo
                              symbol={ev.symbol}
                              size="xs"
                              className="h-[18px] w-[18px] rounded-full border-0 p-0"
                            />
                          </div>
                        </foreignObject>
                        {/* Tiny corner C / V indicator pill */}
                        <circle
                          cx={cx + ringRadius * 0.72}
                          cy={by - ringRadius * 0.72}
                          r={5}
                          fill={color}
                          stroke="#0b0d10"
                          strokeWidth={0.9}
                        />
                        <text
                          x={cx + ringRadius * 0.72}
                          y={by - ringRadius * 0.72 + 2.5}
                          textAnchor="middle"
                          fontSize={6.5}
                          fontWeight={800}
                          fill="#ffffff"
                          style={{ pointerEvents: "none", fontFamily: "ui-sans-serif, system-ui, sans-serif" }}
                        >
                          {isBuy ? "C" : "V"}
                        </text>
                      </g>
                    );
                  }}
                />
              );
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

interface PortfolioOperationsListProps {
  trades: SimulatedPortfolioTrade[];
  isYearToDate?: boolean;
  selectedTradeKey?: string | null;
  symbolFilter?: string;
  proMode?: boolean;
  onChangeSymbolFilter?: (sym: string) => void;
  onSelectTrade?: (tradeKey: string, trade: SimulatedPortfolioTrade) => void;
  title?: string;
}

export function PortfolioOperationsList({
  trades,
  isYearToDate = false,
  selectedTradeKey = null,
  symbolFilter = "ALL",
  proMode = false,
  onChangeSymbolFilter,
  onSelectTrade,
  title = "Operaciones de la cartera (compra, venta y por qué)",
}: PortfolioOperationsListProps) {
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});

  useEffect(() => {
    if (!selectedTradeKey) return;
    const el = rowRefs.current[selectedTradeKey];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [selectedTradeKey]);

  const uniqueSymbols = useMemo(
    () => Array.from(new Set(trades.map((t) => t.symbol))).sort(),
    [trades],
  );

  const visible = useMemo(() => {
    return trades
      .map((t, idx) => ({ t, key: makeTradeKey(t, idx) }))
      .filter(({ t }) => symbolFilter === "ALL" || t.symbol === symbolFilter)
      .sort((a, b) => a.t.entryDate.localeCompare(b.t.entryDate));
  }, [trades, symbolFilter]);

  if (trades.length === 0) return null;

  return (
    <div className="mt-5 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
        <div>
          <h4 className="text-xs font-semibold text-[var(--text-primary)]">
            {title} ({visible.length})
          </h4>
          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            Precio de compra, precio de venta o actual, rendimiento y motivo de cada operación.
          </p>
        </div>

        {onChangeSymbolFilter && uniqueSymbols.length > 1 && (
          <select
            value={symbolFilter}
            onChange={(e) => onChangeSymbolFilter(e.target.value)}
            className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 font-mono text-[11px] text-[var(--text-primary)] outline-none"
          >
            <option value="ALL">Todos ({uniqueSymbols.length})</option>
            {uniqueSymbols.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="max-h-[320px] overflow-x-auto overflow-y-auto">
        <table className="w-full min-w-[700px] border-collapse text-left text-xs tabular-nums">
          <thead className="sticky top-0 z-10 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[10.5px] font-medium text-[var(--text-muted)]">
            <tr>
              <th className="px-4 py-2">Acción</th>
              <th className="px-3 py-2">Compra</th>
              <th className="px-3 py-2">Venta / Hoy</th>
              <th className="px-3 py-2">Por qué (compra y salida)</th>
              <th className="px-4 py-2 text-right">Rendimiento</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)] font-mono text-[11px]">
            {visible.map(({ t, key }) => {
              const win = t.pnlUsd >= 0;
              const isHeld =
                t.exitReason === "YEAR_END" || t.exitReason === "END_OF_DATA";
              const isSelected = selectedTradeKey === key;
              return (
                <tr
                  key={key}
                  ref={(el) => {
                    rowRefs.current[key] = el;
                  }}
                  onClick={() => onSelectTrade?.(key, t)}
                  className={`cursor-pointer transition ${
                    isSelected
                      ? "bg-[var(--brand-accent-soft)]"
                      : "hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  <td className="px-4 py-2.5 font-semibold text-[var(--text-primary)]">
                    <span className="inline-flex items-center gap-2">
                      <AssetLogo symbol={t.symbol} size="xs" />
                      {t.symbol}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-[var(--text-secondary)]">
                    <div className="font-semibold text-[#10b981]">
                      ${t.entryPrice.toFixed(2)}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {t.entryDate}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-[var(--text-secondary)]">
                    <div
                      className={`font-semibold ${
                        isHeld ? "text-[var(--text-primary)]" : "text-[#ef4444]"
                      }`}
                    >
                      ${t.exitPrice.toFixed(2)}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {isHeld ? "Al cierre" : t.exitDate} · {t.holdingDays}d
                    </div>
                  </td>
                  <td className="px-3 py-2.5 font-sans text-[11px] leading-snug text-[var(--text-secondary)]">
                    <div className={proMode ? "max-w-[340px] text-[var(--text-primary)]" : "text-[var(--text-primary)]"}>
                      <span className="font-semibold text-[#10b981]">C:</span>{" "}
                      {proMode && t.entryProThesis ? (
                        <span className="inline">
                          <span className="inline-flex flex-wrap gap-1 align-middle">
                            {t.entryProThesis.tags.map((tag, ti) => (
                              <span
                                key={ti}
                                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[9.5px] font-semibold text-[var(--text-primary)]"
                              >
                                {tag}
                              </span>
                            ))}
                          </span>
                          <span className="mt-1 block text-[10.5px] leading-snug text-[var(--text-secondary)]">
                            {t.entryProThesis.summary}
                          </span>
                        </span>
                      ) : (
                        t.entryReason
                      )}
                    </div>
                    <div className="mt-1 text-[10.5px] text-[var(--text-muted)]">
                      <span
                        className={`font-semibold ${
                          isHeld ? "text-[var(--text-secondary)]" : "text-[#ef4444]"
                        }`}
                      >
                        {isHeld ? "Estado:" : "V:"}
                      </span>{" "}
                      {proMode && !isHeld && t.exitProThesis ? (
                        <span className="inline">
                          <span className="inline-flex flex-wrap gap-1 align-middle">
                            {t.exitProThesis.tags.map((tag, ti) => (
                              <span
                                key={ti}
                                className="rounded border border-[var(--negative)]/25 bg-[var(--negative-soft)] px-1 py-0.5 font-mono text-[9.5px] font-semibold text-[var(--negative)]"
                              >
                                {tag}
                              </span>
                            ))}
                          </span>
                          <span className="mt-0.5 block text-[10.5px] leading-snug text-[var(--text-secondary)]">
                            {t.exitProThesis.summary}
                          </span>
                        </span>
                      ) : (
                        getTradeExitReasonLabel(t.exitReason, isYearToDate)
                      )}
                    </div>
                  </td>
                  <td
                    className={`px-4 py-2.5 text-right font-semibold ${
                      win ? "text-[var(--positive)]" : "text-[var(--negative)]"
                    }`}
                  >
                    <div>
                      {win ? "+" : "-"}
                      {fmtUsd(t.pnlUsd)}
                    </div>
                    <div className="text-[10px] font-medium">
                      {fmtSignedPct(t.pnlPct)}
                      {t.dividendUsd >= 0.05
                        ? ` · +$${t.dividendUsd.toFixed(2)} div`
                        : ""}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
