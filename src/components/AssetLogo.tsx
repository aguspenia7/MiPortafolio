"use client";

import React, { useEffect, useMemo, useState } from "react";
import { classifyAssetType } from "@/lib/paper/presets";

const SYMBOL_DOMAINS: Record<string, string> = {
  // Big Tech & Software
  AAPL: "apple.com",
  MSFT: "microsoft.com",
  GOOGL: "google.com",
  GOOG: "google.com",
  AMZN: "amazon.com",
  META: "meta.com",
  NFLX: "netflix.com",
  ORCL: "oracle.com",
  NOW: "servicenow.com",
  IBM: "ibm.com",
  CRWD: "crowdstrike.com",
  PANW: "paloaltonetworks.com",
  // AI & Semis
  NVDA: "nvidia.com",
  AVGO: "broadcom.com",
  TSM: "tsmc.com",
  ASML: "asml.com",
  AMD: "amd.com",
  ARM: "arm.com",
  MU: "micron.com",
  PLTR: "palantir.com",
  SMCI: "supermicro.com",
  TSLA: "tesla.com",
  // Value, Finance & Consumer
  "BRK-B": "berkshirehathaway.com",
  KO: "coca-colacompany.com",
  JNJ: "jnj.com",
  PG: "pg.com",
  JPM: "jpmorganchase.com",
  V: "visa.com",
  MELI: "mercadolibre.com",
  GLD: "ssga.com",
  IBIT: "ishares.com",
  // Argentine companies
  YPF: "ypf.com",
  GGAL: "galicia.ar",
  BMA: "macro.com.ar",
  PAM: "pampaenergia.com",
  VIST: "vistaenergy.com",
  TGS: "tgs.com.ar",
  CEPU: "centralpuerto.com",
  BBAR: "bbva.com.ar",
  GLOB: "globant.com",
  LOMA: "lomanegra.com",
  CRESY: "cresud.com.ar",
  IRS: "irsa.com.ar",
  EDN: "edenor.com",
  SUPV: "supervielle.com.ar",
  // Pharma, Biotech & Healthcare
  MRNA: "modernatx.com",
  LLY: "lilly.com",
  NVO: "novonordisk.com",
  PFE: "pfizer.com",
  ABBV: "abbvie.com",
  UNH: "unitedhealthgroup.com",
  MRK: "merck.com",
  AMGN: "amgen.com",
  GILD: "gilead.com",
  BMY: "bms.com",
  AZN: "astrazeneca.com",
  ISRG: "intuitive.com",
  TMO: "thermofisher.com",
  VRTX: "vrtx.com",
  XLV: "ssga.com",
  // Consumer, Retail, Finance & Industrials
  WMT: "walmart.com",
  COST: "costco.com",
  MCD: "mcdonalds.com",
  SBUX: "starbucks.com",
  NKE: "nike.com",
  DIS: "thewaltdisneycompany.com",
  PEP: "pepsico.com",
  HD: "homedepot.com",
  MA: "mastercard.com",
  BAC: "bankofamerica.com",
  GS: "goldmansachs.com",
  C: "citigroup.com",
  PYPL: "paypal.com",
  NU: "nu.com.co",
  BABA: "alibabagroup.com",
  UBER: "uber.com",
  SPOT: "spotify.com",
  SHOP: "shopify.com",
  CRM: "salesforce.com",
  ADBE: "adobe.com",
  INTC: "intel.com",
  QCOM: "qualcomm.com",
  TXN: "ti.com",
  XOM: "exxonmobil.com",
  CVX: "chevron.com",
  CAT: "caterpillar.com",
  BA: "boeing.com",
  LMT: "lockheedmartin.com",
  GE: "geaerospace.com",
  // Income & Dividend Stocks
  O: "realtyincome.com",
  MAIN: "mainstcapital.com",
  ARCC: "arescapitalcorp.com",
  MO: "altria.com",
  AGNC: "agnc.com",
  PBR: "petrobras.com.br",
  // ETFs & Bond ETFs
  SCHD: "schwab.com",
  SPY: "ssga.com",
  DIA: "ssga.com",
  QQQ: "invesco.com",
  IWM: "ishares.com",
  SHY: "ishares.com",
  IEF: "ishares.com",
  TLT: "ishares.com",
  LQD: "ishares.com",
  HYG: "ishares.com",
  TIP: "ishares.com",
  AGG: "ishares.com",
  VYM: "vanguard.com",
  VIG: "vanguard.com",
  BND: "vanguard.com",
  VOO: "vanguard.com",
  VTI: "vanguard.com",
  JEPI: "jpmorgan.com",
  JEPQ: "jpmorgan.com",
  QYLD: "globalxetfs.com",
  XYLD: "globalxetfs.com",
};

const SIZE_CLASSES = {
  xs: "h-5 w-5 text-[9px] rounded-md",
  sm: "h-7 w-7 text-[10px] rounded-lg",
  md: "h-9 w-9 text-[11px] rounded-lg",
  lg: "h-11 w-11 text-xs rounded-xl",
} as const;

export type AssetLogoSize = keyof typeof SIZE_CLASSES;

function CommodityBadge({
  symbol,
  size,
  className = "",
}: {
  symbol: string;
  size: AssetLogoSize;
  className?: string;
}) {
  const s = SIZE_CLASSES[size];
  let bg = "bg-amber-500/15 border-amber-500/35 text-amber-600 dark:text-amber-400";
  let icon: React.ReactNode;

  if (symbol === "GOLD") {
    bg = "bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-300";
    icon = (
      <svg viewBox="0 0 24 24" className="h-[60%] w-[60%]" fill="currentColor">
        <path d="M5 17l2.5-7h9L19 17H5zm4.2-5L8.1 15h7.8l-1.1-3H9.2zM8 7l1.5-2h5L16 7H8z" />
      </svg>
    );
  } else if (symbol === "SILVER") {
    bg = "bg-slate-400/20 border-slate-400/40 text-slate-600 dark:text-slate-200";
    icon = (
      <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="7.5" />
        <circle cx="12" cy="12" r="3.5" opacity="0.6" />
      </svg>
    );
  } else if (symbol === "COPPER") {
    bg = "bg-orange-600/15 border-orange-600/35 text-orange-700 dark:text-orange-400";
    icon = (
      <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill="none" stroke="currentColor" strokeWidth="2">
        <polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" />
      </svg>
    );
  } else if (symbol === "CL" || symbol === "BRENTOIL") {
    bg = "bg-zinc-600/15 border-zinc-500/35 text-zinc-800 dark:text-zinc-200";
    icon = (
      <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill="currentColor">
        <path d="M12 2.5C12 2.5 5.5 10 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10 12 2.5 12 2.5z" />
      </svg>
    );
  } else {
    // NATGAS
    bg = "bg-sky-500/15 border-sky-500/35 text-sky-600 dark:text-sky-400";
    icon = (
      <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill="currentColor">
        <path d="M13 2s4.5 4.2 4.5 9.2A5.5 5.5 0 0 1 6.5 12c0-2.5 1.3-4.6 2.8-6.2-.1 1.7.7 2.8 1.9 3.1C10.8 6.4 13 2 13 2z" />
      </svg>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center border ${bg} ${s} ${className}`}
      title={symbol}
      aria-label={symbol}
    >
      {icon}
    </span>
  );
}

export function AssetLogo({
  symbol,
  size = "sm",
  className = "",
}: {
  symbol: string;
  size?: AssetLogoSize;
  className?: string;
}) {
  const clean = symbol.trim().toUpperCase();
  const assetClass = classifyAssetType(clean);

  const sources = useMemo(() => {
    if (assetClass === "COMMODITY") return [];
    if (assetClass === "CRYPTO") {
      const base = clean.replace(/USDT$|USDC$|BUSD$/, "").toLowerCase();
      return [`https://assets.coincap.io/assets/icons/${base}@2x.png`];
    }
    const list = [
      `https://assets.parqet.com/logos/symbol/${encodeURIComponent(clean)}?format=png`,
      `https://financialmodelingprep.com/image-stock/${encodeURIComponent(clean)}.png`,
    ];
    const domain = SYMBOL_DOMAINS[clean];
    if (domain) {
      list.push(`https://www.google.com/s2/favicons?domain=${domain}&sz=128`);
    }
    return list;
  }, [clean, assetClass]);

  const [srcIdx, setSrcIdx] = useState(0);

  useEffect(() => {
    setSrcIdx(0);
  }, [clean]);

  if (assetClass === "COMMODITY") {
    return <CommodityBadge symbol={clean} size={size} className={className} />;
  }

  const sizeCls = SIZE_CLASSES[size];
  const currentUrl = sources[srcIdx];

  if (!currentUrl) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center border border-[var(--border-subtle)] bg-[var(--bg-subtle)] font-mono font-semibold text-[var(--text-primary)] ${sizeCls} ${className}`}
        title={clean}
      >
        {clean.replace(/USDT$|USDC$|BUSD$/, "").slice(0, 2)}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-[var(--border-subtle)] bg-white p-[2px] ${sizeCls} ${className}`}
      title={clean}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={currentUrl}
        alt={clean}
        loading="lazy"
        decoding="async"
        onError={() => setSrcIdx((i) => i + 1)}
        className="h-full w-full rounded-[3px] object-contain"
      />
    </span>
  );
}

export function AssetLogoStack({
  symbols,
  max = 4,
}: {
  symbols: string[];
  max?: number;
}) {
  const shown = symbols.slice(0, max);
  const extra = Math.max(0, symbols.length - shown.length);

  return (
    <div className="flex items-center -space-x-1.5">
      {shown.map((sym) => (
        <AssetLogo
          key={sym}
          symbol={sym}
          size="xs"
          className="ring-2 ring-[var(--bg-card)]"
        />
      ))}
      {extra > 0 && (
        <span className="inline-flex h-5 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1 font-mono text-[9px] font-medium text-[var(--text-muted)] ring-2 ring-[var(--bg-card)]">
          +{extra}
        </span>
      )}
    </div>
  );
}
