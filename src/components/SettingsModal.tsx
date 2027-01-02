"use client";

import React, { useEffect } from "react";
import { Check, Globe, HelpCircle, Lock, Moon, Scale, Sun, X } from "lucide-react";
import type { CurrencyMode } from "@/lib/argentina/cedears";
import { EXPERIENCE_LEVELS, ExperienceLevel } from "@/lib/ui/experience";

interface SettingsModalProps {
  open: boolean;
  currencyMode: CurrencyMode;
  experienceLevel: ExperienceLevel;
  isDark: boolean;
  isPro?: boolean;
  onChangeCurrency: (next: CurrencyMode) => void;
  onChangeExperience: (next: ExperienceLevel) => void;
  onToggleTheme: () => void;
  onOpenMethodology: () => void;
  onOpenLegal?: () => void;
  onOpenUpgrade?: (reason?: string) => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  currencyMode,
  experienceLevel,
  isDark,
  isPro = false,
  onChangeCurrency,
  onChangeExperience,
  onToggleTheme,
  onOpenMethodology,
  onOpenLegal,
  onOpenUpgrade,
  onClose,
}: SettingsModalProps) {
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
        className="flex w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
              Configuración
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Elegí tu país/moneda, cuánta información querés ver y el tema visual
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

        <div className="space-y-6 p-6 text-xs">
          {/* País y Moneda */}
          <div>
            <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <Globe className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              País y moneda principal
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => onChangeCurrency("ARS")}
                className={`rounded-xl border p-3.5 text-left transition ${
                  currencyMode === "ARS"
                    ? "border-[var(--text-primary)] bg-[var(--bg-subtle)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Argentina (ARS)
                  </span>
                  {currencyMode === "ARS" && (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[var(--cta-bg)] text-[var(--cta-text)]">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[var(--text-secondary)]">
                  Todo en pesos (CCL real), CEDEARs con paridad BYMA y acciones argentinas.
                </p>
              </button>

              <button
                type="button"
                onClick={() => onChangeCurrency("USD")}
                className={`rounded-xl border p-3.5 text-left transition ${
                  currencyMode === "USD"
                    ? "border-[var(--text-primary)] bg-[var(--bg-subtle)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Internacional (USD)
                  </span>
                  {currencyMode === "USD" && (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[var(--cta-bg)] text-[var(--cta-text)]">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[var(--text-secondary)]">
                  Precios y carteras directamente en dólares estadounidenses para operar afuera o en
                  USD.
                </p>
              </button>
            </div>
          </div>

          {/* Nivel de conocimiento */}
          <div>
            <div className="mb-2.5 text-xs font-semibold text-[var(--text-primary)]">
              Nivel de detalle (según tu experiencia)
            </div>
            <div className="space-y-2">
              {EXPERIENCE_LEVELS.map((lvl) => {
                const active = experienceLevel === lvl.id;
                const proLocked = lvl.id === "PRO" && !isPro;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => {
                      if (proLocked && onOpenUpgrade) {
                        onClose();
                        onOpenUpgrade("Modo Pro completo");
                        return;
                      }
                      onChangeExperience(lvl.id);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition ${
                      active
                        ? "border-[var(--text-primary)] bg-[var(--bg-subtle)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                        {lvl.label}
                        {proLocked && (
                          <span className="inline-flex items-center gap-1 rounded bg-[var(--positive-soft)] px-1.5 py-0.5 text-[9.5px] font-bold text-[var(--positive)]">
                            <Lock className="h-2.5 w-2.5" />
                            PRO
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                        {lvl.description}
                      </p>
                    </div>
                    {active && (
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--cta-bg)] text-[var(--cta-text)]">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Apariencia & Metodología */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              {isDark ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMethodology();
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                Metodología
              </button>
              {onOpenLegal && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenLegal();
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                >
                  <Scale className="h-3.5 w-3.5" />
                  Aviso Legal y CNV
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
