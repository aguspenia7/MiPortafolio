# QuantRadar

[![CI](https://github.com/aguspenia7/QuantRadar/actions/workflows/ci.yml/badge.svg)](https://github.com/aguspenia7/QuantRadar/actions/workflows/ci.yml)
[![Demo en Vivo](https://img.shields.io/badge/Demo%20en%20Vivo-quant--radar--two.vercel.app-10B981?logo=vercel&logoColor=white)](https://quant-radar-two.vercel.app)
![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-PostgreSQL%20%2F%20SQLite-2D3748?logo=prisma)
![Vitest](https://img.shields.io/badge/Tests-Vitest-6E9F18?logo=vitest&logoColor=white)
![Licencia](https://img.shields.io/badge/Licencia-MIT-emerald)

> **Demo en vivo 24/7:** [https://quant-radar-two.vercel.app](https://quant-radar-two.vercel.app)

**QuantRadar** es un radar cuantitativo autónomo **24/7** y cartera demo de futuros perpetuos apalancados que monitorea **60 activos** entre **Empresas Tech / IA / Semiconductores / Espacio**, **Materias Primas** y **Criptomonedas**.

En lugar de obligarte a elegir cruces o armar reglas a mano, QuantRadar evalúa automáticamente **22 patrones institucionales estrictamente causales** sobre **2 años de datos históricos** en cada activo, los rankea con **Wilson 90% Lower Bound**, verifica la **consistencia Año 1 vs Año 2**, asigna **palanca dinámica segura (`x2`, `x3`, `x5`, `x10`)** y simula en vivo una **cartera demo de \$10.000 USD** las 24 horas — preparada para conectarse a **Bybit V5** mediante la abstracción `ExecutionBroker`.

---

## Capturas de la aplicación

### Panel General (`Inicio`)
Resumen minimalista con los números clave en vivo: Saldo Total, PnL Abierto, Win Rate Demo, Señales Activas, curva de capital y posiciones abiertas.

![Panel General de QuantRadar](./docs/screenshots/panel-general.jpg)

### Radar de Señales Validadas (`Radar`)
Escaneo automático de **22 patrones × 60 activos** en ~15 segundos, con filtros desplegables, alertas sonoras, plan de entrada/SL/TP adaptativo (ATR), grado de calidad (`A+`/`A`/`B`/`C`), palanca recomendada y auditoría gráfica en modal.

![Radar de Señales de QuantRadar](./docs/screenshots/radar-senales.jpg)

### Cartera Demo Futuros 24/7 (`Cartera`)
Seguimiento en tiempo real con precios perpetuos 24/7 (**Hyperliquid `xyz` + Binance**), margen aislado, precio de liquidación, barra visual `SL ↔ TP`, ROE `%`, cierre automático, métricas de riesgo (`Profit Factor`, `Max Drawdown`, `Expectancy`) y exportación a CSV.

![Cartera Demo Futuros 24/7 de QuantRadar](./docs/screenshots/cartera-demo.jpg)

---

## Arquitectura

```mermaid
flowchart LR
    subgraph Data["Capa de Datos 24/7"]
        B["Binance Public API\n(Crypto 24/7)"]
        H["Hyperliquid HIP-3 xyz\n(Acciones, Pre-IPO y Commodities 24/7)"]
        Y["Yahoo Finance\n(Histórico profundo 2 años)"]
    end

    subgraph Engine["Motor Cuantitativo (Cero Look-Ahead)"]
        IND["Indicadores Causales en TS puro\nEMA / SMA / WMA / RSI / ATR\nMACD / ADX / BB / Keltner / Z-Score"]
        PAT["22 Patrones Profesionales\n+ Wilson 90% CI\n+ Consistencia 2 Años"]
        SCORE["Score de Calidad (0-100)\nPalanca Dinámica (x2-x10)\nTope Anti-Liquidación"]
    end

    subgraph Exec["Ejecución y Persistencia"]
        DB["SQLite (Prisma)\nWatchlist · Señales · Cartera"]
        PB["PaperBroker\n(\$10.000 Margen Aislado)"]
        BB["BybitBroker (V5 HMAC-SHA256)\nListo para Testnet / Mainnet"]
    end

    subgraph UI["Interfaz Minimalista Dark Mode"]
        OV["Inicio (Panel General)"]
        RD["Radar (Señales + Modal Gráfico)"]
        PF["Cartera Demo (Live Equity + CSV)"]
    end

    Data --> Engine
    Engine --> DB
    Engine --> PB
    Engine -.-> BB
    DB --> UI
    Daemon["Daemon 24/7 en Segundo Plano\n(Sync 60s · Escaneo 15m)"] --> Data
    Daemon --> Exec
```

---

## Características principales

- **Interfaz minimalista de 3 vistas (`Inicio` · `Radar` · `Cartera`):**
  - KPIs de alto impacto: Saldo Total, PnL Abierto en vivo, Win Rate real, Profit Factor, Max Drawdown y Señales Activas.
  - Botón discreto **`?`** en la barra superior que abre el **modal de Metodología y Catálogo de los 22 patrones**.
  - Auditoría visual en modal con `lightweight-charts` v5 (2 años de velas, flechas de entrada/salida, EMAs y niveles de soporte/resistencia).
- **22 patrones profesionales estrictamente causales (`src/lib/radar/patterns.ts`):**
  - **Institucionales:** TTM Volatility Squeeze (Bollinger dentro de Keltner), barridos de liquidez SMC (*stop-hunt*), impulso `MACD + ADX`, reversión cuántica `Z-Score ±2σ`.
  - **Tendencia y Momentum:** Cruce `EMA 20/50` filtrado por `EMA 200`, pullbacks/rebotes de RSI en tendencia, "beso" a `EMA 20` con `ADX > 25`.
  - **Reversión y Estructura:** Salidas de RSI extremo, reversiones en bandas de Bollinger, rebotes/rechazos en soportes y resistencias pivote causales, envolvente alcista en tendencia.
  - **Breakouts:** Ruptura causal de `Donchian(20)` + volumen, ruptura de `Inside Bar`.
- **60 activos 24/7 (`src/lib/radar/watchlist.ts`):**
  - **Materias Primas (6):** `GOLD`, `SILVER`, `BRENTOIL`, `CL`, `COPPER`, `NATGAS`.
  - **Tech, IA, Semis, Espacio y USA (42):** `TSLA`, `NVDA`, `SNDK`, `MU`, `SPCX`, `PLTR`, `AMD`, `INTC`, `AAPL`, `MSFT`, `AMZN`, `META`, `GOOGL`, `AVGO`, `TSM`, `ASML`, `ARM`, `RKLB`, `RDDT`, `SPY`, `QQQ` y más.
  - **Crypto (12):** `BTCUSDT`, `ETHUSDT`, `SOLUSDT`, `BNBUSDT`, `XRPUSDT`, `LINKUSDT`, `AVAXUSDT`, `ADAUSDT`, `SUIUSDT`, `DOGEUSDT`, `NEARUSDT`, `AAVEUSDT`.
- **Rigor cuantitativo y gestión de riesgo:**
  - **Cero *look-ahead bias*** verificado con tests unitarios (pivotes causales, Donchian excluyendo la vela actual y resolución conservadora `SL` antes que `TP`).
  - **Wilson 90% Lower Bound** para penalizar muestras pequeñas (`2/2` nunca supera a `18/20`).
  - **Consistencia Año 1 vs Año 2 (`2A ✓`)** para detectar patrones rentables en ambas mitades del período.
  - **Palanca dinámica aislada (`x2` / `x3` / `x5` / `x10`)** limitada automáticamente para que el precio de liquidación quede siempre lejos del `Stop Loss` (`distLiq > 1.25 × SL`).
- **Listo para Bybit V5:**
  - Adaptador [`BybitBroker`](./src/lib/paper/bybit.ts) con firma oficial **HMAC-SHA256**, `set-leverage`, órdenes `Market` con `SL/TP` y cierre `reduceOnly`.
  - Por defecto corre en modo seguro `PAPER` salvo que se configuren credenciales explícitas.
- **Preparado para correr 24/7 en AWS:**
  - `Dockerfile` multi-stage, `docker-compose.yml` con volumen persistente para SQLite, `/api/health`, `/api/cron/tick` y guía paso a paso en [`DEPLOY_AWS.md`](./DEPLOY_AWS.md).

---

## Inicio rápido en local

```bash
git clone https://github.com/aguspenia7/QuantRadar.git
cd QuantRadar
cp .env.example .env
npm install
npx prisma generate
npx prisma db push
npm run dev
```

Abrí `http://localhost:3000`.

### Tests y verificación

```bash
npm test            # Suite de tests unitarios (Vitest)
npx tsc --noEmit    # Chequeo estricto de TypeScript
npm run build       # Build de producción standalone (Next.js 15)
```

---

## Despliegue 24/7 en la nube

- **Gratis y sin tarjeta (recomendado):** [`DEPLOY_GRATIS.md`](./DEPLOY_GRATIS.md) — **Vercel + Neon PostgreSQL + GitHub Actions Cron 24/7**.
- **VPS propio con Docker (AWS Lightsail / EC2):** [`DEPLOY_AWS.md`](./DEPLOY_AWS.md).

---

## Aviso

QuantRadar está diseñado para **investigación cuantitativa, educación y simulación (paper trading)**. El rendimiento histórico de un patrón no garantiza resultados futuros. Validá siempre en modo Demo / Bybit Testnet antes de operar capital real.

## Licencia

MIT © [aguspenia7](https://github.com/aguspenia7)
