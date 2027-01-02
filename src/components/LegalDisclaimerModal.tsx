"use client";

import React, { useEffect } from "react";
import { Clock, Info, Scale, ShieldAlert, X } from "lucide-react";

interface LegalDisclaimerModalProps {
  open: boolean;
  onClose: () => void;
}

export function LegalDisclaimerModal({ open, onClose }: LegalDisclaimerModalProps) {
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
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Scale className="h-4 w-4 text-[var(--text-secondary)]" />
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Aviso Legal y Descargo de Responsabilidad
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Información importante sobre el uso de MiPortafolio en Argentina e internacional
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar aviso legal"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-6 text-xs leading-relaxed text-[var(--text-secondary)]">
          <LegalSection
            icon={<Info className="h-4 w-4 text-[var(--brand-accent)]" />}
            title="1. Naturaleza Informativa y Educativa (Sin Asesoramiento Financiero / CNV)"
            body="MiPortafolio es una herramienta tecnológica de estudio cuantitativo, simulación histórica y seguimiento informativo. No es un Agente de Liquidación y Compensación (ALyC), no se encuentra regulada como asesor financiero ni agente productor ante la Comisión Nacional de Valores (CNV), y no recibe, administra ni custodia dinero o activos financieros de los usuarios."
          />

          <LegalSection
            icon={<ShieldAlert className="h-4 w-4 text-[var(--warning)]" />}
            title="2. Riesgos de Mercado y Transparencia"
            body="Los resultados históricos (2024–2026) y el seguimiento en curso del ciclo 2027 reflejan tanto ganancias como pérdidas genuinas calculadas de forma causal (sin mirar datos futuros). Toda inversión en acciones, ETFs, bonos o CEDEARs conlleva riesgo de pérdida parcial o total de capital. Rendimientos pasados no garantizan resultados futuros."
          />

          <LegalSection
            icon={<Clock className="h-4 w-4 text-[var(--positive)]" />}
            title="3. Fuentes de Datos y Horarios de Mercado"
            body="Las cotizaciones de acciones, ETFs, ADRs y bonos corresponden exclusivamente a precios regulares de mercado (NYSE/NASDAQ, lunes a viernes de 09:30 a 16:00 ET vía Yahoo Finance regularMarketPrice, sin pre-market ni after-hours). Las conversiones a pesos argentinos utilizan cotizaciones de referencia CCL/MEP y ratios oficiales de CEDEARs publicados para BYMA. Los fundamentales mostrados en Modo Pro provienen de reportes públicos disponibles y pueden presentar demoras del proveedor."
          />

          <LegalSection
            icon={<Scale className="h-4 w-4 text-[var(--text-muted)]" />}
            title="4. Responsabilidad del Usuario"
            body="Ningún dato, métrica, cartera modelo ni notificación de MiPortafolio constituye una recomendación personalizada de compra, venta o tenencia de valores negociables. Cada inversor toma sus propias decisiones y opera bajo su exclusiva responsabilidad a través de su broker o ALyC habilitado."
          />

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-3 text-[11px] text-[var(--text-muted)]">
            Última actualización: 2027 · MiPortafolio · Córdoba, Argentina.
          </div>
        </div>
      </div>
    </div>
  );
}

function LegalSection({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4">
      <div className="flex items-center gap-2">
        {icon}
        <h4 className="font-semibold text-[var(--text-primary)]">{title}</h4>
      </div>
      <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">{body}</p>
    </div>
  );
}
