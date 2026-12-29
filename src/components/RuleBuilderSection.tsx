"use client";

import React from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  LogicOperator,
  MaCondition,
  MaType,
  RsiOperator,
  SrBounceType,
  StrategyRule,
} from "@/lib/backtest/types";

interface RuleBuilderSectionProps {
  side: "LONG" | "SHORT";
  enabled: boolean;
  onToggleEnabled: (enabled: boolean) => void;
  logic: LogicOperator;
  onChangeLogic: (logic: LogicOperator) => void;
  rules: StrategyRule[];
  onChangeRules: (rules: StrategyRule[]) => void;
}

function makeRuleId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function RuleBuilderSection({
  side,
  enabled,
  onToggleEnabled,
  logic,
  onChangeLogic,
  rules,
  onChangeRules,
}: RuleBuilderSectionProps) {
  const isLong = side === "LONG";
  const accentText = isLong ? "text-emerald-300" : "text-rose-300";
  const accentBadge = isLong
    ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
    : "border-rose-500/30 bg-rose-500/15 text-rose-300";

  const addMaRule = () => {
    const newRule: StrategyRule = {
      id: makeRuleId(isLong ? "ma-l" : "ma-s"),
      type: "MA_CROSS",
      fastType: "EMA",
      fastPeriod: 20,
      slowType: "EMA",
      slowPeriod: 50,
      condition: isLong ? "CROSS_ABOVE" : "CROSS_BELOW",
    };
    onChangeRules([...rules, newRule]);
    if (!enabled) onToggleEnabled(true);
  };

  const addRsiRule = () => {
    const newRule: StrategyRule = {
      id: makeRuleId(isLong ? "rsi-l" : "rsi-s"),
      type: "RSI_LEVEL",
      period: 14,
      operator: isLong ? "LT" : "GT",
      threshold: isLong ? 30 : 70,
    };
    onChangeRules([...rules, newRule]);
    if (!enabled) onToggleEnabled(true);
  };

  const addSrRule = () => {
    const newRule: StrategyRule = {
      id: makeRuleId(isLong ? "sr-l" : "sr-s"),
      type: "SR_BOUNCE",
      bounceType: isLong ? "SUPPORT_BOUNCE" : "RESISTANCE_BOUNCE",
      pivotLeft: 5,
      pivotRight: 5,
      tolerancePct: 0.6,
    };
    onChangeRules([...rules, newRule]);
    if (!enabled) onToggleEnabled(true);
  };

  const updateRule = (idx: number, next: StrategyRule) => {
    const copy = rules.slice();
    copy[idx] = next;
    onChangeRules(copy);
  };

  const removeRule = (idx: number) => {
    onChangeRules(rules.filter((_, i) => i !== idx));
  };

  return (
    <div className="rounded-xl border border-[#1a2436] bg-[#0d1320] p-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleEnabled(!enabled)}
            role="switch"
            aria-checked={enabled}
            className={`relative h-4 w-7 rounded-full transition ${
              enabled
                ? isLong
                  ? "bg-emerald-500"
                  : "bg-rose-500"
                : "bg-[#26334a]"
            }`}
          >
            <span
              className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-transform ${
                enabled ? "left-3.5" : "left-0.5"
              }`}
            />
          </button>
          <span className={`text-xs font-semibold tracking-wide ${enabled ? accentText : "text-[#617189]"}`}>
            {isLong ? "Entrada LONG" : "Entrada SHORT"}
          </span>
        </div>

        {/* AND / OR selector */}
        {rules.length > 1 && enabled && (
          <div className="flex items-center rounded-md border border-[#1a2436] bg-[#070b12] p-0.5 text-[10px] font-mono">
            {(["AND", "OR"] as LogicOperator[]).map((op) => (
              <button
                key={op}
                type="button"
                onClick={() => onChangeLogic(op)}
                className={`rounded px-1.5 py-0.5 font-semibold transition ${
                  logic === op
                    ? accentBadge + " border"
                    : "border border-transparent text-[#617189] hover:text-[#e6edf7]"
                }`}
              >
                {op}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Rules list */}
      {enabled && (
        <div className="mt-2.5 space-y-2">
          {rules.length === 0 && (
            <p className="rounded-lg border border-dashed border-[#26334a] px-2.5 py-2 text-[11px] text-[#617189]">
              Sin reglas cargadas. Agregá al menos una condición abajo.
            </p>
          )}

          {rules.map((rule, idx) => (
            <div key={rule.id} className="space-y-1.5">
              {idx > 0 && (
                <div className="flex items-center justify-center">
                  <span className="rounded bg-[#121a2b] px-2 py-0.5 font-mono text-[9px] font-semibold tracking-wider text-cyan-300">
                    {logic}
                  </span>
                </div>
              )}

              <div className="rounded-lg border border-[#1f2b40] bg-[#090e18] p-2.5 text-[11px]">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="font-semibold text-[#cbd5e1]">
                    {rule.type === "MA_CROSS"
                      ? "Cruce / Media Móvil"
                      : rule.type === "RSI_LEVEL"
                        ? "Nivel RSI"
                        : "Soporte / Resistencia"}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeRule(idx)}
                    className="rounded p-0.5 text-[#617189] transition hover:bg-rose-500/15 hover:text-rose-400"
                    title="Eliminar regla"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {rule.type === "MA_CROSS" && (
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      <div className="flex gap-1">
                        <select
                          value={rule.fastType}
                          onChange={(e) =>
                            updateRule(idx, { ...rule, fastType: e.target.value as MaType })
                          }
                          className="w-14 rounded border border-[#1f2b40] bg-[#0d1320] px-1 py-1 font-mono text-[10px] text-[#e6edf7] outline-none"
                        >
                          <option value="EMA">EMA</option>
                          <option value="SMA">SMA</option>
                          <option value="WMA">WMA</option>
                        </select>
                        <input
                          type="number"
                          min={2}
                          max={300}
                          value={rule.fastPeriod}
                          onChange={(e) =>
                            updateRule(idx, {
                              ...rule,
                              fastPeriod: Math.max(2, Number(e.target.value) || 2),
                            })
                          }
                          className="w-full rounded border border-[#1f2b40] bg-[#0d1320] px-1.5 py-1 font-mono text-[11px] text-[#e6edf7] outline-none tabular-nums"
                        />
                      </div>

                      <div className="flex gap-1">
                        <select
                          value={rule.slowType}
                          onChange={(e) =>
                            updateRule(idx, { ...rule, slowType: e.target.value as MaType })
                          }
                          className="w-14 rounded border border-[#1f2b40] bg-[#0d1320] px-1 py-1 font-mono text-[10px] text-[#e6edf7] outline-none"
                        >
                          <option value="EMA">EMA</option>
                          <option value="SMA">SMA</option>
                          <option value="WMA">WMA</option>
                        </select>
                        <input
                          type="number"
                          min={3}
                          max={500}
                          value={rule.slowPeriod}
                          onChange={(e) =>
                            updateRule(idx, {
                              ...rule,
                              slowPeriod: Math.max(3, Number(e.target.value) || 3),
                            })
                          }
                          className="w-full rounded border border-[#1f2b40] bg-[#0d1320] px-1.5 py-1 font-mono text-[11px] text-[#e6edf7] outline-none tabular-nums"
                        />
                      </div>
                    </div>

                    <select
                      value={rule.condition}
                      onChange={(e) =>
                        updateRule(idx, {
                          ...rule,
                          condition: e.target.value as MaCondition,
                        })
                      }
                      className="w-full rounded border border-[#1f2b40] bg-[#0d1320] px-2 py-1 text-[11px] text-[#e6edf7] outline-none"
                    >
                      <option value="CROSS_ABOVE">Rápida cruza arriba a Lenta</option>
                      <option value="CROSS_BELOW">Rápida cruza abajo a Lenta</option>
                      <option value="ABOVE">Rápida está por encima de Lenta</option>
                      <option value="BELOW">Rápida está por debajo de Lenta</option>
                    </select>
                  </div>
                )}

                {rule.type === "RSI_LEVEL" && (
                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <span className="mb-0.5 block text-[9px] text-[#617189]">Período</span>
                      <input
                        type="number"
                        min={2}
                        max={100}
                        value={rule.period}
                        onChange={(e) =>
                          updateRule(idx, {
                            ...rule,
                            period: Math.max(2, Number(e.target.value) || 14),
                          })
                        }
                        className="w-full rounded border border-[#1f2b40] bg-[#0d1320] px-1.5 py-1 font-mono text-[11px] text-[#e6edf7] outline-none tabular-nums"
                      />
                    </div>
                    <div>
                      <span className="mb-0.5 block text-[9px] text-[#617189]">Operador</span>
                      <select
                        value={rule.operator}
                        onChange={(e) =>
                          updateRule(idx, {
                            ...rule,
                            operator: e.target.value as RsiOperator,
                          })
                        }
                        className="w-full rounded border border-[#1f2b40] bg-[#0d1320] px-1 py-1 font-mono text-[10px] text-[#e6edf7] outline-none"
                      >
                        <option value="LT">&lt;</option>
                        <option value="LTE">&lt;=</option>
                        <option value="GT">&gt;</option>
                        <option value="GTE">&gt;=</option>
                        <option value="CROSS_ABOVE">Cruza ↑</option>
                        <option value="CROSS_BELOW">Cruza ↓</option>
                      </select>
                    </div>
                    <div>
                      <span className="mb-0.5 block text-[9px] text-[#617189]">Nivel</span>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        step={1}
                        value={rule.threshold}
                        onChange={(e) =>
                          updateRule(idx, {
                            ...rule,
                            threshold: Math.min(99, Math.max(1, Number(e.target.value) || 30)),
                          })
                        }
                        className="w-full rounded border border-[#1f2b40] bg-[#0d1320] px-1.5 py-1 font-mono text-[11px] text-[#e6edf7] outline-none tabular-nums"
                      />
                    </div>
                  </div>
                )}

                {rule.type === "SR_BOUNCE" && (
                  <div className="space-y-1.5">
                    <select
                      value={rule.bounceType}
                      onChange={(e) =>
                        updateRule(idx, {
                          ...rule,
                          bounceType: e.target.value as SrBounceType,
                        })
                      }
                      className="w-full rounded border border-[#1f2b40] bg-[#0d1320] px-2 py-1 text-[11px] text-[#e6edf7] outline-none"
                    >
                      <option value="SUPPORT_BOUNCE">Rebote en Soporte (pivote low)</option>
                      <option value="RESISTANCE_BOUNCE">
                        Rechazo en Resistencia (pivote high)
                      </option>
                    </select>
                    <div className="grid grid-cols-3 gap-1.5">
                      <div>
                        <span className="mb-0.5 block text-[9px] text-[#617189]">Izq.</span>
                        <input
                          type="number"
                          min={2}
                          max={20}
                          value={rule.pivotLeft}
                          onChange={(e) =>
                            updateRule(idx, {
                              ...rule,
                              pivotLeft: Math.min(20, Math.max(2, Number(e.target.value) || 5)),
                            })
                          }
                          className="w-full rounded border border-[#1f2b40] bg-[#0d1320] px-1.5 py-1 font-mono text-[11px] text-[#e6edf7] outline-none tabular-nums"
                        />
                      </div>
                      <div>
                        <span className="mb-0.5 block text-[9px] text-[#617189]">Der.</span>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={rule.pivotRight}
                          onChange={(e) =>
                            updateRule(idx, {
                              ...rule,
                              pivotRight: Math.min(20, Math.max(1, Number(e.target.value) || 5)),
                            })
                          }
                          className="w-full rounded border border-[#1f2b40] bg-[#0d1320] px-1.5 py-1 font-mono text-[11px] text-[#e6edf7] outline-none tabular-nums"
                        />
                      </div>
                      <div>
                        <span className="mb-0.5 block text-[9px] text-[#617189]">Tol. %</span>
                        <input
                          type="number"
                          min={0.05}
                          max={5}
                          step={0.1}
                          value={rule.tolerancePct}
                          onChange={(e) =>
                            updateRule(idx, {
                              ...rule,
                              tolerancePct: Math.min(
                                5,
                                Math.max(0.05, Number(e.target.value) || 0.5),
                              ),
                            })
                          }
                          className="w-full rounded border border-[#1f2b40] bg-[#0d1320] px-1.5 py-1 font-mono text-[11px] text-[#e6edf7] outline-none tabular-nums"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}

          {/* Add rule buttons */}
          <div className="flex flex-wrap gap-1 pt-0.5">
            <button
              type="button"
              onClick={addMaRule}
              className="inline-flex items-center gap-1 rounded-md border border-[#1f2b40] bg-[#090e18] px-2 py-1 text-[10px] font-medium text-[#93a4bd] transition hover:border-cyan-500/40 hover:text-cyan-300"
            >
              <Plus className="h-3 w-3" /> Media Móvil
            </button>
            <button
              type="button"
              onClick={addRsiRule}
              className="inline-flex items-center gap-1 rounded-md border border-[#1f2b40] bg-[#090e18] px-2 py-1 text-[10px] font-medium text-[#93a4bd] transition hover:border-cyan-500/40 hover:text-cyan-300"
            >
              <Plus className="h-3 w-3" /> RSI
            </button>
            <button
              type="button"
              onClick={addSrRule}
              className="inline-flex items-center gap-1 rounded-md border border-[#1f2b40] bg-[#090e18] px-2 py-1 text-[10px] font-medium text-[#93a4bd] transition hover:border-cyan-500/40 hover:text-cyan-300"
            >
              <Plus className="h-3 w-3" /> S/R Pivote
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
