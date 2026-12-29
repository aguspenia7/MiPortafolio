# Despliegue de QuantRadar 24/7 en AWS

Esta aplicación usa **SQLite persistente** + un **daemon autónomo 24/7** (`ENABLE_BACKGROUND_DAEMON=true`) que:
- Actualiza precios perpetuos en vivo (`Hyperliquid xyz` + `Binance`) cada **60 segundos** y ejecuta SL / TP / Liquidación automáticamente.
- Escanea el Radar de **60 activos × 22 patrones** cada **15 minutos** y abre posiciones en la Cartera Demo si **Auto-seguir** está activado, incluso con tu computadora apagada.

> **Por qué NO usar Vercel/Amplify/Lambda para esta arquitectura:** las plataformas *serverless* apagan el servidor entre visitas y borran archivos locales como SQLite. Con un VPS liviano con Docker (**AWS Lightsail** o **EC2**) tenés el bot corriendo 24/7 con base persistente y costo fijo bajo.

---

## Opción recomendada: AWS Lightsail (Ubuntu 24.04) o EC2 `t4g.small`

1. En **AWS Console → Lightsail**, creá una instancia **Linux/Unix · OS Only · Ubuntu 24.04 LTS** con plan **2 GB RAM** (~USD 10/mes) — o **EC2 `t3.small` / `t4g.small`**.
2. En la pestaña **Networking / Security Group**, abrí los puertos:
   - `22` (SSH)
   - `80` y `443` (HTTP/HTTPS si agregás dominio)
   - `3000` (solo para prueba inicial directa)

---

## 1. Instalar Docker en el servidor AWS

Conectate por SSH y ejecutá:

```bash
sudo apt update && sudo apt install -y docker.io docker-compose-v2 git
sudo usermod -aG docker $USER
```
*(Cerrá sesión SSH y volvé a entrar para aplicar el grupo `docker`.)*

---

## 2. Subir el proyecto y arrancar 24/7

Subí la carpeta `backtest-studio` (por `git clone` de un repo privado de GitHub, o por `scp`):

```bash
cd ~
git clone <TU_REPO_PRIVADO> quantradar
cd quantradar
mkdir -p data
docker compose up -d --build
```

Al iniciar, el contenedor:
1. Crea/migra automáticamente la base persistente en `./data/quantradar.db`.
2. Levanta Next.js en modo `standalone`.
3. Inicia el **daemon 24/7** que escanea el Radar y actualiza tu Cartera Demo aunque no abras la web.

---

## 3. Verificar que todo corre bien

```bash
docker compose logs -f quantradar
curl http://127.0.0.1:3000/api/health
```

Deberías ver:
```json
{
  "status": "ok",
  "dbOk": true,
  "daemon": { "enabled": true, "started": true, ... }
}
```

Luego abrí `http://<IP_PUBLICA_AWS>:3000`.

---

## 4. (Opcional recomendado) HTTPS gratis con Caddy

Si apuntás un dominio (ej. `radar.tudominio.com`) a la IP de AWS:

```bash
sudo apt install -y caddy
echo "radar.tudominio.com {
  reverse_proxy 127.0.0.1:3000
}" | sudo tee /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

---

## 5. Backups y actualización futura

- **Backup de tu historial demo:** solo copiá `./data/quantradar.db` (tu volumen persistente).
- **Actualizar código:**
  ```bash
  git pull && docker compose up -d --build
  ```
- **Cuando conectes Bybit V5 (Testnet primero):** agregá `BYBIT_API_KEY`, `BYBIT_API_SECRET` y `BYBIT_TESTNET=true` en `docker-compose.yml` (nunca los subas a Git) usando un usuario API **sin permisos de retiro**.
