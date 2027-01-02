"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, Check, Loader2, Plus } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArgentinaMacroData,
  CurrencyMode,
  formatArs,
  formatUsdExact,
  getCedearSpec,
} from "@/lib/argentina/cedears";
import {
  ARGENTINA_DIVIDEND_PROFILE_LIST,
  DIVIDEND_PROFILE_LIST,
  DividendProfileId,
  calculateDividendProjection,
} from "@/lib/portfolio/dividends";
import type { ExperienceLevel } from "@/lib/ui/experience";
import { AssetLogo } from "./AssetLogo";
import { ShareButton } from "./ShareButton";

interface DividendCalculatorPanelProps {
  experienceLevel?: ExperienceLevel;
  currencyMode?: CurrencyMode;
  argMacro?: ArgentinaMacroData | null;
  onRequireAuth?: () => void;
  onCreated: (payload: {
    id: string;
    name: string;
    openPositionsCount: number;
    lastDecisionSummary: string | null;
  }) => Promise<void>;
}

const CAPITAL_PRESETS_USD = [10_000, 50_000, 100_000, 250_000, 500_000];
const CAPITAL_PRESETS_ARS = [10_000_000, 25_000_000, 50_000_000, 100_000_000, 250_000_000];
const TAX_OPTIONS = [
  { value: 0, label: "0% Bruto" },
  { value: 15, label: "15% Tratado" },
  { value: 30, label: "30% EE.UU." },
];

const FREQ_LABEL: Record<string, string> = {
  MENSUAL: "Mensual",
  TRIMESTRAL: "Trimestral",
  SEMESTRAL: "Semestral",
  NINGUNO: "—",
};

function fmtUsd(v: number): string {
  return `$${Math.abs(v).toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

function fmtUsd2(v: number): string {
  return `$${Math.abs(v).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function DividendCalculatorPanel({
  experienceLevel = "INTERMEDIATE",
  currencyMode = "USD",
  argMacro = null,
  onRequireAuth,
  onCreated,
}: DividendCalculatorPanelProps) {
  const isSimple = experienceLevel === "BEGINNER";
  const isArs = currencyMode === "ARS" && argMacro !== null;
  const ccl = argMacro?.live.ccl ?? 1750;
  const marketRegion: "AR" | "INTL" = isArs ? "AR" : "INTL";
  const profileList = isArs ? ARGENTINA_DIVIDEND_PROFILE_LIST : DIVIDEND_PROFILE_LIST;

  const [profileId, setProfileId] = useState<DividendProfileId>("EQUILIBRADO");
  const [capitalUsd, setCapitalUsd] = useState<number>(100_000);
  const [capitalArs, setCapitalArs] = useState<number>(50_000_000);
  const [taxWithholdingPct, setTaxWithholdingPct] = useState<number>(isSimple ? 0 : 30);
  const [dripEnabled, setDripEnabled] = useState<boolean>(true);
  const effectiveTaxPct = isSimple ? 0 : taxWithholdingPct;
  const effectiveDrip = isSimple ? true : dripEnabled;
  const effectiveCapitalUsd = isArs
    ? Math.max(100, (Number(capitalArs) || 50_000_000) / ccl)
    : Math.max(100, Number(capitalUsd) || 100_000);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const calc = useMemo(
    () =>
      calculateDividendProjection({
        capitalUsd: effectiveCapitalUsd,
        profileId,
        marketRegion,
        taxWithholdingPct: effectiveTaxPct,
        years: 10,
      }),
    [effectiveCapitalUsd, profileId, marketRegion, effectiveTaxPct],
  );

  const year10 = calc.projection[calc.projection.length - 1];
  const chartData = calc.projection.map((pt) => ({
    name: `Año ${pt.year}`,
    "Sin DRIP (cobrás)": Math.round(pt.annualDivNoDrip),
    "Con DRIP (reinvierte)": Math.round(pt.annualDivWithDrip),
    capitalWithDrip: pt.capitalWithDrip,
    capitalNoDrip: pt.capitalNoDrip,
  }));

  const handleCreatePortfolio = async () => {
    setError(null);
    setCreating(true);
    try {
      const p = calc.profile;
      const safeCapUsd = Math.min(10_000_000, Math.max(100, Math.round(effectiveCapitalUsd)));
      const res = await fetch("/api/portfolios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: isArs
            ? `Dividendos Arg ${p.shortLabel} (${formatArs(capitalArs)})`
            : `Dividendos ${p.shortLabel} (${fmtUsd(safeCapUsd)})`,
          description: `${p.label} — Yield estimado ${calc.weightedNetYieldPct.toFixed(2)}% neto anual (${fmtUsd(calc.monthlyNetUsd)}/mes).`,
          category: "DIVIDENDS",
          riskProfile: p.portfolioRiskProfile,
          investorStrategy: p.investorStrategy,
          minCashReservePct: p.minCashReservePct,
          symbols: p.holdings.map((h) => h.symbol),
          initialBalance: safeCapUsd,
          maxLeverage: 1,
          allowShorts: false,
          allocationPct: Math.min(25, Math.max(12, Math.round(85 / p.holdings.length))),
          maxOpenPositions: p.holdings.length,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo crear la cartera de dividendos.");
        setErrorCode(typeof json.code === "string" ? json.code : null);
        return;
      }

      await onCreated({
        id: json.portfolio.account.id,
        name: json.portfolio.account.name,
        openPositionsCount: json.portfolio.summary.openCount,
        lastDecisionSummary: json.portfolio.account.lastDecisionSummary,
      });
    } catch {
      setError("Error de red al crear la cartera de dividendos.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-8 lg:px-8 lg:py-10">
      {/* Header */}
      <section className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-6 lg:flex-row lg:items-end">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[var(--text-muted)]">
            {isArs
              ? "Planificador de Renta Pasiva · Argentina (CEDEARs & BYMA)"
              : "Planificador de Renta Pasiva · Internacional (USD)"}
          </p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            {isArs
              ? "Vivir de Dividendos desde Argentina"
              : "Calculadora para Vivir de Dividendos"}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            {isSimple
              ? "Elegí cuánto querés invertir y mirá cuánto podrías cobrar cada mes en dividendos."
              : isArs
                ? "Armá tu plan en pesos con empresas 100% operables en BYMA (CEDEARs y acciones locales). Los dividendos de CEDEARs se acreditan directo en dólares en tu broker."
                : "Elegí tu capital y un perfil desde Conservador hasta Extremista para estimar cuánto cobrarías por año, por mes y con reinversión (DRIP) a 10 años."}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <ShareButton
            title="Calculadora de Dividendos"
            url={`${typeof window !== "undefined" ? window.location.origin : "https://miportafolio-ar.vercel.app"}/?vista=dividendos`}
            text={
              isArs
                ? `Calculé en MiPortafolio: con ${formatArs(capitalArs)} (${formatUsdExact(effectiveCapitalUsd, 0)}) en perfil ${calc.profile.shortLabel} cobraría aprox. ${formatArs(calc.monthlyNetUsd * ccl)}/mes en dividendos (${calc.weightedNetYieldPct.toFixed(2)}% anual en USD). Probalo gratis:`
                : `Calculé en MiPortafolio: con ${fmtUsd(calc.capitalUsd)} en perfil ${calc.profile.shortLabel} cobraría aprox. ${fmtUsd(calc.monthlyNetUsd)}/mes en dividendos (${calc.weightedNetYieldPct.toFixed(2)}% anual). Probalo gratis:`
            }
          />
          <button
            type="button"
            onClick={() => void handleCreatePortfolio()}
            disabled={creating}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-[var(--cta-bg)] px-5 text-xs font-semibold text-[var(--cta-text)] transition hover:bg-[var(--cta-hover)] disabled:opacity-60"
          >
            {creating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Creando cartera...
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" />
                Crear esta Cartera ({isArs ? formatArs(capitalArs) : fmtUsd(calc.capitalUsd)})
              </>
            )}
          </button>
        </div>
      </section>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--negative)]/25 bg-[var(--negative-soft)] px-4 py-2.5 text-xs text-[var(--negative)]">
          <span>{error}</span>
          {errorCode === "AUTH_REQUIRED" && onRequireAuth && (
            <button
              type="button"
              onClick={onRequireAuth}
              className="rounded-md bg-[var(--cta-bg)] px-3 py-1 text-[11px] font-semibold text-[var(--cta-text)] hover:bg-[var(--cta-hover)]"
            >
              Crear cuenta gratis
            </button>
          )}
        </div>
      )}

      {/* Profile Selector (4 Tiers) */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {profileList.map((p) => {
          const active = p.id === profileId;
          const preview = calculateDividendProjection({
            capitalUsd: calc.capitalUsd,
            profileId: p.id,
            marketRegion,
            taxWithholdingPct: effectiveTaxPct,
            years: 10,
          });
          const toneColor =
            p.riskTone === "LOW"
              ? "text-[var(--positive)]"
              : p.riskTone === "MEDIUM"
                ? "text-[var(--brand-accent)]"
                : p.riskTone === "HIGH"
                  ? "text-[var(--warning)]"
                  : "text-[var(--negative)]";

          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setProfileId(p.id)}
              className={`flex flex-col justify-between rounded-xl border p-4 text-left transition ${
                active
                  ? "border-[var(--text-primary)] bg-[var(--bg-card)] shadow-sm"
                  : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 hover:border-[var(--border-strong)] hover:bg-[var(--bg-card)]"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[11px] font-semibold ${toneColor}`}>
                    {p.riskLabel}
                  </span>
                  {active && (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[var(--cta-bg)] text-[var(--cta-text)]">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  )}
                </div>
                <h2 className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
                  {p.shortLabel}
                </h2>
                <p className="mt-1 text-[11px] leading-snug text-[var(--text-secondary)]">
                  {p.tagline}
                </p>
              </div>

              <div className="mt-4 flex items-baseline justify-between border-t border-[var(--border-subtle)] pt-3 font-mono tabular-nums">
                {isSimple ? (
                  <>
                    <span className="text-lg font-bold text-[var(--positive)]">
                      {isArs
                        ? `${formatArs(preview.monthlyNetUsd * ccl)}/mes`
                        : `${fmtUsd(preview.monthlyNetUsd)}/mes`}
                    </span>
                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                      {preview.weightedNetYieldPct.toFixed(1)}% anual
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-lg font-semibold text-[var(--text-primary)]">
                      {preview.weightedNetYieldPct.toFixed(2)}%
                    </span>
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      {fmtUsd(preview.monthlyNetUsd)}/mes
                    </span>
                  </>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-end justify-between gap-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
        <div className="flex flex-wrap items-end gap-4">
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-medium text-[var(--text-muted)]">
              {isArs ? "Capital a invertir (ARS)" : "Capital a invertir (USD)"}
            </span>
            {isArs ? (
              <input
                type="number"
                min={100000}
                max={20_000_000_000}
                step={1_000_000}
                value={capitalArs}
                onChange={(e) => setCapitalArs(Number(e.target.value))}
                className="h-10 w-48 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 font-mono text-sm font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
              />
            ) : (
              <input
                type="number"
                min={100}
                max={10000000}
                step={1000}
                value={capitalUsd}
                onChange={(e) => setCapitalUsd(Number(e.target.value))}
                className="h-10 w-44 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 font-mono text-sm font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
              />
            )}
          </label>

          <div className="flex flex-wrap gap-1.5">
            {isArs
              ? CAPITAL_PRESETS_ARS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setCapitalArs(amt)}
                    className={`h-10 rounded-lg border px-3 font-mono text-xs font-medium transition ${
                      capitalArs === amt
                        ? "border-[var(--text-primary)] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    ${amt / 1_000_000}M
                  </button>
                ))
              : CAPITAL_PRESETS_USD.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setCapitalUsd(amt)}
                    className={`h-10 rounded-lg border px-3 font-mono text-xs font-medium transition ${
                      capitalUsd === amt
                        ? "border-[var(--text-primary)] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    ${amt / 1000}k
                  </button>
                ))}
          </div>
          {isArs && (
            <span className="pb-2 font-mono text-[11px] text-[var(--text-muted)]">
              ≈ {fmtUsd(effectiveCapitalUsd)} USD al CCL
            </span>
          )}
        </div>

        {!isSimple && (
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <span className="mb-1.5 block text-[11px] font-medium text-[var(--text-muted)]">
                Retención impositiva EE.UU.
              </span>
              <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
                {TAX_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTaxWithholdingPct(opt.value)}
                    className={`rounded-md px-2.5 py-1.5 text-[11px] font-medium transition ${
                      taxWithholdingPct === opt.value
                        ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setDripEnabled((v) => !v)}
              className={`mt-5 h-9 rounded-lg border px-3 text-xs font-medium transition ${
                dripEnabled
                  ? "border-[var(--positive)]/35 bg-[var(--positive-soft)] text-[var(--positive)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
              }`}
            >
              DRIP: {dripEnabled ? "ON" : "OFF"}
            </button>
          </div>
        )}
      </div>

      {/* Risk Warning for Extreme Profile */}
      {calc.profile.riskWarning && (
        <div className="flex items-start gap-3 rounded-xl border border-[var(--warning)]/35 bg-[var(--warning-soft)] px-4 py-3.5 text-xs text-[var(--text-primary)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
          <p className="leading-relaxed">{calc.profile.riskWarning}</p>
        </div>
      )}

      {/* KPI Summary Cards */}
      {isSimple ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-5">
            <div className="text-xs font-semibold text-[var(--text-secondary)]">
              Cobrarías por mes
            </div>
            <div className="mt-1.5 font-mono text-3xl font-bold tracking-tight tabular-nums text-[var(--positive)] sm:text-4xl">
              {isArs
                ? formatArs(calc.monthlyNetUsd * ccl)
                : fmtUsd2(calc.monthlyNetUsd)}
            </div>
            <div className="mt-1.5 font-mono text-xs text-[var(--text-secondary)]">
              {isArs
                ? `≈ ${fmtUsd2(calc.monthlyNetUsd)} USD/mes`
                : `≈ ${fmtUsd2(calc.dailyNetUsd)} por día`}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
            <div className="text-xs font-semibold text-[var(--text-secondary)]">
              Cobrarías por año
            </div>
            <div className="mt-1.5 font-mono text-3xl font-bold tracking-tight tabular-nums text-[var(--text-primary)] sm:text-4xl">
              {isArs
                ? formatArs(calc.annualNetUsd * ccl)
                : fmtUsd2(calc.annualNetUsd)}
            </div>
            <div className="mt-1.5 font-mono text-xs text-[var(--text-secondary)]">
              {isArs
                ? `(${formatUsdExact(calc.annualNetUsd, 0)}/año) · `
                : ""}
              Si reinvertís 10 años:{" "}
              <strong className="font-mono font-semibold text-[var(--positive)]">
                {isArs
                  ? `${formatArs((year10?.annualDivWithDrip ?? 0) * ccl)}/año (${formatUsdExact(year10?.annualDivWithDrip ?? 0, 0)})`
                  : `${formatUsdExact(year10?.annualDivWithDrip ?? 0, 0)}/año`}
              </strong>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <KpiCard
            label={effectiveTaxPct > 0 ? "Ingreso Anual Neto" : "Ingreso Anual Estimado"}
            value={fmtUsd2(calc.annualNetUsd)}
            valueCls="text-[var(--positive)]"
            sub={
              isArs
                ? `≈ ${formatArs(calc.annualNetUsd * ccl)}/año al CCL`
                : `Bruto: ${fmtUsd(calc.annualGrossUsd)} · ${fmtUsd2(calc.dailyNetUsd)}/día`
            }
          />
          <KpiCard
            label="Ingreso Mensual Estimado"
            value={fmtUsd2(calc.monthlyNetUsd)}
            sub={
              isArs
                ? `≈ ${formatArs(calc.monthlyNetUsd * ccl)}/mes · CEDEARs pagan en USD`
                : `Para $1,000/mes necesitás ~${fmtUsd(calc.capitalFor1000MonthlyUsd)}`
            }
          />
          <KpiCard
            label="Rendimiento Anual"
            value={`${calc.weightedNetYieldPct.toFixed(2)}%`}
            sub={`Bruto ${calc.weightedGrossYieldPct.toFixed(2)}% · Crec. div. ${calc.weightedDivGrowthPct >= 0 ? "+" : ""}${calc.weightedDivGrowthPct.toFixed(1)}%/año`}
          />
          <KpiCard
            label={`En 10 años (${effectiveDrip ? "reinvirtiendo" : "cobrando"})`}
            value={fmtUsd(
              effectiveDrip ? (year10?.annualDivWithDrip ?? 0) : (year10?.annualDivNoDrip ?? 0),
            )}
            sub={`Cap. est. ${fmtUsd(effectiveDrip ? (year10?.capitalWithDrip ?? 0) : (year10?.capitalNoDrip ?? 0))}`}
          />
        </div>
      )}

      {/* 10-Year Projection Chart */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              {isSimple
                ? "Cómo crece lo que cobrás cada año"
                : "Proyección de Dividendos Anuales a 10 Años (USD)"}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {isSimple
                ? "Compará cobrar la plata hoy vs reinvertirla para cobrar más cada año"
                : "Comparativa entre cobrar los dividendos en efectivo vs reinvertirlos automáticamente (DRIP)"}
            </p>
          </div>
          {!isSimple && (
            <span className="text-[11px] text-[var(--text-muted)]">
              Estimación ilustrativa con yields actuales — no garantizada
            </span>
          )}
        </div>

        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
              <XAxis
                dataKey="name"
                stroke="var(--text-muted)"
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                stroke="var(--text-muted)"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: number) => `$${(v / 1000).toFixed(1)}k`}
                width={48}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const pt = payload[0].payload as typeof chartData[number];
                  return (
                    <div className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 py-2 font-mono text-[11px] shadow-md">
                      <div className="text-[10px] text-[var(--text-muted)]">{pt.name}</div>
                      <div className="mt-1 font-semibold text-[var(--positive)]">
                        {isSimple ? "Si la reinvertís" : "Con DRIP"}:{" "}
                        {fmtUsd(pt["Con DRIP (reinvierte)"])}/año
                      </div>
                      <div className="text-[var(--text-secondary)]">
                        {isSimple ? "Si cobrás la plata" : "Sin DRIP"}:{" "}
                        {fmtUsd(pt["Sin DRIP (cobrás)"])}/año
                      </div>
                      {!isSimple && (
                        <div className="mt-1 border-t border-[var(--border-subtle)] pt-1 text-[10px] text-[var(--text-muted)]">
                          Capital c/DRIP: {fmtUsd(pt.capitalWithDrip)}
                        </div>
                      )}
                    </div>
                  );
                }}
              />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              <Bar
                dataKey="Sin DRIP (cobrás)"
                name={isSimple ? "Si cobrás la plata" : "Sin DRIP (cobrás)"}
                fill="var(--chart-benchmark)"
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              />
              <Bar
                dataKey="Con DRIP (reinvierte)"
                name={isSimple ? "Si la reinvertís" : "Con DRIP (reinvierte)"}
                fill="var(--positive)"
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Asset Breakdown Table (Moderado/Pro) or Visual Cards Grid (Simple) */}
      <section className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              {isSimple
                ? `Empresas que te pagan dividendos (${calc.perAsset.length})`
                : `Composición de la Cartera — ${calc.profile.label}`}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {calc.profile.description}
            </p>
          </div>
          {!isSimple && (
            <span className="font-mono text-xs text-[var(--text-muted)]">
              {calc.perAsset.length} activos
            </span>
          )}
        </div>

        {isSimple ? (
          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {calc.perAsset.map((a) => {
              const freqBadge =
                a.payoutFrequency === "MENSUAL"
                  ? "Paga cada mes"
                  : a.payoutFrequency === "TRIMESTRAL"
                    ? "Cada 3 meses"
                    : a.payoutFrequency === "SEMESTRAL"
                      ? "Cada 6 meses"
                      : "Periódico";
              return (
                <div
                  key={a.symbol}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <AssetLogo symbol={a.symbol} size="md" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-[var(--text-primary)]">
                          {a.companyName}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {a.weightPct.toFixed(0)}% de tu cartera
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-[var(--bg-card)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                      {freqBadge}
                    </span>
                  </div>
                  <div className="font-mono text-base font-bold tabular-nums text-[var(--positive)]">
                    +
                    {isArs
                      ? `${formatArs(a.monthlyNetUsd * ccl)}/mes`
                      : `${fmtUsd2(a.monthlyNetUsd)}/mes`}
                    {isArs && (
                      <span className="ml-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
                        ({formatUsdExact(a.monthlyNetUsd)}/mes)
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-xs tabular-nums">
            <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[11px] font-medium text-[var(--text-muted)]">
              <tr>
                <th className="px-5 py-3">Activo</th>
                <th className="px-3 py-3">Frecuencia</th>
                <th className="px-3 py-3 text-right">Peso</th>
                <th className="px-3 py-3 text-right">Capital</th>
                <th className="px-3 py-3 text-right">Yield {effectiveTaxPct > 0 ? "Neto" : "Anual"}</th>
                <th className="px-3 py-3 text-right">Anual USD</th>
                <th className="px-5 py-3 text-right">Mensual USD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] font-mono text-[11px]">
              {calc.perAsset.map((a) => {
                const spec = isArs ? getCedearSpec(a.symbol) : null;
                return (
                <tr key={a.symbol} className="hover:bg-[var(--bg-hover)]">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2.5">
                      <AssetLogo symbol={a.symbol} size="sm" />
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-[var(--text-primary)]">{a.symbol}</span>
                          {spec && (
                            <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[9.5px] font-medium text-[var(--text-secondary)]">
                              {spec.isLocalArg
                                ? `BYMA ${spec.bymaTicker}`
                                : `CEDEAR ${spec.bymaTicker} ${spec.ratio}:1`}
                            </span>
                          )}
                          <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                            {a.qualityTier}
                          </span>
                        </div>
                        <div className="font-sans text-[11px] text-[var(--text-secondary)]">
                          {a.companyName} · {a.sector}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 font-sans text-[var(--text-secondary)]">
                    {FREQ_LABEL[a.payoutFrequency] ?? a.payoutFrequency}
                  </td>
                  <td className="px-3 py-3 text-right text-[var(--text-primary)]">
                    {a.weightPct.toFixed(0)}%
                  </td>
                  <td className="px-3 py-3 text-right text-[var(--text-secondary)]">
                    {isArs ? formatArs(a.capitalUsd * ccl) : fmtUsd(a.capitalUsd)}
                  </td>
                  <td className="px-3 py-3 text-right font-semibold text-[var(--positive)]">
                    {a.netYieldPct.toFixed(2)}%
                  </td>
                  <td className="px-3 py-3 text-right text-[var(--text-primary)]">
                    {fmtUsd2(a.annualNetUsd)}
                  </td>
                  <td className="px-5 py-3 text-right font-semibold text-[var(--text-primary)]">
                    {fmtUsd2(a.monthlyNetUsd)}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        )}
      </section>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  valueCls = "text-[var(--text-primary)]",
}: {
  label: string;
  value: string;
  sub: string;
  valueCls?: string;
}) {
  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
      <div className="text-[11px] font-medium text-[var(--text-muted)]">{label}</div>
      <div className={`mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums ${valueCls}`}>
        {value}
      </div>
      <div className="mt-1 font-mono text-[11px] text-[var(--text-secondary)]">{sub}</div>
    </div>
  );
}
