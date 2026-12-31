"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";
import { INVESTOR_STRATEGY_LIST } from "@/lib/paper/presets";
import { RADAR_PATTERNS } from "@/lib/radar/patterns";

interface MethodologyModalProps {
  open: boolean;
  onClose: () => void;
}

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Metodología y Criterios de Evaluación
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Cómo QuantRadar estudia acciones y bonos, protege la liquidez y simula resultados históricos
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-6 overflow-y-auto p-6 text-xs">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Pillar
              title="Buy & Hold Inteligente (Sin Longs ni Shorts)"
              body="Compramos acciones y bonos reales sin apalancamiento ni techos fijos que corten ganadores temprano. Si comprás NVDA en una caída, la dejamos crecer durante todo el año."
            />
            <Pillar
              title="Acumulación en Caídas + Calidad"
              body="Evaluamos de qué es capaz cada empresa (calidad A+/A/B y su rango típico de corrección desde máximos de 52 semanas) para acumular hasta 3 tandas cuando aparece un descuento real."
            />
            <Pillar
              title="Rotación por Mejor Oportunidad"
              body="Conservamos reserva táctica de liquidez para aprovechar caídas. Si surge una oportunidad excepcional y falta efectivo, rotamos desde un bono refugio o una posición estancada."
            />
            <Pillar
              title="Cero Look-Ahead Bias"
              body="En 2025, 2024 y multi-año, el motor descarta físicamente toda vela futura antes de calcular indicadores. Cada decisión usa únicamente la información disponible ese día."
            />
          </div>

          <div>
            <h4 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
              Estrategias de Inversores Profesionales ({INVESTOR_STRATEGY_LIST.length})
            </h4>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {INVESTOR_STRATEGY_LIST.map((s) => (
                <div
                  key={s.id}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">{s.label}</span>
                    <span className="text-[10px] font-medium text-[var(--text-muted)]">
                      {s.guru}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-snug text-[var(--text-secondary)]">
                    {s.description}
                  </p>
                  <p className="mt-1.5 text-[11px] font-medium text-[var(--positive)]">
                    {s.buyRule}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h4 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
              Catálogo de Patrones Históricos ({RADAR_PATTERNS.length})
            </h4>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {RADAR_PATTERNS.map((p) => (
                <div
                  key={p.id}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[var(--text-primary)]">{p.name}</span>
                    <span
                      className={`font-mono text-[10px] font-semibold ${
                        p.side === "LONG" ? "text-[var(--positive)]" : "text-[var(--negative)]"
                      }`}
                    >
                      {p.side}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[var(--text-secondary)]">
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
    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4">
      <h4 className="font-semibold text-[var(--text-primary)]">{title}</h4>
      <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">{body}</p>
    </div>
  );
}
