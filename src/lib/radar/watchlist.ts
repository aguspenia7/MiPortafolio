import { ensureSqliteWal, prisma } from "@/lib/db";
import { MarketType } from "@/lib/types";

export const DEFAULT_RADAR_WATCHLIST: Array<{ symbol: string; market: MarketType }> = [
  // --- Materias Primas 24/7 (Hyperliquid xyz + Yahoo Futures) ---
  { symbol: "GOLD", market: "COMMODITIES" },
  { symbol: "SILVER", market: "COMMODITIES" },
  { symbol: "BRENTOIL", market: "COMMODITIES" },
  { symbol: "CL", market: "COMMODITIES" },
  { symbol: "COPPER", market: "COMMODITIES" },
  { symbol: "NATGAS", market: "COMMODITIES" },

  // --- Tech, Semis, AI, Space & Mid-Cap USA (24/7 Perps en Hyperliquid xyz) ---
  { symbol: "TSLA", market: "USA" },
  { symbol: "NVDA", market: "USA" },
  { symbol: "SNDK", market: "USA" },
  { symbol: "MU", market: "USA" },
  { symbol: "SPCX", market: "USA" },
  { symbol: "PLTR", market: "USA" },
  { symbol: "AMD", market: "USA" },
  { symbol: "INTC", market: "USA" },
  { symbol: "AAPL", market: "USA" },
  { symbol: "MSFT", market: "USA" },
  { symbol: "AMZN", market: "USA" },
  { symbol: "META", market: "USA" },
  { symbol: "GOOGL", market: "USA" },
  { symbol: "NFLX", market: "USA" },
  { symbol: "ORCL", market: "USA" },
  { symbol: "DELL", market: "USA" },
  { symbol: "IBM", market: "USA" },
  { symbol: "AVGO", market: "USA" },
  { symbol: "TSM", market: "USA" },
  { symbol: "ASML", market: "USA" },
  { symbol: "ARM", market: "USA" },
  { symbol: "QCOM", market: "USA" },
  { symbol: "MRVL", market: "USA" },
  { symbol: "AMAT", market: "USA" },
  { symbol: "LRCX", market: "USA" },
  { symbol: "SMCI", market: "USA" },
  { symbol: "WDC", market: "USA" },
  { symbol: "STX", market: "USA" },
  { symbol: "CRWD", market: "USA" },
  { symbol: "PANW", market: "USA" },
  { symbol: "NET", market: "USA" },
  { symbol: "SNOW", market: "USA" },
  { symbol: "NOW", market: "USA" },
  { symbol: "APP", market: "USA" },
  { symbol: "COIN", market: "USA" },
  { symbol: "MSTR", market: "USA" },
  { symbol: "HOOD", market: "USA" },
  { symbol: "RKLB", market: "USA" },
  { symbol: "MELI", market: "USA" },
  { symbol: "RDDT", market: "USA" },
  { symbol: "SPY", market: "USA" },
  { symbol: "QQQ", market: "USA" },
  { symbol: "DIA", market: "USA" },
  { symbol: "IWM", market: "USA" },
  { symbol: "SCHD", market: "USA" },

  // --- Calidad & Dividendos (Estilo Buffett) ---
  { symbol: "BRK-B", market: "USA" },
  { symbol: "KO", market: "USA" },
  { symbol: "JNJ", market: "USA" },
  { symbol: "PG", market: "USA" },
  { symbol: "JPM", market: "USA" },
  { symbol: "V", market: "USA" },

  // --- Bonos del Tesoro USA, Corporativos IG & TIPS (Renta Fija & Refugio Macro) ---
  { symbol: "TLT", market: "USA" },
  { symbol: "IEF", market: "USA" },
  { symbol: "SHY", market: "USA" },
  { symbol: "BND", market: "USA" },
  { symbol: "LQD", market: "USA" },
  { symbol: "TIP", market: "USA" },
  { symbol: "AGG", market: "USA" },

  // --- Crypto 24/7 (Binance) ---
  { symbol: "BTCUSDT", market: "CRYPTO" },
  { symbol: "ETHUSDT", market: "CRYPTO" },
  { symbol: "SOLUSDT", market: "CRYPTO" },
  { symbol: "BNBUSDT", market: "CRYPTO" },
  { symbol: "XRPUSDT", market: "CRYPTO" },
  { symbol: "LINKUSDT", market: "CRYPTO" },
  { symbol: "AVAXUSDT", market: "CRYPTO" },
  { symbol: "ADAUSDT", market: "CRYPTO" },
  { symbol: "SUIUSDT", market: "CRYPTO" },
  { symbol: "DOGEUSDT", market: "CRYPTO" },
  { symbol: "NEARUSDT", market: "CRYPTO" },
  { symbol: "AAVEUSDT", market: "CRYPTO" },
];

export async function seedMissingDefaults(): Promise<void> {
  await ensureSqliteWal();
  for (const item of DEFAULT_RADAR_WATCHLIST) {
    await prisma.radarWatchlistItem.upsert({
      where: { symbol_market: { symbol: item.symbol, market: item.market } },
      update: {},
      create: { symbol: item.symbol, market: item.market, enabled: true },
    });
  }
}

export async function ensureDefaultWatchlist(): Promise<void> {
  await ensureSqliteWal();
  const count = await prisma.radarWatchlistItem.count();
  // Auto-upgrade watchlist cleanly whenever new defaults (e.g. Bond ETFs) are added
  if (count < DEFAULT_RADAR_WATCHLIST.length) {
    await seedMissingDefaults();
  }
}
