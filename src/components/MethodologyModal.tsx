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
              Cómo MiPortafolio estudia acciones y bonos, protege la liquidez y simula resultados históricos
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
              title="Buy & Hold Institucional (Baja Rotación)"
              body="Compramos empresas de alta calidad sin longs, shorts ni techos fijos que corten ganadores temprano. Las grandes ganancias vienen de mantener compounders a través de correcciones normales."
            />
            <Pillar
              title="Estudio en 4 Pilares Causales"
              body="Cada activo se puntúa sin mirar el futuro en: Calidad de negocio (foso y eficiencia de volatilidad), Tendencia 6–12M (EMA 200), Precio de entrada (descuento real desde máx. 52s) y Consistencia."
            />
            <Pillar
              title="Núcleo + Reserva Táctica Protegida"
              body="Entre 70% y 88% se construye escalonadamente en los mejores líderes. Entre 12% y 30% queda en efectivo táctico que no se gasta en ruido diario: solo se despliega en caídas reales o drawdowns ≥ 10%."
            />
            <Pillar
              title="Revisión Trimestral y Cero Look-Ahead Bias"
              body="Sin salidas de pánico por -20% ni rotación cada 20 días. Solo se revisa una vez por trimestre (máx. 1 cambio si una posición débil bajo EMA 200 queda +20 pts abajo de un líder A+/A sano)."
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
