"use client";

import React, { useEffect } from "react";
import { ShieldCheck, Sparkles, Trophy, X } from "lucide-react";
import { INVESTOR_STRATEGY_LIST } from "@/lib/paper/presets";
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
                Metodología: Estrategias Profesionales, Liquidez y 22 Patrones
              </h3>
              <p className="text-[11px] text-[#617189]">
                Cómo QuantRadar estudia acciones y bonos, define precios objetivo y simula resultados sin sesgo futuro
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

        <div className="space-y-6 overflow-y-auto p-5 text-xs">
          {/* Core pillars */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Pillar
              title="Preservación de Liquidez"
              body="Cada cartera mantiene un piso mínimo de efectivo (15%–30% USD) y escala entradas de forma gradual. Nunca invierte el 100% el primer día: conserva caja para esperar descuentos reales."
            />
            <Pillar
              title="Precios Objetivo Explicados"
              body="Cruza soportes y resistencias pivote causales (5,5) y (10,10), medias móviles (EMA 20/50/200), Bandas de Bollinger y Z-Score para mostrar exactamente qué precio buscamos y por qué."
            />
            <Pillar
              title="Cero Look-Ahead Bias"
              body="Tanto el análisis actual como el simulador histórico de 1 a 3 años evalúan únicamente velas cerradas ≤ t. Ante ambigüedad intravela, el Stop Loss se ejecuta antes que el Take Profit."
            />
            <Pillar
              title="Wilson 90% + Consistencia 2 Años"
              body="Penaliza patrones con pocos trades y verifica que la estrategia haya mantenido rendimiento consistente en distintos tramos históricos antes de considerarla oportunidad."
            />
          </div>

          {/* 6 Professional Investor Strategies */}
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-[#e6edf7]">
              <Trophy className="h-4 w-4 text-emerald-400" />
              Estrategias de Inversores Profesionales ({INVESTOR_STRATEGY_LIST.length})
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {INVESTOR_STRATEGY_LIST.map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl border border-[#1a2436] bg-[#0d1320] p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-semibold text-[#e6edf7]">{s.label}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] ${s.badgeClass}`}>
                      {s.guru}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-snug text-[#93a4bd]">
                    {s.description}
                  </p>
                  <p className="mt-1.5 text-[10px] text-emerald-300/90">
                    Regla de compra: {s.buyRule}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* 22-pattern catalog */}
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-[#e6edf7]">
              <Sparkles className="h-4 w-4 text-amber-400" />
              Catálogo de patrones técnicos ({RADAR_PATTERNS.length} estrategias)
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
