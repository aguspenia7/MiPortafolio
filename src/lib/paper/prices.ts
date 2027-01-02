import { TtlCache } from "@/lib/market/cache";
import {
  fetchHyperliquidXyzPrices,
  isHyperliquidOnlyTicker,
  resolveYahooTicker,
} from "@/lib/market/perps";
import { MarketType } from "@/lib/types";

export interface LivePriceQuote {
  price: number;
  venue: "BINANCE_24_7" | "HYPERLIQUID_24_7" | "YAHOO_MARKET";
}

const BINANCE_PRICE_HOSTS = [
  "https://data-api.binance.vision",
  "https://api.binance.com",
];

const YAHOO_HOSTS = [
  "https://query1.finance.yahoo.com",
  "https://query2.finance.yahoo.com",
];

const YAHOO_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "application/json",
};

const yahooQuoteCache = new TtlCache<number>(15_000, 200);

async function fetchBinancePrices(symbols: string[]): Promise<Record<string, LivePriceQuote>> {
  const unique = Array.from(new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean)));
  if (unique.length === 0) return {};

  const out: Record<string, LivePriceQuote> = {};
  const param = encodeURIComponent(JSON.stringify(unique));

  for (const host of BINANCE_PRICE_HOSTS) {
    try {
      const res = await fetch(`${host}/api/v3/ticker/price?symbols=${param}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(7_000),
      });
      if (!res.ok) continue;
      const rows = (await res.json()) as Array<{ symbol: string; price: string }>;
      for (const r of rows) {
        const px = Number(r.price);
        if (Number.isFinite(px) && px > 0) {
          out[r.symbol.toUpperCase()] = { price: px, venue: "BINANCE_24_7" };
        }
      }
      if (Object.keys(out).length > 0) return out;
    } catch {
      // try next host
    }
  }

  return out;
}

/**
 * Fetches ONLY the official regular-session market price (`meta.regularMarketPrice`)
 * from Yahoo Finance with `includePrePost=false` — never pre-market or after-hours quotes.
 */
async function fetchSingleYahooPrice(
  symbol: string,
  market: MarketType,
): Promise<number | null> {
  const ticker = resolveYahooTicker(symbol, market);
  const cached = yahooQuoteCache.get(ticker);
  if (cached !== undefined && cached > 0) return cached;

  for (const host of YAHOO_HOSTS) {
    try {
      const res = await fetch(
        `${host}/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=5d&includePrePost=false`,
        {
          cache: "no-store",
          headers: YAHOO_HEADERS,
          signal: AbortSignal.timeout(7_000),
        },
      );
      if (!res.ok) continue;
      const json = (await res.json()) as {
        chart?: {
          result?: Array<{
            meta?: { regularMarketPrice?: number };
          }>;
        };
      };
      const px = json.chart?.result?.[0]?.meta?.regularMarketPrice;
      if (typeof px === "number" && Number.isFinite(px) && px > 0) {
        yahooQuoteCache.set(ticker, px);
        return px;
      }
    } catch {
      // try next host
    }
  }
  return null;
}

/**
 * Fetches real market quotes:
 * - Crypto -> Binance Spot 24/7 (`BINANCE_24_7`)
 * - Listed USA stocks, ETFs, bonds, ADRs & commodities -> official Yahoo Finance
 *   `regularMarketPrice` with `includePrePost=false` (`YAHOO_MARKET`), never synthetic
 *   24/7 perpetuals and never pre-market / after-hours prices.
 * - Pre-IPO tickers with no public exchange listing -> Hyperliquid HIP-3 only.
 */
export async function fetchLivePricesWithVenue(
  items: Array<{ symbol: string; market: MarketType }>,
): Promise<Record<string, LivePriceQuote>> {
  const cryptoSyms = items.filter((i) => i.market === "CRYPTO").map((i) => i.symbol);
  const hlOnlyItems = items.filter(
    (i) => i.market !== "CRYPTO" && isHyperliquidOnlyTicker(i.symbol),
  );
  const yahooItems = items.filter(
    (i) => i.market !== "CRYPTO" && !isHyperliquidOnlyTicker(i.symbol),
  );

  const [cryptoMap, hlMap] = await Promise.all([
    fetchBinancePrices(cryptoSyms),
    hlOnlyItems.length > 0
      ? fetchHyperliquidXyzPrices()
      : Promise.resolve({} as Record<string, { price: number; venueSymbol: string }>),
  ]);

  const out: Record<string, LivePriceQuote> = { ...cryptoMap };

  for (const item of hlOnlyItems) {
    const clean = item.symbol.trim().toUpperCase();
    const hl = hlMap[clean];
    if (hl && hl.price > 0) {
      out[clean] = { price: hl.price, venue: "HYPERLIQUID_24_7" };
    }
  }

  // Deduplicate Yahoo tickers and fetch in parallel batches of 8
  const seen = new Set<string>();
  const uniqueYahoo: Array<{ symbol: string; market: MarketType }> = [];
  for (const item of yahooItems) {
    const clean = item.symbol.trim().toUpperCase();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    uniqueYahoo.push({ symbol: clean, market: item.market });
  }

  const BATCH_SIZE = 8;
  for (let i = 0; i < uniqueYahoo.length; i += BATCH_SIZE) {
    const batch = uniqueYahoo.slice(i, i + BATCH_SIZE);
    const settled = await Promise.all(
      batch.map(async (item) => ({
        sym: item.symbol,
        px: await fetchSingleYahooPrice(item.symbol, item.market),
      })),
    );
    for (const row of settled) {
      if (row.px !== null) {
        out[row.sym] = { price: row.px, venue: "YAHOO_MARKET" };
      }
    }
  }

  return out;
}

export async function fetchLivePrices(
  items: Array<{ symbol: string; market: MarketType }>,
): Promise<Record<string, number>> {
  const quotes = await fetchLivePricesWithVenue(items);
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(quotes)) {
    out[k] = v.price;
  }
  return out;
}
