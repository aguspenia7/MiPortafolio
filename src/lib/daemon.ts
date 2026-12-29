import { syncPaperPortfolio } from "@/lib/paper/portfolio";
import { executeRadarScan } from "@/lib/radar/scanner";

interface DaemonState {
  started: boolean;
  priceBusy: boolean;
  scanBusy: boolean;
  lastPriceSyncAt: string | null;
  lastRadarScanAt: string | null;
  lastError: string | null;
}

const g = globalThis as unknown as { __quantRadarDaemon?: DaemonState };

function state(): DaemonState {
  if (!g.__quantRadarDaemon) {
    g.__quantRadarDaemon = {
      started: false,
      priceBusy: false,
      scanBusy: false,
      lastPriceSyncAt: null,
      lastRadarScanAt: null,
      lastError: null,
    };
  }
  return g.__quantRadarDaemon;
}

export function getDaemonStatus() {
  const s = state();
  return {
    enabled: process.env.ENABLE_BACKGROUND_DAEMON === "true",
    started: s.started,
    lastPriceSyncAt: s.lastPriceSyncAt,
    lastRadarScanAt: s.lastRadarScanAt,
    lastError: s.lastError,
  };
}

export function startBackgroundDaemon(): void {
  const s = state();
  if (s.started) return;
  s.started = true;

  const priceIntervalSec = Math.max(20, Number(process.env.PAPER_SYNC_INTERVAL_SEC) || 60);
  const scanIntervalMin = Math.max(5, Number(process.env.RADAR_SCAN_INTERVAL_MIN) || 15);

  console.log(
    `[QuantRadar Daemon] 24/7 activo · Sync precios cada ${priceIntervalSec}s · Escaneo Radar cada ${scanIntervalMin}m`,
  );

  const runPriceSync = async () => {
    if (s.priceBusy) return;
    s.priceBusy = true;
    try {
      await syncPaperPortfolio({ syncPrices: true });
      s.lastPriceSyncAt = new Date().toISOString();
    } catch (err) {
      s.lastError = err instanceof Error ? err.message : "Error sync precios";
      console.error("[QuantRadar Daemon] price sync error:", s.lastError);
    } finally {
      s.priceBusy = false;
    }
  };

  const runRadar = async () => {
    if (s.scanBusy) return;
    s.scanBusy = true;
    try {
      const res = await executeRadarScan({
        marketFilter: "ALL",
        timeframes: ["4h"],
        lookbackDays: 730,
        minWinRatePct: 55,
        minTrades: 6,
        minProfitFactor: 1.1,
        maxSignalAgeBars: 2,
        sideFilter: "ALL",
      });
      s.lastRadarScanAt = res.scannedAt;
      if (res.autoOpenedCount > 0) {
        console.log(
          `[QuantRadar Daemon] Auto-opened ${res.autoOpenedCount}: ${res.autoOpenedSymbols.join(", ")}`,
        );
      }
    } catch (err) {
      s.lastError = err instanceof Error ? err.message : "Error escaneo Radar";
      console.error("[QuantRadar Daemon] radar scan error:", s.lastError);
    } finally {
      s.scanBusy = false;
    }
  };

  // Warm initial run after brief boot delay
  setTimeout(() => {
    void runPriceSync();
  }, 5_000);
  setTimeout(() => {
    void runRadar();
  }, 15_000);

  setInterval(() => void runPriceSync(), priceIntervalSec * 1000);
  setInterval(() => void runRadar(), scanIntervalMin * 60_000);
}
