"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  SimulatedPortfolioTrade,
  SimulationEquityPoint,
} from "@/lib/portfolio/simulator";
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
    isYearToDate = false,
    symbolFilter = "ALL",
    maxMarkers = 28,
  } = params;

  if (equityCurve.length === 0 || trades.length === 0) {
    return { events: [], totalBuys: 0, totalSells: 0, eventsByDate: new Map() };
  }

  const raw: ChartTradeEvent[] = [];
  let totalBuys = 0;
  let totalSells = 0;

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
          pnlUsd: t.pnlUsd,
          pnlPct: t.pnlPct,
          trade: t,
          curveIdx: sellIdx,
          stackOffsetPx: 26,
        });
      }
    }
  });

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
  strategyLabel: string;
  height?: number;
  isYearToDate?: boolean;
  symbolFilter?: string;
  selectedTradeKey?: string | null;
  onSelectTrade?: (tradeKey: string, trade: SimulatedPortfolioTrade) => void;
}

export function TradeAnnotatedEquityChart({
  equityCurve,
  trades,
  strategyLabel,
  height = 280,
  isYearToDate = false,
  symbolFilter = "ALL",
  selectedTradeKey = null,
  onSelectTrade,
}: TradeAnnotatedEquityChartProps) {
  const { events, totalBuys, totalSells, eventsByDate } = useMemo(
    () =>
      buildChartTradeEvents({
        equityCurve,
        trades,
        isYearToDate,
        symbolFilter,
        maxMarkers: 28,
      }),
    [equityCurve, trades, isYearToDate, symbolFilter],
  );

  const [hoveredEventId, setHoveredEventId] = useState<string | null>(null);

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
    <div className="w-full">
      {/* Marker legend */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-[#10b981] bg-[#10b981]/15 text-[7px] font-bold text-[#10b981]">
              C
            </span>
            <span>
              Compra ({totalBuys})
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-[#ef4444] bg-[#ef4444]/15 text-[7px] font-bold text-[#ef4444]">
              V
            </span>
            <span>
              Venta / Rotación ({totalSells})
            </span>
          </span>
          {symbolFilter !== "ALL" && (
            <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-primary)]">
              Filtrado: {symbolFilter}
            </span>
          )}
        </div>
        <span className="text-[10.5px]">
          {capped
            ? `Mostrando ${events.length} de ${totalBuys + totalSells} marcas · Tocá un logo para ver el detalle`
            : "Tocá cualquier logo del gráfico para ver cuánto rindió y por qué"}
        </span>
      </div>

      <div style={{ height }} className="w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={equityCurve}
            margin={{ top: 44, right: 20, left: 4, bottom: 30 }}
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
              tickFormatter={(v: number) => `$${(v / 1000).toFixed(1)}k`}
              width={50}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const pt = payload[0].payload as SimulationEquityPoint;
                const dayEvents = eventsByDate.get(pt.date) ?? [];
                return (
                  <div className="max-w-[270px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 py-2 font-mono text-[11px] shadow-lg">
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {pt.date}
                    </div>
                    <div className="mt-1 font-semibold text-[var(--text-primary)]">
                      Cartera: {fmtUsd(pt.strategyEquity)}
                    </div>
                    <div className="text-[var(--text-secondary)]">
                      Buy &amp; Hold: {fmtUsd(pt.buyAndHoldEquity)}
                    </div>
                    <div className="mt-0.5 text-[var(--text-muted)]">
                      Liquidez: {pt.cashPct.toFixed(0)}% ({pt.openPositions} abiertas)
                    </div>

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
                                    {ev.symbol} @ ${ev.price.toFixed(2)}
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
                                <div className="mt-0.5 line-clamp-2 text-[10px] text-[var(--text-secondary)]">
                                  {ev.reason}
                                </div>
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
              dataKey="strategyEquity"
              name={strategyLabel}
              stroke="var(--brand-accent)"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="buyAndHoldEquity"
              name="Buy & Hold"
              stroke="var(--chart-benchmark)"
              strokeWidth={1.5}
              strokeDasharray="4 4"
              dot={false}
              isAnimationActive={false}
            />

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
  onChangeSymbolFilter?: (sym: string) => void;
  onSelectTrade?: (tradeKey: string, trade: SimulatedPortfolioTrade) => void;
  title?: string;
}

export function PortfolioOperationsList({
  trades,
  isYearToDate = false,
  selectedTradeKey = null,
  symbolFilter = "ALL",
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
                    <div className="text-[var(--text-primary)]">
                      <span className="font-semibold text-[#10b981]">C:</span>{" "}
                      {t.entryReason}
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                      <span
                        className={`font-semibold ${
                          isHeld ? "text-[var(--text-secondary)]" : "text-[#ef4444]"
                        }`}
                      >
                        {isHeld ? "Estado:" : "V:"}
                      </span>{" "}
                      {getTradeExitReasonLabel(t.exitReason, isYearToDate)}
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
