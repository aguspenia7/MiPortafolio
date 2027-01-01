# MiPortafolio

[![CI](https://github.com/aguspenia7/MiPortafolio/actions/workflows/ci.yml/badge.svg)](https://github.com/aguspenia7/MiPortafolio/actions/workflows/ci.yml)
[![Demo en Vivo](https://img.shields.io/badge/Demo%20en%20Vivo-miportafolio--ar.vercel.app-10B981?logo=vercel&logoColor=white)](https://miportafolio-ar.vercel.app)
![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-PostgreSQL%20%2F%20SQLite-2D3748?logo=prisma)
![Vitest](https://img.shields.io/badge/Tests-53%20passing-6E9F18?logo=vitest&logoColor=white)
![Licencia](https://img.shields.io/badge/Licencia-MIT-emerald)

> **Demo en vivo:** [https://miportafolio-ar.vercel.app](https://miportafolio-ar.vercel.app)

**MiPortafolio** es una plataforma full-stack para **armar, analizar y simular carteras de inversión** pensada principalmente para **inversores en Argentina (pesos, CEDEARs y acciones BYMA)** — con cambio instantáneo a **modo internacional en dólares (USD)** desde Configuración.

En lugar de obligarte a hacer trading de corto plazo o exponerte con apalancamiento, MiPortafolio aplica un **motor institucional Buy & Hold de baja rotación** inspirado en estrategias probadas (**Buffett**, **Dalio**, **Minervini**, **Antonacci** y **Bonos USA**). Mantiene siempre una reserva táctica de efectivo esperando oportunidades reales de compra, evalúa el rendimiento histórico causal **2024 · 2025 · 2026** (con **Total Return**, dividendos incluidos y cero *look-ahead bias*) y adapta el nivel de información al conocimiento de cada persona (**Simple**, **Moderado** y **Pro**).

---

## Capturas de la aplicación

### 1. Hub de Carteras Modelo (Argentina · Pesos y Dólares)
Landing con identidad argentina (foto real nocturna de Córdoba Capital), acceso rápido a **Macro Argentina** (Dólar CCL, MEP e Inflación 2026) en el panel lateral fijo y **18 carteras** organizadas por categoría (`CEDEARs`, `Acciones Arg`, `Conservadoras`, `Calidad & Refugio`, `Crecimiento & Tech` y `Mis Carteras`), mostrando el capital inicial explícito y su evolución en pesos y dólares.

![Hub de Carteras Modelo de MiPortafolio](./docs/screenshots/hub-carteras.jpg)

### 2. Resumen de Cartera & Plan de Compra
Vista detallada de cada cartera con gráfico comparativo (`Estrategia MiPortafolio` vs `Buy & Hold` a 1A, 2A y 3A), efectivo protegido esperando oportunidades, resumen rápido `2026 · 2025 · 2024` y panel de análisis por empresa con **precio y ratio de CEDEAR en BYMA**, tesis de inversión y acciones de acumulación o venta parcial.

![Resumen de Cartera y Plan de Compra en MiPortafolio](./docs/screenshots/mi-cartera-resumen.jpg)

### 3. Historial Causal 2026 · 2025 · 2024 (con Dividendos, CCL e Inflación)
Replay histórico genuino año por año (**cero *look-ahead bias***: al evaluar cada fecha se descarta físicamente cualquier vela futura). Separa el retorno por **apreciación de precio** y por **dividendos**, y en modo Argentina calcula el **rendimiento en pesos**, la **comparación real contra la inflación INDEC** y el **retorno en dólares al CCL**.

![Historial Causal 2026, 2025 y 2024 en MiPortafolio](./docs/screenshots/historial-anual.jpg)

### 4. Seguimiento en Vivo y Posiciones Abiertas
Curva de evolución en vivo desde el capital base (`US$ 10.000` equivalentes en pesos o dólares) junto con el detalle de cada posición abierta, precio promedio de compra, precio actual, ganancia/pérdida en dólares y porcentaje, y controles de venta parcial (`50%`) o total.

![Seguimiento en Vivo y Posiciones Abiertas en MiPortafolio](./docs/screenshots/mis-inversiones.png)

### 5. Calculadora "Vivir de Dividendos desde Argentina"
Planificador de renta pasiva con **4 perfiles de riesgo** (`Conservador`, `Equilibrado`, `Alto Flujo` y `Extremista`) adaptados a activos 100% operables en **BYMA** (CEDEARs que pagan dividendos en USD y acciones locales), cálculo estimado mensual/anual en USD y ARS, y gráfico comparativo a **10 años con y sin reinversión automática (DRIP)**.

![Calculadora Vivir de Dividendos desde Argentina en MiPortafolio](./docs/screenshots/calculadora-dividendos.png)

### 6. Armador de Carteras Personalizadas
Creá tu propia cartera eligiendo tu perfil de riesgo (`Conservador`, `Moderado`, `Agresivo`), combinando temáticas (Bonos del Tesoro, Calidad & Dividendos, CEDEARs Argentina, Acciones Argentinas, S&P 500, Big Tech, IA & Semiconductores, Oro & Refugio, Energía o Cripto) o agregando tickers puntuales con ratios de CEDEAR integrados y simulación previa.

![Armador de Carteras Personalizadas en MiPortafolio](./docs/screenshots/armar-cartera.jpg)

---

## Arquitectura

```mermaid
flowchart LR
    subgraph Data["Capa de Datos"]
        YF["Yahoo Finance\n(Total Return adjclose + Dividendos)"]
        ARG["DolarAPI & ArgentinaDatos\n(CCL, MEP e Inflación INDEC)"]
        MKT["Binance / Hyperliquid\n(Precios Crypto & Commodities 24/7)"]
    end

    subgraph Engine["Motor Buy & Hold Institucional (Cero Look-Ahead)"]
        PIL["4 Pilares Causales\nCalidad · Tendencia 6-12M\nPrecio de Entrada · Consistencia"]
        SIM["Simulador Causal 2024-2026\nCore + Reserva Táctica de Efectivo\nRotación Trimestral Disciplinada"]
        DIV["Motor de Dividendos & DRIP\nPerfiles BYMA (ARS) y USA (USD)"]
    end

    subgraph Persist["Persistencia y Automatización"]
        DB["Prisma ORM\n(PostgreSQL en Prod / SQLite Local)"]
        CRON["GitHub Actions Cron 24/7\n(/api/cron/tick)"]
    end

    subgraph UI["Interfaz Adaptativa"]
        SIDE["Sidebar Fijo Oscuro\nMacro AR$ · ARS/USD · Claro/Oscuro"]
        MODES["3 Niveles de Experiencia\nSimple · Moderado · Pro"]
        VIEWS["Carteras · Mi Cartera\nVivir de Dividendos · Estudio Pro"]
    end

    Data --> Engine
    Engine --> Persist
    CRON --> Engine
    Persist --> UI
```

---

## Características principales

- **Enfoque Argentina-first con cambio instantáneo a USD:**
  - Por defecto muestra precios convertidos a **pesos argentinos (`ARS`)** con **ratios BYMA verificados** para CEDEARs, cotización real de **Dólar CCL / MEP** e **inflación mensual INDEC** (`/api/argentina/macro`).
  - Incluye carteras dedicadas a **CEDEARs Argentina** (Conservadora y Crecimiento) y a **Acciones Argentinas / Merval & ADRs** (`YPF`, `GGAL`, `BMA`, `PAM`, `VIST`, `TGS`, `CEPU`, `BBAR`).
  - Desde **Configuración** cualquier usuario fuera de Argentina (o que prefiera ver todo en moneda dura) puede cambiar a **modo Internacional (`USD`)**.
- **Motor institucional Buy & Hold de baja rotación:**
  - Puntaje causal en 4 pilares (`Calidad del negocio`, `Tendencia 6–12M`, `Precio de entrada` y `Consistencia`) para evitar compras impulsivas o ventas de pánico.
  - Estructura **Core (70%–88%) + Reserva táctica de efectivo (12%–30%)**, revisión trimestral disciplinada y atribución transparente de **Precio vs. Dividendos** en el Total Return.
  - **Cero *look-ahead bias*** verificado con tests unitarios.
  - Simulación completa de **2026 YTD** (y replays de **2025** y **2024**), con reinicio automático del ciclo en vivo desde `US$ 10.000` al comenzar **2027**.
- **Calculadora "Vivir de Dividendos" (Argentina & USD):**
  - 4 perfiles de riesgo (`Conservador`, `Equilibrado`, `Alto Flujo` y `Extremista`) con proyección a 10 años comparando **cobro en efectivo vs. reinversión (DRIP)** y creación directa de la cartera con un clic.
- **3 niveles de experiencia (`Simple` · `Moderado` · `Pro`):**
  - **Simple:** lenguaje claro, métricas esenciales y foco en cuidar tu plata.
  - **Moderado:** detalle de estrategias, métricas de caída máxima, precio objetivo y liquidez mínima.
  - **Pro:** desbloquea el **Estudio de Mercado** avanzado con auditoría de velas (`lightweight-charts` v5) y métricas cuantitativas completas.
- **Logos de empresas, ETFs, cripto y commodities:** resolución automática y resiliente con fallback a monograma.
- **Interfaz editorial con sidebar fijo oscuro (`#0b0d10`):** contraste limpio tanto en **modo claro** como en **modo oscuro**, buscador superior siempre accesible y diseño responsivo para móvil.

---

## Inicio rápido en local

```bash
git clone https://github.com/aguspenia7/MiPortafolio.git
cd MiPortafolio
cp .env.example .env
npm install
npx prisma generate
npx prisma db push
npm run dev
```

Abrí `http://localhost:3000`.

### Tests y verificación

```bash
npm test            # Suite de tests unitarios (Vitest — 53 tests)
npx tsc --noEmit    # Chequeo estricto de TypeScript
npm run build       # Build de producción (Next.js 15)
```

---

## Despliegue en la nube

- **Vercel + PostgreSQL (Neon / Prisma Postgres) + GitHub Actions Cron 24/7:** guía paso a paso en [`DEPLOY_GRATIS.md`](./DEPLOY_GRATIS.md).
- **VPS propio con Docker (AWS Lightsail / EC2):** guía en [`DEPLOY_AWS.md`](./DEPLOY_AWS.md).

---

## Aviso

MiPortafolio es una herramienta de **análisis, educación financiera y simulación de carteras**. Los rendimientos históricos y simulaciones causales no garantizan resultados futuros y no constituyen asesoramiento financiero personalizado.

## Licencia

MIT © [aguspenia7](https://github.com/aguspenia7)
