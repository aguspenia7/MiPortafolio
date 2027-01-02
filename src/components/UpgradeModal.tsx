"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  KeyRound,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import type { CurrencyMode } from "@/lib/argentina/cedears";
import { AuthUserDTO, PRICING } from "@/lib/auth/plans";

interface UpgradeModalProps {
  open: boolean;
  reason?: string | null;
  currencyMode: CurrencyMode;
  user: AuthUserDTO | null;
  onClose: () => void;
  onOpenAuth: (mode?: "login" | "register") => void;
  onUpgraded: (user: AuthUserDTO, message: string) => Promise<void> | void;
}

const FREE_FEATURES = [
  "Todas las carteras modelo históricas (2024–2026)",
  "Calculadora Vivir de Dividendos (ARS y USD)",
  "Modos Simple y Moderado",
  "Hasta 1 cartera personalizada en Mis Carteras",
];

const PRO_FEATURES = [
  "Carteras personalizadas ilimitadas",
  "Modo Pro completo (fundamentales reales y tesis técnica causal)",
  "Carteras 2027 en vivo",
  "Notificaciones en vivo de cada compra, venta y rotación",
  "Estudio de Mercado Pro",
];

export function UpgradeModal({
  open,
  reason,
  currencyMode,
  user,
  onClose,
  onOpenAuth,
  onUpgraded,
}: UpgradeModalProps) {
  const [billingCycle, setBillingCycle] = useState<"MONTHLY" | "ANNUAL">("MONTHLY");
  const [code, setCode] = useState("");
  const [redeeming, setRedeeming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setError(null);
      setSuccess(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isArs = currencyMode === "ARS";
  const priceLabel =
    billingCycle === "MONTHLY"
      ? isArs
        ? `ARS $${PRICING.monthlyArs.toLocaleString("es-AR")}`
        : `US$ ${PRICING.monthlyUsd}`
      : isArs
        ? `ARS $${PRICING.annualArs.toLocaleString("es-AR")}`
        : `US$ ${PRICING.annualUsd}`;
  const priceSub =
    billingCycle === "MONTHLY"
      ? isArs
        ? `≈ US$ ${PRICING.monthlyUsd}/mes`
        : `≈ ARS $${PRICING.monthlyArs.toLocaleString("es-AR")}/mes`
      : isArs
        ? `≈ US$ ${PRICING.annualUsd}/año · 2 meses gratis`
        : `≈ ARS $${PRICING.annualArs.toLocaleString("es-AR")}/año · 2 meses gratis`;

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth("login");
      return;
    }
    setError(null);
    setSuccess(null);
    setRedeeming(true);
    try {
      const res = await fetch("/api/billing/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo canjear el código.");
        return;
      }
      const durationTxt =
        json.redeemed?.durationDays === 0
          ? "sin vencimiento"
          : `${json.redeemed?.durationDays ?? 30} días`;
      const msg = `¡Plan Pro activado (${durationTxt}) con el código ${json.redeemed?.code}!`;
      setSuccess(msg);
      setCode("");
      await onUpgraded(json.user as AuthUserDTO, msg);
    } catch {
      setError("Error de red canjeando el código.");
    } finally {
      setRedeeming(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--positive-soft)] text-[var(--positive)]">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-bold tracking-tight text-[var(--text-primary)]">
                MiPortafolio Pro
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {reason
                  ? `Desbloqueá ${reason} y todas las funciones avanzadas.`
                  : "Todo el potencial cuantitativo en pesos y dólares."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto p-6">
          {/* Billing cycle toggle */}
          <div className="flex items-center justify-center">
            <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1 text-xs">
              <button
                type="button"
                onClick={() => setBillingCycle("MONTHLY")}
                className={`rounded-md px-3.5 py-1.5 font-semibold transition ${
                  billingCycle === "MONTHLY"
                    ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                Mensual
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle("ANNUAL")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 font-semibold transition ${
                  billingCycle === "ANNUAL"
                    ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                Anual
                <span className="rounded bg-[var(--positive-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--positive)]">
                  2 meses gratis
                </span>
              </button>
            </div>
          </div>

          {/* Comparison cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4">
              <div className="text-xs font-semibold text-[var(--text-secondary)]">Plan Gratis</div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-[var(--text-primary)]">
                {isArs ? "ARS $0" : "US$ 0"}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">Para empezar a explorar</div>
              <ul className="mt-4 space-y-2 text-xs text-[var(--text-secondary)]">
                {FREE_FEATURES.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/[0.04] p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--positive)]">Plan Pro</span>
                <span className="rounded-full bg-[var(--positive-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--positive)]">
                  Acceso completo
                </span>
              </div>
              <div className="mt-1.5 flex items-baseline gap-1.5">
                <span className="font-mono text-2xl font-bold text-[var(--text-primary)]">
                  {priceLabel}
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  /{billingCycle === "MONTHLY" ? "mes" : "año"}
                </span>
              </div>
              <div className="font-mono text-[11px] text-[var(--text-secondary)]">{priceSub}</div>
              <ul className="mt-4 space-y-2 text-xs text-[var(--text-primary)]">
                {PRO_FEATURES.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--positive)]" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Activation code redemption */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
              <KeyRound className="h-3.5 w-3.5 text-[var(--positive)]" />
              ¿Tenés un código de activación Pro?
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
              Por ahora la activación Pro se realiza manualmente mediante código de acceso o desde
              administración mientras habilitamos el cobro automático con Mercado Pago y Stripe.
            </p>

            {error && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-[var(--negative)]/25 bg-[var(--negative-soft)] px-3 py-2 text-xs text-[var(--negative)]">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-[var(--positive)]/25 bg-[var(--positive-soft)] px-3 py-2 text-xs text-[var(--positive)]">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{success}</span>
              </div>
            )}

            {user ? (
              <form onSubmit={handleRedeem} className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="PRO-XXXX-XXXX"
                  className="h-10 flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 font-mono text-xs uppercase text-[var(--text-primary)] outline-none focus:border-[var(--positive)]"
                />
                <button
                  type="submit"
                  disabled={redeeming || code.trim().length < 3}
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-[var(--cta-bg)] px-5 text-xs font-semibold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)] disabled:opacity-50"
                >
                  {redeeming && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Activar Pro
                </button>
              </form>
            ) : (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenAuth("register")}
                  className="inline-flex h-9 items-center justify-center rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)]"
                >
                  Crear cuenta gratis para activar
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth("login")}
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-4 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                >
                  Ya tengo cuenta
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
