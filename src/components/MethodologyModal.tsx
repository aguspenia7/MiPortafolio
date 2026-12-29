"use client";

import React, { useEffect } from "react";
import { ShieldCheck, Sparkles, X } from "lucide-react";
import { RADAR_PATTERNS } from "@/lib/radar/patterns";

interface MethodologyModalProps {
  open: boolean;
  onClose: () => void;
}

const CAT_BADGE: Record<string, string> = {
  INSTITUCIONAL: "bg-amber-500/15 text-amber-200 border-amber-500/30",
  TENDENCIA: "bg-cyan-500/15 text-cyan-200 border-cyan-500/30",
  REVERSION: "bg-violet-500/15 text-violet-200 border-violet-500/30",
  ESTRUCTURA: "bg-emerald-500/15 text-emerald-200 border-emerald-500/30",
  BREAKOUT: "bg-rose-500/15 text-rose-200 border-rose-500/30",
};

export function MethodologyModal({ open, onClose }: MethodologyModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#1f2b40] bg-[#0a0f1a] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#1a2436] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-semibold text-[#e6edf7]">
                Metodología Cuantitativa y Catálogo (22 Patrones)
              </h3>
              <p className="text-[11px] text-[#617189]">
                Cómo QuantRadar valida señales sin look-ahead bias y asigna palanca dinámica
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#1a2436] bg-[#0d1320] text-[#93a4bd] hover:text-[#e6edf7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto p-5 text-xs">
          {/* Quantitative pillars */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Pillar
              title="Cero Look-Ahead Bias"
              body="Todos los indicadores (EMA, RSI, ATR, MACD, ADX, Bollinger, Keltner, Donchian y pivotes S/R) son estrictamente causales: evalúan únicamente velas cerradas ≤ t. Ante ambigüedad intravela, SL se ejecuta antes que TP."
            />
            <Pillar
              title="Wilson 90% Lower Bound"
              body="Penaliza muestras pequeñas para evitar sobreajuste: un patrón con 2/2 (100%) queda por debajo de 18/20 (90%) al ranquear oportunidades."
            />
            <Pillar
              title="Consistencia Año 1 vs Año 2 (2A ✓)"
              body="Divide el historial de 2 años en dos mitades y verifica si el patrón mantuvo Win Rate ≥ 50% en ambos períodos por separado."
            />
            <Pillar
              title="Palanca Dinámica Segura (x2–x10)"
              body="Asigna apalancamiento aislado según Score (0–100): A+ (x10), A (x5), B (x3), C (x2), siempre limitado para que la distancia a liquidación supere 1.25× el Stop Loss."
            />
          </div>

          {/* 22-pattern catalog */}
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-[#e6edf7]">
              <Sparkles className="h-4 w-4 text-amber-400" />
              Catálogo completo ({RADAR_PATTERNS.length} estrategias)
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {RADAR_PATTERNS.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-[#1a2436] bg-[#0d1320] p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-semibold text-[#e6edf7]">{p.name}</span>
                    <div className="flex items-center gap-1 font-mono text-[9px]">
                      <span
                        className={`rounded border px-1.5 py-0.5 ${
                          CAT_BADGE[p.category] ?? CAT_BADGE.TENDENCIA
                        }`}
                      >
                        {p.category}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-bold ${
                          p.side === "LONG"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-rose-500/15 text-rose-300"
                        }`}
                      >
                        {p.side}
                      </span>
                    </div>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[#93a4bd]">
                    {p.description}
                  </p>
                  <div className="mt-1.5 font-mono text-[10px] text-[#617189]">
                    SL: {p.atrSlMult}× ATR · TP: {p.atrTpMult}× ATR (R:R{" "}
                    {(p.atrTpMult / p.atrSlMult).toFixed(2)}x)
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Pillar({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-xl border border-[#1a2436] bg-[#0d1320] p-3.5">
      <h4 className="font-semibold text-emerald-300">{title}</h4>
      <p className="mt-1 text-[11px] leading-relaxed text-[#93a4bd]">{body}</p>
    </div>
  );
}
