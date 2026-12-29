"use client";

import React, { useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { downsampleEquityCurve } from "@/lib/backtest/optimizer";
import { EquityPoint } from "@/lib/backtest/types";

interface EquityDrawdownChartsProps {
  equityCurve: EquityPoint[];
  initialCapital: number;
}

function formatDateAxis(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  return d.toLocaleDateString("es-AR", {
    month: "short",
    day: "2-digit",
    timeZone: "UTC",
  });
}

function formatDateFull(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  return d.toLocaleString("es-AR", {
    year: "2-digit",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  });
}

interface ChartDatum {
  time: number;
  equity: number;
  buyAndHold: number;
  drawdownPct: number;
}

export function EquityDrawdownCharts({
  equityCurve,
  initialCapital,
}: EquityDrawdownChartsProps) {
  const chartData = useMemo<ChartDatum[]>(() => {
    const compact = downsampleEquityCurve(equityCurve, 350);
    return compact.map((p) => ({
      time: p.time,
      equity: Number(p.equity.toFixed(2)),
      buyAndHold: Number(p.buyAndHold.toFixed(2)),
      drawdownPct: Number(p.drawdownPct.toFixed(2)),
    }));
  }, [equityCurve]);

  if (chartData.length === 0) {
    return null;
  }

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
      {/* Equity Curve vs Buy & Hold */}
      <div className="rounded-xl border border-[#1a2436] bg-[#0b111d] p-3.5 lg:col-span-2">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-[#e6edf7]">
            Curva de Capital (Equity Curve vs Buy &amp; Hold)
          </h3>
          <div className="flex items-center gap-3 font-mono text-[10px] text-[#93a4bd]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Estrategia
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-3 border-t border-dashed border-cyan-400" />
              Buy &amp; Hold
            </span>
          </div>
        </div>

        <div className="h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} syncId="quant-equity">
              <defs>
                <linearGradient id="equityFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(30,41,59,0.55)" />
              <XAxis
                dataKey="time"
                tickFormatter={formatDateAxis}
                stroke="#617189"
                fontSize={10}
                tickLine={false}
                minTickGap={40}
              />
              <YAxis
                stroke="#617189"
                fontSize={10}
                tickLine={false}
                domain={["auto", "auto"]}
                tickFormatter={(v: number) => `$${v.toLocaleString("en-US")}`}
                width={66}
              />
              <ReferenceLine
                y={initialCapital}
                stroke="#475569"
                strokeDasharray="4 4"
                strokeWidth={1}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const pt = payload[0].payload as ChartDatum;
                  const eqPct = ((pt.equity - initialCapital) / initialCapital) * 100;
                  const bhPct = ((pt.buyAndHold - initialCapital) / initialCapital) * 100;
                  return (
                    <div className="rounded-lg border border-[#26334a] bg-[#0d1320]/95 px-3 py-2 font-mono text-[11px] shadow-xl">
                      <div className="mb-1 text-[10px] text-[#617189]">
                        {formatDateFull(pt.time)} UTC
                      </div>
                      <div className="text-emerald-300">
                        Estrategia: ${pt.equity.toLocaleString("en-US", { minimumFractionDigits: 2 })}{" "}
                        ({eqPct >= 0 ? "+" : ""}
                        {eqPct.toFixed(2)}%)
                      </div>
                      <div className="text-cyan-300">
                        Buy &amp; Hold: ${pt.buyAndHold.toLocaleString("en-US", { minimumFractionDigits: 2 })}{" "}
                        ({bhPct >= 0 ? "+" : ""}
                        {bhPct.toFixed(2)}%)
                      </div>
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="equity"
                stroke="#10b981"
                strokeWidth={2}
                fill="url(#equityFill)"
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="buyAndHold"
                stroke="#06b6d4"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                dot={false}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Drawdown % Chart */}
      <div className="rounded-xl border border-[#1a2436] bg-[#0b111d] p-3.5">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[#e6edf7]">Drawdown (%)</h3>
          <span className="font-mono text-[10px] text-rose-300/90">Caída desde máximo</span>
        </div>

        <div className="h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} syncId="quant-equity">
              <defs>
                <linearGradient id="ddFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.05} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(30,41,59,0.55)" />
              <XAxis
                dataKey="time"
                tickFormatter={formatDateAxis}
                stroke="#617189"
                fontSize={10}
                tickLine={false}
                minTickGap={40}
              />
              <YAxis
                stroke="#617189"
                fontSize={10}
                tickLine={false}
                domain={["auto", 0]}
                tickFormatter={(v: number) => `${v.toFixed(0)}%`}
                width={42}
              />
              <ReferenceLine y={0} stroke="#475569" strokeWidth={1} />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const pt = payload[0].payload as ChartDatum;
                  return (
                    <div className="rounded-lg border border-[#26334a] bg-[#0d1320]/95 px-3 py-2 font-mono text-[11px] shadow-xl">
                      <div className="mb-1 text-[10px] text-[#617189]">
                        {formatDateFull(pt.time)} UTC
                      </div>
                      <div className="text-rose-300">
                        Drawdown: {pt.drawdownPct.toFixed(2)}%
                      </div>
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="drawdownPct"
                stroke="#f43f5e"
                strokeWidth={1.6}
                fill="url(#ddFill)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
