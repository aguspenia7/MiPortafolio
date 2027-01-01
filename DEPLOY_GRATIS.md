# Despliegue 100% Gratis y Sin Tarjeta (Vercel + Neon + GitHub Actions)

Esta guía te deja **MiPortafolio** corriendo **24/7 en la nube gratis** (sin tarjeta de crédito y con tu PC apagada):

- **Frontend + API:** Vercel (Hobby gratis, HTTPS automático).
- **Base de datos persistente:** Neon PostgreSQL (plan gratis, sin tarjeta).
- **Bot 24/7 (precios, SL/TP y escaneo):** GitHub Actions Cron cada 10 minutos (gratis en repos públicos).

---

## Paso 1 — Importar el repo en Vercel (1 minuto)

1. Entrá a https://vercel.com/new e iniciá sesión con tu GitHub.
2. Buscá **`aguspenia7/MiPortafolio`** y tocá **Import**.
3. **Todavía no toques Deploy** — primero agregamos la base de datos en el Paso 2.

---

## Paso 2 — Conectar Neon PostgreSQL gratis (1 minuto)

1. Dentro de Vercel, abrí **Storage** (en otra pestaña o en el proyecto recién creado) → **Create Database** → elegí **Neon (Serverless Postgres)** → plan **Free**.
   *(También podés crearla directo en https://neon.tech sin tarjeta y copiar la `DATABASE_URL` en Environment Variables de Vercel.)*
2. Conectala a tu proyecto **`MiPortafolio`** — Vercel agrega `DATABASE_URL` automáticamente.
3. *(Opcional recomendado)* En **Settings → Environment Variables**, agregá `CRON_SECRET` con una clave larga inventada por vos (ej. un string aleatorio).
4. En **Deployments**, tocá **Redeploy** (o **Deploy** si estabas en el import inicial).

Vercel ejecuta automáticamente `npm run vercel-build`, que crea todas las tablas en PostgreSQL usando `prisma/schema.postgres.prisma` y publica la app con HTTPS (ej. `https://miportafolio-ar.vercel.app`).

---

## Paso 3 — Activar el bot 24/7 gratis con GitHub Actions (30 segundos)

1. Andá a tu repo en GitHub → **Settings → Secrets and variables → Actions**.
2. En la pestaña **Variables**, creá:
   - **`APP_URL`** = tu URL de Vercel (ej. `https://miportafolio-ar.vercel.app`, sin barra final).
3. *(Si configuraste `CRON_SECRET` en Vercel)* En la pestaña **Secrets**, creá:
   - **`CRON_SECRET`** = exactamente la misma clave.
4. En la pestaña **Actions → Cron 24-7 (Vercel Sync & Radar)** tocá **Run workflow** para probarlo al instante.

Desde ese momento, GitHub Actions va a llamar cada **10 minutos** a tu app 24/7:
- **Todos los ticks:** actualiza precios perpetuos (`Hyperliquid xyz` + `Binance`) y ejecuta cierres automáticos de SL/TP/Liquidación.
- **Cada ~20 minutos:** escanea los **60 activos × 22 patrones** y abre posiciones en tu Cartera Demo si **Auto-seguir** está activado.

---

*(¿Preferís un VPS propio más adelante? También está disponible la guía Docker en [`DEPLOY_AWS.md`](./DEPLOY_AWS.md).)*
