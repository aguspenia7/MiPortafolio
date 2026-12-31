"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  IChartApi,
  IPriceLine,
  ISeriesApi,
  ISeriesMarkersPluginApi,
  LineSeries,
  LineStyle,
  SeriesMarker,
  Time,
  UTCTimestamp,
  createChart,
  createSeriesMarkers,
} from "lightweight-charts";
import { ChartOverlays, SimulatedTrade } from "@/lib/backtest/types";
import { Candle, TIMEFRAME_SECONDS, Timeframe } from "@/lib/types";

interface CandlestickChartProps {
  candles: Candle[];
  visibleFromTime?: number;
  symbol: string;
  timeframe: Timeframe;
  currencyLabel: string;
  warmupCount?: number;
  overlays?: ChartOverlays;
  trades?: SimulatedTrade[];
  showMarkers?: boolean;
  showOverlays?: boolean;
  focusTrade?: SimulatedTrade | null;
}

function formatPrice(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (Math.abs(value) >= 1000) {
    return value.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  if (Math.abs(value) >= 1) {
    return value.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });
  }
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 4,
    maximumFractionDigits: 6,
  });
}

function formatVolume(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toFixed(2);
}

function formatTimestamp(unixSec: number, timeframe: Timeframe): string {
  const d = new Date(unixSec * 1000);
  if (timeframe === "1d") {
    return d.toLocaleDateString("es-AR", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      timeZone: "UTC",
    });
  }
  return (
    d.toLocaleString("es-AR", {
      year: "2-digit",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "UTC",
    }) + " UTC"
  );
}

export function CandlestickChart({
  candles,
  visibleFromTime,
  symbol,
  timeframe,
  currencyLabel,
  warmupCount = 0,
  overlays,
  trades = [],
  showMarkers = true,
  showOverlays = true,
  focusTrade = null,
}: CandlestickChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const overlaySeriesRef = useRef<ISeriesApi<"Line">[]>([]);
  const srPriceLinesRef = useRef<IPriceLine[]>([]);
  const focusPriceLinesRef = useRef<IPriceLine[]>([]);

  const [hoveredCandle, setHoveredCandle] = useState<Candle | null>(null);

  const candleByTime = useMemo(() => {
    const map = new Map<number, Candle>();
    for (const c of candles) map.set(c.time, c);
    return map;
  }, [candles]);

  const activeCandle = hoveredCandle ?? (candles.length > 0 ? candles[candles.length - 1] : null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const isDark = document.documentElement.classList.contains("dark");
    const getThemeOpts = (dark: boolean) => ({
      layout: {
        background: { type: ColorType.Solid, color: dark ? "#111114" : "#ffffff" },
        textColor: dark ? "#a1a1aa" : "#5b6472",
        fontFamily: "var(--font-ibm-mono), ui-monospace, monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: dark ? "rgba(255, 255, 255, 0.05)" : "#f1f4f8" },
        horzLines: { color: dark ? "rgba(255, 255, 255, 0.05)" : "#f1f4f8" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: dark ? "rgba(244, 244, 245, 0.3)" : "rgba(11, 13, 16, 0.25)",
          labelBackgroundColor: dark ? "#27272a" : "#0b0d10",
        },
        horzLine: {
          color: dark ? "rgba(244, 244, 245, 0.3)" : "rgba(11, 13, 16, 0.25)",
          labelBackgroundColor: dark ? "#27272a" : "#0b0d10",
        },
      },
      rightPriceScale: {
        borderColor: dark ? "rgba(255, 255, 255, 0.08)" : "#e6eaf0",
        scaleMargins: { top: 0.14, bottom: 0.22 },
      },
      timeScale: {
        borderColor: dark ? "rgba(255, 255, 255, 0.08)" : "#e6eaf0",
        timeVisible: timeframe !== "1d",
        secondsVisible: false,
      },
    });

    const chart = createChart(el, {
      ...getThemeOpts(isDark),
      width: el.clientWidth,
      height: el.clientHeight,
    });

    const onThemeChange = () => {
      chart.applyOptions(getThemeOpts(document.documentElement.classList.contains("dark")));
    };
    window.addEventListener("quantradar-theme-change", onThemeChange);

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#10b981",
      downColor: "#f43f5e",
      borderUpColor: "#10b981",
      borderDownColor: "#f43f5e",
      wickUpColor: "#10b981",
      wickDownColor: "#f43f5e",
    });

    const markersPlugin = createSeriesMarkers(candleSeries, []);

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
    });

    chart.priceScale("volume").applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    markersPluginRef.current = markersPlugin;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          chart.applyOptions({ width, height });
        }
      }
    });
    ro.observe(el);

    return () => {
      window.removeEventListener("quantradar-theme-change", onThemeChange);
      ro.disconnect();
      overlaySeriesRef.current = [];
      srPriceLinesRef.current = [];
      focusPriceLinesRef.current = [];
      markersPluginRef.current = null;
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
    };
  }, [timeframe]);

  // Crosshair HUD listener
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    const handler = (param: { time?: unknown }) => {
      if (typeof param.time === "number") {
        const matched = candleByTime.get(param.time);
        setHoveredCandle(matched ?? null);
      } else {
        setHoveredCandle(null);
      }
    };

    chart.subscribeCrosshairMove(handler);
    return () => {
      chart.unsubscribeCrosshairMove(handler);
    };
  }, [candleByTime]);

  // Load OHLCV data
  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    const chart = chartRef.current;
    if (!candleSeries || !volumeSeries || !chart) return;

    setHoveredCandle(null);

    if (candles.length === 0) {
      candleSeries.setData([]);
      volumeSeries.setData([]);
      return;
    }

    const lastClose = candles[candles.length - 1].close;
    const precision = lastClose >= 100 ? 2 : lastClose >= 1 ? 4 : 6;
    const minMove = precision === 2 ? 0.01 : precision === 4 ? 0.0001 : 0.000001;

    candleSeries.applyOptions({
      priceFormat: { type: "price", precision, minMove },
    });

    candleSeries.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      })),
    );

    volumeSeries.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        value: c.volume,
        color:
          c.close >= c.open
            ? "rgba(16, 185, 129, 0.28)"
            : "rgba(244, 63, 94, 0.28)",
      })),
    );

    if (visibleFromTime !== undefined && candles.length > 1) {
      const fromCandle = candles.find((c) => c.time >= visibleFromTime) ?? candles[0];
      const toCandle = candles[candles.length - 1];
      if (fromCandle.time < toCandle.time) {
        chart.timeScale().setVisibleRange({
          from: fromCandle.time as UTCTimestamp,
          to: toCandle.time as UTCTimestamp,
        });
        return;
      }
    }

    chart.timeScale().fitContent();
  }, [candles, visibleFromTime]);

  // Moving Average & S/R overlays
  useEffect(() => {
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    if (!chart || !candleSeries) return;

    for (const s of overlaySeriesRef.current) {
      try {
        chart.removeSeries(s);
      } catch {
        // ignore
      }
    }
    overlaySeriesRef.current = [];

    for (const pl of srPriceLinesRef.current) {
      try {
        candleSeries.removePriceLine(pl);
      } catch {
        // ignore
      }
    }
    srPriceLinesRef.current = [];

    if (!showOverlays || !overlays || candles.length === 0) return;

    for (const ma of overlays.movingAverages) {
      if (ma.points.length === 0) continue;
      const line = chart.addSeries(LineSeries, {
        color: ma.color,
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: true,
        crosshairMarkerVisible: false,
      });
      line.setData(
        ma.points.map((pt) => ({
          time: pt.time as UTCTimestamp,
          value: pt.value,
        })),
      );
      overlaySeriesRef.current.push(line);
    }

    for (const sLevel of overlays.supportLevels) {
      const pl = candleSeries.createPriceLine({
        price: sLevel,
        color: "rgba(16, 185, 129, 0.45)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "S",
      });
      srPriceLinesRef.current.push(pl);
    }

    for (const rLevel of overlays.resistanceLevels) {
      const pl = candleSeries.createPriceLine({
        price: rLevel,
        color: "rgba(244, 63, 94, 0.45)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "R",
      });
      srPriceLinesRef.current.push(pl);
    }
  }, [overlays, showOverlays, candles]);

  // Entry / Exit Trade Markers (lightweight-charts v5 plugin API)
  useEffect(() => {
    const plugin = markersPluginRef.current;
    if (!plugin) return;

    if (!showMarkers || trades.length === 0 || candles.length === 0) {
      plugin.setMarkers([]);
      return;
    }

    const rawMarkers: SeriesMarker<Time>[] = [];
    for (const t of trades) {
      const isLong = t.side === "LONG";
      rawMarkers.push({
        time: t.entryTime as UTCTimestamp,
        position: isLong ? "belowBar" : "aboveBar",
        color: isLong ? "#10b981" : "#f43f5e",
        shape: isLong ? "arrowUp" : "arrowDown",
        text: `${isLong ? "L" : "S"} #${t.tradeIndex}`,
      });

      const exitShort =
        t.exitReason === "TRAILING_SL"
          ? "TSL"
          : t.exitReason === "END_OF_DATA"
            ? "FIN"
            : t.exitReason;
      const exitColor =
        t.exitReason === "TP"
          ? "#34d399"
          : t.exitReason === "TRAILING_SL"
            ? "#fbbf24"
            : t.exitReason === "SL"
              ? "#fb7185"
              : "#94a3b8";

      rawMarkers.push({
        time: t.exitTime as UTCTimestamp,
        position: isLong ? "aboveBar" : "belowBar",
        color: exitColor,
        shape: "circle",
        text: `${exitShort} ${t.pnlPct >= 0 ? "+" : ""}${t.pnlPct.toFixed(1)}%`,
      });
    }

    rawMarkers.sort((a, b) => Number(a.time) - Number(b.time));
    plugin.setMarkers(rawMarkers);
  }, [trades, showMarkers, candles]);

  // Focus Zoom & temporary Entry/SL/TP lines for selected trade
  useEffect(() => {
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    if (!chart || !candleSeries) return;

    for (const pl of focusPriceLinesRef.current) {
      try {
        candleSeries.removePriceLine(pl);
      } catch {
        // ignore
      }
    }
    focusPriceLinesRef.current = [];

    if (!focusTrade || candles.length === 0) return;

    const tfSec = TIMEFRAME_SECONDS[timeframe];
    const padSec = 16 * tfSec;
    const firstTime = candles[0].time;
    const lastTime = candles[candles.length - 1].time;

    const from = Math.max(firstTime, focusTrade.entryTime - padSec);
    const to = Math.min(lastTime, focusTrade.exitTime + padSec);
    if (from < to) {
      chart.timeScale().setVisibleRange({
        from: from as UTCTimestamp,
        to: to as UTCTimestamp,
      });
    }

    focusPriceLinesRef.current.push(
      candleSeries.createPriceLine({
        price: focusTrade.entryPrice,
        color: "#06b6d4",
        lineWidth: 1,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: `#${focusTrade.tradeIndex} Entrada`,
      }),
      candleSeries.createPriceLine({
        price: focusTrade.stopLossPrice,
        color: "#f43f5e",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: `#${focusTrade.tradeIndex} SL`,
      }),
      candleSeries.createPriceLine({
        price: focusTrade.takeProfitPrice,
        color: "#10b981",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: `#${focusTrade.tradeIndex} TP`,
      }),
    );
  }, [focusTrade, timeframe, candles]);

  const changePct =
    activeCandle && activeCandle.open > 0
      ? ((activeCandle.close - activeCandle.open) / activeCandle.open) * 100
      : 0;
  const isBull = changePct >= 0;

  return (
    <div className="relative h-full w-full overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)]">
      {activeCandle && (
        <div className="pointer-events-none absolute left-3 top-3 z-10 flex max-w-[calc(100%-96px)] flex-col gap-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)]/92 px-3 py-1.5 font-mono text-[11px] backdrop-blur-md tabular-nums">
            <span className="font-semibold text-[var(--text-primary)]">
              {symbol} · {timeframe}
            </span>
            <span className="text-[var(--text-muted)]">{formatTimestamp(activeCandle.time, timeframe)}</span>
            <span className="text-[var(--text-secondary)]">
              O <span className="text-[var(--text-primary)]">{formatPrice(activeCandle.open)}</span>
            </span>
            <span className="text-[var(--text-secondary)]">
              H <span className="text-[var(--positive)]">{formatPrice(activeCandle.high)}</span>
            </span>
            <span className="text-[var(--text-secondary)]">
              L <span className="text-[var(--negative)]">{formatPrice(activeCandle.low)}</span>
            </span>
            <span className="text-[var(--text-secondary)]">
              C{" "}
              <span className={isBull ? "text-[var(--positive)]" : "text-[var(--negative)]"}>
                {formatPrice(activeCandle.close)}
              </span>{" "}
              <span className={isBull ? "text-[var(--positive)]" : "text-[var(--negative)]"}>
                ({isBull ? "+" : ""}
                {changePct.toFixed(2)}%)
              </span>
            </span>
            <span className="text-[var(--text-secondary)]">
              Vol <span className="text-[var(--text-primary)]">{formatVolume(activeCandle.volume)}</span>
            </span>
            {warmupCount > 0 && (
              <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                +{warmupCount} warmup
              </span>
            )}
            <span className="text-[var(--text-muted)]">{currencyLabel}</span>
          </div>

          {showOverlays && overlays && overlays.movingAverages.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {overlays.movingAverages.map((ma) => (
                <span
                  key={ma.id}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)]/90 px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)] backdrop-blur-sm"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: ma.color }}
                  />
                  {ma.label}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
