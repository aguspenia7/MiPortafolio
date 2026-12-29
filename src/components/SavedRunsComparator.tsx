"use client";

import React, { useMemo, useState } from "react";
import {
  Bookmark,
  FolderOpen,
  GitCompare,
  Save,
  Trash2,
} from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { EquityPoint, StrategyConfig, StrategyRule } from "@/lib/backtest/types";

export interface SavedStrategyRecord {
  id: string;
  name: string;
  description: string | null;
  longLogic: "AND" | "OR";
  longRules: StrategyRule[];
  shortEnabled: boolean;
  shortLogic: "AND" | "OR";
  shortRules: StrategyRule[];
  stopLossPct: number;
  takeProfitPct: number;
  trailingStop: boolean;
  trailingPct: number;
  positionSizePct: number;
  feePct: number;
  runsCount: number;
  updatedAt: string;
}

export interface SavedRunRecord {
  id: string;
  name: string | null;
  symbol: string;
  market: "CRYPTO" | "USA";
  timeframe: "15m" | "1h" | "4h" | "1d";
  fromDate: string;
  toDate: string;
  barsTested: number;
  initialCapital: number;
  finalCapital: number;
  configSnapshot: StrategyConfig;
  netReturnUsd: number;
  netReturnPct: number;
  buyAndHoldReturnPct: number;
  totalTrades: number;
  winRatePct: number;
  profitFactor: number;
  maxDrawdownPct: number;
  avgRiskReward: number;
  equityCurve: EquityPoint[];
  createdAt: string;
}

const COMPARE_COLORS = ["#10b981", "#06b6d4", "#f59e0b", "#a78bfa"];

interface SavedRunsComparatorProps {
  strategies: SavedStrategyRecord[];
  runs: SavedRunRecord[];
  onSaveStrategy: (name: string) => Promise<void>;
  onDeleteStrategy: (id: string) => Promise<void>;
  onLoadStrategy: (strategy: SavedStrategyRecord) => void;
  onDeleteRun: (id: string) => Promise<void>;
  onLoadRunConfig: (run: SavedRunRecord) => void;
}

export function SavedRunsComparator({
  strategies,
  runs,
  onSaveStrategy,
  onDeleteStrategy,
  onLoadStrategy,
  onDeleteRun,
  onLoadRunConfig,
}: SavedRunsComparatorProps) {
  const [strategyName, setStrategyName] = useState("");
  const [saving, setSaving] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const toggleSelectRun = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const selectedRuns = useMemo(
    () => runs.filter((r) => selectedIds.includes(r.id)),
    [runs, selectedIds],
  );

  // Normalize each selected run's equity curve to % return over 0..100 progress buckets
  const comparisonChartData = useMemo(() => {
    if (selectedRuns.length < 2) return [];
    const steps = 60;
    const rows: Array<Record<string, number>> = [];

    for (let s = 0; s <= steps; s++) {
      const progress = Math.round((s / steps) * 100);
      const row: Record<string, number> = { progress };
      for (const run of selectedRuns) {
        const curve = run.equityCurve;
        if (!curve || curve.length === 0 || run.initialCapital <= 0) continue;
        const idx = Math.min(
          curve.length - 1,
          Math.round((s / steps) * (curve.length - 1)),
        );
        const eq = curve[idx].equity;
        row[run.id] = Number(
          (((eq - run.initialCapital) / run.initialCapital) * 100).toFixed(2),
        );
      }
      rows.push(row);
    }

    return rows;
  }, [selectedRuns]);

  const handleCreateStrategy = async () => {
    if (!strategyName.trim()) return;
    setSaving(true);
    try {
      await onSaveStrategy(strategyName.trim());
      setStrategyName("");
    } finally {
      setSaving(false);
    }
  };

  const bestReturn = selectedRuns.length
    ? Math.max(...selectedRuns.map((r) => r.netReturnPct))
    : 0;
  const bestWinRate = selectedRuns.length
    ? Math.max(...selectedRuns.map((r) => r.winRatePct))
    : 0;
  const bestPf = selectedRuns.length
    ? Math.max(...selectedRuns.map((r) => r.profitFactor))
    : 0;
  const lowestDd = selectedRuns.length
    ? Math.min(...selectedRuns.map((r) => r.maxDrawdownPct))
    : 0;

  return (
    <div className="space-y-4">
      {/* Saved Strategies Section */}
      <div className="rounded-xl border border-[#1a2436] bg-[#0b111d] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[#e6edf7]">
            <Bookmark className="h-4 w-4 text-cyan-400" />
            Estrategias Guardadas (SQLite)
          </h3>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={strategyName}
              onChange={(e) => setStrategyName(e.target.value)}
              placeholder="Nombre de la estrategia..."
              className="w-52 rounded-lg border border-[#1a2436] bg-[#0d1320] px-3 py-1.5 text-xs text-[#e6edf7] placeholder-[#617189] outline-none focus:border-cyan-500/60"
            />
            <button
              type="button"
              onClick={() => void handleCreateStrategy()}
              disabled={saving || !strategyName.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-[#041318] transition hover:bg-cyan-400 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              Guardar actual
            </button>
          </div>
        </div>

        {strategies.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[#26334a] px-3 py-4 text-center text-xs text-[#617189]">
            Todavía no guardaste estrategias. Poné un nombre arriba y guardá la configuración actual.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
            {strategies.map((st) => (
              <div
                key={st.id}
                className="flex flex-col justify-between rounded-lg border border-[#1a2436] bg-[#0d1320] p-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-[#e6edf7]">{st.name}</span>
                    <button
                      type="button"
                      onClick={() => void onDeleteStrategy(st.id)}
                      className="rounded p-0.5 text-[#617189] transition hover:text-rose-400"
                      title="Eliminar estrategia"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-[#93a4bd]">
                    Long: {st.longRules.length} ({st.longLogic}) · Short:{" "}
                    {st.shortEnabled ? `${st.shortRules.length} (${st.shortLogic})` : "OFF"}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-[#617189]">
                    SL {st.stopLossPct}% / TP {st.takeProfitPct}%
                    {st.trailingStop ? ` · TSL ${st.trailingPct}%` : ""} · Fee {st.feePct}%
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onLoadStrategy(st)}
                  className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-cyan-500/30 bg-cyan-500/10 py-1 text-[11px] font-medium text-cyan-300 transition hover:bg-cyan-500/20"
                >
                  <FolderOpen className="h-3 w-3" />
                  Cargar en el builder
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Side-by-side Comparator */}
      {selectedRuns.length >= 2 && (
        <div className="rounded-xl border border-emerald-500/30 bg-[#0b111d] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
              <GitCompare className="h-4 w-4" />
              Comparador ({selectedRuns.length} corridas seleccionadas)
            </h3>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-[11px] text-[#93a4bd] hover:text-[#e6edf7]"
            >
              Limpiar selección
            </button>
          </div>

          <div className="mb-4 overflow-x-auto rounded-lg border border-[#1a2436]">
            <table className="w-full min-w-[600px] border-collapse text-left text-xs tabular-nums">
              <thead className="bg-[#0d1320] text-[10px] uppercase tracking-wider text-[#617189]">
                <tr>
                  <th className="px-3 py-2">Métrica</th>
                  {selectedRuns.map((r, i) => (
                    <th key={r.id} className="px-3 py-2">
                      <span className="inline-flex items-center gap-1.5 text-[#e6edf7]">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: COMPARE_COLORS[i] }}
                        />
                        {r.name || `${r.symbol} ${r.timeframe}`}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a2436]/70 font-mono text-[11px]">
                <tr>
                  <td className="px-3 py-2 font-sans text-[#93a4bd]">Retorno Neto %</td>
                  {selectedRuns.map((r) => (
                    <td
                      key={r.id}
                      className={`px-3 py-2 font-semibold ${
                        r.netReturnPct === bestReturn
                          ? "text-emerald-400"
                          : "text-[#cbd5e1]"
                      }`}
                    >
                      {r.netReturnPct >= 0 ? "+" : ""}
                      {r.netReturnPct.toFixed(2)}%
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-3 py-2 font-sans text-[#93a4bd]">Win Rate %</td>
                  {selectedRuns.map((r) => (
                    <td
                      key={r.id}
                      className={`px-3 py-2 ${
                        r.winRatePct === bestWinRate
                          ? "font-semibold text-emerald-400"
                          : "text-[#cbd5e1]"
                      }`}
                    >
                      {r.winRatePct.toFixed(1)}%
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-3 py-2 font-sans text-[#93a4bd]">Profit Factor</td>
                  {selectedRuns.map((r) => (
                    <td
                      key={r.id}
                      className={`px-3 py-2 ${
                        r.profitFactor === bestPf
                          ? "font-semibold text-emerald-400"
                          : "text-[#cbd5e1]"
                      }`}
                    >
                      {r.profitFactor >= 999 ? "∞" : r.profitFactor.toFixed(2)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-3 py-2 font-sans text-[#93a4bd]">Max Drawdown</td>
                  {selectedRuns.map((r) => (
                    <td
                      key={r.id}
                      className={`px-3 py-2 ${
                        r.maxDrawdownPct === lowestDd
                          ? "font-semibold text-emerald-400"
                          : "text-rose-300"
                      }`}
                    >
                      -{r.maxDrawdownPct.toFixed(2)}%
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-3 py-2 font-sans text-[#93a4bd]">Trades / R:R</td>
                  {selectedRuns.map((r) => (
                    <td key={r.id} className="px-3 py-2 text-[#cbd5e1]">
                      {r.totalTrades} · {r.avgRiskReward.toFixed(2)}x
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={comparisonChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(30,41,59,0.55)" />
                <XAxis
                  dataKey="progress"
                  tickFormatter={(v: number) => `${v}%`}
                  stroke="#617189"
                  fontSize={10}
                />
                <YAxis
                  tickFormatter={(v: number) => `${v.toFixed(0)}%`}
                  stroke="#617189"
                  fontSize={10}
                  width={48}
                />
                <ReferenceLine y={0} stroke="#475569" strokeDasharray="3 3" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0d1320",
                    borderColor: "#26334a",
                    fontSize: "11px",
                    fontFamily: "var(--font-jetbrains-mono), monospace",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                {selectedRuns.map((r, i) => (
                  <Line
                    key={r.id}
                    type="monotone"
                    dataKey={r.id}
                    name={r.name || `${r.symbol} ${r.timeframe}`}
                    stroke={COMPARE_COLORS[i]}
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Saved Runs Table */}
      <div className="rounded-xl border border-[#1a2436] bg-[#0b111d] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#e6edf7]">
            Historial de Backtests Guardados ({runs.length})
          </h3>
          <span className="text-[11px] text-[#617189]">
            Marcá entre 2 y 4 corridas para compararlas lado a lado.
          </span>
        </div>

        {runs.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[#26334a] px-3 py-6 text-center text-xs text-[#617189]">
            Aún no hay corridas guardadas. Ejecutá un backtest y hacé clic en &ldquo;Guardar Corrida&rdquo; en la barra superior.
          </p>
        ) : (
          <div className="max-h-[360px] overflow-auto rounded-lg border border-[#1a2436]">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs tabular-nums">
              <thead className="sticky top-0 bg-[#0d1320] text-[10px] uppercase tracking-wider text-[#617189]">
                <tr>
                  <th className="w-10 px-3 py-2 text-center">Cmp</th>
                  <th className="px-3 py-2">Nombre / Activo</th>
                  <th className="px-3 py-2">Rango</th>
                  <th className="px-3 py-2 text-right">Retorno</th>
                  <th className="px-3 py-2 text-right">B&amp;H</th>
                  <th className="px-3 py-2 text-right">Win Rate</th>
                  <th className="px-3 py-2 text-right">PF</th>
                  <th className="px-3 py-2 text-right">Max DD</th>
                  <th className="px-3 py-2 text-right">Trades</th>
                  <th className="px-3 py-2 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a2436]/70 font-mono text-[11px]">
                {runs.map((r) => {
                  const checked = selectedIds.includes(r.id);
                  return (
                    <tr key={r.id} className={checked ? "bg-emerald-500/5" : "hover:bg-[#121a2b]/70"}>
                      <td className="px-3 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelectRun(r.id)}
                          className="h-3.5 w-3.5 accent-emerald-500"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-sans font-semibold text-[#e6edf7]">
                          {r.name || `${r.symbol} ${r.timeframe}`}
                        </div>
                        <div className="text-[10px] text-[#617189]">
                          {r.symbol} · {r.timeframe}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-[10px] text-[#93a4bd]">
                        {r.fromDate} → {r.toDate}
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-semibold ${
                          r.netReturnPct >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {r.netReturnPct >= 0 ? "+" : ""}
                        {r.netReturnPct.toFixed(2)}%
                      </td>
                      <td className="px-3 py-2 text-right text-cyan-300">
                        {r.buyAndHoldReturnPct >= 0 ? "+" : ""}
                        {r.buyAndHoldReturnPct.toFixed(2)}%
                      </td>
                      <td className="px-3 py-2 text-right text-[#cbd5e1]">
                        {r.winRatePct.toFixed(1)}%
                      </td>
                      <td className="px-3 py-2 text-right text-[#cbd5e1]">
                        {r.profitFactor >= 999 ? "∞" : r.profitFactor.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right text-rose-400">
                        -{r.maxDrawdownPct.toFixed(2)}%
                      </td>
                      <td className="px-3 py-2 text-right text-[#93a4bd]">{r.totalTrades}</td>
                      <td className="px-3 py-2">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onLoadRunConfig(r)}
                            className="rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-medium text-cyan-300 transition hover:bg-cyan-500/20"
                          >
                            Cargar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedIds((prev) => prev.filter((x) => x !== r.id));
                              void onDeleteRun(r.id);
                            }}
                            className="rounded p-1 text-[#617189] transition hover:text-rose-400"
                            title="Eliminar corrida"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
