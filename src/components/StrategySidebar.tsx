"use client";

import React from "react";
import {
  Calendar,
  Download,
  Loader2,
  Play,
  ShieldAlert,
  Sparkles,
  Wallet,
} from "lucide-react";
import { RuleBuilderSection } from "@/components/RuleBuilderSection";
import {
  STRATEGY_PRESETS,
  StrategyConfig,
  StrategyPreset,
} from "@/lib/backtest/types";
import {
  CRYPTO_PRESETS,
  MarketType,
  TIMEFRAMES,
  USA_PRESETS,
} from "@/lib/types";

export type DatePresetKey = "3M" | "6M" | "1Y" | "2Y";

interface StrategySidebarProps {
  config: StrategyConfig;
  onChange: (next: StrategyConfig) => void;
  activeDatePreset: DatePresetKey | null;
  onApplyDatePreset: (preset: DatePresetKey) => void;
  onApplyStrategyPreset: (preset: StrategyPreset) => void;
  onRunBacktest: () => void;
  onLoadCandlesOnly: () => void;
  loadingCandles: boolean;
  runningBacktest: boolean;
}

export function StrategySidebar({
  config,
  onChange,
  activeDatePreset,
  onApplyDatePreset,
  onApplyStrategyPreset,
  onRunBacktest,
  onLoadCandlesOnly,
  loadingCandles,
  runningBacktest,
}: StrategySidebarProps) {
  const presets = config.market === "CRYPTO" ? CRYPTO_PRESETS : USA_PRESETS;
  const busy = loadingCandles || runningBacktest;

  const patch = (partial: Partial<StrategyConfig>) => {
    onChange({ ...config, ...partial });
  };

  const handleMarketSwitch = (nextMarket: MarketType) => {
    const defaultSym = nextMarket === "CRYPTO" ? "BTCUSDT" : "AAPL";
    patch({ market: nextMarket, symbol: defaultSym });
  };

  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-[#1a2436] bg-[#0a0f1a] lg:h-[calc(100vh-3.5rem)] lg:w-[368px] lg:border-b-0 lg:border-r">
      {/* Scrollable controls */}
      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        {/* Quick Strategy Presets */}
        <div>
          <label className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#93a4bd]">
            <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            Plantillas Rápidas
          </label>
          <div className="flex flex-wrap gap-1.5">
            {STRATEGY_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                title={preset.description}
                onClick={() => onApplyStrategyPreset(preset)}
                className="rounded-lg border border-[#1a2436] bg-[#0d1320] px-2.5 py-1.5 text-[11px] font-medium text-[#cbd5e1] transition hover:border-amber-500/40 hover:bg-amber-500/10 hover:text-amber-200"
              >
                {preset.name}
              </button>
            ))}
          </div>
        </div>

        {/* Section 1: Market, Asset, Timeframe & Dates */}
        <div className="space-y-3 border-t border-[#1a2436] pt-4">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#1a2436] bg-[#0d1320] p-1">
            <button
              type="button"
              onClick={() => handleMarketSwitch("CRYPTO")}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                config.market === "CRYPTO"
                  ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                  : "border border-transparent text-[#93a4bd] hover:text-[#e6edf7]"
              }`}
            >
              Crypto · Binance
            </button>
            <button
              type="button"
              onClick={() => handleMarketSwitch("USA")}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                config.market === "USA"
                  ? "border border-cyan-500/30 bg-cyan-500/15 text-cyan-300"
                  : "border border-transparent text-[#93a4bd] hover:text-[#e6edf7]"
              }`}
            >
              Acciones USA
            </button>
          </div>

          <div>
            <label
              htmlFor="asset-symbol"
              className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-[#617189]"
            >
              Activo ({config.market === "CRYPTO" ? "Par USDT" : "Ticker USA"})
            </label>
            <input
              id="asset-symbol"
              type="text"
              value={config.symbol}
              onChange={(e) => patch({ symbol: e.target.value.toUpperCase() })}
              onKeyDown={(e) => {
                if (e.key === "Enter") onRunBacktest();
              }}
              placeholder={config.market === "CRYPTO" ? "Ej. BTCUSDT" : "Ej. AAPL"}
              className="w-full rounded-lg border border-[#1a2436] bg-[#0d1320] px-3 py-1.5 font-mono text-sm text-[#e6edf7] placeholder-[#617189] outline-none transition focus:border-cyan-500/60"
            />
            <div className="mt-1.5 flex flex-wrap gap-1">
              {presets.map((p) => {
                const selected = config.symbol.trim().toUpperCase() === p.symbol;
                return (
                  <button
                    key={p.symbol}
                    type="button"
                    onClick={() => patch({ symbol: p.symbol, market: p.market })}
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] transition ${
                      selected
                        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                        : "border-[#1a2436] bg-[#0d1320] text-[#93a4bd] hover:border-[#26334a] hover:text-[#e6edf7]"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-[#617189]">
              Temporalidad
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {TIMEFRAMES.map((tf) => {
                const active = config.timeframe === tf;
                return (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => patch({ timeframe: tf })}
                    className={`rounded-lg border py-1.5 font-mono text-xs font-medium transition ${
                      active
                        ? "border-cyan-500/40 bg-cyan-500/15 text-cyan-300"
                        : "border-[#1a2436] bg-[#0d1320] text-[#93a4bd] hover:border-[#26334a] hover:text-[#e6edf7]"
                    }`}
                  >
                    {tf}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#617189]">
                <Calendar className="h-3 w-3" /> Rango
              </span>
              <div className="flex gap-1">
                {(["3M", "6M", "1Y", "2Y"] as DatePresetKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onApplyDatePreset(key)}
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium transition ${
                      activeDatePreset === key
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-[#121a2b] text-[#93a4bd] hover:text-[#e6edf7]"
                    }`}
                  >
                    {key === "1Y" ? "1A" : key === "2Y" ? "2A" : key}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={config.fromDate}
                onChange={(e) => patch({ fromDate: e.target.value })}
                className="w-full rounded-lg border border-[#1a2436] bg-[#0d1320] px-2 py-1.5 font-mono text-[11px] text-[#e6edf7] outline-none focus:border-cyan-500/60"
              />
              <input
                type="date"
                value={config.toDate}
                onChange={(e) => patch({ toDate: e.target.value })}
                className="w-full rounded-lg border border-[#1a2436] bg-[#0d1320] px-2 py-1.5 font-mono text-[11px] text-[#e6edf7] outline-none focus:border-cyan-500/60"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Capital, Position Sizing & Fees */}
        <div className="space-y-2.5 border-t border-[#1a2436] pt-4">
          <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#93a4bd]">
            <Wallet className="h-3.5 w-3.5 text-cyan-400" />
            Capital y Comisiones
          </label>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <span className="mb-1 block text-[10px] text-[#617189]">Capital (USD)</span>
              <input
                type="number"
                min={10}
                step={100}
                value={config.initialCapital}
                onChange={(e) =>
                  patch({
                    initialCapital: Math.max(10, Number(e.target.value) || 1000),
                  })
                }
                className="w-full rounded-lg border border-[#1a2436] bg-[#0d1320] px-2 py-1.5 font-mono text-xs text-[#e6edf7] outline-none focus:border-cyan-500/60 tabular-nums"
              />
            </div>
            <div>
              <span className="mb-1 block text-[10px] text-[#617189]">Posición (%)</span>
              <input
                type="number"
                min={1}
                max={100}
                step={5}
                value={config.positionSizePct}
                onChange={(e) =>
                  patch({
                    positionSizePct: Math.min(
                      100,
                      Math.max(1, Number(e.target.value) || 100),
                    ),
                  })
                }
                className="w-full rounded-lg border border-[#1a2436] bg-[#0d1320] px-2 py-1.5 font-mono text-xs text-[#e6edf7] outline-none focus:border-cyan-500/60 tabular-nums"
              />
            </div>
            <div>
              <span className="mb-1 block text-[10px] text-[#617189]">Comisión (%)</span>
              <input
                type="number"
                min={0}
                max={5}
                step={0.01}
                value={config.feePct}
                onChange={(e) =>
                  patch({
                    feePct: Math.min(5, Math.max(0, Number(e.target.value) || 0)),
                  })
                }
                className="w-full rounded-lg border border-[#1a2436] bg-[#0d1320] px-2 py-1.5 font-mono text-xs text-[#e6edf7] outline-none focus:border-cyan-500/60 tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Section 3: Entry Rules */}
        <div className="space-y-2.5 border-t border-[#1a2436] pt-4">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#93a4bd]">
            Reglas de Entrada (AND / OR)
          </span>

          <RuleBuilderSection
            side="LONG"
            enabled={config.longEnabled}
            onToggleEnabled={(v) => patch({ longEnabled: v })}
            logic={config.longLogic}
            onChangeLogic={(v) => patch({ longLogic: v })}
            rules={config.longRules}
            onChangeRules={(v) => patch({ longRules: v })}
          />

          <RuleBuilderSection
            side="SHORT"
            enabled={config.shortEnabled}
            onToggleEnabled={(v) => patch({ shortEnabled: v })}
            logic={config.shortLogic}
            onChangeLogic={(v) => patch({ shortLogic: v })}
            rules={config.shortRules}
            onChangeRules={(v) => patch({ shortRules: v })}
          />
        </div>

        {/* Section 4: Risk Management */}
        <div className="space-y-2.5 border-t border-[#1a2436] pt-4">
          <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#93a4bd]">
            <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
            Gestión de Riesgo
          </label>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="mb-1 block text-[10px] text-[#617189]">Stop Loss (%)</span>
              <input
                type="number"
                min={0.1}
                max={95}
                step={0.1}
                value={config.stopLossPct}
                onChange={(e) =>
                  patch({
                    stopLossPct: Math.min(95, Math.max(0.1, Number(e.target.value) || 0.1)),
                  })
                }
                className="w-full rounded-lg border border-rose-500/25 bg-[#0d1320] px-2.5 py-1.5 font-mono text-xs text-rose-200 outline-none focus:border-rose-400/60 tabular-nums"
              />
            </div>
            <div>
              <span className="mb-1 block text-[10px] text-[#617189]">Take Profit (%)</span>
              <input
                type="number"
                min={0.1}
                max={500}
                step={0.1}
                value={config.takeProfitPct}
                onChange={(e) =>
                  patch({
                    takeProfitPct: Math.min(
                      500,
                      Math.max(0.1, Number(e.target.value) || 0.1),
                    ),
                  })
                }
                className="w-full rounded-lg border border-emerald-500/25 bg-[#0d1320] px-2.5 py-1.5 font-mono text-xs text-emerald-200 outline-none focus:border-emerald-400/60 tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[#1a2436] bg-[#0d1320] px-3 py-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={config.trailingStop}
                onClick={() => patch({ trailingStop: !config.trailingStop })}
                className={`relative h-4 w-7 rounded-full transition ${
                  config.trailingStop ? "bg-amber-500" : "bg-[#26334a]"
                }`}
              >
                <span
                  className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-transform ${
                    config.trailingStop ? "left-3.5" : "left-0.5"
                  }`}
                />
              </button>
              <span className="text-xs font-medium text-[#cbd5e1]">Trailing Stop</span>
            </div>

            {config.trailingStop && (
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-[#617189]">Dist. %</span>
                <input
                  type="number"
                  min={0.1}
                  max={50}
                  step={0.1}
                  value={config.trailingPct}
                  onChange={(e) =>
                    patch({
                      trailingPct: Math.min(50, Math.max(0.1, Number(e.target.value) || 0.5)),
                    })
                  }
                  className="w-16 rounded border border-amber-500/30 bg-[#070b12] px-1.5 py-1 font-mono text-xs text-amber-200 outline-none tabular-nums"
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sticky Action Footer */}
      <div className="flex items-center gap-2 border-t border-[#1a2436] bg-[#080d17] p-3">
        <button
          type="button"
          onClick={onRunBacktest}
          disabled={busy}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-[#04110b] shadow-lg shadow-emerald-500/15 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {runningBacktest ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Simulando...
            </>
          ) : (
            <>
              <Play className="h-4 w-4 fill-current" />
              Ejecutar Backtest
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onLoadCandlesOnly}
          disabled={busy}
          title="Solo recargar velas históricas"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#1a2436] bg-[#0d1320] text-[#93a4bd] transition hover:border-cyan-500/40 hover:text-cyan-300 disabled:opacity-50"
        >
          {loadingCandles ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4" />
          )}
        </button>
      </div>
    </aside>
  );
}
