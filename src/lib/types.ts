export type MarketType = "CRYPTO" | "USA" | "COMMODITIES";

export type Timeframe = "15m" | "1h" | "4h" | "1d";

export const TIMEFRAMES: Timeframe[] = ["15m", "1h", "4h", "1d"];

export const TIMEFRAME_SECONDS: Record<Timeframe, number> = {
  "15m": 15 * 60,
  "1h": 60 * 60,
  "4h": 4 * 60 * 60,
  "1d": 24 * 60 * 60,
};

export interface Candle {
  /** Unix timestamp in seconds (UTC) */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  /** Unadjusted closing price before dividend/coupon adjustment (1d Total Return) */
  rawClose?: number;
}

export interface HistoricalCandlesResponse {
  symbol: string;
  market: MarketType;
  timeframe: Timeframe;
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
  visibleFromTime: number; // Unix seconds corresponding to requested fromDate
  warmupCount: number;
  inRangeCount: number;
  candles: Candle[];
  source: string;
  warning?: string;
  fetchedAt: string;
}

export interface AssetPreset {
  symbol: string;
  label: string;
  market: MarketType;
}

export const CRYPTO_PRESETS: AssetPreset[] = [
  { symbol: "BTCUSDT", label: "BTC", market: "CRYPTO" },
  { symbol: "ETHUSDT", label: "ETH", market: "CRYPTO" },
  { symbol: "SOLUSDT", label: "SOL", market: "CRYPTO" },
  { symbol: "BNBUSDT", label: "BNB", market: "CRYPTO" },
  { symbol: "XRPUSDT", label: "XRP", market: "CRYPTO" },
  { symbol: "LINKUSDT", label: "LINK", market: "CRYPTO" },
];

export const USA_PRESETS: AssetPreset[] = [
  { symbol: "AAPL", label: "AAPL", market: "USA" },
  { symbol: "NVDA", label: "NVDA", market: "USA" },
  { symbol: "SPY", label: "SPY", market: "USA" },
  { symbol: "TSLA", label: "TSLA", market: "USA" },
  { symbol: "MSFT", label: "MSFT", market: "USA" },
  { symbol: "QQQ", label: "QQQ", market: "USA" },
];
