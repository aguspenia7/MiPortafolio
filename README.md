# QuantRadar

[![CI](https://github.com/aguspenia7/QuantRadar/actions/workflows/ci.yml/badge.svg)](https://github.com/aguspenia7/QuantRadar/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-SQLite-2D3748?logo=prisma)
![Vitest](https://img.shields.io/badge/Tests-Vitest-6E9F18?logo=vitest&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-emerald)

**QuantRadar** is an autonomous 24/7 quantitative trading signal radar and leveraged futures paper-trading dashboard covering **60 assets** across **Tech/AI/Semis/Space**, **Commodities**, and **Crypto**.

Instead of asking users to manually guess indicator crossovers, QuantRadar continuously evaluates **22 strictly causal institutional trading patterns** over **2 years of historical data** for each asset individually, ranks setups using the **Wilson 90% Lower Bound**, checks **Year-1 vs Year-2 out-of-sample consistency**, assigns safe **dynamic isolated-margin leverage (`x2`, `x3`, `x5`, `x10`)**, and simulates a live **$10,000 demo futures portfolio** 24/7 — ready to plug into **Bybit V5** via a clean `ExecutionBroker` abstraction.

---

## Architecture

```mermaid
flowchart LR
    subgraph Data["24/7 Market Data Layer"]
        B["Binance Public API\n(Crypto 24/7)"]
        H["Hyperliquid HIP-3 xyz\n(Stocks, Pre-IPO & Commodities 24/7)"]
        Y["Yahoo Finance\n(2Y Deep History)"]
    end

    subgraph Engine["Quantitative Engine (Zero Look-Ahead)"]
        IND["Pure TS Causal Indicators\nEMA / SMA / WMA / RSI / ATR\nMACD / ADX / BB / Keltner / Z-Score"]
        PAT["22 Professional Patterns\n+ Wilson 90% CI\n+ Y1/Y2 Consistency"]
        SCORE["Signal Score (0-100)\nDynamic Leverage (x2-x10)\nLiquidation Guardrail"]
    end

    subgraph Exec["Execution & Persistence"]
        DB["SQLite (Prisma)\nWatchlist · Signals · Portfolio"]
        PB["PaperBroker\n($10,000 Isolated Margin)"]
        BB["BybitBroker (V5 HMAC-SHA256)\nTestnet / Mainnet Ready"]
    end

    subgraph UI["Minimalist Dark-Mode UI"]
        OV["Inicio (Overview KPIs)"]
        RD["Radar (Live Signals + Audit Modal)"]
        PF["Cartera Demo (Live Equity + CSV)"]
    end

    Data --> Engine
    Engine --> DB
    Engine --> PB
    Engine -.-> BB
    DB --> UI
    Daemon["24/7 Background Daemon\n(60s Sync · 15m Scan)"] --> Data
    Daemon --> Exec
```

---

## Key Features

- **Minimalist 3-View Interface (`Inicio` · `Radar` · `Cartera`):**
  - High-impact executive KPI cards (Live Equity, Open PnL, Demo Win Rate, Profit Factor, Max Drawdown, Active Signals).
  - Inline **Methodology & 22-Pattern Catalog modal** (`?` button in the top bar) documenting every strategy and statistical formula.
  - One-click **2-year historical chart audit modal** (`lightweight-charts` v5) with entry/exit arrows and moving-average/S&R overlays.
- **22 Strictly Causal Trading Patterns (`src/lib/radar/patterns.ts`):**
  - **Institutional:** TTM Volatility Squeeze (BB-in-Keltner), SMC Liquidity Sweeps, MACD + ADX Momentum, Z-Score ±2σ Mean Reversion.
  - **Trend & Momentum:** EMA 20/50 Cross (filtered by EMA 200), Trend RSI Pullbacks, ADX > 25 EMA 20 Kiss.
  - **Mean Reversion & Structure:** RSI Extremes Exits, Bollinger Band Sweeps, Causal Local-Pivot S/R Bounces, Engulfing in Trend.
  - **Breakouts:** Causal Donchian(20) + Volume, Inside Bar Breakouts.
- **60-Asset 24/7 Universe (`src/lib/radar/watchlist.ts`):**
  - **Commodities (6):** `GOLD`, `SILVER`, `BRENTOIL`, `CL`, `COPPER`, `NATGAS`.
  - **Tech, AI, Semis, Space & USA (42):** `TSLA`, `NVDA`, `SNDK`, `MU`, `SPCX`, `PLTR`, `AMD`, `INTC`, `AAPL`, `MSFT`, `AMZN`, `META`, `GOOGL`, `AVGO`, `TSM`, `ASML`, `ARM`, `RKLB`, `SPY`, `QQQ`, and more.
  - **Crypto (12):** `BTCUSDT`, `ETHUSDT`, `SOLUSDT`, `BNBUSDT`, `XRPUSDT`, `LINKUSDT`, `AVAXUSDT`, `ADAUSDT`, `SUIUSDT`, `DOGEUSDT`, `NEARUSDT`, `AAVEUSDT`.
- **Quantitative Rigor & Risk Guardrails:**
  - **Zero look-ahead bias** verified by unit tests (causal pivots, Donchian excludes current bar, conservative SL-before-TP intrabar resolution).
  - **Wilson 90% Lower Bound** penalizes tiny trade counts (`2/2` never beats `18/20`).
  - **Year-1 vs Year-2 Consistency (`2A ✓`)** flags patterns profitable in both halves of the 2-year window.
  - **Dynamic Isolated-Margin Leverage (`x2` / `x3` / `x5` / `x10`)** capped automatically so liquidation price always stays beyond `1.25 × Stop Loss`.
- **Autonomous 24/7 Demo Portfolio & Bybit V5 Readiness:**
  - Live equity tracking, automatic SL / TP / Liquidation closures, **Profit Factor**, **Max Drawdown**, **Expectancy**, and **CSV export**.
  - Decoupled `ExecutionBroker` interface with a tested **HMAC-SHA256 `BybitBroker` V5 adapter** (`src/lib/paper/bybit.ts`). Defaults safely to `PAPER` mode unless explicit API keys are supplied.
- **Cloud-Ready for AWS:**
  - Multi-stage `Dockerfile`, `docker-compose.yml` with persistent SQLite volume, `/api/health`, `/api/cron/tick`, and step-by-step guide in [`DEPLOY_AWS.md`](./DEPLOY_AWS.md).

---

## Local Quickstart

```bash
git clone https://github.com/aguspenia7/QuantRadar.git
cd QuantRadar
cp .env.example .env
npm install
npx prisma generate
npx prisma db push
npm run dev
```

Open `http://localhost:3000`.

### Tests & Verification

```bash
npm test            # Vitest unit test suite
npx tsc --noEmit    # Strict TypeScript check
npm run build       # Next.js 15 standalone production build
```

---

## AWS 24/7 Deployment

See [`DEPLOY_AWS.md`](./DEPLOY_AWS.md) for the complete guide to running QuantRadar 24/7 on **AWS Lightsail** or **EC2** using Docker Compose and Caddy HTTPS.

---

## Disclaimer

QuantRadar is built for **quantitative research, education, and paper trading**. Historical pattern performance does not guarantee future results. Always validate extensively in Demo / Bybit Testnet before deploying live capital.

## License

MIT © [aguspenia7](https://github.com/aguspenia7)
