"use client";

import React, { useMemo, useState } from "react";
import { ArrowDownUp, Download, Focus } from "lucide-react";
import { SimulatedTrade } from "@/lib/backtest/types";

interface TradesTableProps {
  trades: SimulatedTrade[];
  symbol: string;
  onSelectTrade: (trade: SimulatedTrade) => void;
}

type SortKey = "tradeIndex" | "entryTime" | "pnlPct" | "pnlUsd" | "equityAfter";

function fmtDate(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  return d.toLocaleString("es-AR", {
    year: "2-digit",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  });
}

function fmtPrice(value: number): string {
  if (Math.abs(value) >= 1000) return value.toFixed(2);
  if (Math.abs(value) >= 1) return value.toFixed(4);
  return value.toFixed(6);
}

const EXIT_BADGES: Record<SimulatedTrade["exitReason"], { label: string; cls: string }> = {
  TP: {
    label: "TP",
    cls: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
  },
  SL: {
    label: "SL",
    cls: "border-rose-500/35 bg-rose-500/15 text-rose-300",
  },
  TRAILING_SL: {
    label: "Trailing SL",
    cls: "border-amber-500/35 bg-amber-500/15 text-amber-300",
  },
  END_OF_DATA: {
    label: "Fin de rango",
    cls: "border-slate-500/35 bg-slate-500/15 text-slate-300",
  },
};

export function TradesTable({ trades, symbol, onSelectTrade }: TradesTableProps) {
  const [sideFilter, setSideFilter] = useState<"ALL" | "LONG" | "SHORT">("ALL");
  const [outcomeFilter, setOutcomeFilter] = useState<"ALL" | "WIN" | "LOSS">("ALL");
  const [reasonFilter, setReasonFilter] = useState<
    "ALL" | "TP" | "SL" | "TRAILING_SL" | "END_OF_DATA"
  >("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("tradeIndex");
  const [sortAsc, setSortAsc] = useState(true);

  const filtered = useMemo(() => {
    return trades
      .filter((t) => (sideFilter === "ALL" ? true : t.side === sideFilter))
      .filter((t) =>
        outcomeFilter === "ALL"
          ? true
          : outcomeFilter === "WIN"
            ? t.pnlUsd > 0
            : t.pnlUsd < 0,
      )
      .filter((t) => (reasonFilter === "ALL" ? true : t.exitReason === reasonFilter))
      .slice()
      .sort((a, b) => {
        const diff = a[sortKey] - b[sortKey];
        return sortAsc ? diff : -diff;
      });
  }, [trades, sideFilter, outcomeFilter, reasonFilter, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else {
      setSortKey(key);
      setSortAsc(key === "tradeIndex" || key === "entryTime");
    }
  };

  const handleExportCsv = () => {
    const header = [
      "ID",
      "Lado",
      "EntradaUTC",
      "SalidaUTC",
      "PrecioEntrada",
      "PrecioSalida",
      "SL",
      "TP",
      "PosicionUSD",
      "ComisionUSD",
      "PnL_USD",
      "PnL_Pct",
      "CapitalFinal",
      "MotivoCierre",
      "Reglas",
    ].join(",");

    const rows = filtered.map((t) =>
      [
        t.tradeIndex,
        t.side,
        new Date(t.entryTime * 1000).toISOString(),
        new Date(t.exitTime * 1000).toISOString(),
        t.entryPrice,
        t.exitPrice,
        t.stopLossPrice,
        t.takeProfitPrice,
        t.positionUsd.toFixed(2),
        t.feeUsd.toFixed(4),
        t.pnlUsd.toFixed(2),
        t.pnlPct.toFixed(2),
        t.equityAfter.toFixed(2),
        t.exitReason,
        `"${t.triggerReasons.join(" | ").replace(/"/g, '""')}"`,
      ].join(","),
    );

    const blob = new Blob([`${header}\n${rows.join("\n")}`], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `backtest-${symbol}-trades.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[#1a2436] bg-[#0b111d] p-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={sideFilter}
            onChange={(e) => setSideFilter(e.target.value as "ALL" | "LONG" | "SHORT")}
            className="rounded-lg border border-[#1a2436] bg-[#0d1320] px-2.5 py-1.5 text-xs text-[#e6edf7] outline-none"
          >
            <option value="ALL">Lado: Todos</option>
            <option value="LONG">Solo LONG</option>
            <option value="SHORT">Solo SHORT</option>
          </select>

          <select
            value={outcomeFilter}
            onChange={(e) => setOutcomeFilter(e.target.value as "ALL" | "WIN" | "LOSS")}
            className="rounded-lg border border-[#1a2436] bg-[#0d1320] px-2.5 py-1.5 text-xs text-[#e6edf7] outline-none"
          >
            <option value="ALL">Resultado: Todos</option>
            <option value="WIN">Ganadoras</option>
            <option value="LOSS">Perdedoras</option>
          </select>

          <select
            value={reasonFilter}
            onChange={(e) =>
              setReasonFilter(
                e.target.value as "ALL" | "TP" | "SL" | "TRAILING_SL" | "END_OF_DATA",
              )
            }
            className="rounded-lg border border-[#1a2436] bg-[#0d1320] px-2.5 py-1.5 text-xs text-[#e6edf7] outline-none"
          >
            <option value="ALL">Motivo: Todos</option>
            <option value="TP">Take Profit (TP)</option>
            <option value="SL">Stop Loss (SL)</option>
            <option value="TRAILING_SL">Trailing SL</option>
            <option value="END_OF_DATA">Fin de rango</option>
          </select>

          <span className="font-mono text-[11px] text-[#617189]">
            Mostrando {filtered.length} de {trades.length}
          </span>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#1a2436] bg-[#0d1320] px-3 py-1.5 text-xs font-medium text-[#cbd5e1] transition hover:border-cyan-500/40 hover:text-cyan-300 disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" />
          Exportar CSV
        </button>
      </div>

      {/* Table */}
      <div className="max-h-[460px] overflow-auto rounded-lg border border-[#1a2436]">
        <table className="w-full min-w-[820px] border-collapse text-left text-xs tabular-nums">
          <thead className="sticky top-0 z-10 bg-[#0d1320] text-[10px] uppercase tracking-wider text-[#617189]">
            <tr>
              <th className="px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => toggleSort("tradeIndex")}
                  className="inline-flex items-center gap-1 hover:text-[#e6edf7]"
                >
                  # <ArrowDownUp className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-2.5">Lado</th>
              <th className="px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => toggleSort("entryTime")}
                  className="inline-flex items-center gap-1 hover:text-[#e6edf7]"
                >
                  Entrada / Salida (UTC) <ArrowDownUp className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-2.5">Precios (In → Out)</th>
              <th className="px-3 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort("pnlPct")}
                  className="inline-flex items-center gap-1 hover:text-[#e6edf7]"
                >
                  PnL % <ArrowDownUp className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort("pnlUsd")}
                  className="inline-flex items-center gap-1 hover:text-[#e6edf7]"
                >
                  PnL USD <ArrowDownUp className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort("equityAfter")}
                  className="inline-flex items-center gap-1 hover:text-[#e6edf7]"
                >
                  Capital <ArrowDownUp className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-2.5">Motivo</th>
              <th className="px-3 py-2.5">Señal</th>
              <th className="px-3 py-2.5 text-center">Ver</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1a2436]/70 font-mono text-[11px]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center font-sans text-xs text-[#617189]">
                  No hay operaciones que coincidan con el filtro seleccionado.
                </td>
              </tr>
            ) : (
              filtered.map((t) => {
                const isWin = t.pnlUsd >= 0;
                const badge = EXIT_BADGES[t.exitReason];
                return (
                  <tr
                    key={t.tradeIndex}
                    onClick={() => onSelectTrade(t)}
                    className="cursor-pointer transition hover:bg-[#121a2b]/90"
                  >
                    <td className="px-3 py-2 text-[#617189]">#{t.tradeIndex}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                          t.side === "LONG"
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                            : "border-rose-500/30 bg-rose-500/10 text-rose-300"
                        }`}
                      >
                        {t.side}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-[#cbd5e1]">
                      <div>{fmtDate(t.entryTime)}</div>
                      <div className="text-[10px] text-[#617189]">{fmtDate(t.exitTime)}</div>
                    </td>
                    <td className="px-3 py-2 text-[#cbd5e1]">
                      {fmtPrice(t.entryPrice)}{" "}
                      <span className="text-[#617189]">→</span> {fmtPrice(t.exitPrice)}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-semibold ${
                        isWin ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {isWin ? "+" : ""}
                      {t.pnlPct.toFixed(2)}%
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-semibold ${
                        isWin ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {isWin ? "+" : "-"}${Math.abs(t.pnlUsd).toFixed(2)}
                    </td>
                    <td className="px-3 py-2 text-right text-[#cbd5e1]">
                      ${t.equityAfter.toFixed(2)}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-medium ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td
                      className="max-w-[200px] truncate px-3 py-2 font-sans text-[10px] text-[#93a4bd]"
                      title={t.triggerReasons.join(" · ")}
                    >
                      {t.triggerReasons.join(" · ")}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectTrade(t);
                        }}
                        className="rounded p-1 text-cyan-400 transition hover:bg-cyan-500/15"
                        title="Enfocar operación en el gráfico"
                      >
                        <Focus className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
