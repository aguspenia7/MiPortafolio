"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";
import { INVESTOR_STRATEGY_LIST } from "@/lib/paper/presets";

interface MethodologyModalProps {
  open: boolean;
  onClose: () => void;
  onOpenLegal?: () => void;
}

export function MethodologyModal({ open, onClose, onOpenLegal }: MethodologyModalProps) {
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
              Cómo MiPortafolio estudia acciones y bonos, protege la liquidez y ejecuta seguimiento real
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar metodología"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-6 overflow-y-auto p-6 text-xs">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Pillar
              title="1. Buy & Hold Institucional (Baja Rotación)"
              body="Compramos empresas de alta calidad sin longs, shorts ni techos fijos que corten ganadores temprano. Las mayores ganancias vienen de mantener compounders a través de correcciones normales."
            />
            <Pillar
              title="2. Estudio Causal en 4 Pilares (Cero Look-Ahead)"
              body="Cada día se evalúa solo con los datos disponibles hasta esa fecha en: calidad de negocio, tendencia 6–12M (EMA 200), precio de entrada (descuento desde máx. 52s) y consistencia."
            />
            <Pillar
              title="3. Liquidez Táctica + Aportes Mensuales (DCA)"
              body="La reserva táctica no se gasta en ruido diario: se despliega en oportunidades reales o caídas ≥ 10%. También podés simular aportes mensuales automáticos para ver cómo dirigir cada depósito."
            />
            <Pillar
              title="4. Horario Regular Estricto y Precios Reales"
              body="Las operaciones sobre acciones, ETFs, ADRs y bonos de EE.UU. solo se ejecutan en sesión regular NYSE/NASDAQ (09:30–16:00 ET) usando Yahoo Finance regularMarketPrice, sin pre-market ni after-hours. En Modo Pro los fundamentales se leen en vivo del mercado."
            />
            <Pillar
              title="5. Argentina: Paridad CEDEAR BYMA y Dólar CCL Real"
              body="Toda cifra en pesos utiliza el tipo de cambio CCL histórico real de cada período y los ratios oficiales de CEDEARs de BYMA, mostrando siempre la equivalencia exacta en dólares (US$)."
            />
            <Pillar
              title="6. Notificaciones Automáticas en Vivo"
              body="Cada cartera modelo y cada cartera personalizada registra un feed unificado de compras, ventas y rotaciones ejecutadas automáticamente, con precio, cantidad y motivo."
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

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-3 text-[11px] text-[var(--text-secondary)]">
            <span>
              Herramienta educativa y de simulación cuantitativa. No constituye asesoramiento
              financiero personalizado ni custodia fondos.
            </span>
            {onOpenLegal && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLegal();
                }}
                className="font-semibold text-[var(--text-primary)] underline underline-offset-2 hover:text-[var(--positive)]"
              >
                Ver Aviso Legal y CNV
              </button>
            )}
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
